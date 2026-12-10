import { CurrencyPipe, DatePipe } from '@angular/common';
import { AfterViewInit, Component, DestroyRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { CATEGORIAS, Producto, Proveedor, diasParaVencer, esStockCritico } from '@farmastock/shared';
import { confirmar } from '../../components/confirmar-dialog';
import { AuthService } from '../../core/auth.service';
import { InventarioService } from '../../core/inventario.service';
import { ProductosService } from '../../core/productos.service';
import { MovimientoDialog } from './movimiento-dialog';
import { ProductoDialog } from './producto-dialog';

@Component({
  selector: 'app-productos-lista',
  imports: [
    CurrencyPipe,
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatSortModule,
    MatTableModule,
    MatTooltipModule,
  ],
  templateUrl: './productos-lista.html',
})
export class ProductosLista implements OnInit, AfterViewInit {
  private readonly productos = inject(ProductosService);
  private readonly inventario = inject(InventarioService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthService);

  readonly categorias = CATEGORIAS;
  readonly columnas = ['sku', 'nombre', 'categoria', 'costoCompra', 'precioVenta', 'stockActual', 'vence', 'acciones'];
  readonly datos = new MatTableDataSource<Producto>([]);
  readonly cargando = signal(true);
  readonly error = signal('');
  readonly total = signal(0);
  readonly criticos = signal(0);
  private proveedores: Proveedor[] = [];

  // Barra de filtros
  readonly busqueda = new FormControl('', { nonNullable: true });
  readonly categoria = new FormControl('', { nonNullable: true });
  readonly soloCriticos = new FormControl(false, { nonNullable: true });
  readonly verInactivos = new FormControl(false, { nonNullable: true });
  private readonly recargar$ = new BehaviorSubject<void>(undefined);

  @ViewChild(MatPaginator) paginador!: MatPaginator;
  @ViewChild(MatSort) orden!: MatSort;

  ngOnInit(): void {
    // 1) Texto del buscador: espera 350 ms y descarta repetidos.
    const termino$ = this.busqueda.valueChanges.pipe(
      debounceTime(350),
      map((texto) => texto.trim()),
      startWith(''),
      distinctUntilChanged(),
    );

    // 2) combineLatest une todos los filtros en UNA sola consulta.
    combineLatest([
      termino$,
      this.categoria.valueChanges.pipe(startWith(this.categoria.value)),
      this.soloCriticos.valueChanges.pipe(startWith(this.soloCriticos.value)),
      this.verInactivos.valueChanges.pipe(startWith(this.verInactivos.value)),
      this.recargar$,
    ])
      .pipe(
        tap(() => {
          this.cargando.set(true);
          this.error.set('');
        }),
        // 3) switchMap cancela la petición anterior si llega una nueva.
        switchMap(([termino, categoria, criticos, inactivos]) =>
          this.productos.buscarProductos(termino, categoria, criticos, inactivos).pipe(
            // El error se atrapa dentro para que el buscador siga funcionando.
            catchError((e: Error) => {
              this.error.set(e.message);
              return of([] as Producto[]);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((lista) => {
        this.datos.data = lista;
        this.total.set(lista.length);
        this.criticos.set(lista.filter((p) => p.activo && esStockCritico(p)).length);
        this.cargando.set(false);
      });

    // Al cambiar un filtro se vuelve a la primera página.
    combineLatest([termino$, this.categoria.valueChanges.pipe(startWith('')), this.soloCriticos.valueChanges.pipe(startWith(false))])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.paginador?.firstPage());

    this.inventario.proveedores().subscribe({
      next: (lista) => (this.proveedores = lista),
      error: () => (this.proveedores = []),
    });
  }

  ngAfterViewInit(): void {
    this.datos.paginator = this.paginador;
    this.datos.sort = this.orden;
  }

  recargar(): void {
    this.recargar$.next();
  }

  limpiarFiltros(): void {
    this.busqueda.setValue('');
    this.categoria.setValue('');
    this.soloCriticos.setValue(false);
    this.verInactivos.setValue(false);
  }

  critico(p: Producto): boolean {
    return esStockCritico(p);
  }

  porVencer(p: Producto): boolean {
    return !!p.fechaVencimiento && diasParaVencer(p.fechaVencimiento) <= 90;
  }

  abrirProducto(producto?: Producto): void {
    this.dialog
      .open(ProductoDialog, {
        data: { producto, proveedores: this.proveedores },
        width: '640px',
        maxWidth: '96vw',
        autoFocus: 'first-tabbable',
      })
      .afterClosed()
      .subscribe((guardado?: Producto) => {
        if (!guardado) return;
        this.avisar(`${guardado.nombre} ${producto ? 'actualizado' : 'creado'} correctamente`);
        this.recargar();
      });
  }

  abrirMovimiento(producto: Producto): void {
    this.dialog
      .open(MovimientoDialog, { data: producto, width: '440px' })
      .afterClosed()
      .subscribe((movimiento) => {
        if (!movimiento) return;
        this.avisar('Movimiento registrado en el Kardex');
        this.recargar();
      });
  }

  eliminar(p: Producto): void {
    confirmar(this.dialog, {
      titulo: 'Eliminar producto',
      mensaje: `¿Eliminar "${p.nombre}"? Si tiene movimientos, solo se marcará como inactivo.`,
      confirmar: 'Eliminar',
    }).subscribe((ok) => {
      if (!ok) return;
      this.productos.eliminarProducto(p.id).subscribe({
        next: (r) => {
          this.avisar(r.mensaje);
          this.recargar();
        },
        error: (e: Error) => this.avisar(e.message),
      });
    });
  }

  reactivar(p: Producto): void {
    this.productos.reactivarProducto(p.id).subscribe({
      next: () => {
        this.avisar(`${p.nombre} reactivado`);
        this.recargar();
      },
      error: (e: Error) => this.avisar(e.message),
    });
  }

  private avisar(mensaje: string): void {
    this.snack.open(mensaje, 'Cerrar', { duration: 4000 });
  }
}
