// Plantilla de Excel para la carga masiva de proyectos: genera el archivo y lee el que sube el administrador.
import ExcelJS from 'exceljs';
import { LIMITE_NOMBRE, limpiarEspacios, normalizarTexto } from './homologacion.js';
import { ETIQUETA_ICONO } from './iconosProyecto.js';
import { LIMITES } from './reglasProyecto.js';

export const HOJA_PROYECTOS = 'Proyectos';
export const MAXIMO_FILAS = 500;
export const COLUMNAS_PARTICIPANTE = 10;

const ROJO_ITSL = 'FF953133';
const ROJO_CLARO = 'FFF9E7E7';
const GRIS_TEXTO = 'FF4B5563';
const BLANCO = 'FFFFFFFF';
const ULTIMA_FILA = MAXIMO_FILAS + 1;
const PAGINA_HORIZONTAL = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

const COLUMNAS = [
  {
    campo: 'clave',
    titulo: 'Clave',
    ancho: 28,
    obligatoria: true,
    limite: LIMITES.clave,
    descripcion: `Clave única del proyecto, hasta ${LIMITES.clave} caracteres. No puede repetirse en el archivo ni existir ya en el portal.`,
    ejemplo: 'ITSLerdo #001-SIST-2026',
  },
  {
    campo: 'tipo',
    titulo: 'Tipo',
    ancho: 13,
    obligatoria: true,
    descripcion: 'Interno o Externo. Elígelo de la lista de la celda.',
    ejemplo: 'Interno',
  },
  {
    campo: 'proyecto',
    titulo: 'Título del proyecto',
    ancho: 60,
    obligatoria: true,
    limite: LIMITES.proyecto,
    descripcion: `Título completo, hasta ${LIMITES.proyecto} caracteres. Se guarda tal como se escribe; solo se quitan comillas al inicio y al final y espacios sobrantes.`,
    ejemplo: 'Sistema de monitoreo de consumo de agua en los edificios del ITSL',
  },
  {
    campo: 'objetivo',
    titulo: 'Objetivo',
    ancho: 60,
    obligatoria: false,
    limite: LIMITES.objetivo,
    descripcion: `Objetivo general, hasta ${LIMITES.objetivo} caracteres.`,
    ejemplo: 'Medir en tiempo real el consumo de agua para detectar fugas y reducir el gasto.',
  },
  {
    campo: 'icono',
    titulo: 'Icono',
    ancho: 26,
    obligatoria: false,
    descripcion: 'Icono del proyecto en el catálogo. Elígelo de la lista; si se deja vacío, se usa el del área de la clave.',
    ejemplo: 'Sistemas Computacionales',
  },
  ...Array.from({ length: COLUMNAS_PARTICIPANTE }, (_, i) => ({
    campo: 'participante',
    titulo: `Participante ${i + 1}`,
    ancho: 30,
    obligatoria: false,
    limite: LIMITE_NOMBRE,
    descripcion:
      i === 0
        ? `Nombre completo de una persona por columna, sin títulos (M.C., Dr., Ing.), hasta ${LIMITE_NOMBRE} caracteres. El responsable va en Participante 1.`
        : null,
    ejemplo: i === 0 ? 'Ana Laura Pérez Ramírez' : i === 1 ? 'Jorge Luis Medina Soto' : '',
  })),
];

const tituloEncabezado = (columna) => (columna.obligatoria ? `${columna.titulo} *` : columna.titulo);
const comparable = (texto) => normalizarTexto(limpiarEspacios(texto.replace(/\*/g, '')));

function estilizarEncabezado(fila, colorFondo = ROJO_ITSL) {
  fila.height = 30;
  fila.eachCell((celda) => {
    celda.font = { bold: true, color: { argb: BLANCO } };
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colorFondo } };
    celda.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  });
}

function crearHojaProyectos(libro) {
  const hoja = libro.addWorksheet(HOJA_PROYECTOS, {
    views: [{ state: 'frozen', ySplit: 1 }],
    properties: { tabColor: { argb: ROJO_ITSL } },
    pageSetup: { ...PAGINA_HORIZONTAL, printTitlesRow: '1:1' },
  });
  hoja.columns = COLUMNAS.map((columna) => ({
    header: tituloEncabezado(columna),
    width: columna.ancho,
    style: { alignment: { vertical: 'top', wrapText: true } },
  }));
  estilizarEncabezado(hoja.getRow(1));

  const listaIconos = Object.values(ETIQUETA_ICONO).join(',');
  COLUMNAS.forEach((columna, indice) => {
    const celdaTitulo = hoja.getRow(1).getCell(indice + 1);
    if (columna.descripcion) celdaTitulo.note = `${columna.obligatoria ? 'Obligatoria. ' : ''}${columna.descripcion}`;

    let validacion = null;
    if (columna.campo === 'tipo') {
      validacion = { type: 'list', formulae: ['"Interno,Externo"'], error: 'Elige Interno o Externo.' };
    } else if (columna.campo === 'icono') {
      validacion = { type: 'list', formulae: [`"${listaIconos}"`], error: 'Elige un icono de la lista o deja la celda vacía.' };
    } else if (columna.limite) {
      validacion = {
        type: 'textLength',
        operator: 'lessThanOrEqual',
        formulae: [columna.limite],
        error: `Máximo ${columna.limite} caracteres.`,
      };
    }
    if (!validacion) return;

    const letra = hoja.getColumn(indice + 1).letter;
    for (let fila = 2; fila <= ULTIMA_FILA; fila++) {
      hoja.getCell(`${letra}${fila}`).dataValidation = {
        ...validacion,
        allowBlank: true,
        showErrorMessage: true,
        errorStyle: 'stop',
        errorTitle: columna.titulo,
      };
    }
  });
}

function crearHojaInstrucciones(libro) {
  const hoja = libro.addWorksheet('Instrucciones', {
    views: [{ showGridLines: false }],
    pageSetup: PAGINA_HORIZONTAL,
  });
  hoja.columns = [{ width: 24 }, { width: 13 }, { width: 70 }, { width: 44 }];

  hoja.addRow(['Plantilla de carga masiva de proyectos']).font = { bold: true, size: 16, color: { argb: ROJO_ITSL } };
  hoja.addRow(['Portal de Investigación y Desarrollo Tecnológico · Instituto Tecnológico Superior de Lerdo']).font = {
    color: { argb: GRIS_TEXTO },
  };
  hoja.addRow([]);

  hoja.addRow(['Cómo llenarla']).font = { bold: true, size: 12 };
  [
    `1. Escribe un proyecto por fila en la hoja «${HOJA_PROYECTOS}», a partir de la fila 2. No cambies los encabezados ni el nombre de la hoja.`,
    '2. Las columnas marcadas con * son obligatorias.',
    '3. Escribe a cada participante en su propia columna. Para alguien que ya tiene proyectos, copia su nombre de la hoja «Participantes registrados».',
    '4. Guarda el archivo como Libro de Excel (.xlsx) y súbelo en el panel de administración, sección «Carga masiva».',
    '5. Antes de guardar, el portal muestra una revisión de cada fila. Si alguna tiene errores no se guarda ningún proyecto: corrige el archivo y vuelve a subirlo.',
    `Límites: hasta ${MAXIMO_FILAS} proyectos y 2 MB por archivo.`,
  ].forEach((texto) => {
    const fila = hoja.addRow([texto]);
    hoja.mergeCells(fila.number, 1, fila.number, 4);
    fila.getCell(1).alignment = { wrapText: true, vertical: 'top' };
    fila.height = 30;
  });
  hoja.addRow([]);

  hoja.addRow(['Columnas']).font = { bold: true, size: 12 };
  const encabezado = hoja.addRow(['Columna', 'Obligatoria', 'Qué escribir', 'Ejemplo']);
  estilizarEncabezado(encabezado);

  const filasDescripcion = COLUMNAS.filter((columna) => columna.descripcion).map((columna) => [
    columna.campo === 'participante' ? `Participante 1 a ${COLUMNAS_PARTICIPANTE}` : columna.titulo,
    columna.obligatoria ? 'Sí' : 'No',
    columna.descripcion,
    columna.ejemplo,
  ]);
  filasDescripcion.forEach((valores, indice) => {
    const fila = hoja.addRow(valores);
    fila.alignment = { wrapText: true, vertical: 'top' };
    if (indice % 2 === 1) {
      fila.eachCell((celda) => {
        celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ROJO_CLARO } };
      });
    }
  });
  hoja.addRow([]);

  hoja.addRow(['Iconos disponibles']).font = { bold: true, size: 12 };
  const filaIconos = hoja.addRow([Object.values(ETIQUETA_ICONO).join(' · ')]);
  hoja.mergeCells(filaIconos.number, 1, filaIconos.number, 4);
  filaIconos.getCell(1).alignment = { wrapText: true };
  filaIconos.height = 30;
}

function crearHojaParticipantes(libro, participantes) {
  const hoja = libro.addWorksheet('Participantes registrados', { views: [{ state: 'frozen', ySplit: 1 }] });
  hoja.columns = [
    { header: 'Nombre oficial', width: 44 },
    { header: 'Proyectos en el portal', width: 22 },
  ];
  estilizarEncabezado(hoja.getRow(1));
  participantes.forEach(({ nombre, proyectos }) => hoja.addRow([nombre, proyectos]));
}

// participantes: [{ nombre, proyectos }] del catálogo actual
export async function generarPlantilla(participantes) {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Portal de Investigación ITS de Lerdo';
  libro.created = new Date();

  crearHojaProyectos(libro);
  crearHojaInstrucciones(libro);
  crearHojaParticipantes(libro, participantes);

  return libro.xlsx.writeBuffer();
}

function textoCelda(celda) {
  const { value } = celda;
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) return value.richText.map((parte) => parte.text).join('');
    if ('result' in value) return value.result === null || value.result === undefined ? '' : String(value.result);
    if (typeof value.text === 'string') return value.text;
    if (value.text && Array.isArray(value.text.richText)) return value.text.richText.map((parte) => parte.text).join('');
    return '';
  }
  return String(value);
}

// Lee la hoja «Proyectos». Devuelve { error } si el archivo no sigue la plantilla,
// o { filas: [{ numero, valores: { clave, tipo, proyecto, objetivo, icono, participantes } }] }.
export async function leerArchivo(buffer) {
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(buffer);
  } catch {
    return { error: 'No se pudo leer el archivo. Verifica que sea un libro de Excel (.xlsx) sin contraseña.' };
  }

  const hoja = libro.getWorksheet(HOJA_PROYECTOS);
  if (!hoja) {
    return { error: `El archivo no tiene la hoja «${HOJA_PROYECTOS}». Descarga la plantilla del panel y llena esa hoja.` };
  }

  const encabezados = hoja.getRow(1);
  const coincide = COLUMNAS.every(
    (columna, indice) => comparable(textoCelda(encabezados.getCell(indice + 1))) === comparable(columna.titulo)
  );
  if (!coincide) {
    return {
      error: `Los encabezados de la hoja «${HOJA_PROYECTOS}» no coinciden con la plantilla. Descárgala de nuevo y no modifiques la fila 1.`,
    };
  }

  const filas = [];
  for (let numero = 2; numero <= hoja.rowCount; numero++) {
    const fila = hoja.getRow(numero);
    const textos = COLUMNAS.map((_, indice) => textoCelda(fila.getCell(indice + 1)));
    if (textos.every((texto) => texto.trim() === '')) continue;

    const valores = { participantes: [] };
    COLUMNAS.forEach((columna, indice) => {
      if (columna.campo === 'participante') valores.participantes.push(textos[indice]);
      else valores[columna.campo] = textos[indice];
    });
    filas.push({ numero, valores });
  }

  if (filas.length === 0) return { error: `La hoja «${HOJA_PROYECTOS}» no tiene proyectos.` };
  if (filas.length > MAXIMO_FILAS) {
    return { error: `El archivo tiene ${filas.length} proyectos; el máximo por carga es ${MAXIMO_FILAS}.` };
  }
  return { filas };
}

// Convierte lo escrito en las columnas Tipo e Icono al valor que se guarda en la base.
// Si no corresponde a ninguno, se devuelve tal cual para que la validación lo marque.
export function tipoDesdeTexto(texto) {
  const valor = normalizarTexto(limpiarEspacios(texto));
  return valor === 'interno' || valor === 'externo' ? valor : texto;
}

export function iconoDesdeTexto(texto) {
  const valor = normalizarTexto(limpiarEspacios(texto));
  if (!valor) return '';
  const encontrado = Object.entries(ETIQUETA_ICONO).find(
    ([clave, etiqueta]) => clave === valor || normalizarTexto(etiqueta) === valor
  );
  return encontrado ? encontrado[0] : texto;
}
