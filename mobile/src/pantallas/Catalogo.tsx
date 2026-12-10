import { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Pressable, Switch, Text, View } from 'react-native';
import { Producto, esStockCritico } from '@farmastock/shared';
import { useEstado } from '../estado';
import { Campo, Insignia, color, estilos } from '../ui';

const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Búsqueda local e instantánea sobre el catálogo en caché (funciona sin internet). */
export function Catalogo({ onElegir }: { onElegir: (p: Producto) => void }) {
  const { productos, stockEstimado, cargarCatalogo } = useEstado();
  const [texto, setTexto] = useState('');
  const [soloCriticos, setSoloCriticos] = useState(false);
  const [refrescando, setRefrescando] = useState(false);
  const termino = useDeferredValue(texto);

  const lista = useMemo(() => {
    const t = normalizar(termino.trim());
    return productos.filter((p) => {
      if (soloCriticos && !esStockCritico({ ...p, stockActual: stockEstimado(p) })) return false;
      return !t || normalizar(`${p.nombre} ${p.sku} ${p.codigoBarras}`).includes(t);
    });
  }, [productos, termino, soloCriticos, stockEstimado]);

  return (
    <View style={estilos.pantalla}>
      <Campo etiqueta="Buscar por nombre, SKU o código" value={texto} onChangeText={setTexto} autoCapitalize="none" />
      <View style={[estilos.fila, { marginBottom: 10 }]}>
        <Text style={estilos.suave}>{lista.length} productos · toque uno para registrar un movimiento</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={estilos.suave}>Críticos</Text>
          <Switch value={soloCriticos} onValueChange={setSoloCriticos} trackColor={{ true: color.primario }} />
        </View>
      </View>

      <FlatList
        data={lista}
        keyExtractor={(p) => p.id}
        refreshing={refrescando}
        onRefresh={async () => {
          setRefrescando(true);
          await cargarCatalogo();
          setRefrescando(false);
        }}
        ListEmptyComponent={<Text style={estilos.suave}>No hay productos para mostrar.</Text>}
        renderItem={({ item }) => {
          const stock = stockEstimado(item);
          const critico = stock <= item.stockMinimo;
          return (
            <Pressable accessibilityRole="button" style={estilos.tarjeta} onPress={() => onElegir(item)}>
              <View style={estilos.fila}>
                <View style={{ flex: 1 }}>
                  <Text style={estilos.nombre}>{item.nombre}</Text>
                  <Text style={estilos.suave}>
                    {item.sku} · {item.codigoBarras}
                  </Text>
                  <Text style={estilos.suave}>Precio: S/ {item.precioVenta.toFixed(2)}</Text>
                </View>
                <Insignia texto={`${stock} · ${critico ? 'Crítico' : 'Normal'}`} tono={critico ? 'peligro' : 'exito'} />
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
