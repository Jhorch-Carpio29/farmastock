import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { Proveedor, proveedorSchema } from '@farmastock/shared';
import { InventarioService } from '../core/inventario.service';
import { primerError, zodValidator } from '../core/validadores';

@Component({
  selector: 'app-proveedor-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ proveedor ? 'Editar proveedor' : 'Nuevo proveedor' }}</h2>
    <form [formGroup]="form" (ngSubmit)="guardar()" novalidate>
      <mat-dialog-content>
        @for (c of campos; track c.nombre) {
          <mat-form-field class="ancho">
            <mat-label>{{ c.etiqueta }}</mat-label>
            <input matInput [formControlName]="c.nombre" />
            <mat-error>{{ error(form.get(c.nombre)) }}</mat-error>
          </mat-form-field>
        }
        <mat-slide-toggle formControlName="activo">Proveedor activo</mat-slide-toggle>
        @if (errorServidor()) {
          <p class="aviso peligro" role="alert">{{ errorServidor() }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancelar</button>
        <button mat-flat-button type="submit">Guardar</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class ProveedorDialog {
  private readonly inventario = inject(InventarioService);
  private readonly ref = inject(MatDialogRef<ProveedorDialog>);
  readonly proveedor = inject<Proveedor | null>(MAT_DIALOG_DATA);
  readonly error = primerError;
  readonly errorServidor = signal('');

  readonly campos = [
    { nombre: 'ruc', etiqueta: 'RUC' },
    { nombre: 'nombre', etiqueta: 'Razón social' },
    { nombre: 'contacto', etiqueta: 'Persona de contacto' },
    { nombre: 'telefono', etiqueta: 'Teléfono' },
    { nombre: 'email', etiqueta: 'Correo electrónico' },
  ];

  readonly form = inject(FormBuilder).nonNullable.group({
    ruc: [this.proveedor?.ruc ?? '', zodValidator(proveedorSchema.shape.ruc)],
    nombre: [this.proveedor?.nombre ?? '', zodValidator(proveedorSchema.shape.nombre)],
    contacto: [this.proveedor?.contacto ?? '', zodValidator(proveedorSchema.shape.contacto)],
    telefono: [this.proveedor?.telefono ?? '', zodValidator(proveedorSchema.shape.telefono)],
    email: [this.proveedor?.email ?? '', zodValidator(proveedorSchema.shape.email)],
    activo: [this.proveedor?.activo ?? true],
  });

  guardar(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.inventario.guardarProveedor(this.form.getRawValue(), this.proveedor?.id).subscribe({
      next: (p) => this.ref.close(p),
      error: (e: Error) => this.errorServidor.set(e.message),
    });
  }
}

@Component({
  selector: 'app-proveedores',
  imports: [MatButtonModule, MatIconModule, MatProgressBarModule, MatTableModule],
  template: `
    <header class="cabecera">
      <div>
        <h1>Proveedores</h1>
        <p>{{ lista().length }} proveedores registrados</p>
      </div>
      <button mat-flat-button (click)="abrir()"><mat-icon>add</mat-icon> Nuevo proveedor</button>
    </header>
    <div class="panel">
      <div class="progreso">
        @if (cargando()) {
          <mat-progress-bar mode="indeterminate" />
        }
      </div>
      <div class="tabla-scroll">
        <table mat-table [dataSource]="lista()">
          <ng-container matColumnDef="ruc">
            <th mat-header-cell *matHeaderCellDef>RUC</th>
            <td mat-cell *matCellDef="let p" class="mono">{{ p.ruc }}</td>
          </ng-container>
          <ng-container matColumnDef="nombre">
            <th mat-header-cell *matHeaderCellDef>Razón social</th>
            <td mat-cell *matCellDef="let p">{{ p.nombre }}</td>
          </ng-container>
          <ng-container matColumnDef="contacto">
            <th mat-header-cell *matHeaderCellDef>Contacto</th>
            <td mat-cell *matCellDef="let p">{{ p.contacto }}<small class="sub">{{ p.telefono }} · {{ p.email }}</small></td>
          </ng-container>
          <ng-container matColumnDef="estado">
            <th mat-header-cell *matHeaderCellDef>Estado</th>
            <td mat-cell *matCellDef="let p">
              <span class="badge" [class.exito]="p.activo" [class.neutro]="!p.activo">
                {{ p.activo ? 'Activo' : 'Inactivo' }}
              </span>
            </td>
          </ng-container>
          <ng-container matColumnDef="acciones">
            <th mat-header-cell *matHeaderCellDef></th>
            <td mat-cell *matCellDef="let p">
              <button mat-icon-button aria-label="Editar proveedor" (click)="abrir(p)"><mat-icon>edit</mat-icon></button>
            </td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columnas"></tr>
          <tr mat-row *matRowDef="let fila; columns: columnas"></tr>
        </table>
      </div>
    </div>
  `,
})
export class Proveedores implements OnInit {
  private readonly inventario = inject(InventarioService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  readonly columnas = ['ruc', 'nombre', 'contacto', 'estado', 'acciones'];
  readonly lista = signal<Proveedor[]>([]);
  readonly cargando = signal(true);

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.inventario.proveedores().subscribe({
      next: (l) => {
        this.lista.set(l);
        this.cargando.set(false);
      },
      error: (e: Error) => {
        this.cargando.set(false);
        this.snack.open(e.message, 'Cerrar', { duration: 5000 });
      },
    });
  }

  abrir(proveedor?: Proveedor): void {
    this.dialog
      .open(ProveedorDialog, { data: proveedor ?? null, width: '480px' })
      .afterClosed()
      .subscribe((guardado) => {
        if (!guardado) return;
        this.snack.open('Proveedor guardado', 'Cerrar', { duration: 4000 });
        this.cargar();
      });
  }
}
