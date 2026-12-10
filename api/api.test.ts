/**
 * Pruebas de integración: verifican que el SERVIDOR haga cumplir las reglas de negocio.
 * Se ejecutan con: npm run test:api
 */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { crearServidor } from './app';

const carpeta = mkdtempSync(join(tmpdir(), 'farmastock-'));
const archivo = join(carpeta, 'db.json');
let base = '';
let servidor: any;
let admin = '';
let operador = '';

async function pedir(metodo: string, ruta: string, token?: string, cuerpo?: unknown) {
  const res = await fetch(base + ruta, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
}

const productoNuevo = {
  sku: 'TST-0001',
  codigoBarras: '7501031311309',
  nombre: 'Producto de prueba',
  categoria: 'Vitaminas',
  costoCompra: 2,
  precioVenta: 5,
  stockMinimo: 5,
  esPerecedero: false,
};

before(async () => {
  execSync('npx tsx api/seed.ts', { env: { ...process.env, DB_FILE: archivo } });
  servidor = crearServidor(archivo, { silencioso: true }).listen(0);
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  admin = (await pedir('POST', '/auth/login', undefined, { usuario: 'admin', clave: 'admin123' })).body.token;
  operador = (await pedir('POST', '/auth/login', undefined, { usuario: 'operador', clave: 'operador123' })).body.token;
});

after(() => {
  servidor.close();
  rmSync(carpeta, { recursive: true, force: true });
});

describe('Reglas de negocio en la API', () => {
  let id = '';

  it('rechaza peticiones sin sesión', async () => {
    assert.equal((await pedir('GET', '/productos')).status, 401);
  });

  it('el operador no puede crear ni eliminar productos', async () => {
    assert.equal((await pedir('POST', '/productos', operador, productoNuevo)).status, 403);
    assert.equal((await pedir('DELETE', '/productos/101', operador)).status, 403);
  });

  it('crea el producto y calcula el stock desde el Kardex', async () => {
    const r = await pedir('POST', '/productos', admin, { ...productoNuevo, stockInicial: 3, stockActual: 999 });
    assert.equal(r.status, 201);
    assert.equal(r.body.stockActual, 3);
    id = r.body.id;
  });

  it('exige SKU y código de barras únicos', async () => {
    const sku = await pedir('POST', '/productos', admin, { ...productoNuevo, codigoBarras: '4006381333931' });
    assert.equal(sku.body.codigo, 'SKU_DUPLICADO');
    const codigo = await pedir('POST', '/productos', admin, { ...productoNuevo, sku: 'TST-0002' });
    assert.equal(codigo.body.codigo, 'CODIGO_DUPLICADO');
  });

  it('rechaza precio de venta menor o igual al costo', async () => {
    const r = await pedir('PUT', `/productos/${id}`, admin, { ...productoNuevo, precioVenta: 2 });
    assert.equal(r.status, 400);
  });

  it('no permite cambiar el SKU', async () => {
    const r = await pedir('PUT', `/productos/${id}`, admin, { ...productoNuevo, sku: 'TST-0009' });
    assert.equal(r.body.codigo, 'SKU_INMUTABLE');
  });

  it('prohíbe el stock negativo (conflicto entre dos dispositivos)', async () => {
    const salida = { productoId: id, tipo: 'SALIDA', cantidad: 3, motivo: 'Despacho' };
    assert.equal((await pedir('POST', '/movimientos', operador, { ...salida, clientId: 'movil-A' })).status, 201);
    const segundo = await pedir('POST', '/movimientos', operador, { ...salida, clientId: 'movil-B' });
    assert.equal(segundo.status, 409);
    assert.equal(segundo.body.codigo, 'STOCK_INSUFICIENTE');
  });

  it('no duplica un movimiento reenviado (mismo clientId)', async () => {
    const r = await pedir('POST', '/movimientos', operador, {
      productoId: id, tipo: 'SALIDA', cantidad: 3, motivo: 'Despacho', clientId: 'movil-A',
    });
    assert.equal(r.status, 200);
    assert.equal((await pedir('GET', `/productos/${id}`, admin)).body.stockActual, 0);
  });

  it('los movimientos son inmutables y se corrigen con un ajuste inverso', async () => {
    const [ultimo] = (await pedir('GET', `/movimientos?productoId=${id}`, admin)).body;
    assert.equal((await pedir('DELETE', `/movimientos/${ultimo.id}`, admin)).status, 405);
    assert.equal((await pedir('POST', `/movimientos/${ultimo.id}/revertir`, operador, {})).status, 403);
    const reversa = await pedir('POST', `/movimientos/${ultimo.id}/revertir`, admin, { motivo: 'Error' });
    assert.equal(reversa.body.tipo, 'AJUSTE_POSITIVO');
    assert.equal((await pedir('GET', `/productos/${id}`, admin)).body.stockActual, 3);
    assert.equal((await pedir('POST', `/movimientos/${ultimo.id}/revertir`, admin, {})).body.codigo, 'YA_REVERTIDO');
  });

  it('un conteo físico requiere aprobación del supervisor', async () => {
    const solicitud = await pedir('POST', '/ajustes', operador, { productoId: id, conteoFisico: 5, motivo: 'Sobrante' });
    assert.equal(solicitud.status, 201);
    assert.equal((await pedir('POST', `/ajustes/${solicitud.body.id}/aprobar`, operador)).status, 403);
    assert.equal((await pedir('POST', `/ajustes/${solicitud.body.id}/aprobar`, admin)).status, 200);
    assert.equal((await pedir('GET', `/productos/${id}`, admin)).body.stockActual, 5);
  });

  it('marca la alerta de reorden cuando stock <= mínimo', async () => {
    const r = await pedir('GET', '/productos?q=TST-0001&soloCriticos=true', admin);
    assert.equal(r.body.length, 1);
  });

  it('aplica borrado lógico si hay historial y físico si no lo hay', async () => {
    assert.equal((await pedir('DELETE', `/productos/${id}`, admin)).body.eliminacion, 'LOGICA');
    const sinHistorial = await pedir('POST', '/productos', admin, {
      ...productoNuevo, sku: 'TST-0003', codigoBarras: '4006381333931',
    });
    assert.equal((await pedir('DELETE', `/productos/${sinHistorial.body.id}`, admin)).body.eliminacion, 'FISICA');
  });

  it('solo el supervisor consulta reportes financieros', async () => {
    assert.equal((await pedir('GET', '/reportes/resumen', operador)).status, 403);
    assert.ok((await pedir('GET', '/reportes/resumen', admin)).body.valorVenta > 0);
  });
});
