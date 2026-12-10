/**
 * Esquemas Zod: la web, el móvil y la API validan EXACTAMENTE lo mismo con estas reglas.
 */
import { z } from 'zod';
import { CATEGORIAS, TIPOS_ENTRADA, TIPOS_SALIDA } from './modelos';

/** Formato de SKU: 3 letras mayúsculas, guion y 4 dígitos (PRD-0000). */
export const SKU_REGEX = /^[A-Z]{3}-\d{4}$/;
/** Formato de lote: L seguido de 4 a 10 caracteres alfanuméricos o guiones. */
export const LOTE_REGEX = /^L[A-Z0-9-]{4,10}$/;

/** Calcula el dígito verificador GTIN (EAN-8, UPC-A y EAN-13). */
export function digitoVerificador(sinDigito: string): number {
  const suma = [...sinDigito]
    .reverse()
    .reduce((total, d, i) => total + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (suma % 10)) % 10;
}

export function esCodigoBarrasValido(codigo: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(codigo)) return false;
  return digitoVerificador(codigo.slice(0, -1)) === Number(codigo.slice(-1));
}

function esFechaValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(valor);
}

export const skuSchema = z
  .string({ error: 'El SKU es obligatorio' })
  .min(1, 'El SKU es obligatorio')
  .regex(SKU_REGEX, 'Formato inválido. Use 3 letras y 4 dígitos, ej. PRD-0000');

export const codigoBarrasSchema = z
  .string({ error: 'El código de barras es obligatorio' })
  .min(1, 'El código de barras es obligatorio')
  .refine(esCodigoBarrasValido, 'Código EAN/UPC inválido (revise el dígito verificador)');

export const nombreSchema = z
  .string({ error: 'El nombre es obligatorio' })
  .trim()
  .min(1, 'El nombre es obligatorio')
  .min(4, 'Mínimo 4 caracteres')
  .max(80, 'Máximo 80 caracteres');

export const categoriaSchema = z.enum(CATEGORIAS, { error: 'Seleccione una categoría' });

const importe = (campo: string) =>
  z
    .number({ error: `${campo} es obligatorio` })
    .positive(`${campo} debe ser mayor a 0`)
    .max(1_000_000, `${campo} es demasiado alto`);

export const costoSchema = importe('El costo de compra');
export const precioSchema = importe('El precio de venta');

export const stockMinimoSchema = z
  .number({ error: 'El stock mínimo es obligatorio' })
  .int('Debe ser un número entero')
  .positive('Debe ser un entero positivo')
  .max(1_000_000, 'Valor demasiado alto');

export const fechaVencimientoSchema = z
  .string({ error: 'La fecha de vencimiento es obligatoria' })
  .min(1, 'La fecha de vencimiento es obligatoria')
  .refine(esFechaValida, 'Fecha inválida');

export const loteSchema = z
  .string({ error: 'El lote es obligatorio' })
  .min(1, 'El lote es obligatorio')
  .regex(LOTE_REGEX, 'Formato de lote inválido, ej. L2026-A1');

export const MENSAJE_PRECIO_COSTO = 'El precio de venta debe ser mayor que el costo de compra';

/** Regla cruzada de rentabilidad. */
export function precioEsRentable(costo: number, precio: number): boolean {
  return precio > costo;
}

export const productoSchema = z
  .object({
    sku: skuSchema,
    codigoBarras: codigoBarrasSchema,
    nombre: nombreSchema,
    categoria: categoriaSchema,
    costoCompra: costoSchema,
    precioVenta: precioSchema,
    stockMinimo: stockMinimoSchema,
    esPerecedero: z.boolean(),
    fechaVencimiento: z.string().nullable().default(null),
    lote: z.string().nullable().default(null),
    proveedorId: z.string().nullable().default(null),
  })
  .superRefine((p, ctx) => {
    if (!precioEsRentable(p.costoCompra, p.precioVenta)) {
      ctx.addIssue({ code: 'custom', path: ['precioVenta'], message: MENSAJE_PRECIO_COSTO });
    }
    if (!p.esPerecedero) return;
    const fecha = fechaVencimientoSchema.safeParse(p.fechaVencimiento ?? '');
    if (!fecha.success) {
      ctx.addIssue({ code: 'custom', path: ['fechaVencimiento'], message: fecha.error.issues[0].message });
    }
    const lote = loteSchema.safeParse(p.lote ?? '');
    if (!lote.success) {
      ctx.addIssue({ code: 'custom', path: ['lote'], message: lote.error.issues[0].message });
    }
  })
  // Un producto no perecedero nunca guarda fecha de vencimiento ni lote.
  .transform((p) => (p.esPerecedero ? p : { ...p, fechaVencimiento: null, lote: null }));

export type ProductoInput = z.input<typeof productoSchema>;

/** Al crear se puede indicar un stock inicial, que se registra como un movimiento de ENTRADA. */
export const stockInicialSchema = z
  .number({ error: 'Indique un número' })
  .int('Debe ser un número entero')
  .min(0, 'No puede ser negativo')
  .max(1_000_000, 'Valor demasiado alto');

export const cantidadSchema = z
  .number({ error: 'La cantidad es obligatoria' })
  .int('La cantidad debe ser un número entero')
  .positive('La cantidad debe ser mayor a 0')
  .max(1_000_000, 'Cantidad demasiado alta');

export const motivoSchema = z
  .string({ error: 'El motivo es obligatorio' })
  .trim()
  .min(4, 'Describa el motivo (mínimo 4 caracteres)')
  .max(160, 'Máximo 160 caracteres');

export const movimientoSchema = z.object({
  productoId: z.string().min(1, 'Seleccione un producto'),
  tipo: z.enum([...TIPOS_ENTRADA, ...TIPOS_SALIDA], { error: 'Tipo de movimiento inválido' }),
  cantidad: cantidadSchema,
  motivo: motivoSchema,
  fechaCliente: z.string().optional(),
  clientId: z.string().max(80).nullable().optional(),
});

export type MovimientoInput = z.infer<typeof movimientoSchema>;

export const conteoSchema = z.object({
  productoId: z.string().min(1, 'Seleccione un producto'),
  conteoFisico: z
    .number({ error: 'Indique la cantidad contada' })
    .int('Debe ser un número entero')
    .min(0, 'No puede ser negativo'),
  motivo: motivoSchema,
});

export type ConteoInput = z.infer<typeof conteoSchema>;

export const rucSchema = z.string().regex(/^(10|20)\d{9}$/, 'RUC inválido (11 dígitos, inicia en 10 o 20)');

export const proveedorSchema = z.object({
  ruc: rucSchema,
  nombre: z.string().trim().min(4, 'Mínimo 4 caracteres').max(80, 'Máximo 80 caracteres'),
  contacto: z.string().trim().min(3, 'Mínimo 3 caracteres').max(60, 'Máximo 60 caracteres'),
  telefono: z.string().regex(/^\d{6,9}$/, 'Teléfono de 6 a 9 dígitos'),
  email: z.email('Correo inválido'),
  activo: z.boolean().default(true),
});

export type ProveedorInput = z.input<typeof proveedorSchema>;
