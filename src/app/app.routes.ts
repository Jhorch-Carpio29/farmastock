import { Routes } from '@angular/router';
import { permisoGuard, sesionGuard } from './core/auth.service';

export const routes: Routes = [
  { path: 'login', title: 'Ingresar · FarmaStock', loadComponent: () => import('./pages/login').then((m) => m.Login) },
  {
    path: '',
    loadComponent: () => import('./components/layout').then((m) => m.Layout),
    canActivate: [sesionGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'productos' },
      {
        path: 'productos',
        title: 'Productos · FarmaStock',
        loadComponent: () => import('./pages/productos/productos-lista').then((m) => m.ProductosLista),
      },
      {
        path: 'kardex',
        title: 'Kardex · FarmaStock',
        loadComponent: () => import('./pages/kardex').then((m) => m.Kardex),
      },
      {
        path: 'conteos',
        title: 'Conteos · FarmaStock',
        canActivate: [permisoGuard('realizarConteo')],
        loadComponent: () => import('./pages/conteos').then((m) => m.Conteos),
      },
      {
        path: 'proveedores',
        title: 'Proveedores · FarmaStock',
        canActivate: [permisoGuard('gestionarProveedores')],
        loadComponent: () => import('./pages/proveedores').then((m) => m.Proveedores),
      },
      {
        path: 'reportes',
        title: 'Reportes · FarmaStock',
        canActivate: [permisoGuard('verReportes')],
        loadComponent: () => import('./pages/reportes').then((m) => m.Reportes),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
