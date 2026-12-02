// Catálogo de participantes (tabla `participante`) y su relación con los proyectos.
import { LIMITE_NOMBRE, claveNombre, limpiarNombre, motivosDeRevision, sonParecidos } from './homologacion.js';
import { MAXIMO_PARTICIPANTES } from './reglasProyecto.js';

export function crearCatalogo(nombres) {
  const porClave = new Map(nombres.map((nombre) => [claveNombre(nombre), nombre]));
  return {
    buscar: (nombre) => porClave.get(claveNombre(nombre)),
    parecido: (nombre) => [...porClave.values()].find((registrado) => sonParecidos(nombre, registrado)),
    agregar: (nombre) => porClave.set(claveNombre(nombre), nombre),
  };
}

export async function leerCatalogo(conexion) {
  const [filas] = await conexion.query('SELECT NOMBRE FROM participante');
  return crearCatalogo(filas.map((fila) => fila.NOMBRE));
}

// Homologa los nombres de un proyecto con el catálogo: limpia cada nombre y, si la persona
// ya existe escrita de otra forma, usa su nombre oficial. Las personas nuevas se agregan
// al catálogo en memoria, para que en una carga masiva se reconozcan en las filas siguientes.
export function resolverParticipantes(escritos, catalogo) {
  const nombres = [];
  const avisos = [];
  const errores = [];
  const nuevos = [];
  const vistos = new Set();

  for (const escrito of escritos) {
    const { nombre: limpio, ajustes } = limpiarNombre(escrito);
    if (!limpio) continue;
    if (limpio.length > LIMITE_NOMBRE) {
      errores.push(`«${limpio.slice(0, 40)}…» supera ${LIMITE_NOMBRE} caracteres.`);
      continue;
    }
    if (ajustes.length > 0) avisos.push(`«${escrito.trim()}»: ${ajustes.join(', ')}.`);

    let nombre = limpio;
    const registrado = catalogo.buscar(limpio);
    if (registrado) {
      if (registrado !== limpio) avisos.push(`«${limpio}» se cambió por «${registrado}», su nombre oficial.`);
      nombre = registrado;
    } else {
      const parecido = catalogo.parecido(limpio);
      const motivos = motivosDeRevision(limpio).filter((motivo) => !motivo.startsWith('supera'));
      const detalle = motivos.length > 0 ? ` (${motivos.join(', ')})` : '';
      avisos.push(
        parecido
          ? `«${limpio}» es nuevo en el catálogo${detalle}. Revisa si es la misma persona que «${parecido}».`
          : `«${limpio}» es nuevo en el catálogo${detalle}.`
      );
      catalogo.agregar(limpio);
      nuevos.push(limpio);
    }

    const clave = claveNombre(nombre);
    if (vistos.has(clave)) {
      avisos.push(`«${nombre}» aparecía más de una vez; se dejó solo una.`);
      continue;
    }
    vistos.add(clave);
    nombres.push(nombre);
  }

  if (nombres.length > MAXIMO_PARTICIPANTES) {
    errores.push(`Máximo ${MAXIMO_PARTICIPANTES} participantes por proyecto.`);
  }
  return { nombres, avisos, errores, nuevos };
}

// Reemplaza los participantes de un proyecto. Las personas que no existen se dan de alta;
// el índice único de NOMBRE reconoce a las ya registradas aunque cambien acentos o mayúsculas.
export async function guardarParticipantes(conexion, idProyecto, nombres) {
  await conexion.query('DELETE FROM proyecto_participante WHERE ID_PROYECTO = ?', [idProyecto]);
  for (const [indice, nombre] of nombres.entries()) {
    const [persona] = await conexion.query(
      'INSERT INTO participante (NOMBRE) VALUES (?) ON DUPLICATE KEY UPDATE ID_PARTICIPANTE = LAST_INSERT_ID(ID_PARTICIPANTE)',
      [nombre]
    );
    await conexion.query(
      'INSERT INTO proyecto_participante (ID_PROYECTO, ID_PARTICIPANTE, ORDEN) VALUES (?, ?, ?)',
      [idProyecto, persona.insertId, indice + 1]
    );
  }
}

// Quita del catálogo a las personas que ya no participan en ningún proyecto.
export async function eliminarSinProyectos(conexion) {
  await conexion.query(
    `DELETE pa FROM participante pa
     LEFT JOIN proyecto_participante pp ON pp.ID_PARTICIPANTE = pa.ID_PARTICIPANTE
     WHERE pp.ID_PARTICIPANTE IS NULL`
  );
}

// Agrega a cada proyecto la lista de nombres de sus participantes, en orden.
export async function agregarParticipantes(conexion, proyectos) {
  if (proyectos.length === 0) return proyectos;
  const [filas] = await conexion.query(
    `SELECT pp.ID_PROYECTO AS id, pa.NOMBRE AS nombre
     FROM proyecto_participante pp
     JOIN participante pa ON pa.ID_PARTICIPANTE = pp.ID_PARTICIPANTE
     WHERE pp.ID_PROYECTO IN (?)
     ORDER BY pp.ID_PROYECTO, pp.ORDEN`,
    [proyectos.map((proyecto) => proyecto.id)]
  );
  const porProyecto = new Map();
  for (const { id, nombre } of filas) {
    porProyecto.set(id, [...(porProyecto.get(id) || []), nombre]);
  }
  return proyectos.map((proyecto) => ({ ...proyecto, participantes: porProyecto.get(proyecto.id) || [] }));
}
