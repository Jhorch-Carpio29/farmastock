import { DatePipe } from '@angular/common';
import { AfterViewInit, Component, DestroyRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, of, startWith, switchMap, tap } from 'rxjs';
import { ETIQUETA_TIPO, Movimiento, Producto, signoMovimiento } from '@farmastock/shared';
import { confirmar } from '../components/confirmar-dialog';
import { AuthService } from '../core/auth.service';
import { InventarioService } from '../core/inventario.service';
import { ProductosService } from '../core/productos.service';

@Component({
  selector: 'app-kardex',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    MatTooltipModule,
  ],
  template: `
    <header class="cabecera">
      <div>
        <h1>Kardex de movimientos</h1>
        <p>Los movimientos confirmados no se editan ni se borran: se corrigen con un ajuste inverso.</p>
      </div>
    </header>

    <div class="filtros">
      <mat-form-field class="buscador" subscriptSizing="dynamic">
        <mat-label>Producto</mat-label>
        <mat-select [formControl]="producto">
          <mat-option value="">Todos los productos</mat-option>
          @for (p of productos(); track p.id) {
            <mat-option [value]="p.id">{{ p.sku }} · {{ p.nombre }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      @if (seleccionado; as p) {
        <span class="badge neutro">Stock calculado: {{ p.stockActual }}</span>
      }
    </div>

    <div class="panel">
      <div class="progreso">
        @if (cargando()) {
          <mat-progress-bar mode="indeterminate" />
        }
      </div>
      @if (error()) {
        <p class="aviso peligro" role="alert">{{ error() }}</p>
      }
      <div class="tabla-scroll">
        <table mat-table [dataSource]="datos">
          <ng-container matColumnDef="fecha">
            <th mat-header-cell *matHeaderCellDef>Fecha</th>
            <td mat-cell *matCellDef="let m">{{ m.fecha | date: 'dd/MM/yy HH:mm' }}</td>
          </ng-container>
          <ng-container matColumnDef="producto">
            <th mat-header-cell *matHeaderCellDef>Producto</th>
            <td mat-cell *matCellDef="let m">{{ nombre(m.productoId) }}</td>
          </ng-container>
          <ng-container matColumnDef="tipo">
            <th mat-header-cell *matHeaderCellDef>Tipo</th>
            <td mat-cell *matCellDef="let m">
              <span class="badge" [class.exito]="signo(m) > 0" [class.peligro]="signo(m) < 0">{{ etiqueta(m) }}</span>
            </td>
          </ng-container>
          <ng-container matColumnDef="cantidad">
            <th mat-header-cell *matHeaderCellDef class="num">Cantidad</th>
            <td mat-cell *matCellDef="let m" class="num mono">{{ signo(m) > 0 ? '+' : '−' }}{{ m.cantidad }}</td>
          </ng-container>
          <ng-container matColumnDef="motivo">
            <th mat-header-cell *matHeaderCellDef>Motivo</th>
            <td mat-cell *matCellDef="let m">{{ m.motivo }}</td>
          </ng-container>
          <ng-container matColumnDef="usuario">
            <th mat-header-cell *matHeaderCellDef>Usuario</th>
            <td mat-cell *matCellDef="let m">{{ m.usuario }}</td>
          </ng-container>
          <ng-container matColumnDef="acciones">
            <th mat-header-cell *matHeaderCellDef></th>
            <td mat-cell *matCellDef="let m">
              @if (revertidos.has(m.id)) {
                <span class="badge neutro">Revertido</span>
              } @else if (!m.reversaDe && auth.puede('aprobarAjustes')) {
                <button mat-icon-button matTooltip="Crear ajuste inverso" aria-label="Crear ajuste inverso"
                        (click)="revertir(m)">
                  <mat-icon>undo</mat-icon>
                </button>
              }
            </td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columnas"></tr>
          <tr mat-row *matRowDef="let fila; columns: columnas"></tr>
          <tr class="mat-row" *matNoDataRow>
            <td class="vacio" [attr.colspan]="columnas.length">Sin movimientos registrados.</td>
          </tr>
        </table>
      </div>
      <mat-paginator [pageSize]="10" [pageSizeOptions]="[10, 25, 50]" showFirstLastButtons />
    </div>
  `,
})
export class Kardex implements OnInit, AfterViewInit {
  private readonly inventario = inject(InventarioService);
  private readonly productosService = inject(ProductosService);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthService);

  readonly columnas = ['fecha', 'producto', 'tipo', 'cantidad', 'motivo', 'usuario', 'acciones'];
  readonly datos = new MatTableDataSource<Movimiento>([]);
  readonly producto = new FormControl('', { nonNullable: true });
  readonly productos = signal<Producto[]>([]);
  readonly cargando = signal(true);
  readonly error = signal('');
  revertidos = new Set<string>();
  private readonly recargar$ = new BehaviorSubject<void>(undefined);

  @ViewChild(MatPaginator) paginador!: MatPaginator;

  ngOnInit(): void {
    this.producto.setValue(this.route.snapshot.queryParamMap.get('productoId') ?? '');
    combineLatest([this.producto.valueChanges.pipe(startWith(this.producto.value)), this.recargar$])
      .pipe(
        tap(() => {
          this.cargando.set(true);
          this.error.set('');
          this.cargarProductos();
        }),
        switchMap(([id]) =>
          this.inventario.movimientos(id).pipe(
            catchError((e: Error) => {
              this.error.set(e.message);
              return of([] as Movimiento[]);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((lista) => {
        this.revertidos = new Set(lista.flatMap((m) => (m.reversaDe ? [m.reversaDe] : [])));
        this.datos.data = lista;
        this.cargando.set(false);
      });
  }

  ngAfterViewInit(): void {
    this.datos.paginator = this.paginador;
  }

  private cargarProductos(): void {
    this.productosService.buscarProductos('', '', false, true).subscribe({
      next: (lista) => this.productos.set(lista),
      error: (e: Error) => this.error.set(e.message),
    });
  }

  get seleccionado(): Producto | undefined {
    return this.productos().find((p) => p.id === this.producto.value);
  }

  nombre(id: string): string {
    return this.productos().find((p) => p.id === id)?.nombre ?? id;
  }

  signo(m: Movimiento): number {
    return signoMovimiento(m.tipo);
  }

  etiqueta(m: Movimiento): string {
    return ETIQUETA_TIPO[m.tipo];
  }

  revertir(m: Movimiento): void {
    confirmar(this.dialog, {
      titulo: 'Crear ajuste inverso',
      mensaje: `Se anulará "${this.etiqueta(m)} de ${m.cantidad}" con un movimiento contrario. El original se conserva.`,
      confirmar: 'Crear ajuste',
      pedirMotivo: true,
    }).subscribe((motivo) => {
      if (typeof motivo !== 'string') return;
      this.inventario.revertirMovimiento(m.id, motivo).subscribe({
        next: () => {
          this.snack.open('Ajuste inverso registrado', 'Cerrar', { duration: 4000 });
          this.recargar$.next();
        },
        error: (e: Error) => this.snack.open(e.message, 'Cerrar', { duration: 6000 }),
      });
    });
  }
}
