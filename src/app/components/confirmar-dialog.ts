import { Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Observable } from 'rxjs';

export interface DatosConfirmacion {
  titulo: string;
  mensaje: string;
  confirmar: string;
  cancelar?: string;
  /** Si se indica, pide un texto obligatorio y lo devuelve como resultado. */
  pedirMotivo?: boolean;
}

@Component({
  selector: 'app-confirmar-dialog',
  imports: [MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, ReactiveFormsModule],
  template: `
    <h2 mat-dialog-title>{{ datos.titulo }}</h2>
    <mat-dialog-content>
      <p>{{ datos.mensaje }}</p>
      @if (datos.pedirMotivo) {
        <mat-form-field class="ancho">
          <mat-label>Motivo</mat-label>
          <input matInput [formControl]="motivo" maxlength="120" cdkFocusInitial />
        </mat-form-field>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button [mat-dialog-close]="false">{{ datos.cancelar ?? 'Cancelar' }}</button>
      <button
        mat-flat-button
        [disabled]="datos.pedirMotivo && motivo.value.trim().length < 4"
        [mat-dialog-close]="datos.pedirMotivo ? motivo.value.trim() : true"
      >
        {{ datos.confirmar }}
      </button>
    </mat-dialog-actions>
  `,
})
export class ConfirmarDialog {
  readonly datos = inject<DatosConfirmacion>(MAT_DIALOG_DATA);
  readonly motivo = new FormControl('', { nonNullable: true });
}

/** Abre la confirmación. Emite false/undefined si se cancela. */
export function confirmar(dialog: MatDialog, datos: DatosConfirmacion): Observable<boolean | string | undefined> {
  return dialog.open(ConfirmarDialog, { data: datos, width: '420px' }).afterClosed();
}
