import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';
import { Permiso } from '@farmastock/shared';
import { AuthService } from '../core/auth.service';

interface Enlace {
  ruta: string;
  icono: string;
  texto: string;
  permiso: Permiso;
}

@Component({
  selector: 'app-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatIconModule,
    MatListModule,
    MatSidenavModule,
    MatToolbarModule,
  ],
  template: `
    <mat-toolbar class="barra">
      @if (movil()) {
        <button mat-icon-button aria-label="Abrir menú" (click)="menu.toggle()"><mat-icon>menu</mat-icon></button>
      }
      <mat-icon>local_pharmacy</mat-icon>
      <span class="titulo">FarmaStock</span>
      <span class="espacio"></span>
      <span class="usuario">
        {{ auth.sesion()?.nombre }}
        <span class="badge claro">{{ auth.esAdmin() ? 'Supervisor' : 'Operador' }}</span>
      </span>
      <button mat-icon-button aria-label="Cerrar sesión" title="Cerrar sesión" (click)="auth.cerrarSesion()">
        <mat-icon>logout</mat-icon>
      </button>
    </mat-toolbar>

    <mat-sidenav-container class="contenedor">
      <mat-sidenav #menu [mode]="movil() ? 'over' : 'side'" [opened]="!movil()" class="lateral">
        <mat-nav-list>
          @for (e of enlaces; track e.ruta) {
            @if (auth.puede(e.permiso)) {
              <a mat-list-item [routerLink]="e.ruta" routerLinkActive #activo="routerLinkActive"
                 [activated]="activo.isActive" (click)="movil() && menu.close()">
                <mat-icon matListItemIcon>{{ e.icono }}</mat-icon>
                <span matListItemTitle>{{ e.texto }}</span>
              </a>
            }
          }
        </mat-nav-list>
      </mat-sidenav>
      <mat-sidenav-content>
        <main class="pagina"><router-outlet /></main>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
})
export class Layout {
  readonly auth = inject(AuthService);
  readonly movil = toSignal(
    inject(BreakpointObserver).observe('(max-width: 900px)').pipe(map((r) => r.matches)),
    { initialValue: false },
  );

  readonly enlaces: Enlace[] = [
    { ruta: '/productos', icono: 'medication', texto: 'Productos', permiso: 'consultarCatalogo' },
    { ruta: '/kardex', icono: 'history', texto: 'Kardex', permiso: 'consultarCatalogo' },
    { ruta: '/conteos', icono: 'fact_check', texto: 'Conteos y ajustes', permiso: 'realizarConteo' },
    { ruta: '/proveedores', icono: 'local_shipping', texto: 'Proveedores', permiso: 'gestionarProveedores' },
    { ruta: '/reportes', icono: 'bar_chart', texto: 'Reportes', permiso: 'verReportes' },
  ];
}
