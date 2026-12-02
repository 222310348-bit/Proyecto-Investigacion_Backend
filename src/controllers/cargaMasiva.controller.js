import { enTransaccion, pool } from '../config/db.js';
import { guardarParticipantes, leerCatalogo, resolverParticipantes } from '../utils/catalogoParticipantes.js';
import { generarPlantilla, iconoDesdeTexto, leerArchivo, tipoDesdeTexto } from '../utils/plantillaCarga.js';
import { prepararProyecto } from '../utils/reglasProyecto.js';

const NOMBRE_ARCHIVO = 'plantilla_carga_proyectos.xlsx';
const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// Nombre de la columna de la plantilla que corresponde a cada campo, para señalar errores y avisos.
const COLUMNA_DE_CAMPO = {
  clave: 'Clave',
  tipo: 'Tipo',
  proyecto: 'Título del proyecto',
  objetivo: 'Objetivo',
  icono: 'Icono',
  participantes: 'Participantes',
};

// Revisa cada fila del archivo contra las reglas del CRUD, el catálogo y las claves existentes.
async function analizarArchivo(buffer) {
  const lectura = await leerArchivo(buffer);
  if (lectura.error) return { error: lectura.error };

  const catalogo = await leerCatalogo(pool);
  const [registradas] = await pool.query('SELECT CLAVE FROM proyecto');
  const clavesRegistradas = new Set(registradas.map((fila) => fila.CLAVE.toLowerCase()));
  const filaDeClave = new Map();
  const personasNuevas = new Set();

  const filas = lectura.filas.map(({ numero, valores }) => {
    const { datos, errores, avisos } = prepararProyecto({
      ...valores,
      tipo: tipoDesdeTexto(valores.tipo),
      icono: iconoDesdeTexto(valores.icono),
    });

    const claveComparable = datos.clave.toLowerCase();
    if (!errores.clave && clavesRegistradas.has(claveComparable)) {
      errores.clave = 'Ya existe un proyecto con esta clave en el portal.';
    } else if (!errores.clave && filaDeClave.has(claveComparable)) {
      errores.clave = `Esta clave ya se usó en la fila ${filaDeClave.get(claveComparable)} del archivo.`;
    }
    if (datos.clave && !filaDeClave.has(claveComparable)) filaDeClave.set(claveComparable, numero);

    const participantes = resolverParticipantes(valores.participantes, catalogo);
    if (participantes.errores.length > 0) errores.participantes = participantes.errores.join(' ');
    participantes.avisos.forEach((mensaje) => avisos.push({ campo: 'participantes', mensaje }));
    participantes.nuevos.forEach((nombre) => personasNuevas.add(nombre));

    return {
      fila: numero,
      datos: { ...datos, participantes: participantes.nombres },
      errores: Object.entries(errores).map(([campo, mensaje]) => ({ columna: COLUMNA_DE_CAMPO[campo], mensaje })),
      avisos: avisos.map(({ campo, mensaje }) => ({ columna: COLUMNA_DE_CAMPO[campo], mensaje })),
    };
  });

  return {
    filas,
    resumen: {
      proyectos: filas.length,
      conErrores: filas.filter((fila) => fila.errores.length > 0).length,
      conAvisos: filas.filter((fila) => fila.avisos.length > 0).length,
      personasNuevas: personasNuevas.size,
    },
  };
}

// GET /api/carga-masiva/plantilla
export async function descargarPlantilla(req, res) {
  const [participantes] = await pool.query(
    `SELECT pa.NOMBRE AS nombre, COUNT(pp.ID_PROYECTO) AS proyectos
     FROM participante pa
     LEFT JOIN proyecto_participante pp ON pp.ID_PARTICIPANTE = pa.ID_PARTICIPANTE
     GROUP BY pa.ID_PARTICIPANTE, pa.NOMBRE
     ORDER BY pa.NOMBRE`
  );
  const archivo = await generarPlantilla(participantes);

  res.setHeader('Content-Type', TIPO_XLSX);
  res.setHeader('Content-Disposition', `attachment; filename="${NOMBRE_ARCHIVO}"`);
  return res.send(Buffer.from(archivo));
}

// POST /api/carga-masiva/validar  (campo "archivo")
export async function validarCarga(req, res) {
  const analisis = await analizarArchivo(req.file.buffer);
  if (analisis.error) return res.status(400).json({ mensaje: analisis.error });
  return res.json(analisis);
}

// POST /api/carga-masiva/importar  (campo "archivo")
// Vuelve a revisar el archivo y guarda todos los proyectos en una sola transacción: todo o nada.
export async function importarCarga(req, res) {
  const analisis = await analizarArchivo(req.file.buffer);
  if (analisis.error) return res.status(400).json({ mensaje: analisis.error });
  if (analisis.resumen.conErrores > 0) {
    return res.status(400).json({
      mensaje: 'El archivo tiene errores. No se guardó ningún proyecto.',
      ...analisis,
    });
  }

  try {
    await enTransaccion(async (conexion) => {
      for (const { datos } of analisis.filas) {
        const [resultado] = await conexion.query(
          'INSERT INTO proyecto (CLAVE, TIPO, PROYECTO, OBJETIVO, ICONO) VALUES (?, ?, ?, ?, ?)',
          [datos.clave, datos.tipo, datos.proyecto, datos.objetivo, datos.icono]
        );
        await guardarParticipantes(conexion, resultado.insertId, datos.participantes);
      }
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        mensaje: 'Otra persona registró una de estas claves mientras revisabas el archivo. No se guardó ningún proyecto; vuelve a subirlo.',
      });
    }
    throw error;
  }

  const total = analisis.filas.length;
  return res.status(201).json({
    insertados: total,
    personasNuevas: analisis.resumen.personasNuevas,
    mensaje: `Se registraron ${total} ${total === 1 ? 'proyecto' : 'proyectos'}.`,
  });
}
