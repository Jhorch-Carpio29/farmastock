/** Pruebas de la capa compartida: las mismas reglas que usan la web, el móvil y la API. */
import {
  OperacionEnCola,
  calcularStock,
  codigoBarrasSchema,
  esStockCritico,
  productoSchema,
  puede,
  registrarEscaneo,
  sincronizarCola,
  skuSchema,
  validarStockDisponible,
} from '@farmastock/shared';

const productoValido = {
  sku: 'PRD-0001',
  codigoBarras: '4006381333931',
  nombre: 'Ibuprofeno 400mg',
  categoria: 'Antiinflamatorios',
  costoCompra: 3,
  precioVenta: 6,
  stockMinimo: 10,
  esPerecedero: false,
};

describe('Reglas de negocio compartidas', () => {
  it('calcula el stock como entradas menos salidas', () => {
    expect(
      calcularStock([
        { tipo: 'ENTRADA', cantidad: 20 },
        { tipo: 'VENTA', cantidad: 5 },
        { tipo: 'MERMA', cantidad: 2 },
        { tipo: 'AJUSTE_POSITIVO', cantidad: 1 },
      ]),
    ).toBe(14);
  });

  it('prohíbe el stock negativo', () => {
    expect(validarStockDisponible(3, 'SALIDA', 4)).toContain('Stock insuficiente');
    expect(validarStockDisponible(3, 'SALIDA', 3)).toBeNull();
    expect(validarStockDisponible(0, 'ENTRADA', 10)).toBeNull();
  });

  it('alerta cuando el stock cae o IGUALA el mínimo', () => {
    expect(esStockCritico({ stockActual: 20, stockMinimo: 20 })).toBeTrue();
    expect(esStockCritico({ stockActual: 21, stockMinimo: 20 })).toBeFalse();
  });

  it('valida el formato del SKU y el dígito verificador del código de barras', () => {
    expect(skuSchema.safeParse('MED-4821').success).toBeTrue();
    expect(skuSchema.safeParse('med4821').success).toBeFalse();
    expect(codigoBarrasSchema.safeParse('4006381333931').success).toBeTrue();
    expect(codigoBarrasSchema.safeParse('4006381333932').success).toBeFalse();
  });

  it('rechaza un precio de venta menor o igual al costo', () => {
    expect(productoSchema.safeParse(productoValido).success).toBeTrue();
    expect(productoSchema.safeParse({ ...productoValido, precioVenta: 3 }).success).toBeFalse();
  });

  it('exige vencimiento y lote solo a los perecederos', () => {
    expect(productoSchema.safeParse({ ...productoValido, esPerecedero: true }).success).toBeFalse();
    const completo = { ...productoValido, esPerecedero: true, fechaVencimiento: '2027-08-15', lote: 'L2027-A1' };
    expect(productoSchema.safeParse(completo).success).toBeTrue();
  });

  it('el operador no puede cambiar precios, eliminar productos ni ver reportes', () => {
    expect(puede('OPERADOR', 'registrarMovimiento')).toBeTrue();
    expect(puede('OPERADOR', 'gestionarProductos')).toBeFalse();
    expect(puede('OPERADOR', 'verReportes')).toBeFalse();
    expect(puede('ADMIN', 'gestionarProductos')).toBeTrue();
  });

  it('al escanear un código repetido suma +1 sin crear otra fila', () => {
    const linea = () => ({});
    let lista = registrarEscaneo<{ codigoBarras: string; cantidad: number }>([], '111', linea);
    lista = registrarEscaneo(lista, '222', linea);
    lista = registrarEscaneo(lista, '111', linea);

    expect(lista.length).toBe(2);
    expect(lista[0].cantidad).toBe(2);
  });

  describe('cola offline', () => {
    const op = (clientId: string, creadoEn: string): OperacionEnCola => ({
      clientId,
      creadoEn,
      descripcion: clientId,
      estado: 'PENDIENTE',
      datos: { productoId: '1', tipo: 'SALIDA', cantidad: 1, motivo: 'Despacho' },
    });
    const cola = [op('c', '2026-01-03'), op('a', '2026-01-01'), op('b', '2026-01-02')];

    it('envía en orden cronológico estricto (FIFO)', async () => {
      const enviados: string[] = [];
      await sincronizarCola(cola, async (o) => {
        enviados.push(o.clientId);
        return { tipo: 'ok' };
      });
      expect(enviados).toEqual(['a', 'b', 'c']);
    });

    it('marca el conflicto de stock y continúa con las demás', async () => {
      const r = await sincronizarCola(cola, async (o) =>
        o.clientId === 'b' ? { tipo: 'rechazado', mensaje: 'Stock insuficiente' } : { tipo: 'ok' },
      );
      expect(r.enviados).toBe(2);
      expect(r.rechazados.map((o) => o.clientId)).toEqual(['b']);
    });

    it('si se cae la red se detiene y no adelanta operaciones posteriores', async () => {
      const r = await sincronizarCola(cola, async (o) =>
        o.clientId === 'b' ? { tipo: 'reintentar', mensaje: 'sin red' } : { tipo: 'ok' },
      );
      expect(r.interrumpida).toBeTrue();
      expect(r.cola.map((o) => o.estado)).toEqual(['ENVIADO', 'PENDIENTE', 'PENDIENTE']);
    });
  });
});
