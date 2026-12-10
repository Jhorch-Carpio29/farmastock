/**
 * Estado global del móvil: sesión, catálogo en caché y cola de sincronización offline.
 * Todo se guarda en AsyncStorage para sobrevivir al cierre de la app.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  MovimientoInput,
  OperacionEnCola,
  Producto,
  Sesion,
  movimientoSchema,
  signoMovimiento,
  sincronizarCola,
  validarStockDisponible,
} from '@farmastock/shared';
import { ErrorApi, enviarOperacion, pedir, urlPorDefecto } from './api';

export interface Aviso {
  tipo: 'ok' | 'error' | 'info';
  texto: string;
}

interface Estado {
  listo: boolean;
  sesion: Sesion | null;
  servidor: string;
  productos: Producto[];
  cola: OperacionEnCola[];
  enLinea: boolean;
  simularSinRed: boolean;
  sincronizando: boolean;
  aviso: Aviso | null;
  setSimularSinRed(valor: boolean): void;
  avisar(aviso: Aviso | null): void;
  iniciarSesion(servidor: string, usuario: string, clave: string): Promise<void>;
  cerrarSesion(): void;
  cargarCatalogo(): Promise<void>;
  registrar(datos: MovimientoInput, producto: Producto): string | null;
  sincronizar(): Promise<void>;
  limpiarHistorial(): void;
  /** Stock del servidor más/menos lo que todavía está en la cola. */
  stockEstimado(producto: Producto): number;
}

const Contexto = createContext<Estado | null>(null);
const CLAVE = 'farmastock.movil';

export function useEstado(): Estado {
  const estado = useContext(Contexto);
  if (!estado) throw new Error('useEstado debe usarse dentro de <Proveedor>');
  return estado;
}

export function Proveedor({ children }: { children: ReactNode }) {
  const [listo, setListo] = useState(false);
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [servidor, setServidor] = useState(urlPorDefecto);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cola, setCola] = useState<OperacionEnCola[]>([]);
  const [hayRed, setHayRed] = useState(true);
  const [simularSinRed, setSimularSinRed] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [aviso, avisar] = useState<Aviso | null>(null);
  const enLinea = hayRed && !simularSinRed;

  // La referencia evita trabajar con una cola desactualizada durante la sincronización.
  const colaRef = useRef<OperacionEnCola[]>([]);
  const ocupado = useRef(false);
  const guardarCola = useCallback((nueva: OperacionEnCola[]) => {
    colaRef.current = nueva;
    setCola(nueva);
  }, []);

  // Restaurar datos guardados
  useEffect(() => {
    AsyncStorage.getItem(CLAVE)
      .then((texto) => {
        if (!texto) return;
        const g = JSON.parse(texto);
        setSesion(g.sesion ?? null);
        setServidor(g.servidor ?? urlPorDefecto());
        setProductos(g.productos ?? []);
        guardarCola(g.cola ?? []);
      })
      .finally(() => setListo(true));
  }, [guardarCola]);

  useEffect(() => {
    if (listo) void AsyncStorage.setItem(CLAVE, JSON.stringify({ sesion, servidor, productos, cola }));
  }, [listo, sesion, servidor, productos, cola]);

  useEffect(() => NetInfo.addEventListener((s) => setHayRed(s.isConnected !== false)), []);

  const cargarCatalogo = useCallback(async () => {
    if (!sesion || !enLinea) return;
    try {
      setProductos(await pedir<Producto[]>(servidor, '/productos', { token: sesion.token }));
    } catch (e) {
      const error = e as ErrorApi;
      if (error.status === 401) setSesion(null);
      avisar({ tipo: 'info', texto: `${error.message}. Se muestra el catálogo guardado.` });
    }
  }, [sesion, servidor, enLinea]);

  const sincronizar = useCallback(async () => {
    if (!sesion || !enLinea || ocupado.current) return;
    if (!colaRef.current.some((o) => o.estado === 'PENDIENTE')) return;
    ocupado.current = true;
    setSincronizando(true);
    try {
      let seguir = true;
      while (seguir) {
        const resumen = await sincronizarCola(colaRef.current, (op) => enviarOperacion(servidor, sesion.token, op));
        // Se combinan los resultados sin perder operaciones agregadas mientras se enviaba.
        const procesadas = new Map(resumen.cola.map((o) => [o.clientId, o]));
        guardarCola(colaRef.current.map((o) => procesadas.get(o.clientId) ?? o));

        if (resumen.rechazados.length) {
          avisar({
            tipo: 'error',
            texto: `⚠ Conflicto de inventario: ${resumen.rechazados[0].error} (ver pestaña Sincronizar)`,
          });
        } else if (resumen.enviados) {
          avisar({ tipo: 'ok', texto: `${resumen.enviados} movimiento(s) sincronizado(s)` });
        }
        seguir = !resumen.interrumpida && colaRef.current.some((o) => o.estado === 'PENDIENTE');
      }
    } finally {
      ocupado.current = false;
      setSincronizando(false);
    }
    await cargarCatalogo();
  }, [sesion, servidor, enLinea, guardarCola, cargarCatalogo]);

  // Al iniciar sesión o recuperar la conexión: enviar la cola y refrescar.
  useEffect(() => {
    if (!listo || !sesion || !enLinea) return;
    void sincronizar().then(cargarCatalogo);
  }, [listo, sesion, enLinea, sincronizar, cargarCatalogo]);

  const stockEstimado = useCallback(
    (producto: Producto) =>
      cola
        .filter((o) => o.estado === 'PENDIENTE' && o.datos.productoId === producto.id)
        .reduce((stock, o) => stock + signoMovimiento(o.datos.tipo) * o.datos.cantidad, producto.stockActual),
    [cola],
  );

  /** Valida con las reglas compartidas, encola y sincroniza. Devuelve el error o null. */
  const registrar = (datos: MovimientoInput, producto: Producto): string | null => {
    const validacion = movimientoSchema.safeParse(datos);
    if (!validacion.success) return validacion.error.issues[0].message;
    const errorStock = validarStockDisponible(stockEstimado(producto), datos.tipo, datos.cantidad);
    if (errorStock) return errorStock;

    guardarCola([
      ...colaRef.current,
      {
        clientId: `movil-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        creadoEn: new Date().toISOString(),
        datos: validacion.data,
        descripcion: producto.nombre,
        estado: 'PENDIENTE',
      },
    ]);
    if (enLinea) setTimeout(() => void sincronizar(), 0);
    else avisar({ tipo: 'info', texto: 'Sin conexión: el movimiento quedó en cola' });
    return null;
  };

  const valor: Estado = {
    listo,
    sesion,
    servidor,
    productos,
    cola,
    enLinea,
    simularSinRed,
    sincronizando,
    aviso,
    setSimularSinRed,
    avisar,
    async iniciarSesion(url, usuario, clave) {
      const limpia = url.trim().replace(/\/$/, '');
      const nueva = await pedir<Sesion>(limpia, '/auth/login', { cuerpo: { usuario, clave } });
      setServidor(limpia);
      setSesion(nueva);
    },
    cerrarSesion: () => setSesion(null),
    cargarCatalogo,
    registrar,
    sincronizar,
    limpiarHistorial: () => guardarCola(colaRef.current.filter((o) => o.estado === 'PENDIENTE')),
    stockEstimado,
  };

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
