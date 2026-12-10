import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useEstado } from '../estado';
import { Boton, Campo, color, estilos } from '../ui';

export function Login() {
  const { iniciarSesion, servidor } = useEstado();
  const [url, setUrl] = useState(servidor);
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const entrar = async (u = usuario, c = clave) => {
    if (!u || !c) return setError('Ingrese usuario y contraseña');
    setCargando(true);
    setError('');
    try {
      await iniciarSesion(url, u.trim(), c);
    } catch (e) {
      setError((e as Error).message);
      setCargando(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: 'center' }}>
      <Text style={{ fontSize: 30, fontWeight: '800', color: color.primario, textAlign: 'center' }}>
        FarmaStock
      </Text>
      <Text style={[estilos.suave, { textAlign: 'center', marginBottom: 24 }]}>App móvil de almacén</Text>

      {/* Cuentas públicas de demostración (ver api/seed.ts) */}
      <Text style={[estilos.nombre, { marginBottom: 8 }]}>Ingreso rápido: elija un rol</Text>
      <View style={{ gap: 8, marginBottom: 24 }}>
        <Boton titulo="📦 Entrar como Operador" deshabilitado={cargando} onPress={() => entrar('operador', 'operador123')} />
        <Boton titulo="🛡️ Entrar como Supervisor" deshabilitado={cargando} onPress={() => entrar('admin', 'admin123')} />
      </View>

      <Text style={[estilos.nombre, { marginBottom: 8 }]}>O ingrese con su cuenta</Text>
      <Campo etiqueta="Usuario" value={usuario} onChangeText={setUsuario} autoCapitalize="none" />
      <Campo etiqueta="Contraseña" value={clave} onChangeText={setClave} secureTextEntry />
      <Campo etiqueta="Servidor (API)" value={url} onChangeText={setUrl} autoCapitalize="none" />
      {!!error && <Text style={{ color: color.peligro, marginBottom: 10 }}>{error}</Text>}

      <Boton titulo={cargando ? 'Ingresando…' : 'Ingresar'} secundario onPress={() => entrar()} deshabilitado={cargando} />
    </ScrollView>
  );
}
