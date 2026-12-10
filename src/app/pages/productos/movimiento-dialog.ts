import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  ETIQUETA_TIPO,
  Movimiento,
  Producto,
  TIPOS_OPERATIVOS,
  TipoMovimiento,
  cantidadSchema,
  motivoSchema,
  signoMovimiento,
  validarStockDisponible,
} from '@farmastock/shared';
import { AuthService } from '../../core/auth.service';
import { InventarioService } from '../../core/inventario.service';
import { primerError, zodValidator } from '../../core/validadores';

@Component({
  selector: 'app-movimiento-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  template: `
    <h2 mat-dialog-title>Registrar movimiento</h2>
    <form [formGroup]="form" (ngSubmit)="guardar()" novalidate>
      <mat-dialog-content>
        <p><strong>{{ producto.nombre }}</strong><br />Stock disponible: {{ producto.stockActual }}</p>

        <mat-form-field class="ancho">
          <mat-label>Tipo</mat-label>
          <mat-select formControlName="tipo">
            @for (t of tipos; track t) {
              <mat-option [value]="t">{{ etiquetas[t] }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field class="ancho">
          <mat-label>Cantidad</mat-label>
          <input matInput type="number" formControlName="cantidad" min="1" step="1" />
          <mat-error>{{ error(form.controls.cantidad) }}</mat-error>
        </mat-form-field>

        <mat-form-field class="ancho">
          <mat-label>Motivo</mat-label>
          <input matInput formControlName="motivo" maxlength="160" />
          <mat-error>{{ error(form.controls.motivo) }}</mat-error>
        </mat-form-field>

        @if (errorStock) {
          <p class="aviso peligro" role="alert">{{ errorStock }}</p>
        } @else {
          <p class="aviso exito">Stock resultante: {{ stockResultante }}</p>
        }
        @if (errorServidor()) {
          <p class="aviso peligro" role="alert">{{ errorServidor() }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancelar</button>
        <button mat-flat-button type="submit" [disabled]="!!errorStock || guardando()">Confirmar</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class MovimientoDialog {
  private readonly inventario = inject(InventarioService);
  private readonly ref = inject<MatDialogRef<MovimientoDialog, Movimiento>>(MatDialogRef);
  readonly producto = inject<Producto>(MAT_DIALOG_DATA);

  readonly tipos: readonly TipoMovimiento[] = inject(AuthService).esAdmin()
    ? [...TIPOS_OPERATIVOS, 'AJUSTE_POSITIVO', 'AJUSTE_NEGATIVO']
    : TIPOS_OPERATIVOS;
  readonly etiquetas = ETIQUETA_TIPO;
  readonly error = primerError;
  readonly guardando = signal(false);
  readonly errorServidor = signal('');

  readonly form = inject(FormBuilder).group({
    tipo: ['ENTRADA' as TipoMovimiento, Validators.required],
    cantidad: [null as number | null, zodValidator(cantidadSchema)],
    motivo: ['', zodValidator(motivoSchema)],
  });

  get errorStock(): string | null {
    const { tipo, cantidad } = this.form.getRawValue();
    return validarStockDisponible(this.producto.stockActual, tipo!, cantidad ?? 0);
  }

  get stockResultante(): number {
    const { tipo, cantidad } = this.form.getRawValue();
    return this.producto.stockActual + signoMovimiento(tipo!) * (cantidad ?? 0);
  }

  guardar(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.errorStock) return;
    const { tipo, cantidad, motivo } = this.form.getRawValue();
    this.guardando.set(true);
    this.inventario
      .registrarMovimiento({ productoId: this.producto.id, tipo: tipo!, cantidad: cantidad!, motivo: motivo! })
      .subscribe({
        next: (m) => this.ref.close(m),
        error: (e: Error) => {
          this.errorServidor.set(e.message);
          this.guardando.set(false);
        },
      });
  }
}
