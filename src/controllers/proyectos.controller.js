import { enTransaccion, pool } from '../config/db.js';
import {
  agregarParticipantes,
  eliminarSinProyectos,
  guardarParticipantes,
  leerCatalogo,
  resolverParticipantes,
} from '../utils/catalogoParticipantes.js';
import { TIPOS, prepararProyecto } from '../utils/reglasProyecto.js';

const COLUMNAS =
  'p.ID_PROYECTO AS id, p.CLAVE AS clave, p.TIPO AS tipo, p.PROYECTO AS proyecto, p.OBJETIVO AS objetivo, p.ICONO AS icono';

const MENSAJE_CLAVE_REPETIDA = 'Ya existe otro proyecto con esta clave.';

function escaparLike(texto) {
  return texto.replace(/[\\%_]/g, '\\$&');
}

function leerId(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ mensaje: 'El identificador del proyecto no es válido.' });
    return null;
  }
  return id;
}

async function buscarPorId(id) {
  const [filas] = await pool.query(`SELECT ${COLUMNAS} FROM proyecto p WHERE p.ID_PROYECTO = ?`, [id]);
  if (filas.length === 0) return null;
  const [proyecto] = await agregarParticipantes(pool, filas);
  return proyecto;
}

async function claveOcupada(clave, idActual = 0) {
  const [filas] = await pool.query('SELECT ID_PROYECTO FROM proyecto WHERE CLAVE = ? AND ID_PROYECTO <> ?', [
    clave,
    idActual,
  ]);
  return filas.length > 0;
}

// Valida el cuerpo de la petición y homologa sus participantes con el catálogo.
async function validarCuerpo(cuerpo) {
  const { datos, errores, avisos } = prepararProyecto(cuerpo);

  const lista = cuerpo.participantes ?? [];
  let nombres = [];
  if (!Array.isArray(lista) || lista.some((nombre) => typeof nombre !== 'string')) {
    errores.participantes = 'Los participantes deben enviarse como una lista de nombres.';
  } else {
    const resultado = resolverParticipantes(lista, await leerCatalogo(pool));
    if (resultado.errores.length > 0) errores.participantes = resultado.errores.join(' ');
    resultado.avisos.forEach((mensaje) => avisos.push({ campo: 'participantes', mensaje }));
    nombres = resultado.nombres;
  }

  return { datos, nombres, errores, avisos };
}

const responderErrores = (res, errores) =>
  res.status(400).json({ mensaje: 'Revisa los campos marcados.', errores });

const esClaveRepetida = (error) => error.code === 'ER_DUP_ENTRY' && /CLAVE/i.test(error.message);

// GET /api/proyectos?tipo=interno|externo&q=texto
export async function listarProyectos(req, res) {
  const condiciones = [];
  const valores = [];

  const { tipo } = req.query;
  if (tipo !== undefined) {
    if (!TIPOS.includes(tipo)) {
      return res.status(400).json({ mensaje: 'El tipo debe ser "interno" o "externo".' });
    }
    condiciones.push('p.TIPO = ?');
    valores.push(tipo);
  }

  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q) {
    const patron = `%${escaparLike(q)}%`;
    condiciones.push(`(p.CLAVE LIKE ? OR p.PROYECTO LIKE ? OR p.OBJETIVO LIKE ? OR EXISTS (
      SELECT 1 FROM proyecto_participante pp
      JOIN participante pa ON pa.ID_PARTICIPANTE = pp.ID_PARTICIPANTE
      WHERE pp.ID_PROYECTO = p.ID_PROYECTO AND pa.NOMBRE LIKE ?))`);
    valores.push(patron, patron, patron, patron);
  }

  const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
  const [filas] = await pool.query(`SELECT ${COLUMNAS} FROM proyecto p ${where} ORDER BY p.ID_PROYECTO`, valores);
  return res.json(await agregarParticipantes(pool, filas));
}

// GET /api/proyectos/:id
export async function obtenerProyecto(req, res) {
  const id = leerId(req, res);
  if (id === null) return undefined;

  const proyecto = await buscarPorId(id);
  if (!proyecto) {
    return res.status(404).json({ mensaje: 'El proyecto no existe.' });
  }
  return res.json(proyecto);
}

// POST /api/proyectos
export async function crearProyecto(req, res) {
  const { datos, nombres, errores, avisos } = await validarCuerpo(req.body);
  if (!errores.clave && (await claveOcupada(datos.clave))) errores.clave = MENSAJE_CLAVE_REPETIDA;
  if (Object.keys(errores).length > 0) return responderErrores(res, errores);

  try {
    const id = await enTransaccion(async (conexion) => {
      const [resultado] = await conexion.query(
        'INSERT INTO proyecto (CLAVE, TIPO, PROYECTO, OBJETIVO, ICONO) VALUES (?, ?, ?, ?, ?)',
        [datos.clave, datos.tipo, datos.proyecto, datos.objetivo, datos.icono]
      );
      await guardarParticipantes(conexion, resultado.insertId, nombres);
      return resultado.insertId;
    });
    return res.status(201).json({ ...(await buscarPorId(id)), avisos });
  } catch (error) {
    if (esClaveRepetida(error)) return responderErrores(res, { clave: MENSAJE_CLAVE_REPETIDA });
    throw error;
  }
}

// PUT /api/proyectos/:id
export async function actualizarProyecto(req, res) {
  const id = leerId(req, res);
  if (id === null) return undefined;

  if (!(await buscarPorId(id))) {
    return res.status(404).json({ mensaje: 'El proyecto no existe.' });
  }

  const { datos, nombres, errores, avisos } = await validarCuerpo(req.body);
  if (!errores.clave && (await claveOcupada(datos.clave, id))) errores.clave = MENSAJE_CLAVE_REPETIDA;
  if (Object.keys(errores).length > 0) return responderErrores(res, errores);

  try {
    await enTransaccion(async (conexion) => {
      await conexion.query(
        'UPDATE proyecto SET CLAVE = ?, TIPO = ?, PROYECTO = ?, OBJETIVO = ?, ICONO = ? WHERE ID_PROYECTO = ?',
        [datos.clave, datos.tipo, datos.proyecto, datos.objetivo, datos.icono, id]
      );
      await guardarParticipantes(conexion, id, nombres);
      await eliminarSinProyectos(conexion);
    });
    return res.json({ ...(await buscarPorId(id)), avisos });
  } catch (error) {
    if (esClaveRepetida(error)) return responderErrores(res, { clave: MENSAJE_CLAVE_REPETIDA });
    throw error;
  }
}

// DELETE /api/proyectos/:id
export async function eliminarProyecto(req, res) {
  const id = leerId(req, res);
  if (id === null) return undefined;

  const eliminados = await enTransaccion(async (conexion) => {
    const [resultado] = await conexion.query('DELETE FROM proyecto WHERE ID_PROYECTO = ?', [id]);
    await eliminarSinProyectos(conexion);
    return resultado.affectedRows;
  });
  if (eliminados === 0) {
    return res.status(404).json({ mensaje: 'El proyecto no existe.' });
  }
  return res.status(204).end();
}
