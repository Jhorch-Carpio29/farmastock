/**
 * API REST de FarmaStock sobre json-server.
 * json-server aporta el servidor, CORS, logs y la persistencia en db.json;
 * las rutas de abajo hacen cumplir las reglas de negocio en el servidor.
 * (No se expone el router genérico para que nadie pueda saltarse las reglas.)
 */
import { createHmac } from 'node:crypto';
import jsonServer from 'json-server';
import {
  CATEGORIAS,
  Movimiento,
  Permiso,
  Producto,
  Proveedor,
  ReporteResumen,
  Rol,
  Sesion,
  SolicitudAjuste,
  TIPOS_OPERATIVOS,
  calcularStock,
  conteoSchema,
  diasParaVencer,
  esStockCritico,
  movimientoSchema,
  productoSchema,
  proveedorSchema,
  puede,
  stockInicialSchema,
  tipoInverso,
  validarStockDisponible,
} from '../shared/src';

type ProductoGuardado = Omit<Producto, 'stockActual'>;
interface Usuario {
  usuario: string;
  clave: string;
  nombre: string;
  rol: Rol;
}
export interface BaseDatos {
  usuarios: Usuario[];
  productos: ProductoGuardado[];
  movimientos: Movimiento[];
  ajustes: SolicitudAjuste[];
  proveedores: Proveedor[];
}

class ErrorHttp extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

const SECRETO = process.env['TOKEN_SECRET'] ?? 'farmastock-demo';

const firmar = (usuario: string) =>
  `${usuario}.${createHmac('sha256', SECRETO).update(usuario).digest('hex').slice(0, 32)}`;

const nuevoId = (prefijo: string) =>
  `${prefijo}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function crearServidor(archivoDb: string, opciones: { silencioso?: boolean; retardoMs?: number } = {}) {
  const server = jsonServer.create();
  const router = jsonServer.router(archivoDb);
  const db = router.db as any;

  server.use(jsonServer.defaults({ logger: !opciones.silencioso, static: 'api/public' }));
  server.use(jsonServer.bodyParser);
  // Pequeño retardo opcional para que se aprecie la barra de progreso de la web.
  if (opciones.retardoMs) server.use((_req: any, _res: any, next: any) => setTimeout(next, opciones.retardoMs));

  const tabla = <K extends keyof BaseDatos>(nombre: K): BaseDatos[K] => db.get(nombre).value();
  const guardar = () => db.write();

  // ───────────── utilidades de dominio ─────────────
  const movimientosDe = (productoId: string) =>
    tabla('movimientos').filter((m) => m.productoId === productoId);

  const conStock = (p: ProductoGuardado): Producto => ({
    ...p,
    stockActual: calcularStock(movimientosDe(p.id)),
  });

  const listarConStock = (): Producto[] => {
    const porProducto = new Map<string, Movimiento[]>();
    for (const m of tabla('movimientos')) {
      const lista = porProducto.get(m.productoId);
      if (lista) lista.push(m);
      else porProducto.set(m.productoId, [m]);
    }
    return tabla('productos').map((p) => ({ ...p, stockActual: calcularStock(porProducto.get(p.id) ?? []) }));
  };

  const buscarProducto = (id: string): ProductoGuardado => {
    const p = tabla('productos').find((x) => x.id === id);
    if (!p) throw new ErrorHttp(404, 'NO_ENCONTRADO', 'El producto no existe');
    return p;
  };

  const validar = <T>(schema: { safeParse(v: unknown): any }, datos: unknown): T => {
    const r = schema.safeParse(datos);
    if (!r.success) {
      const detalle = r.error.issues.map((i: any) => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new ErrorHttp(400, 'VALIDACION', detalle);
    }
    return r.data as T;
  };

  const exigirCodigosUnicos = (sku: string, codigoBarras: string, idPropio?: string) => {
    const otros = tabla('productos').filter((p) => p.id !== idPropio);
    if (otros.some((p) => p.sku === sku)) {
      throw new ErrorHttp(409, 'SKU_DUPLICADO', `Ya existe un producto con el SKU ${sku}`);
    }
    if (otros.some((p) => p.codigoBarras === codigoBarras)) {
      throw new ErrorHttp(409, 'CODIGO_DUPLICADO', `Ya existe un producto con el código de barras ${codigoBarras}`);
    }
  };

  /** Único punto del sistema que agrega movimientos al Kardex. */
  const confirmarMovimiento = (
    datos: Pick<Movimiento, 'productoId' | 'tipo' | 'cantidad' | 'motivo'> & Partial<Movimiento>,
    usuario: string,
  ): Movimiento => {
    const producto = buscarProducto(datos.productoId);
    const stock = calcularStock(movimientosDe(producto.id));
    const error = validarStockDisponible(stock, datos.tipo, datos.cantidad);
    if (error) {
      throw new ErrorHttp(409, 'STOCK_INSUFICIENTE', `${producto.nombre}: ${error}. Revise el inventario físico.`);
    }
    const ahora = new Date().toISOString();
    const movimiento: Movimiento = {
      id: nuevoId('mov'),
      productoId: producto.id,
      tipo: datos.tipo,
      cantidad: datos.cantidad,
      motivo: datos.motivo,
      usuario,
      fecha: ahora,
      fechaCliente: datos.fechaCliente ?? ahora,
      clientId: datos.clientId ?? null,
      reversaDe: datos.reversaDe ?? null,
    };
    tabla('movimientos').push(movimiento);
    guardar();
    return movimiento;
  };

  /** Envuelve una ruta: autentica, verifica el permiso y traduce los errores. */
  const ruta =
    (permiso: Permiso, manejador: (req: any, res: any, usuario: Usuario) => void) =>
    (req: any, res: any) => {
      try {
        const token = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
        const nombre = token.slice(0, token.lastIndexOf('.'));
        const usuario = tabla('usuarios').find((u) => u.usuario === nombre);
        if (!usuario || firmar(usuario.usuario) !== token) {
          throw new ErrorHttp(401, 'NO_AUTENTICADO', 'Inicie sesión para continuar');
        }
        if (!puede(usuario.rol, permiso)) {
          throw new ErrorHttp(403, 'SIN_PERMISO', 'Su rol no permite realizar esta acción');
        }
        manejador(req, res, usuario);
      } catch (e) {
        if (e instanceof ErrorHttp) {
          res.status(e.status).json({ codigo: e.codigo, mensaje: e.message });
        } else {
          console.error(e);
          res.status(500).json({ codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' });
        }
      }
    };

  // ───────────── salud y autenticación ─────────────
  server.get('/health', (_req: any, res: any) => res.json({ estado: 'ok' }));

  server.post('/auth/login', (req: any, res: any) => {
    const { usuario, clave } = req.body ?? {};
    const u = tabla('usuarios').find((x) => x.usuario === usuario && x.clave === clave);
    if (!u) return res.status(401).json({ codigo: 'CREDENCIALES', mensaje: 'Usuario o contraseña incorrectos' });
    const sesion: Sesion = { token: firmar(u.usuario), usuario: u.usuario, nombre: u.nombre, rol: u.rol };
    return res.json(sesion);
  });

  // ───────────── productos ─────────────
  server.get(
    '/productos',
    ruta('consultarCatalogo', (req, res) => {
      const { q, categoria, soloCriticos, sku, codigoBarras, incluirInactivos } = req.query;
      // Las consultas de unicidad (sku / codigoBarras) revisan también los inactivos.
      const esVerificacion = sku !== undefined || codigoBarras !== undefined;
      let lista = listarConStock();
      if (!esVerificacion && incluirInactivos !== 'true') lista = lista.filter((p) => p.activo);
      if (sku !== undefined) lista = lista.filter((p) => p.sku === String(sku).toUpperCase());
      if (codigoBarras !== undefined) lista = lista.filter((p) => p.codigoBarras === String(codigoBarras));
      if (q) {
        const termino = normalizar(String(q).trim());
        lista = lista.filter((p) => normalizar(`${p.nombre} ${p.sku} ${p.codigoBarras}`).includes(termino));
      }
      if (categoria) lista = lista.filter((p) => p.categoria === categoria);
      if (soloCriticos === 'true') lista = lista.filter(esStockCritico);
      res.json(lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
    }),
  );

  server.get(
    '/productos/:id',
    ruta('consultarCatalogo', (req, res) => res.json(conStock(buscarProducto(req.params.id)))),
  );

  server.post(
    '/productos',
    ruta('gestionarProductos', (req, res, usuario) => {
      const datos = validar<Omit<ProductoGuardado, 'id' | 'activo'>>(productoSchema, req.body);
      const stockInicial = validar<number>(stockInicialSchema, req.body?.stockInicial ?? 0);
      exigirCodigosUnicos(datos.sku, datos.codigoBarras);
      const producto: ProductoGuardado = { id: nuevoId('prod'), ...datos, activo: true };
      tabla('productos').push(producto);
      guardar();
      if (stockInicial > 0) {
        confirmarMovimiento(
          { productoId: producto.id, tipo: 'ENTRADA', cantidad: stockInicial, motivo: 'Stock inicial' },
          usuario.usuario,
        );
      }
      res.status(201).json(conStock(producto));
    }),
  );

  server.put(
    '/productos/:id',
    ruta('gestionarProductos', (req, res) => {
      const actual = buscarProducto(req.params.id);
      if (req.body?.sku && req.body.sku !== actual.sku) {
        throw new ErrorHttp(400, 'SKU_INMUTABLE', 'El SKU no se puede modificar');
      }
      // stockActual se ignora a propósito: solo cambia mediante movimientos.
      const datos = validar<Omit<ProductoGuardado, 'id' | 'activo'>>(productoSchema, { ...req.body, sku: actual.sku });
      exigirCodigosUnicos(actual.sku, datos.codigoBarras, actual.id);
      Object.assign(actual, datos);
      guardar();
      res.json(conStock(actual));
    }),
  );

  server.delete(
    '/productos/:id',
    ruta('gestionarProductos', (req, res) => {
      const producto = buscarProducto(req.params.id);
      if (movimientosDe(producto.id).length > 0) {
        // Borrado lógico: conserva el historial para los reportes.
        producto.activo = false;
        guardar();
        res.json({ eliminacion: 'LOGICA', mensaje: 'El producto tiene historial: se marcó como inactivo' });
        return;
      }
      db.get('productos').remove({ id: producto.id }).write();
      res.json({ eliminacion: 'FISICA', mensaje: 'Producto eliminado' });
    }),
  );

  server.post(
    '/productos/:id/reactivar',
    ruta('gestionarProductos', (req, res) => {
      const producto = buscarProducto(req.params.id);
      producto.activo = true;
      guardar();
      res.json(conStock(producto));
    }),
  );

  server.get('/categorias', ruta('consultarCatalogo', (_req, res) => res.json(CATEGORIAS)));

  // ───────────── movimientos (Kardex) ─────────────
  server.get(
    '/movimientos',
    ruta('consultarCatalogo', (req, res) => {
      const { productoId } = req.query;
      const lista = productoId ? movimientosDe(String(productoId)) : tabla('movimientos');
      // Más recientes primero; a igual fecha, el último registrado va primero.
      res.json([...lista].reverse().sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 500));
    }),
  );

  server.post(
    '/movimientos',
    ruta('registrarMovimiento', (req, res, usuario) => {
      const datos = validar<any>(movimientoSchema, req.body);
      // Idempotencia: si el móvil reintenta un envío ya aplicado, no se duplica.
      if (datos.clientId) {
        const previo = tabla('movimientos').find((m) => m.clientId === datos.clientId);
        if (previo) return void res.status(200).json(previo);
      }
      if (!(TIPOS_OPERATIVOS as readonly string[]).includes(datos.tipo) && !puede(usuario.rol, 'aprobarAjustes')) {
        throw new ErrorHttp(403, 'SIN_PERMISO', 'Los ajustes manuales requieren un supervisor');
      }
      if (!buscarProducto(datos.productoId).activo) {
        throw new ErrorHttp(409, 'PRODUCTO_INACTIVO', 'El producto está descontinuado');
      }
      res.status(201).json(confirmarMovimiento(datos, usuario.usuario));
    }),
  );

  server.post(
    '/movimientos/:id/revertir',
    ruta('aprobarAjustes', (req, res, usuario) => {
      const original = tabla('movimientos').find((m) => m.id === req.params.id);
      if (!original) throw new ErrorHttp(404, 'NO_ENCONTRADO', 'El movimiento no existe');
      if (original.reversaDe) throw new ErrorHttp(409, 'ES_REVERSA', 'Un ajuste inverso no se puede revertir');
      if (tabla('movimientos').some((m) => m.reversaDe === original.id)) {
        throw new ErrorHttp(409, 'YA_REVERTIDO', 'Este movimiento ya fue revertido');
      }
      const motivo = String(req.body?.motivo ?? '').trim() || 'Corrección de error';
      res.status(201).json(
        confirmarMovimiento(
          {
            productoId: original.productoId,
            tipo: tipoInverso(original.tipo),
            cantidad: original.cantidad,
            motivo: `Ajuste inverso: ${motivo}`.slice(0, 160),
            reversaDe: original.id,
          },
          usuario.usuario,
        ),
      );
    }),
  );

  const inmutable = (_req: any, res: any) =>
    res.status(405).json({
      codigo: 'MOVIMIENTO_INMUTABLE',
      mensaje: 'Un movimiento confirmado no se edita ni se borra. Registre un ajuste inverso.',
    });
  server.put('/movimientos/:id', inmutable);
  server.patch('/movimientos/:id', inmutable);
  server.delete('/movimientos/:id', inmutable);

  // ───────────── conteos físicos y aprobación de ajustes ─────────────
  server.get(
    '/ajustes',
    ruta('realizarConteo', (_req, res) =>
      res.json([...tabla('ajustes')].sort((a, b) => b.fecha.localeCompare(a.fecha))),
    ),
  );

  server.post(
    '/ajustes',
    ruta('realizarConteo', (req, res, usuario) => {
      const datos = validar<any>(conteoSchema, req.body);
      const stock = calcularStock(movimientosDe(buscarProducto(datos.productoId).id));
      if (datos.conteoFisico === stock) {
        throw new ErrorHttp(409, 'SIN_DIFERENCIA', 'El conteo coincide con el sistema: no se requiere ajuste');
      }
      const solicitud: SolicitudAjuste = {
        id: nuevoId('aj'),
        productoId: datos.productoId,
        stockSistema: stock,
        conteoFisico: datos.conteoFisico,
        diferencia: datos.conteoFisico - stock,
        motivo: datos.motivo,
        estado: 'PENDIENTE',
        solicitadoPor: usuario.usuario,
        fecha: new Date().toISOString(),
        resueltoPor: null,
        fechaResolucion: null,
      };
      tabla('ajustes').push(solicitud);
      guardar();
      res.status(201).json(solicitud);
    }),
  );

  const resolverAjuste = (aprobar: boolean) =>
    ruta('aprobarAjustes', (req, res, usuario) => {
      const solicitud = tabla('ajustes').find((a) => a.id === req.params.id);
      if (!solicitud) throw new ErrorHttp(404, 'NO_ENCONTRADO', 'La solicitud no existe');
      if (solicitud.estado !== 'PENDIENTE') throw new ErrorHttp(409, 'YA_RESUELTO', 'La solicitud ya fue resuelta');
      if (aprobar) {
        // Se aplica la diferencia detectada al contar, respetando la regla de stock no negativo.
        confirmarMovimiento(
          {
            productoId: solicitud.productoId,
            tipo: solicitud.diferencia > 0 ? 'AJUSTE_POSITIVO' : 'AJUSTE_NEGATIVO',
            cantidad: Math.abs(solicitud.diferencia),
            motivo: `Conteo físico: ${solicitud.motivo}`.slice(0, 160),
          },
          usuario.usuario,
        );
      }
      solicitud.estado = aprobar ? 'APROBADO' : 'RECHAZADO';
      solicitud.resueltoPor = usuario.usuario;
      solicitud.fechaResolucion = new Date().toISOString();
      guardar();
      res.json(solicitud);
    });
  server.post('/ajustes/:id/aprobar', resolverAjuste(true));
  server.post('/ajustes/:id/rechazar', resolverAjuste(false));

  // ───────────── proveedores ─────────────
  server.get(
    '/proveedores',
    ruta('consultarCatalogo', (_req, res) =>
      res.json([...tabla('proveedores')].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))),
    ),
  );

  const exigirRucUnico = (ruc: string, idPropio?: string) => {
    if (tabla('proveedores').some((p) => p.ruc === ruc && p.id !== idPropio)) {
      throw new ErrorHttp(409, 'RUC_DUPLICADO', `Ya existe un proveedor con el RUC ${ruc}`);
    }
  };

  server.post(
    '/proveedores',
    ruta('gestionarProveedores', (req, res) => {
      const datos = validar<Omit<Proveedor, 'id'>>(proveedorSchema, req.body);
      exigirRucUnico(datos.ruc);
      const proveedor = { id: nuevoId('prov'), ...datos };
      tabla('proveedores').push(proveedor);
      guardar();
      res.status(201).json(proveedor);
    }),
  );

  server.put(
    '/proveedores/:id',
    ruta('gestionarProveedores', (req, res) => {
      const proveedor = tabla('proveedores').find((p) => p.id === req.params.id);
      if (!proveedor) throw new ErrorHttp(404, 'NO_ENCONTRADO', 'El proveedor no existe');
      const datos = validar<Omit<Proveedor, 'id'>>(proveedorSchema, req.body);
      exigirRucUnico(datos.ruc, proveedor.id);
      Object.assign(proveedor, datos);
      guardar();
      res.json(proveedor);
    }),
  );

  // ───────────── reportes financieros ─────────────
  server.get(
    '/reportes/resumen',
    ruta('verReportes', (_req, res) => {
      const todos = listarConStock();
      const activos = todos.filter((p) => p.activo);
      const porId = new Map(todos.map((p) => [p.id, p]));
      const redondear = (n: number) => Math.round(n * 100) / 100;
      const movimientos = tabla('movimientos');
      const revertidos = new Set(movimientos.map((m) => m.reversaDe).filter(Boolean));
      const vigentes = (tipo: string) => movimientos.filter((m) => m.tipo === tipo && !revertidos.has(m.id));

      const reporte: ReporteResumen = {
        totalProductos: activos.length,
        productosCriticos: activos.filter(esStockCritico).length,
        unidadesEnStock: activos.reduce((s, p) => s + p.stockActual, 0),
        valorCosto: redondear(activos.reduce((s, p) => s + p.stockActual * p.costoCompra, 0)),
        valorVenta: redondear(activos.reduce((s, p) => s + p.stockActual * p.precioVenta, 0)),
        margenPotencial: redondear(
          activos.reduce((s, p) => s + p.stockActual * (p.precioVenta - p.costoCompra), 0),
        ),
        ventasUnidades: vigentes('VENTA').reduce((s, m) => s + m.cantidad, 0),
        ventasImporte: redondear(
          vigentes('VENTA').reduce((s, m) => s + m.cantidad * (porId.get(m.productoId)?.precioVenta ?? 0), 0),
        ),
        mermasImporte: redondear(
          vigentes('MERMA').reduce((s, m) => s + m.cantidad * (porId.get(m.productoId)?.costoCompra ?? 0), 0),
        ),
        ajustesPendientes: tabla('ajustes').filter((a) => a.estado === 'PENDIENTE').length,
        porCategoria: CATEGORIAS.map((categoria) => {
          const grupo = activos.filter((p) => p.categoria === categoria);
          return {
            categoria,
            productos: grupo.length,
            valorCosto: redondear(grupo.reduce((s, p) => s + p.stockActual * p.costoCompra, 0)),
            valorVenta: redondear(grupo.reduce((s, p) => s + p.stockActual * p.precioVenta, 0)),
          };
        }).sort((a, b) => b.valorVenta - a.valorVenta),
        reposicion: activos
          .filter(esStockCritico)
          .sort((a, b) => a.stockActual / a.stockMinimo - b.stockActual / b.stockMinimo),
        porVencer: activos
          .filter((p) => p.fechaVencimiento && p.stockActual > 0 && diasParaVencer(p.fechaVencimiento) <= 90)
          .sort((a, b) => a.fechaVencimiento!.localeCompare(b.fechaVencimiento!)),
      };
      res.json(reporte);
    }),
  );

  server.use((_req: any, res: any) => res.status(404).json({ codigo: 'NO_ENCONTRADO', mensaje: 'Ruta no encontrada' }));

  return server;
}
