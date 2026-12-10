import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import {
  ConteoInput,
  Movimiento,
  MovimientoInput,
  Proveedor,
  ProveedorInput,
  ReporteResumen,
  SolicitudAjuste,
} from '@farmastock/shared';
import { API_URL } from './api-url';
import { mensajeError } from './errores';

/** Kardex, conteos físicos, proveedores y reportes. */
@Injectable({ providedIn: 'root' })
export class InventarioService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  movimientos(productoId = ''): Observable<Movimiento[]> {
    const params = productoId ? new HttpParams().set('productoId', productoId) : undefined;
    return this.controlar(this.http.get<Movimiento[]>(`${this.api}/movimientos`, { params }));
  }

  registrarMovimiento(datos: MovimientoInput): Observable<Movimiento> {
    return this.controlar(this.http.post<Movimiento>(`${this.api}/movimientos`, datos));
  }

  revertirMovimiento(id: string, motivo: string): Observable<Movimiento> {
    return this.controlar(
      this.http.post<Movimiento>(`${this.api}/movimientos/${id}/revertir`, { motivo }),
    );
  }

  ajustes(): Observable<SolicitudAjuste[]> {
    return this.controlar(this.http.get<SolicitudAjuste[]>(`${this.api}/ajustes`));
  }

  solicitarAjuste(datos: ConteoInput): Observable<SolicitudAjuste> {
    return this.controlar(this.http.post<SolicitudAjuste>(`${this.api}/ajustes`, datos));
  }

  resolverAjuste(id: string, accion: 'aprobar' | 'rechazar'): Observable<SolicitudAjuste> {
    return this.controlar(this.http.post<SolicitudAjuste>(`${this.api}/ajustes/${id}/${accion}`, {}));
  }

  proveedores(): Observable<Proveedor[]> {
    return this.controlar(this.http.get<Proveedor[]>(`${this.api}/proveedores`));
  }

  guardarProveedor(datos: ProveedorInput, id?: string): Observable<Proveedor> {
    const url = `${this.api}/proveedores`;
    return this.controlar(
      id ? this.http.put<Proveedor>(`${url}/${id}`, datos) : this.http.post<Proveedor>(url, datos),
    );
  }

  reporte(): Observable<ReporteResumen> {
    return this.controlar(this.http.get<ReporteResumen>(`${this.api}/reportes/resumen`));
  }

  private controlar<T>(peticion: Observable<T>): Observable<T> {
    return peticion.pipe(catchError((e) => throwError(() => new Error(mensajeError(e)))));
  }
}
