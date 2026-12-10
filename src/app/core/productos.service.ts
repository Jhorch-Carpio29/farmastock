import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { Producto, ProductoInput } from '@farmastock/shared';
import { API_URL } from './api-url';
import { mensajeError } from './errores';

export type ProductoNuevo = ProductoInput & { stockInicial?: number };

@Injectable({ providedIn: 'root' })
export class ProductosService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_URL)}/productos`;

  /** Consulta unificada: solo envía los filtros que tienen valor. */
  buscarProductos(
    termino = '',
    categoria = '',
    soloCriticos = false,
    incluirInactivos = false,
  ): Observable<Producto[]> {
    let params = new HttpParams();
    if (termino.trim()) params = params.set('q', termino.trim());
    if (categoria) params = params.set('categoria', categoria);
    if (soloCriticos) params = params.set('soloCriticos', true);
    if (incluirInactivos) params = params.set('incluirInactivos', true);

    return this.http.get<Producto[]>(this.url, { params }).pipe(catchError(this.controlarError));
  }

  /** true = el SKU ya existe; false = está disponible. */
  verificarSku(sku: string): Observable<boolean> {
    return this.http
      .get<Producto[]>(this.url, { params: { sku } })
      .pipe(map((lista) => lista.length > 0), catchError(this.controlarError));
  }

  /** true = otro producto (distinto de idPropio) ya usa ese código de barras. */
  verificarCodigoBarras(codigoBarras: string, idPropio?: string): Observable<boolean> {
    return this.http.get<Producto[]>(this.url, { params: { codigoBarras } }).pipe(
      map((lista) => lista.some((p) => p.id !== idPropio)),
      catchError(this.controlarError),
    );
  }

  crearProducto(data: ProductoNuevo): Observable<Producto> {
    return this.http.post<Producto>(this.url, data).pipe(catchError(this.controlarError));
  }

  actualizarProducto(id: string, data: ProductoInput): Observable<Producto> {
    return this.http.put<Producto>(`${this.url}/${id}`, data).pipe(catchError(this.controlarError));
  }

  eliminarProducto(id: string): Observable<{ eliminacion: 'LOGICA' | 'FISICA'; mensaje: string }> {
    return this.http
      .delete<{ eliminacion: 'LOGICA' | 'FISICA'; mensaje: string }>(`${this.url}/${id}`)
      .pipe(catchError(this.controlarError));
  }

  reactivarProducto(id: string): Observable<Producto> {
    return this.http
      .post<Producto>(`${this.url}/${id}/reactivar`, {})
      .pipe(catchError(this.controlarError));
  }

  /** El fallo llega al suscriptor como un Error con mensaje controlado. */
  private readonly controlarError = (error: unknown) =>
    throwError(() => new Error(mensajeError(error)));
}
