import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ReporteResumen } from '@farmastock/shared';
import { InventarioService } from '../core/inventario.service';

@Component({
  selector: 'app-reportes',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, MatButtonModule, MatIconModule, MatProgressBarModule],
  template: `
    <header class="cabecera">
      <div>
        <h1>Reportes financieros</h1>
        <p>Valorización del inventario calculada desde el Kardex</p>
      </div>
      @if (reporte()) {
        <button mat-stroked-button (click)="exportarCsv()"><mat-icon>download</mat-icon> Exportar reposición (CSV)</button>
      }
    </header>

    @if (error()) {
      <p class="aviso peligro" role="alert">{{ error() }}</p>
    }

    @if (reporte(); as r) {
      <div class="indicadores">
        <article>
          <span>Inventario al costo</span>
          <strong>{{ r.valorCosto | currency: 'PEN' : 'S/ ' }}</strong>
          <small>{{ r.unidadesEnStock | number }} unidades</small>
        </article>
        <article>
          <span>Inventario a precio de venta</span>
          <strong>{{ r.valorVenta | currency: 'PEN' : 'S/ ' }}</strong>
          <small>Margen potencial {{ r.margenPotencial | currency: 'PEN' : 'S/ ' }}</small>
        </article>
        <article>
          <span>Ventas registradas</span>
          <strong>{{ r.ventasImporte | currency: 'PEN' : 'S/ ' }}</strong>
          <small>{{ r.ventasUnidades | number }} unidades</small>
        </article>
        <article>
          <span>Pérdida por mermas</span>
          <strong class="texto-peligro">{{ r.mermasImporte | currency: 'PEN' : 'S/ ' }}</strong>
          <small>{{ r.ajustesPendientes }} ajustes por aprobar</small>
        </article>
        <article>
          <span>Productos en alerta</span>
          <strong class="texto-peligro">{{ r.productosCriticos }}</strong>
          <small>de {{ r.totalProductos }} activos</small>
        </article>
      </div>

      <section class="panel relleno">
        <h2>Valor de venta por categoría</h2>
        @for (c of r.porCategoria; track c.categoria) {
          <div class="barra-fila">
            <span>{{ c.categoria }} <small>({{ c.productos }})</small></span>
            <div class="pista"><div [style.width.%]="(c.valorVenta / maximo()) * 100"></div></div>
            <span class="num">{{ c.valorVenta | currency: 'PEN' : 'S/ ' }}</span>
          </div>
        }
      </section>

      <div class="dos-columnas">
        <section class="panel relleno">
          <h2>Reposición sugerida ({{ r.reposicion.length }})</h2>
          <ul class="lista">
            @for (p of r.reposicion; track p.id) {
              <li>
                <span>{{ p.nombre }}<small class="sub">{{ p.sku }}</small></span>
                <span class="badge peligro">{{ p.stockActual }} / {{ p.stockMinimo }}</span>
              </li>
            } @empty {
              <li>No hay productos en alerta.</li>
            }
          </ul>
        </section>
        <section class="panel relleno">
          <h2>Vencen en 90 días ({{ r.porVencer.length }})</h2>
          <ul class="lista">
            @for (p of r.porVencer; track p.id) {
              <li>
                <span>{{ p.nombre }}<small class="sub">Lote {{ p.lote }} · {{ p.stockActual }} und.</small></span>
                <span class="badge alerta">{{ p.fechaVencimiento | date: 'dd/MM/yyyy' }}</span>
              </li>
            } @empty {
              <li>No hay productos próximos a vencer.</li>
            }
          </ul>
        </section>
      </div>
    } @else if (!error()) {
      <mat-progress-bar mode="indeterminate" />
    }
  `,
})
export class Reportes implements OnInit {
  private readonly inventario = inject(InventarioService);
  readonly reporte = signal<ReporteResumen | null>(null);
  readonly error = signal('');
  readonly maximo = signal(1);

  ngOnInit(): void {
    this.inventario.reporte().subscribe({
      next: (r) => {
        this.maximo.set(Math.max(1, ...r.porCategoria.map((c) => c.valorVenta)));
        this.reporte.set(r);
      },
      error: (e: Error) => this.error.set(e.message),
    });
  }

  exportarCsv(): void {
    const filas = [
      ['SKU', 'Producto', 'Stock actual', 'Stock mínimo', 'Sugerido a comprar'],
      ...this.reporte()!.reposicion.map((p) => [p.sku, p.nombre, p.stockActual, p.stockMinimo, p.stockMinimo * 2 - p.stockActual]),
    ];
    const csv = filas.map((f) => f.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    // El BOM permite que Excel muestre bien las tildes.
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'reposicion-farmastock.csv';
    enlace.click();
    URL.revokeObjectURL(url);
  }
}
