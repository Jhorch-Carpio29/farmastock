import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

export const color = {
  primario: '#00687a',
  fondo: '#f3f6f8',
  tarjeta: '#ffffff',
  texto: '#17252b',
  suave: '#5b6b73',
  borde: '#d8e0e5',
  exito: '#12663a',
  exitoFondo: '#dcf5e6',
  peligro: '#a5160c',
  peligroFondo: '#fde3e1',
  alerta: '#7a5200',
  alertaFondo: '#fff1d1',
};

export function Boton({
  titulo,
  onPress,
  secundario,
  deshabilitado,
}: {
  titulo: string;
  onPress: () => void;
  secundario?: boolean;
  deshabilitado?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={deshabilitado}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.boton,
        secundario && estilos.botonSecundario,
        (pressed || deshabilitado) && { opacity: 0.6 },
      ]}
    >
      <Text style={[estilos.botonTexto, secundario && { color: color.primario }]}>{titulo}</Text>
    </Pressable>
  );
}

export function Campo({ etiqueta, ...props }: TextInputProps & { etiqueta: string }) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={estilos.etiqueta}>{etiqueta}</Text>
      <TextInput
        accessibilityLabel={etiqueta}
        placeholderTextColor={color.suave}
        style={estilos.input}
        {...props}
      />
    </View>
  );
}

export function Insignia({ texto, tono }: { texto: string; tono: 'exito' | 'peligro' | 'alerta' }) {
  return (
    <Text style={[estilos.insignia, { color: color[tono], backgroundColor: color[`${tono}Fondo`] }]}>
      {texto}
    </Text>
  );
}

export const estilos = StyleSheet.create({
  pantalla: { flex: 1, padding: 14 },
  titulo: { fontSize: 20, fontWeight: '700', color: color.texto, marginBottom: 10 },
  tarjeta: {
    backgroundColor: color.tarjeta,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.borde,
    padding: 12,
    marginBottom: 8,
  },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  nombre: { fontSize: 15, fontWeight: '600', color: color.texto },
  suave: { fontSize: 12, color: color.suave, marginTop: 2 },
  etiqueta: { fontSize: 12, color: color.suave, marginBottom: 4 },
  input: {
    backgroundColor: color.tarjeta,
    borderWidth: 1,
    borderColor: color.borde,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: color.texto,
  },
  boton: {
    backgroundColor: color.primario,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  botonSecundario: { backgroundColor: color.tarjeta, borderWidth: 1, borderColor: color.primario },
  botonTexto: { color: '#fff', fontWeight: '600' },
  insignia: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
});
