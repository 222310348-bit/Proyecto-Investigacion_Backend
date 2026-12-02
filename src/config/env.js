import 'dotenv/config';
import { obtenerIPv4Local } from '../utils/redLocal.js';

const requeridas = ['DB_USER', 'DB_NAME', 'JWT_SECRET'];
const faltantes = requeridas.filter((nombre) => !process.env[nombre]);

if (faltantes.length > 0) {
  console.error(`Faltan variables en el archivo .env: ${faltantes.join(', ')}`);
  process.exit(1);
}

// IPv4 de la red actual: se detecta en cada arranque, no se escribe en .env
const ipLocal = obtenerIPv4Local();

// Orígenes permitidos: los de CORS_ORIGIN (separados por coma) más el frontend en la IP actual
const origenesCors = [
  ...(process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((origen) => origen.trim()),
  `http://${ipLocal}:5173`,
].filter((origen, i, lista) => origen && lista.indexOf(origen) === i);

export const env = {
  port: Number(process.env.PORT) || 3000,
  ipLocal,
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
  },
  jwtSecret: process.env.JWT_SECRET,
  jwtExpira: process.env.JWT_EXPIRA || '8h',
  corsOrigin: origenesCors,
  // Dominio obligatorio del correo de los administradores nuevos
  dominioCorreo: (process.env.DOMINIO_CORREO || 'itslerdo.edu.mx').toLowerCase(),
};
