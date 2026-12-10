/**
 * Modelos de dominio compartidos entre la web (Angular), el móvil (React Native) y la API.
 */

export const CATEGORIAS = [
  'Analgésicos',
  'Antibióticos',
  'Antiinflamatorios',
  'Antialérgicos',
  'Gastrointestinales',
  'Vitaminas',
  'Dermatología',
  'Cuidado personal',
  'Material médico',
] as const;

export type Categoria = (typeof CATEGORIAS)[number];

export type Rol = 'ADMIN' | 'OPERADOR';

export interface Sesion {
  token: string;
  usuario: string;
  nombre: string;
  rol: Rol;
}

export interface Producto {
  id: string;
  sku: string;
  codigoBarras: string;
  nombre: string;
  categoria: string;
  costoCompra: number;
  precioVenta: number;
  /** Siempre calculado a partir del Kardex. Nunca se edita directamente. */
  stockActual: number;
  stockMinimo: number;
  esPerecedero: boolean;
  fechaVencimiento: string | null;
  lote: string | null;
  proveedorId: string | null;
  activo: boolean;
}

export const TIPOS_ENTRADA = ['ENTRADA', 'AJUSTE_POSITIVO'] as const;
export const TIPOS_SALIDA = ['SALIDA', 'VENTA', 'MERMA', 'AJUSTE_NEGATIVO'] as const;
/** Tipos que un operador puede registrar. Los ajustes requieren aprobación de un supervisor. */
export const TIPOS_OPERATIVOS = ['ENTRADA', 'SALIDA', 'VENTA', 'MERMA'] as const;

export type TipoMovimiento = (typeof TIPOS_ENTRADA)[number] | (typeof TIPOS_SALIDA)[number];

export const ETIQUETA_TIPO: Record<TipoMovimiento, string> = {
  ENTRADA: 'Entrada',
  SALIDA: 'Salida',
  VENTA: 'Venta',
  MERMA: 'Merma',
  AJUSTE_POSITIVO: 'Ajuste (+)',
  AJUSTE_NEGATIVO: 'Ajuste (−)',
};

export interface Movimiento {
  id: string;
  productoId: string;
  tipo: TipoMovimiento;
  cantidad: number;
  motivo: string;
  usuario: string;
  /** Fecha en que el servidor confirmó el movimiento. */
  fecha: string;
  /** Fecha en que se registró en el dispositivo (puede ser anterior si estaba offline). */
  fechaCliente: string;
  /** Identificador generado por el dispositivo para no aplicar dos veces el mismo envío. */
  clientId: string | null;
  /** Id del movimiento que este ajuste inverso corrige. */
  reversaDe: string | null;
}

export type EstadoAjuste = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';

export interface SolicitudAjuste {
  id: string;
  productoId: string;
  stockSistema: number;
  conteoFisico: number;
  diferencia: number;
  motivo: string;
  estado: EstadoAjuste;
  solicitadoPor: string;
  fecha: string;
  resueltoPor: string | null;
  fechaResolucion: string | null;
}

export interface Proveedor {
  id: string;
  ruc: string;
  nombre: string;
  contacto: string;
  telefono: string;
  email: string;
  activo: boolean;
}

export interface ReporteResumen {
  totalProductos: number;
  productosCriticos: number;
  unidadesEnStock: number;
  valorCosto: number;
  valorVenta: number;
  margenPotencial: number;
  ventasUnidades: number;
  ventasImporte: number;
  mermasImporte: number;
  ajustesPendientes: number;
  porCategoria: { categoria: string; productos: number; valorCosto: number; valorVenta: number }[];
  reposicion: Producto[];
  porVencer: Producto[];
}

export interface ErrorApi {
  codigo: string;
  mensaje: string;
}
