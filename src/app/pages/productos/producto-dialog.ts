import { CurrencyPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { filter, merge, of, startWith } from 'rxjs';
import {
  CATEGORIAS,
  Producto,
  ProductoInput,
  Proveedor,
  categoriaSchema,
  codigoBarrasSchema,
  costoSchema,
  digitoVerificador,
  fechaVencimientoSchema,
  loteSchema,
  margenPorcentaje,
  nombreSchema,
  precioSchema,
  skuSchema,
  stockInicialSchema,
  stockMinimoSchema,
} from '@farmastock/shared';
import { confirmar } from '../../components/confirmar-dialog';
import { ProductosService } from '../../core/productos.service';
import {
  ErrorDeGrupo,
  primerError,
  rentabilidadValidator,
  unicoValidator,
  zodValidator,
} from '../../core/validadores';

export interface DatosProductoDialog {
  /** Si viene un producto, el modal funciona en modo edición. */
  producto?: Producto;
  proveedores: Proveedor[];
}

/** Modal reutilizable para crear y editar productos. Se cierra devolviendo el producto guardado. */
@Component({
  selector: 'app-producto-dialog',
  imports: [
    CurrencyPipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSlideToggleModule,
  ],
  templateUrl: './producto-dialog.html',
  styleUrl: './producto-dialog.scss',
})
export class ProductoDialog implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly productos = inject(ProductosService);
  private readonly ref = inject<MatDialogRef<ProductoDialog, Producto>>(MatDialogRef);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly datos = inject<DatosProductoDialog>(MAT_DIALOG_DATA);

  readonly producto = this.datos.producto;
  readonly esEdicion = !!this.producto;
  readonly categorias = CATEGORIAS;
  readonly errorRentabilidad = new ErrorDeGrupo('rentabilidad');
  readonly error = primerError;
  readonly guardando = signal(false);
  readonly errorServidor = signal('');
  private confirmando = false;

  readonly form = this.fb.group({
    identificacion: this.fb.group({
      sku: this.fb.nonNullable.control('', {
        validators: [Validators.required, zodValidator(skuSchema)],
        asyncValidators: [unicoValidator((sku) => this.productos.verificarSku(sku), 'skuDuplicado')],
      }),
      codigoBarras: this.fb.nonNullable.control('', {
        validators: [Validators.required, zodValidator(codigoBarrasSchema)],
        asyncValidators: [
          unicoValidator(
            (codigo) =>
              codigo === this.producto?.codigoBarras
                ? of(false)
                : this.productos.verificarCodigoBarras(codigo, this.producto?.id),
            'codigoDuplicado',
          ),
        ],
      }),
      nombre: this.fb.nonNullable.control('', [Validators.required, zodValidator(nombreSchema)]),
      categoria: this.fb.nonNullable.control('', [Validators.required, zodValidator(categoriaSchema)]),
      proveedorId: this.fb.control<string | null>(null),
    }),
    precios: this.fb.group(
      {
        costoCompra: this.fb.control<number | null>(null, [Validators.required, zodValidator(costoSchema)]),
        precioVenta: this.fb.control<number | null>(null, [Validators.required, zodValidator(precioSchema)]),
      },
      { validators: rentabilidadValidator },
    ),
    inventario: this.fb.group({
      stockMinimo: this.fb.control<number | null>(null, [Validators.required, zodValidator(stockMinimoSchema)]),
      stockInicial: this.fb.control<number | null>(0, [zodValidator(stockInicialSchema)]),
      esPerecedero: this.fb.nonNullable.control(false),
      fechaVencimiento: this.fb.nonNullable.control(''),
      lote: this.fb.nonNullable.control(''),
    }),
  });

  readonly identificacion = this.form.controls.identificacion.controls;
  readonly precios = this.form.controls.precios.controls;
  readonly inventario = this.form.controls.inventario.controls;

  ngOnInit(): void {
    if (this.producto) this.precargar(this.producto);
    this.configurarCamposPerecederos();
    this.configurarCierreControlado();
  }

  /** Modo edición: precarga con patchValue y bloquea el SKU. */
  private precargar(p: Producto): void {
    this.form.patchValue({
      identificacion: {
        sku: p.sku,
        codigoBarras: p.codigoBarras,
        nombre: p.nombre,
        categoria: p.categoria,
        proveedorId: p.proveedorId,
      },
      precios: { costoCompra: p.costoCompra, precioVenta: p.precioVenta },
      inventario: {
        stockMinimo: p.stockMinimo,
        esPerecedero: p.esPerecedero,
        fechaVencimiento: p.fechaVencimiento ?? '',
        lote: p.lote ?? '',
      },
    });
    this.identificacion.sku.disable();
    this.inventario.stockInicial.disable();
  }

  /** Validación condicional: fecha de vencimiento y lote solo para productos perecederos. */
  private configurarCamposPerecederos(): void {
    const { esPerecedero, fechaVencimiento, lote } = this.inventario;
    esPerecedero.valueChanges
      .pipe(startWith(esPerecedero.value), takeUntilDestroyed(this.destroyRef))
      .subscribe((perecedero) => {
        if (perecedero) {
          fechaVencimiento.setValidators([Validators.required, zodValidator(fechaVencimientoSchema)]);
          lote.setValidators([Validators.required, zodValidator(loteSchema)]);
          fechaVencimiento.enable();
          lote.enable();
        } else {
          fechaVencimiento.clearValidators();
          lote.clearValidators();
          fechaVencimiento.reset('');
          lote.reset('');
          fechaVencimiento.disable();
          lote.disable();
        }
        fechaVencimiento.updateValueAndValidity();
        lote.updateValueAndValidity();
      });
  }

  /** Clic fuera o Escape pasan por intentarCerrar() para no perder cambios. */
  private configurarCierreControlado(): void {
    this.ref.disableClose = true;
    merge(
      this.ref.backdropClick(),
      this.ref.keydownEvents().pipe(filter((e) => e.key === 'Escape')),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => {
        e.preventDefault();
        this.intentarCerrar();
      });
  }

  intentarCerrar(): void {
    if (!this.form.dirty) {
      this.ref.close();
      return;
    }
    if (this.confirmando) return;
    this.confirmando = true;
    confirmar(this.dialog, {
      titulo: '¿Descartar los cambios?',
      mensaje: 'Modificó el formulario. Si cierra ahora, los cambios se perderán.',
      confirmar: 'Descartar',
      cancelar: 'Seguir editando',
    }).subscribe((descartar) => {
      this.confirmando = false;
      if (descartar) this.ref.close();
    });
  }

  generarCodigoBarras(): void {
    const base = `775${String(Date.now()).slice(-9)}`;
    const control = this.identificacion.codigoBarras;
    control.setValue(base + digitoVerificador(base));
    control.markAsDirty();
    control.markAsTouched();
  }

  mayusculas(control: 'sku' | 'lote', evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value.toUpperCase();
    const destino = control === 'sku' ? this.identificacion.sku : this.inventario.lote;
    if (destino.value !== valor) destino.setValue(valor);
  }

  get margen(): { porcentaje: number; ganancia: number } | null {
    const { costoCompra, precioVenta } = this.form.controls.precios.getRawValue();
    if (!costoCompra || !precioVenta) return null;
    return { porcentaje: margenPorcentaje(costoCompra, precioVenta), ganancia: precioVenta - costoCompra };
  }

  guardar(): void {
    this.form.markAllAsTouched();
    if (!this.form.valid) return;

    const { identificacion, precios, inventario } = this.form.getRawValue();
    const { stockInicial, ...control } = inventario;
    const data = {
      ...identificacion,
      ...precios,
      ...control,
      fechaVencimiento: control.fechaVencimiento || null,
      lote: control.lote || null,
    } as ProductoInput;

    this.guardando.set(true);
    this.errorServidor.set('');
    const peticion = this.producto
      ? this.productos.actualizarProducto(this.producto.id, data)
      : this.productos.crearProducto({ ...data, stockInicial: stockInicial ?? 0 });

    peticion.subscribe({
      next: (guardado) => this.ref.close(guardado),
      error: (e: Error) => {
        this.errorServidor.set(e.message);
        this.guardando.set(false);
      },
    });
  }
}
