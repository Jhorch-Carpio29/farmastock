/**
 * Validadores de formularios reactivos. Las reglas vienen de la capa compartida (Zod),
 * así la web valida exactamente lo mismo que el móvil y la API.
 */
import { AbstractControl, AsyncValidatorFn, FormGroupDirective, NgForm, ValidationErrors, ValidatorFn } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { NEVER, Observable, catchError, concat, debounceTime, first, map, of, switchMap } from 'rxjs';
import { MENSAJE_PRECIO_COSTO, precioEsRentable } from '@farmastock/shared';

interface Esquema {
  safeParse(valor: unknown): { success: boolean; error?: { issues: { message: string }[] } };
}

/** Adapta un esquema Zod a un validador síncrono de Angular. */
export function zodValidator(esquema: Esquema): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const valor = control.value === null ? undefined : control.value;
    const r = esquema.safeParse(valor);
    return r.success ? null : { zod: r.error!.issues[0].message };
  };
}

/**
 * Validador asíncrono: espera a que el usuario deje de escribir (debounceTime) y
 * consulta la API (switchMap). Angular cancela la consulta anterior en cada tecla.
 */
export function unicoValidator(
  existe: (valor: string) => Observable<boolean>,
  clave: string,
  esperaMs = 350,
): AsyncValidatorFn {
  return (control: AbstractControl) =>
    // concat con NEVER mantiene el flujo abierto para que debounceTime realmente espere.
    concat(of(String(control.value)), NEVER).pipe(
      debounceTime(esperaMs),
      switchMap((valor) => existe(valor)),
      map((yaExiste) => (yaExiste ? { [clave]: true } : null)),
      catchError(() => of({ noVerificado: true })),
      first(),
    );
}

/** Validador cruzado a nivel de FormGroup: precio de venta > costo de compra. */
export const rentabilidadValidator: ValidatorFn = (grupo: AbstractControl): ValidationErrors | null => {
  const costo = grupo.get('costoCompra')?.value;
  const precio = grupo.get('precioVenta')?.value;
  if (typeof costo !== 'number' || typeof precio !== 'number') return null;
  return precioEsRentable(costo, precio) ? null : { rentabilidad: MENSAJE_PRECIO_COSTO };
};

/** Pinta en rojo el campo de precio cuando falla la regla del grupo. */
export class ErrorDeGrupo implements ErrorStateMatcher {
  constructor(private readonly clave: string) {}

  isErrorState(control: AbstractControl | null, form: FormGroupDirective | NgForm | null): boolean {
    const interactuado = !!(control?.touched || control?.dirty || form?.submitted);
    return interactuado && !!(control?.invalid || control?.parent?.hasError(this.clave));
  }
}

/** Primer mensaje de error legible de un control. */
export function primerError(control: AbstractControl | null): string {
  const errores = control?.errors;
  if (!errores) return '';
  if (errores['zod']) return errores['zod'];
  if (errores['skuDuplicado']) return 'Este SKU ya está registrado';
  if (errores['codigoDuplicado']) return 'Este código de barras ya está registrado';
  if (errores['noVerificado']) return 'No se pudo verificar con el servidor';
  if (errores['required']) return 'Campo obligatorio';
  return 'Valor inválido';
}
