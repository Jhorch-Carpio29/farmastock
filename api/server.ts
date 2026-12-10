import { existsSync } from 'node:fs';
import { crearServidor } from './app';

const puerto = Number(process.env['PORT'] ?? 3000);
const archivo = process.env['DB_FILE'] ?? 'db.json';

if (!existsSync(archivo)) {
  console.error(`No se encontró ${archivo}. Genere los datos con: npm run seed`);
  process.exit(1);
}

crearServidor(archivo, { retardoMs: Number(process.env['API_DELAY_MS'] ?? 250) }).listen(puerto, () =>
  console.log(`API FarmaStock escuchando en http://localhost:${puerto} (datos: ${archivo})`),
);
