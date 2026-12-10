import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ETIQUETA_TIPO, Producto, TIPOS_OPERATIVOS, TipoMovimiento } from '@farmastock/shared';
import { useEstado } from '../estado';
import { Boton, Campo, color, estilos } from '../ui';

export function Movimiento({ producto, onCerrar }: { producto: Producto; onCerrar: () => void }) {
  const { registrar, stockEstimado } = useEstado();
  const [tipo, setTipo] = useState<TipoMovimiento>('SALIDA');
  const [cantidad, setCantidad] = useState('1');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');

  const confirmar = () => {
    const resultado = registrar(
      { productoId: producto.id, tipo, cantidad: cantidad ? Number(cantidad) : NaN, motivo },
      producto,
    );
    if (resultado) setError(resultado);
    else onCerrar();
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 14 }} keyboardShouldPersistTaps="handled">
      <Text style={estilos.titulo}>Registrar movimiento</Text>
      <View style={estilos.tarjeta}>
        <Text style={estilos.nombre}>{producto.nombre}</Text>
        <Text style={estilos.suave}>
          {producto.sku} · Stock disponible: {stockEstimado(producto)}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 6, marginVertical: 10 }}>
        {TIPOS_OPERATIVOS.map((t) => (
          <Pressable
            key={t}
            accessibilityRole="button"
            accessibilityState={{ selected: t === tipo }}
            onPress={() => setTipo(t)}
            style={{
              flex: 1,
              paddingVertical: 10,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: color.primario,
              backgroundColor: t === tipo ? color.primario : color.tarjeta,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: t === tipo ? '#fff' : color.primario, fontWeight: '600' }}>
              {ETIQUETA_TIPO[t]}
            </Text>
          </Pressable>
        ))}
      </View>

      <Campo etiqueta="Cantidad" value={cantidad} onChangeText={setCantidad} keyboardType="number-pad" />
      <Campo etiqueta="Motivo" value={motivo} onChangeText={setMotivo} placeholder="Ej. Despacho a mostrador" />
      {!!error && <Text style={{ color: color.peligro, marginBottom: 10 }}>{error}</Text>}

      <View style={{ gap: 8 }}>
        <Boton titulo="Confirmar" onPress={confirmar} />
        <Boton titulo="Cancelar" secundario onPress={onCerrar} />
      </View>
    </ScrollView>
  );
}
