import { CameraView, useCameraPermissions } from 'expo-camera';
import { Dispatch, SetStateAction, useRef, useState } from 'react';
import { FlatList, Pressable, Text, Vibration, View } from 'react-native';
import { LineaConteo, registrarEscaneo } from '@farmastock/shared';
import { pedir } from '../api';
import { useEstado } from '../estado';
import { Boton, Campo, Insignia, color, estilos } from '../ui';

export interface Linea extends LineaConteo {
  productoId: string;
  nombre: string;
}

/** Conteo físico con la cámara. Un código repetido suma +1 en la misma fila. */
export function Conteo({ lista, setLista }: { lista: Linea[]; setLista: Dispatch<SetStateAction<Linea[]>> }) {
  const { productos, sesion, servidor, enLinea, avisar } = useEstado();
  const [permiso, pedirPermiso] = useCameraPermissions();
  const [camara, setCamara] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const ultimo = useRef({ codigo: '', momento: 0 });

  const agregar = (leido: string) => {
    const producto = productos.find((p) => p.codigoBarras === leido || p.sku === leido.toUpperCase());
    if (!producto) {
      avisar({ tipo: 'error', texto: `Código ${leido} no registrado en el catálogo` });
      return;
    }
    setLista((actual) =>
      registrarEscaneo(actual, producto.codigoBarras, () => ({ productoId: producto.id, nombre: producto.nombre })),
    );
    avisar({ tipo: 'ok', texto: `+1 ${producto.nombre}` });
  };

  /** La cámara lee el mismo código muchas veces por segundo: se espera 1.5 s entre lecturas. */
  const alEscanear = ({ data }: { data: string }) => {
    const ahora = Date.now();
    if (data === ultimo.current.codigo && ahora - ultimo.current.momento < 1500) return;
    ultimo.current = { codigo: data, momento: ahora };
    Vibration.vibrate(60);
    agregar(data);
  };

  const abrirCamara = async () => {
    if (!permiso?.granted && !(await pedirPermiso()).granted) {
      avisar({ tipo: 'error', texto: 'Se necesita permiso de cámara para escanear' });
      return;
    }
    setCamara(true);
  };

  const cambiar = (codigoBarras: string, delta: number) =>
    setLista((actual) =>
      actual
        .map((l) => (l.codigoBarras === codigoBarras ? { ...l, cantidad: l.cantidad + delta } : l))
        .filter((l) => l.cantidad > 0),
    );

  /** Cada diferencia se envía como solicitud de ajuste para que la apruebe el supervisor. */
  const enviar = async () => {
    setEnviando(true);
    let diferencias = 0;
    let pendientes = [...lista];
    try {
      for (const linea of lista) {
        const producto = productos.find((p) => p.id === linea.productoId);
        if (producto && producto.stockActual !== linea.cantidad) {
          await pedir(servidor, '/ajustes', {
            token: sesion!.token,
            cuerpo: { productoId: linea.productoId, conteoFisico: linea.cantidad, motivo: 'Conteo físico desde el móvil' },
          });
          diferencias++;
        }
        pendientes = pendientes.filter((l) => l !== linea);
      }
      avisar({
        tipo: 'ok',
        texto: diferencias ? `${diferencias} diferencia(s) enviadas al supervisor` : 'El conteo coincide con el sistema',
      });
    } catch (e) {
      avisar({ tipo: 'error', texto: (e as Error).message });
    }
    // Solo quedan en la lista las líneas que no se pudieron enviar.
    setLista(pendientes);
    setEnviando(false);
  };

  return (
    <View style={estilos.pantalla}>
      {camara ? (
        <View style={{ height: 220, borderRadius: 12, overflow: 'hidden', marginBottom: 8 }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'code128', 'qr'] }}
            onBarcodeScanned={alEscanear}
          />
        </View>
      ) : null}
      <Boton titulo={camara ? 'Cerrar cámara' : '📷 Escanear con la cámara'} onPress={() => (camara ? setCamara(false) : abrirCamara())} />

      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', marginTop: 10 }}>
        <View style={{ flex: 1 }}>
          <Campo
            etiqueta="O escriba el código de barras / SKU"
            value={codigo}
            onChangeText={setCodigo}
            autoCapitalize="characters"
            onSubmitEditing={() => {
              if (codigo.trim()) agregar(codigo.trim());
              setCodigo('');
            }}
          />
        </View>
        <View style={{ marginBottom: 10 }}>
          <Boton
            titulo="Agregar"
            secundario
            onPress={() => {
              if (codigo.trim()) agregar(codigo.trim());
              setCodigo('');
            }}
          />
        </View>
      </View>

      <FlatList
        data={lista}
        keyExtractor={(l) => l.codigoBarras}
        ListEmptyComponent={<Text style={estilos.suave}>Escanee productos para iniciar el conteo.</Text>}
        renderItem={({ item }) => {
          const sistema = productos.find((p) => p.id === item.productoId)?.stockActual ?? 0;
          const dif = item.cantidad - sistema;
          return (
            <View style={estilos.tarjeta}>
              <Text style={estilos.nombre}>{item.nombre}</Text>
              <View style={[estilos.fila, { marginTop: 6 }]}>
                <Insignia
                  texto={dif === 0 ? 'Coincide' : `Sistema ${sistema} (${dif > 0 ? '+' : ''}${dif})`}
                  tono={dif === 0 ? 'exito' : 'alerta'}
                />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <Paso texto="−" etiqueta="Restar uno" onPress={() => cambiar(item.codigoBarras, -1)} />
                  <Text style={{ fontSize: 18, fontWeight: '700' }}>{item.cantidad}</Text>
                  <Paso texto="+" etiqueta="Sumar uno" onPress={() => cambiar(item.codigoBarras, 1)} />
                </View>
              </View>
            </View>
          );
        }}
      />

      {lista.length > 0 && (
        <Boton
          titulo={enLinea ? 'Enviar conteo al supervisor' : 'Sin conexión: envíe el conteo al reconectar'}
          deshabilitado={!enLinea || enviando}
          onPress={enviar}
        />
      )}
    </View>
  );
}

function Paso({ texto, etiqueta, onPress }: { texto: string; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      onPress={onPress}
      style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: color.primario, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontSize: 18, color: color.primario }}>{texto}</Text>
    </Pressable>
  );
}
