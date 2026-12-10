import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { OperacionEnCola, ResultadoEnvio } from '@farmastock/shared';

/**
 * URL de la API. En un celular con Expo Go se usa la IP de la PC que ejecuta Metro;
 * en el navegador, localhost.
 */
export function urlPorDefecto(): string {
  if (Platform.OS === 'web') return `http://${window.location.hostname}:3000`;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:3000`;
  // 10.0.2.2 es la PC anfitriona vista desde el emulador de Android.
  return Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
}

export class ErrorApi extends Error {
  constructor(
    mensaje: string,
    /** 0 = sin conexión. */
    readonly status: number,
  ) {
    super(mensaje);
  }
}

export async function pedir<T>(
  base: string,
  ruta: string,
  opciones: { token?: string; cuerpo?: unknown } = {},
): Promise<T> {
  const controlador = new AbortController();
  const limite = setTimeout(() => controlador.abort(), 8000);
  let respuesta: Response;
  try {
    respuesta = await fetch(base + ruta, {
      method: opciones.cuerpo ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(opciones.token ? { Authorization: `Bearer ${opciones.token}` } : {}),
      },
      body: opciones.cuerpo ? JSON.stringify(opciones.cuerpo) : undefined,
      signal: controlador.signal,
    });
  } catch {
    throw new ErrorApi('No hay conexión con el servidor', 0);
  } finally {
    clearTimeout(limite);
  }
  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    throw new ErrorApi(datos?.mensaje ?? `Error ${respuesta.status}`, respuesta.status);
  }
  return datos as T;
}

/** Envía una operación de la cola y clasifica el resultado. */
export async function enviarOperacion(
  base: string,
  token: string,
  op: OperacionEnCola,
): Promise<ResultadoEnvio> {
  try {
    await pedir(base, '/movimientos', {
      token,
      cuerpo: { ...op.datos, clientId: op.clientId, fechaCliente: op.creadoEn },
    });
    return { tipo: 'ok' };
  } catch (e) {
    const error = e as ErrorApi;
    // Sin red, servidor caído o sesión vencida: la operación se conserva en la cola.
    if (error.status === 0 || error.status === 401 || error.status >= 500) {
      return { tipo: 'reintentar', mensaje: error.message };
    }
    return { tipo: 'rechazado', mensaje: error.message };
  }
}
