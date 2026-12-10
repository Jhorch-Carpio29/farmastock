import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormGroupDirective, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { forkJoin } from 'rxjs';
import { Producto, SolicitudAjuste, conteoSchema, motivoSchema } from '@farmastock/shared';
import { AuthService } from '../core/auth.service';
import { InventarioService } from '../core/inventario.service';
import { ProductosService } from '../core/productos.service';
import { primerError, zodValidator } from '../core/validadores';

@Component({
  selector: 'app-conteos',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
  ],
  template: `
    <header class="cabecera">
      <div>
        <h1>Conteos físicos y ajustes</h1>
        <p>Cada diferencia de inventario queda pendiente hasta que un supervisor la apruebe.</p>
      </div>
    </header>

    <form class="filtros panel relleno" [formGroup]="form" #directiva="ngForm" (ngSubmit)="enviar(directiva)">
      <mat-form-field class="buscador">
        <mat-label>Producto contado</mat-label>
        <mat-select formControlName="productoId">
          @for (p of productos(); track p.id) {
            <mat-option [value]="p.id">{{ p.nombre }} (sistema: {{ p.stockActual }})</mat-option>
          }
        </mat-select>
        <mat-error>Seleccione un producto</mat-error>
      </mat-form-field>
      <mat-form-field>
        <mat-label>Conteo físico</mat-label>
        <input matInput type="number" formControlName="conteoFisico" min="0" />
        <mat-error>{{ error(form.controls.conteoFisico) }}</mat-error>
      </mat-form-field>
      <mat-form-field class="buscador">
        <mat-label>Motivo</mat-label>
        <input matInput formControlName="motivo" maxlength="160" />
        <mat-error>{{ error(form.controls.motivo) }}</mat-error>
      </mat-form-field>
      <button mat-flat-button type="submit"><mat-icon>send</mat-icon> Enviar conteo</button>
    </form>

    <div class="panel">
      <div class="progreso">
        @if (cargando()) {
          <mat-progress-bar mode="indeterminate" />
        }
      </div>
      <div class="tabla-scroll">
        <table mat-table [dataSource]="solicitudes()">
          <ng-container matColumnDef="fecha">
            <th mat-header-cell *matHeaderCellDef>Fecha</th>
            <td mat-cell *matCellDef="let a">{{ a.fecha | date: 'dd/MM/yy HH:mm' }}</td>
          </ng-container>
          <ng-container matColumnDef="producto">
            <th mat-header-cell *matHeaderCellDef>Producto</th>
            <td mat-cell *matCellDef="let a">
              {{ nombre(a.productoId) }}<small class="sub">{{ a.motivo }} · {{ a.solicitadoPor }}</small>
            </td>
          </ng-container>
          <ng-container matColumnDef="diferencia">
            <th mat-header-cell *matHeaderCellDef>Sistema → Conteo</th>
            <td mat-cell *matCellDef="let a" class="mono">
              {{ a.stockSistema }} → {{ a.conteoFisico }}
              <span class="badge" [class.exito]="a.diferencia > 0" [class.peligro]="a.diferencia < 0">
                {{ a.diferencia > 0 ? '+' : '' }}{{ a.diferencia }}
              </span>
            </td>
          </ng-container>
          <ng-container matColumnDef="estado">
            <th mat-header-cell *matHeaderCellDef>Estado</th>
            <td mat-cell *matCellDef="let a">
              <span class="badge" [class.alerta]="a.estado === 'PENDIENTE'" [class.exito]="a.estado === 'APROBADO'"
                    [class.neutro]="a.estado === 'RECHAZADO'">{{ a.estado }}</span>
            </td>
          </ng-container>
          <ng-container matColumnDef="acciones">
            <th mat-header-cell *matHeaderCellDef></th>
            <td mat-cell *matCellDef="let a" class="acciones">
              @if (a.estado === 'PENDIENTE' && auth.puede('aprobarAjustes')) {
                <button mat-flat-button (click)="resolver(a, 'aprobar')">Aprobar</button>
                <button mat-button (click)="resolver(a, 'rechazar')">Rechazar</button>
              }
            </td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columnas"></tr>
          <tr mat-row *matRowDef="let fila; columns: columnas"></tr>
          <tr class="mat-row" *matNoDataRow>
            <td class="vacio" [attr.colspan]="columnas.length">No hay solicitudes de ajuste.</td>
          </tr>
        </table>
      </div>
    </div>
  `,
})
export class Conteos implements OnInit {
  private readonly inventario = inject(InventarioService);
  private readonly productosService = inject(ProductosService);
  private readonly snack = inject(MatSnackBar);
  readonly auth = inject(AuthService);

  readonly columnas = ['fecha', 'producto', 'diferencia', 'estado', 'acciones'];
  readonly productos = signal<Producto[]>([]);
  readonly solicitudes = signal<SolicitudAjuste[]>([]);
  readonly cargando = signal(true);
  readonly error = primerError;

  readonly form = inject(FormBuilder).group({
    productoId: ['', Validators.required],
    conteoFisico: [null as number | null, zodValidator(conteoSchema.shape.conteoFisico)],
    motivo: ['', zodValidator(motivoSchema)],
  });

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    forkJoin([this.productosService.buscarProductos(), this.inventario.ajustes()]).subscribe({
      next: ([productos, solicitudes]) => {
        this.productos.set(productos);
        this.solicitudes.set(solicitudes);
        this.cargando.set(false);
      },
      error: (e: Error) => {
        this.cargando.set(false);
        this.avisar(e.message);
      },
    });
  }

  nombre(id: string): string {
    return this.productos().find((p) => p.id === id)?.nombre ?? id;
  }

  enviar(directiva: FormGroupDirective): void {
    if (this.form.invalid) return;
    const { productoId, conteoFisico, motivo } = this.form.getRawValue();
    this.inventario
      .solicitarAjuste({ productoId: productoId!, conteoFisico: conteoFisico!, motivo: motivo! })
      .subscribe({
        next: () => {
          directiva.resetForm();
          this.avisar('Conteo enviado para aprobación');
          this.cargar();
        },
        error: (e: Error) => this.avisar(e.message),
      });
  }

  resolver(a: SolicitudAjuste, accion: 'aprobar' | 'rechazar'): void {
    this.inventario.resolverAjuste(a.id, accion).subscribe({
      next: () => {
        this.avisar(accion === 'aprobar' ? 'Ajuste aprobado y aplicado al Kardex' : 'Ajuste rechazado');
        this.cargar();
      },
      error: (e: Error) => this.avisar(e.message),
    });
  }

  private avisar(mensaje: string): void {
    this.snack.open(mensaje, 'Cerrar', { duration: 5000 });
  }
}
