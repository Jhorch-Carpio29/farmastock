import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Producto } from '@farmastock/shared';
import { Proveedor, useEstado } from './src/estado';
import { Catalogo } from './src/pantallas/Catalogo';
import { Conteo, Linea } from './src/pantallas/Conteo';
import { Login } from './src/pantallas/Login';
import { Movimiento } from './src/pantallas/Movimiento';
import { Sincronizar } from './src/pantallas/Sincronizar';
import { Boton, color, estilos } from './src/ui';

const PESTANAS = ['Catálogo', 'Conteo', 'Sincronizar'] as const;
type Pestana = (typeof PESTANAS)[number];

export default function App() {
  return (
    <SafeAreaProvider>
      <Proveedor>
        <SafeAreaView style={{ flex: 1, backgroundColor: color.primario }}>
          <StatusBar style="light" />
          <View style={{ flex: 1, backgroundColor: color.fondo, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
            <Contenido />
          </View>
        </SafeAreaView>
      </Proveedor>
    </SafeAreaProvider>
  );
}

function Contenido() {
  const { listo, sesion, enLinea, cola, aviso, avisar, cerrarSesion } = useEstado();
  const [pestana, setPestana] = useState<Pestana>('Catálogo');
  const [elegido, setElegido] = useState<Producto | null>(null);
  // La lista de conteo vive aquí para no perderse al cambiar de pestaña.
  const [conteo, setConteo] = useState<Linea[]>([]);
  const [confirmarSalida, setConfirmarSalida] = useState(false);

  // Cada cuenta empieza con la pantalla limpia.
  useEffect(() => {
    setPestana('Catálogo');
    setElegido(null);
    setConteo([]);
    setConfirmarSalida(false);
  }, [sesion?.usuario]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => avisar(null), aviso.tipo === 'error' ? 8000 : 3000);
    return () => clearTimeout(t);
  }, [aviso, avisar]);

  if (!listo) return <ActivityIndicator style={{ flex: 1 }} color={color.primario} />;
  if (!sesion) return <Login />;

  const pendientes = cola.filter((o) => o.estado === 'PENDIENTE').length;
  const conflictos = cola.filter((o) => o.estado === 'RECHAZADO').length;

  return (
    <>
      <View style={{ backgroundColor: color.primario, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>FarmaStock Almacén</Text>
        <Text style={{ color: '#fff' }}>{enLinea ? '🟢 En línea' : '🔴 Sin conexión'}</Text>
      </View>

      <View style={[estilos.fila, { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: color.tarjeta, borderBottomWidth: 1, borderColor: color.borde }]}>
        <View style={{ flex: 1 }}>
          <Text style={estilos.nombre}>👤 Modo {sesion.rol === 'ADMIN' ? 'Supervisor' : 'Operador'}</Text>
          <Text style={estilos.suave}>{sesion.nombre}</Text>
        </View>
        <Boton
          titulo="Cambiar rol / Salir"
          secundario
          onPress={() => (pendientes > 0 ? setConfirmarSalida(true) : cerrarSesion())}
        />
      </View>

      {confirmarSalida && (
        <View accessibilityRole="alert" style={{ padding: 12, gap: 8, backgroundColor: color.alertaFondo }}>
          <Text style={{ color: color.alerta }}>
            Hay {pendientes} movimiento(s) sin sincronizar. Se enviarán con la próxima cuenta que ingrese.
          </Text>
          <Boton titulo="Salir de todos modos" onPress={cerrarSesion} />
          <Boton titulo="Cancelar" secundario onPress={() => setConfirmarSalida(false)} />
        </View>
      )}

      {aviso && (
        <Pressable
          accessibilityRole="alert"
          onPress={() => avisar(null)}
          style={{
            padding: 10,
            backgroundColor:
              aviso.tipo === 'ok' ? color.exitoFondo : aviso.tipo === 'error' ? color.peligroFondo : color.alertaFondo,
          }}
        >
          <Text style={{ color: aviso.tipo === 'ok' ? color.exito : aviso.tipo === 'error' ? color.peligro : color.alerta }}>
            {aviso.texto}
          </Text>
        </Pressable>
      )}

      <View style={{ flex: 1 }}>
        {elegido ? (
          <Movimiento producto={elegido} onCerrar={() => setElegido(null)} />
        ) : pestana === 'Catálogo' ? (
          <Catalogo onElegir={setElegido} />
        ) : pestana === 'Conteo' ? (
          <Conteo lista={conteo} setLista={setConteo} />
        ) : (
          <Sincronizar />
        )}
      </View>

      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: color.borde, backgroundColor: color.tarjeta }}>
        {PESTANAS.map((p) => (
          <Pressable
            key={p}
            accessibilityRole="tab"
            onPress={() => {
              setElegido(null);
              setPestana(p);
            }}
            style={{ flex: 1, paddingVertical: 14, alignItems: 'center' }}
          >
            <Text style={{ fontWeight: pestana === p ? '700' : '400', color: pestana === p ? color.primario : color.suave }}>
              {p}
              {p === 'Sincronizar' && pendientes + conflictos > 0 ? ` (${pendientes + conflictos})` : ''}
            </Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}
