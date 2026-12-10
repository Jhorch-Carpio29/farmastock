import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NEVER, of } from 'rxjs';
import { Producto } from '@farmastock/shared';
import { ProductosService } from '../../core/productos.service';
import { DatosProductoDialog, ProductoDialog } from './producto-dialog';

describe('ProductoDialog', () => {
  let servicio: jasmine.SpyObj<ProductosService>;

  function crear(datos: DatosProductoDialog): ComponentFixture<ProductoDialog> {
    servicio = jasmine.createSpyObj<ProductosService>('ProductosService', ['verificarSku', 'verificarCodigoBarras']);
    servicio.verificarSku.and.callFake((sku) => of(sku === 'MED-4821'));
    servicio.verificarCodigoBarras.and.returnValue(of(false));

    TestBed.configureTestingModule({
      imports: [ProductoDialog],
      providers: [
        provideHttpClient(),
        { provide: ProductosService, useValue: servicio },
        { provide: MAT_DIALOG_DATA, useValue: datos },
        {
          provide: MatDialogRef,
          useValue: { backdropClick: () => NEVER, keydownEvents: () => NEVER, close: () => {} },
        },
      ],
    });
    const fixture = TestBed.createComponent(ProductoDialog);
    fixture.detectChanges();
    return fixture;
  }

  it('modo creación: formulario vacío, SKU editable y botón "Guardar Producto"', () => {
    const fixture = crear({ proveedores: [] });
    const html: HTMLElement = fixture.nativeElement;

    expect(fixture.componentInstance.identificacion.sku.enabled).toBeTrue();
    expect(fixture.componentInstance.identificacion.sku.value).toBe('');
    expect(html.textContent).toContain('Nuevo Producto');
    expect(html.textContent).toContain('Guardar Producto');
  });

  it('modo edición: precarga los datos, bloquea el SKU y cambia el título', () => {
    const producto = {
      id: '101', sku: 'MED-4821', codigoBarras: '4006381333931', nombre: 'Paracetamol 500mg',
      categoria: 'Analgésicos', costoCompra: 4.5, precioVenta: 8, stockActual: 12, stockMinimo: 20,
      esPerecedero: false, fechaVencimiento: null, lote: null, proveedorId: null, activo: true,
    } satisfies Producto;
    const fixture = crear({ producto, proveedores: [] });

    expect(fixture.componentInstance.identificacion.sku.disabled).toBeTrue();
    expect(fixture.componentInstance.identificacion.nombre.value).toBe('Paracetamol 500mg');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Editar Producto');
  });

  it('valida el SKU contra la API después de 350 ms', fakeAsync(() => {
    const { componentInstance: c } = crear({ proveedores: [] });
    const sku = c.identificacion.sku;

    sku.setValue('MED-4821');
    tick(200);
    expect(servicio.verificarSku).not.toHaveBeenCalled();
    tick(200);

    expect(servicio.verificarSku).toHaveBeenCalledOnceWith('MED-4821');
    expect(sku.hasError('skuDuplicado')).toBeTrue();
  }));

  it('aplica la validación cruzada de precios', () => {
    const { componentInstance: c } = crear({ proveedores: [] });
    const grupo = c.form.controls.precios;

    grupo.setValue({ costoCompra: 10, precioVenta: 10 });
    expect(grupo.hasError('rentabilidad')).toBeTrue();
    grupo.setValue({ costoCompra: 10, precioVenta: 12 });
    expect(grupo.hasError('rentabilidad')).toBeFalse();
  });

  it('hace obligatoria la fecha de vencimiento solo si es perecedero', () => {
    const { componentInstance: c } = crear({ proveedores: [] });
    const { esPerecedero, fechaVencimiento } = c.inventario;

    expect(fechaVencimiento.disabled).toBeTrue();
    esPerecedero.setValue(true);
    expect(fechaVencimiento.enabled).toBeTrue();
    expect(fechaVencimiento.hasError('required')).toBeTrue();
    fechaVencimiento.setValue('2027-08-15');
    esPerecedero.setValue(false);
    expect(fechaVencimiento.value).toBe('');
    expect(fechaVencimiento.disabled).toBeTrue();
  });
});
