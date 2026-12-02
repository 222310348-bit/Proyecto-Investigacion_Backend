// Homologa los proyectos ya registrados y pasa sus participantes al catálogo.
// Uso:
//   npm run homologar               vista previa: solo escribe database/reporte_homologacion.md
//   npm run homologar -- --aplicar  aplica los cambios del reporte en la base de datos
// Requiere haber importado antes database/04_tipo_y_participantes.sql.
import { readFile, writeFile } from 'node:fs/promises';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';
import { generarReporte, homologarProyectos } from './homologacionDatos.js';
import { separarParticipantes } from '../utils/homologacion.js';

const BASE_PRODUCCION = 'bdinvestigacion';
const APLICAR = process.argv.includes('--aplicar');
const RUTA_EQUIVALENCIAS = new URL('../../database/homologacion_nombres.json', import.meta.url);
const RUTA_REPORTE = new URL('../../database/reporte_homologacion.md', import.meta.url);

async function estructuraLista() {
  const [columnas] = await pool.query(
    `SELECT COUNT(*) AS total FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'proyecto' AND COLUMN_NAME = 'TIPO'`
  );
  const [tablas] = await pool.query(
    `SELECT COUNT(*) AS total FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('participante', 'proyecto_participante')`
  );
  return columnas[0].total === 1 && tablas[0].total === 2;
}

async function conservaColumnaParticipantes() {
  const [columnas] = await pool.query(
    `SELECT COUNT(*) AS total FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'proyecto' AND COLUMN_NAME = 'PARTICIPANTES'`
  );
  return columnas[0].total === 1;
}

async function aplicarCambios(resultado) {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();
    await conexion.query('DELETE FROM proyecto_participante');
    await conexion.query('DELETE FROM participante');

    for (const { id, datos } of resultado.cambios) {
      await conexion.query(
        'UPDATE proyecto SET CLAVE = ?, PROYECTO = ?, OBJETIVO = ?, PARTICIPANTES = ? WHERE ID_PROYECTO = ?',
        [datos.clave, datos.proyecto, datos.objetivo, datos.participantes, id]
      );
    }

    const idPorNombre = new Map();
    for (const persona of resultado.personas) {
      const [insercion] = await conexion.query('INSERT INTO participante (NOMBRE) VALUES (?)', [persona.nombre]);
      idPorNombre.set(persona.nombre, insercion.insertId);
    }

    for (const { id, nombres } of resultado.cambios) {
      for (const [indice, nombre] of nombres.entries()) {
        await conexion.query(
          'INSERT INTO proyecto_participante (ID_PROYECTO, ID_PARTICIPANTE, ORDEN) VALUES (?, ?, ?)',
          [id, idPorNombre.get(nombre), indice + 1]
        );
      }
    }

    await conexion.commit();
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

async function principal() {
  console.log(`Base de datos: ${env.db.database}`);

  if (APLICAR && env.db.database === BASE_PRODUCCION) {
    console.error(`Para aplicar cambios, apunta DB_NAME del .env a la base de pruebas, no a "${BASE_PRODUCCION}".`);
    process.exitCode = 1;
    return;
  }
  if (!(await estructuraLista())) {
    console.error('Falta importar database/04_tipo_y_participantes.sql en esta base de datos.');
    process.exitCode = 1;
    return;
  }

  if (!(await conservaColumnaParticipantes())) {
    console.error('Esta base ya no tiene la columna PARTICIPANTES: la homologación ya se aplicó y no hace falta repetirla.');
    process.exitCode = 1;
    return;
  }

  const { equivalencias } = JSON.parse(await readFile(RUTA_EQUIVALENCIAS, 'utf8'));
  const [proyectos] = await pool.query(
    'SELECT ID_PROYECTO AS id, CLAVE AS clave, PROYECTO AS proyecto, OBJETIVO AS objetivo, PARTICIPANTES AS participantes FROM proyecto ORDER BY ID_PROYECTO'
  );

  const resultado = homologarProyectos(proyectos, equivalencias);
  const totalFormas = new Set(
    proyectos.flatMap((proyecto) => separarParticipantes(proyecto.participantes))
  ).size;
  const puedeAplicar = APLICAR && resultado.errores.length === 0;

  if (puedeAplicar) await aplicarCambios(resultado);

  const reporte = generarReporte(resultado, { baseDatos: env.db.database, aplicado: puedeAplicar, totalFormas });
  await writeFile(RUTA_REPORTE, reporte, 'utf8');

  console.log(`Proyectos revisados: ${proyectos.length}. Personas en el catálogo: ${resultado.personas.length}.`);
  if (resultado.errores.length > 0) {
    console.error(`Hay ${resultado.errores.length} errores; no se aplicó nada. Revisa el reporte.`);
    process.exitCode = 1;
  } else if (puedeAplicar) {
    console.log('Cambios aplicados.');
  } else {
    console.log('Vista previa lista. Para aplicar:  npm run homologar -- --aplicar');
  }
  console.log('Reporte: database/reporte_homologacion.md');
}

try {
  await principal();
} catch (error) {
  console.error(`No se pudo completar la homologación: ${error.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
