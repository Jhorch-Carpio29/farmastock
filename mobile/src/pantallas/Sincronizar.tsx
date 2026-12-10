import { FlatList, Switch, Text, View } from 'react-native';
import { ETIQUETA_TIPO, ordenarFIFO } from '@farmastock/shared';
import { useEstado } from '../estado';
import { Boton, Insignia, color, estilos } from '../ui';

const TONO = { PENDIENTE: 'alerta', ENVIADO: 'exito', RECHAZADO: 'peligro' } as const;

export function Sincronizar() {
  const { cola, enLinea, simularSinRed, setSimularSinRed, sincronizar, sincronizando, limpiarHistorial, sesion, cerrarSesion } =
    useEstado();
  const pendientes = cola.filter((o) => o.estado === 'PENDIENTE').length;

  return (
    <View style={estilos.pantalla}>
      <View style={[estilos.tarjeta, estilos.fila]}>
        <View style={{ flex: 1 }}>
          <Text style={estilos.nombre}>Simular sin conexión</Text>
          <Text style={estilos.suave}>Para probar la cola offline sin apagar el Wi-Fi</Text>
        </View>
        <Switch
          accessibilityLabel="Simular sin conexión"
          value={simularSinRed}
          onValueChange={setSimularSinRed}
          trackColor={{ true: color.primario }}
        />
      </View>

      <Boton
        titulo={sincronizando ? 'Sincronizando…' : `Sincronizar ahora (${pendientes} pendientes)`}
        deshabilitado={!enLinea || sincronizando || !pendientes}
        onPress={sincronizar}
      />

      <Text style={[estilos.suave, { marginVertical: 8 }]}>Orden de envío: del más antiguo al más nuevo (FIFO)</Text>

      <FlatList
        data={ordenarFIFO(cola)}
        keyExtractor={(o) => o.clientId}
        ListEmptyComponent={<Text style={estilos.suave}>No hay movimientos en la cola.</Text>}
        renderItem={({ item, index }) => (
          <View style={estilos.tarjeta}>
            <View style={estilos.fila}>
              <Text style={[estilos.nombre, { flex: 1 }]}>
                {index + 1}. {ETIQUETA_TIPO[item.datos.tipo]} × {item.datos.cantidad}
              </Text>
              <Insignia texto={item.estado} tono={TONO[item.estado]} />
            </View>
            <Text style={estilos.suave}>{item.descripcion}</Text>
            <Text style={estilos.suave}>{new Date(item.creadoEn).toLocaleString('es-PE')}</Text>
            {!!item.error && <Text style={{ color: color.peligro, marginTop: 4 }}>{item.error}</Text>}
          </View>
        )}
      />

      <View style={{ gap: 8 }}>
        {cola.length > pendientes && <Boton titulo="Limpiar historial" secundario onPress={limpiarHistorial} />}
        <Boton titulo={`Cerrar sesión (${sesion?.usuario})`} secundario onPress={cerrarSesion} />
      </View>
    </View>
  );
}
