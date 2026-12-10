import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Observable, catchError, tap, throwError } from 'rxjs';
import { Permiso, Sesion, puede } from '@farmastock/shared';
import { API_URL } from './api-url';
import { mensajeError } from './errores';

const CLAVE = 'farmastock.sesion';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly api = inject(API_URL);

  readonly sesion = signal<Sesion | null>(leerSesion());
  readonly esAdmin = computed(() => this.sesion()?.rol === 'ADMIN');

  puede(permiso: Permiso): boolean {
    return puede(this.sesion()?.rol, permiso);
  }

  iniciarSesion(usuario: string, clave: string): Observable<Sesion> {
    return this.http.post<Sesion>(`${this.api}/auth/login`, { usuario, clave }).pipe(
      tap((sesion) => {
        sessionStorage.setItem(CLAVE, JSON.stringify(sesion));
        this.sesion.set(sesion);
      }),
      catchError((e) => throwError(() => new Error(mensajeError(e)))),
    );
  }

  cerrarSesion(): void {
    sessionStorage.removeItem(CLAVE);
    this.sesion.set(null);
    void this.router.navigateByUrl('/login');
  }
}

function leerSesion(): Sesion | null {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null');
  } catch {
    return null;
  }
}

/** Agrega el token a cada petición y cierra la sesión si el servidor la rechaza. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.sesion()?.token;
  const peticion = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(peticion).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && token) auth.cerrarSesion();
      return throwError(() => error);
    }),
  );
};

export const sesionGuard: CanActivateFn = () =>
  inject(AuthService).sesion() ? true : inject(Router).parseUrl('/login');

export const permisoGuard =
  (permiso: Permiso): CanActivateFn =>
  () =>
    inject(AuthService).puede(permiso) ? true : inject(Router).parseUrl('/productos');
