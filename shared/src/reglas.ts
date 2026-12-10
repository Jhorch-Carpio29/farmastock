/**
 * Reglas de negocio puras (sin dependencias de Angular, React ni Node).
 */
import { Movimiento, Producto, Rol, TIPOS_ENTRADA, TipoMovimiento } from './modelos';

// ───────────────────────── Kardex ─────────────────────────

export function signoMovimiento(tipo: TipoMovimiento): 1 | -1 {
  return (TIPOS_ENTRADA as readonly string[]).includes(tipo) ? 1 : -1;
}

/** El stock SIEMPRE es la suma de entradas menos la suma de salidas. */
export function calcularStock(movimientos: Pick<Movimiento, 'tipo' | 'cantidad'>[]): number {
  return movimientos.reduce((total, m) => total + signoMovimiento(m.tipo) * m.cantidad, 0);
}

/** Prohibición de stock negativo. Devuelve el mensaje de error o null si es válido. */
export function validarStockDisponible(
  stockActual: number,
  tipo: TipoMovimiento,
  cantidad: number,
): string | null {
  if (signoMovimiento(tipo) === -1 && cantidad > stockActual) {
    return `Stock insuficiente: se solicitan ${cantidad} y solo hay ${stockActual} disponibles`;
  }
  return null;
}

/** Tipo del ajuste que anula un movimiento confirmado (los movimientos no se editan ni borran). */
export function tipoInverso(tipo: TipoMovimiento): TipoMovimiento {
  return signoMovimiento(tipo) === 1 ? 'AJUSTE_NEGATIVO' : 'AJUSTE_POSITIVO';
}

// ───────────────────────── Alertas ─────────────────────────

/** Punto de reorden: stock actual menor o IGUAL al stock mínimo. */
export function esStockCritico(p: Pick<Producto, 'stockActual' | 'stockMinimo'>): boolean {
  return p.stockActual <= p.stockMinimo;
}

export function diasParaVencer(fechaVencimiento: string, hoy = new Date()): number {
  const fin = Date.parse(`${fechaVencimiento}T00:00:00Z`);
  const inicio = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((fin - inicio) / 86_400_000);
}

/** Margen sobre el precio de venta, en porcentaje. */
export function margenPorcentaje(costo: number, precio: number): number {
  return precio > 0 ? Math.round(((precio - costo) / precio) * 1000) / 10 : 0;
}

// ───────────────────────── Roles y permisos ─────────────────────────

export type Permiso =
  | 'consultarCatalogo'
  | 'registrarMovimiento'
  | 'realizarConteo'
  | 'gestionarProductos'
  | 'aprobarAjustes'
  | 'gestionarProveedores'
  | 'verReportes';

const PERMISOS: Record<Rol, readonly Permiso[]> = {
  OPERADOR: ['consultarCatalogo', 'registrarMovimiento', 'realizarConteo'],
  ADMIN: [
    'consultarCatalogo',
    'registrarMovimiento',
    'realizarConteo',
    'gestionarProductos',
    'aprobarAjustes',
    'gestionarProveedores',
    'verReportes',
  ],
};

export function puede(rol: Rol | undefined, permiso: Permiso): boolean {
  return !!rol && PERMISOS[rol].includes(permiso);
}

// ───────────────────────── Conteo por escaneo ─────────────────────────

export interface LineaConteo {
  codigoBarras: string;
  cantidad: number;
}

/** Si el código ya está en la lista suma +1; si no, crea una fila nueva. Nunca duplica filas. */
export function registrarEscaneo<T extends LineaConteo>(
  lista: readonly T[],
  codigoBarras: string,
  crearLinea: () => Omit<T, 'cantidad' | 'codigoBarras'>,
): T[] {
  const existe = lista.some((l) => l.codigoBarras === codigoBarras);
  if (existe) {
    return lista.map((l) => (l.codigoBarras === codigoBarras ? { ...l, cantidad: l.cantidad + 1 } : l));
  }
  return [...lista, { ...crearLinea(), codigoBarras, cantidad: 1 } as T];
}
