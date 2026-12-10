import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-login',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
  ],
  template: `
    <main class="login">
      <form class="tarjeta" [formGroup]="form" (ngSubmit)="entrar()">
        @if (cargando()) {
          <mat-progress-bar mode="indeterminate" />
        }
        <div class="marca"><mat-icon>local_pharmacy</mat-icon> FarmaStock</div>
        <p>Gestión de catálogo y abastecimiento</p>

        <mat-form-field class="ancho">
          <mat-label>Usuario</mat-label>
          <input matInput formControlName="usuario" autocomplete="username" />
          <mat-error>Ingrese su usuario</mat-error>
        </mat-form-field>

        <mat-form-field class="ancho">
          <mat-label>Contraseña</mat-label>
          <input matInput [type]="ver() ? 'text' : 'password'" formControlName="clave"
                 autocomplete="current-password" />
          <button mat-icon-button matSuffix type="button" aria-label="Mostrar contraseña" (click)="ver.set(!ver())">
            <mat-icon>{{ ver() ? 'visibility_off' : 'visibility' }}</mat-icon>
          </button>
          <mat-error>Ingrese su contraseña</mat-error>
        </mat-form-field>

        @if (error()) {
          <p class="aviso peligro" role="alert">{{ error() }}</p>
        }

        <button mat-flat-button class="ancho" type="submit" [disabled]="cargando()">Ingresar</button>

        <div class="demo">
          <span>Cuentas de demostración:</span>
          <button mat-stroked-button type="button" (click)="usar('admin')">Supervisor</button>
          <button mat-stroked-button type="button" (click)="usar('operador')">Operador</button>
        </div>
      </form>
    </main>
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly cargando = signal(false);
  readonly error = signal('');
  readonly ver = signal(false);
  readonly form = inject(FormBuilder).nonNullable.group({
    usuario: ['', Validators.required],
    clave: ['', Validators.required],
  });

  /** Rellena las credenciales públicas de demostración (ver api/seed.ts). */
  usar(usuario: 'admin' | 'operador'): void {
    this.form.setValue({ usuario, clave: `${usuario}123` });
    this.entrar();
  }

  entrar(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { usuario, clave } = this.form.getRawValue();
    this.cargando.set(true);
    this.error.set('');
    this.auth.iniciarSesion(usuario.trim(), clave).subscribe({
      next: () => void this.router.navigateByUrl('/productos'),
      error: (e: Error) => {
        this.error.set(e.message);
        this.cargando.set(false);
      },
    });
  }
}
