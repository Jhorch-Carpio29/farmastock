import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Producto, ProductoInput } from '@farmastock/shared';
import { API_URL } from './api-url';
import { ProductosService } from './productos.service';

const API = 'http://api.test';
const URL_PRODUCTOS = `${API}/productos`;

const paracetamol: Producto = {
  id: '101',
  sku: 'MED-4821',
  codigoBarras: '7750000000014',
  nombre: 'Paracetamol 500mg Caja x 20',
  categoria: 'Analgésicos',
  costoCompra: 4.5,
  precioVenta: 8,
  stockActual: 12,
  stockMinimo: 20,
  esPerecedero: true,
  fechaVencimiento: '2027-08-15',
  lote: 'L2027-A1',
  proveedorId: null,
  activo: true,
};

describe('ProductosService', () => {
  let service: ProductosService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: API }],
    });
    service = TestBed.inject(ProductosService);
    http = TestBed.inject(HttpTestingController);
  });

  // Comprueba que no queden peticiones inesperadas.
  afterEach(() => http.verify());

  // ─────────── 1. Búsqueda dinámica y query params ───────────
  describe('buscarProductos()', () => {
    it('hace una única petición GET con los filtros como query params', () => {
      let resultado: Producto[] | undefined;
      service.buscarProductos('para', 'Analgésicos', true).subscribe((r) => (resultado = r));

      const req = http.expectOne((r) => r.url === URL_PRODUCTOS);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('q')).toBe('para');
      expect(req.request.params.get('categoria')).toBe('Analgésicos');
      expect(req.request.params.get('soloCriticos')).toBe('true');
      req.flush([paracetamol]);

      expect(resultado).toEqual([paracetamol]);
    });

    it('no envía los filtros vacíos', () => {
      service.buscarProductos('   ', '', false).subscribe();

      const req = http.expectOne(URL_PRODUCTOS);
      expect(req.request.params.keys()).toEqual([]);
      req.flush([]);
    });
  });

  // ─────────── 2. Validación asíncrona de SKU ───────────
  describe('verificarSku()', () => {
    it('devuelve true cuando el SKU ya existe', () => {
      let existe: boolean | undefined;
      service.verificarSku('MED-4821').subscribe((r) => (existe = r));

      const req = http.expectOne(`${URL_PRODUCTOS}?sku=MED-4821`);
      expect(req.request.method).toBe('GET');
      req.flush([paracetamol]);

      expect(existe).toBeTrue();
    });

    it('devuelve false cuando el SKU está disponible', () => {
      let existe: boolean | undefined;
      service.verificarSku('MED-4821').subscribe((r) => (existe = r));

      http.expectOne(`${URL_PRODUCTOS}?sku=MED-4821`).flush([]);

      expect(existe).toBeFalse();
    });
  });

  // ─────────── 3. Manejo de errores HTTP ───────────
  describe('crearProducto() con error del servidor', () => {
    const nuevo = { ...paracetamol, sku: 'MED-9999' } as unknown as ProductoInput;

    it('convierte un 500 en un mensaje de error controlado', () => {
      let mensaje = '';
      service.crearProducto(nuevo).subscribe({
        next: () => fail('no debía emitir un producto'),
        error: (e: Error) => (mensaje = e.message),
      });

      const req = http.expectOne(URL_PRODUCTOS);
      expect(req.request.method).toBe('POST');
      req.flush('fallo', { status: 500, statusText: 'Internal Server Error' });

      expect(mensaje).toContain('500');
      expect(mensaje).toContain('servidor');
    });

    it('controla un 404 sin romper el flujo: el servicio sigue funcionando', () => {
      let mensaje = '';
      service.crearProducto(nuevo).subscribe({ error: (e: Error) => (mensaje = e.message) });
      http.expectOne(URL_PRODUCTOS).flush(null, { status: 404, statusText: 'Not Found' });
      expect(mensaje).toContain('404');

      let creado: Producto | undefined;
      service.crearProducto(nuevo).subscribe((p) => (creado = p));
      http.expectOne(URL_PRODUCTOS).flush(paracetamol, { status: 201, statusText: 'Created' });
      expect(creado?.id).toBe('101');
    });

    it('muestra el mensaje de la regla de negocio que envía la API', () => {
      let mensaje = '';
      service.crearProducto(nuevo).subscribe({ error: (e: Error) => (mensaje = e.message) });

      http.expectOne(URL_PRODUCTOS).flush(
        { codigo: 'SKU_DUPLICADO', mensaje: 'Ya existe un producto con el SKU MED-9999' },
        { status: 409, statusText: 'Conflict' },
      );

      expect(mensaje).toBe('Ya existe un producto con el SKU MED-9999');
    });
  });

  describe('actualizarProducto()', () => {
    it('envía un PUT a la URL del producto', () => {
      service.actualizarProducto('101', paracetamol as unknown as ProductoInput).subscribe();

      const req = http.expectOne(`${URL_PRODUCTOS}/101`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body.sku).toBe('MED-4821');
      req.flush(paracetamol);
    });
  });
});
