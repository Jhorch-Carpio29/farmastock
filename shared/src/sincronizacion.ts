/**
 * Cola de sincronización offline con prioridad temporal (FIFO).
 */
import { MovimientoInput } from './esquemas';

export type EstadoEnvio = 'PENDIENTE' | 'ENVIADO' | 'RECHAZADO';

export interface OperacionEnCola {
  clientId: string;
  creadoEn: string;
  datos: MovimientoInput;
  /** Texto para mostrar al usuario, p. ej. nombre del producto. */
  descripcion: string;
  estado: EstadoEnvio;
  error?: string;
}

/** Resultado de intentar enviar una operación al servidor. */
export type ResultadoEnvio =
  | { tipo: 'ok' }
  /** El servidor la rechazó por una regla de negocio (p. ej. conflicto de stock). */
  | { tipo: 'rechazado'; mensaje: string }
  /** Sin red o error del servidor: se reintenta más tarde. */
  | { tipo: 'reintentar'; mensaje: string };

export interface ResumenSincronizacion {
  cola: OperacionEnCola[];
  enviados: number;
  rechazados: OperacionEnCola[];
  interrumpida: boolean;
}

export function ordenarFIFO(cola: readonly OperacionEnCola[]): OperacionEnCola[] {
  return [...cola].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
}

/**
 * Envía las operaciones pendientes en orden cronológico estricto, una por una.
 * Si falla la red se detiene (para no adelantar operaciones posteriores).
 * Si el servidor rechaza una, se marca y se continúa con la siguiente.
 */
export async function sincronizarCola(
  cola: readonly OperacionEnCola[],
  enviar: (op: OperacionEnCola) => Promise<ResultadoEnvio>,
): Promise<ResumenSincronizacion> {
  const ordenada = ordenarFIFO(cola);
  const rechazados: OperacionEnCola[] = [];
  let enviados = 0;
  let interrumpida = false;

  for (let i = 0; i < ordenada.length; i++) {
    const op = ordenada[i];
    if (op.estado !== 'PENDIENTE') continue;

    const resultado = await enviar(op);
    if (resultado.tipo === 'reintentar') {
      interrumpida = true;
      break;
    }
    if (resultado.tipo === 'ok') {
      ordenada[i] = { ...op, estado: 'ENVIADO', error: undefined };
      enviados++;
    } else {
      ordenada[i] = { ...op, estado: 'RECHAZADO', error: resultado.mensaje };
      rechazados.push(ordenada[i]);
    }
  }

  return { cola: ordenada, enviados, rechazados, interrumpida };
}
