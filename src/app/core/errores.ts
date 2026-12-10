import { HttpErrorResponse } from '@angular/common/http';

/** Convierte cualquier fallo HTTP en un mensaje entendible para el usuario. */
export function mensajeError(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
  }
  if (error.status === 0) return 'No hay conexión con el servidor. Verifique que la API esté encendida.';
  if (error.error?.mensaje) return error.error.mensaje;
  if (error.status === 404) return 'El recurso solicitado no existe (404).';
  if (error.status >= 500) return `El servidor tuvo un problema (${error.status}). Intente nuevamente.`;
  return `No se pudo completar la operación (${error.status}).`;
}
