/**
 * Genera db.json con un catálogo de farmacia de demostración.
 * Es determinista: cada ejecución produce los mismos datos.
 */
import { writeFileSync } from 'node:fs';
import { Movimiento, Proveedor, SolicitudAjuste, digitoVerificador, productoSchema } from '../shared/src';
import type { BaseDatos } from './app';

let semilla = 2026;
const azar = () => ((semilla = (semilla * 48271) % 2147483647) / 2147483647);
const entre = (min: number, max: number) => Math.floor(azar() * (max - min + 1)) + min;

const ean13 = (n: number) => {
  const base = `775${String(n).padStart(9, '0')}`;
  return base + digitoVerificador(base);
};

const hoy = Date.now();
const haceDias = (dias: number) => new Date(hoy - dias * 86_400_000).toISOString();
const enDias = (dias: number) => new Date(hoy + dias * 86_400_000).toISOString().slice(0, 10);

const proveedores: Proveedor[] = [
  ['20100070970', 'Droguería Andina S.A.C.', 'Rosa Huamán', '066312450', 'ventas@andina.example'],
  ['20512345678', 'Distribuidora Médica del Sur', 'Luis Quispe', '966112233', 'pedidos@medsur.example'],
  ['20456789012', 'Laboratorios Wari E.I.R.L.', 'Carmen Ayala', '955443322', 'contacto@wari.example'],
  ['20601234567', 'Insumos Clínicos Huamanga', 'Jorge Prado', '066318899', 'info@ichuamanga.example'],
].map(([ruc, nombre, contacto, telefono, email], i) => ({
  id: `prov-${i + 1}`,
  ruc,
  nombre,
  contacto,
  telefono,
  email,
  activo: true,
}));

// [prefijo SKU, categoría, perecedero, productos base, presentaciones]
const catalogo: [string, string, boolean, string[], string[]][] = [
  ['ANL', 'Analgésicos', true, ['Paracetamol 500mg', 'Metamizol 500mg', 'Tramadol 50mg', 'Paracetamol 120mg/5ml'], ['Caja x 20', 'Caja x 100', 'Frasco 120ml', 'Blíster x 10']],
  ['ATB', 'Antibióticos', true, ['Amoxicilina 500mg', 'Azitromicina 500mg', 'Ciprofloxacino 500mg', 'Cefalexina 250mg'], ['Caja x 21', 'Caja x 100', 'Suspensión 60ml', 'Blíster x 6']],
  ['AIN', 'Antiinflamatorios', true, ['Ibuprofeno 400mg', 'Naproxeno 550mg', 'Diclofenaco 50mg', 'Ketorolaco 10mg'], ['Caja x 20', 'Caja x 100', 'Ampolla x 5', 'Gel 30g']],
  ['ALG', 'Antialérgicos', true, ['Loratadina 10mg', 'Cetirizina 10mg', 'Clorfenamina 4mg'], ['Caja x 10', 'Caja x 100', 'Jarabe 60ml']],
  ['GAS', 'Gastrointestinales', true, ['Omeprazol 20mg', 'Simeticona 80mg', 'Sales de rehidratación', 'Loperamida 2mg'], ['Caja x 14', 'Caja x 100', 'Sobre x 25']],
  ['VIT', 'Vitaminas', true, ['Vitamina C 1g', 'Complejo B', 'Vitamina D3 2000UI', 'Zinc 20mg', 'Multivitamínico adulto'], ['Tubo x 10', 'Frasco x 60', 'Caja x 30']],
  ['DER', 'Dermatología', true, ['Clotrimazol crema 1%', 'Hidrocortisona 1%', 'Protector solar FPS 50', 'Óxido de zinc'], ['Tubo 20g', 'Tubo 60g', 'Frasco 120ml']],
  ['CUI', 'Cuidado personal', false, ['Alcohol en gel', 'Cepillo dental suave', 'Jabón antiséptico', 'Algodón hidrófilo'], ['Unidad', 'Pack x 3', 'Frasco 500ml']],
  ['MAT', 'Material médico', false, ['Jeringa 5ml', 'Guantes de nitrilo talla M', 'Mascarilla quirúrgica', 'Gasa estéril 10x10', 'Termómetro digital'], ['Unidad', 'Caja x 50', 'Caja x 100']],
];

const productos: BaseDatos['productos'] = [];
const movimientos: Movimiento[] = [];
let correlativo = 0;

const agregarMovimiento = (
  productoId: string,
  tipo: Movimiento['tipo'],
  cantidad: number,
  motivo: string,
  dias: number,
  usuario = 'operador',
) => {
  const fecha = haceDias(dias);
  movimientos.push({
    id: `mov-${String(movimientos.length + 1).padStart(5, '0')}`,
    productoId,
    tipo,
    cantidad,
    motivo,
    usuario,
    fecha,
    fechaCliente: fecha,
    clientId: null,
    reversaDe: null,
  });
};

function agregarProducto(datos: Record<string, unknown>, stockFinal: number) {
  correlativo++;
  const id = String(100 + correlativo);
  const validado = productoSchema.parse({ codigoBarras: ean13(correlativo), ...datos });
  productos.push({ id, ...validado, activo: true });

  // El stock final es el resultado del historial: compra inicial menos ventas y mermas.
  const vendidas = entre(0, 30);
  const merma = azar() < 0.1 ? entre(1, 3) : 0;
  agregarMovimiento(id, 'ENTRADA', stockFinal + vendidas + merma, 'Compra a proveedor', entre(40, 90), 'admin');
  if (vendidas) agregarMovimiento(id, 'VENTA', vendidas, 'Venta en mostrador', entre(5, 39));
  if (merma) agregarMovimiento(id, 'MERMA', merma, 'Producto dañado en almacén', entre(1, 4));
}

// Producto del ejemplo de la guía de laboratorio.
agregarProducto(
  {
    sku: 'MED-4821',
    nombre: 'Paracetamol 500mg Caja x 20',
    categoria: 'Analgésicos',
    costoCompra: 4.5,
    precioVenta: 8.0,
    stockMinimo: 20,
    esPerecedero: true,
    fechaVencimiento: '2027-08-15',
    lote: 'L2027-A1',
    proveedorId: 'prov-1',
  },
  12,
);

const nombres = new Set(['Paracetamol 500mg Caja x 20']);
for (const [prefijo, categoria, perecedero, bases, presentaciones] of catalogo) {
  let n = 0;
  for (const base of bases) {
    for (const presentacion of presentaciones) {
      const nombre = `${base} ${presentacion}`;
      if (nombres.has(nombre)) continue;
      nombres.add(nombre);
      const costo = entre(100, 4500) / 100;
      const stockMinimo = entre(1, 6) * 5;
      const critico = azar() < 0.18;
      agregarProducto(
        {
          sku: `${prefijo}-${String(1000 + ++n)}`,
          nombre,
          categoria,
          costoCompra: costo,
          precioVenta: Math.round(costo * (130 + entre(0, 70))) / 100,
          stockMinimo,
          esPerecedero: perecedero,
          fechaVencimiento: perecedero ? enDias(azar() < 0.08 ? entre(10, 85) : entre(120, 900)) : null,
          lote: perecedero ? `L${entre(2026, 2027)}-${String.fromCharCode(65 + entre(0, 25))}${entre(1, 9)}` : null,
          proveedorId: `prov-${entre(1, proveedores.length)}`,
        },
        critico ? entre(0, stockMinimo) : stockMinimo + entre(5, 150),
      );
    }
  }
}

movimientos.sort((a, b) => a.fecha.localeCompare(b.fecha));
movimientos.forEach((m, i) => (m.id = `mov-${String(i + 1).padStart(5, '0')}`));

const ajustes: SolicitudAjuste[] = [
  {
    id: 'aj-demo',
    productoId: '101',
    stockSistema: 12,
    conteoFisico: 10,
    diferencia: -2,
    motivo: 'Faltan 2 cajas en el estante',
    estado: 'PENDIENTE',
    solicitadoPor: 'operador',
    fecha: haceDias(1),
    resueltoPor: null,
    fechaResolucion: null,
  },
];

const db: BaseDatos = {
  // Cuentas de DEMOSTRACIÓN del laboratorio.
  usuarios: [
    { usuario: 'admin', clave: 'admin123', nombre: 'Supervisor de Farmacia', rol: 'ADMIN' },
    { usuario: 'operador', clave: 'operador123', nombre: 'Operador de Almacén', rol: 'OPERADOR' },
  ],
  productos,
  movimientos,
  ajustes,
  proveedores,
};

const destino = process.env['DB_FILE'] ?? 'db.json';
writeFileSync(destino, JSON.stringify(db, null, 2));
console.log(`${destino}: ${productos.length} productos, ${movimientos.length} movimientos`);
