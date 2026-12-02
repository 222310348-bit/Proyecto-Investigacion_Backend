// Reglas de homologación de los datos de un proyecto.
// Las usan la migración de los datos actuales (scripts/homologar.js), el CRUD y la carga masiva,
// para que un dato quede igual sin importar por dónde entró.

const COMILLA = /["“”«»]/g;
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'van', 'von', 'da', 'di']);
const NUMERO_ROMANO = /^[IVX]+$/;

// Títulos académicos al inicio del nombre: M.C., M.A., M. en C., Dr., Dra., Ing., Lic., Mtro., Mtra., Arq., C.P., Ph.D.
const TITULO_ACADEMICO =
  /^(?:(?:m\.\s?en\s?c\.|m\.\s?[a-z]\.|ph\.\s?d\.|c\.\s?p\.|dra?\.?|ing\.?|lic\.?|mtr[oa]\.?|arq\.?)\s+)+/i;

// "ITSLerdo: Juan Pérez" → institución "ITSLerdo" + nombre "Juan Pérez"
const PREFIJO_INSTITUCION = /^([^:]{1,40}):\s*/;

export const LIMITE_NOMBRE = 150;

export const normalizarTexto = (texto = '') =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const limpiarEspacios = (texto = '') => texto.replace(/\s+/g, ' ').trim();

const contarComillas = (texto) => (texto.match(COMILLA) || []).length;

// Quita las comillas que envuelven todo el texto o que quedaron sueltas en un extremo.
// Las comillas internas ("tecnología “IPS”") se conservan.
export function quitarComillasExternas(texto) {
  let resultado = texto;
  let anterior;
  do {
    anterior = resultado;
    const inicia = /^["“”«»]/.test(resultado);
    const termina = /["“”«»]$/.test(resultado);
    const impar = contarComillas(resultado) % 2 === 1;

    if (inicia && termina && resultado.length > 1) {
      resultado = resultado.slice(1, -1).trim();
    } else if (inicia && impar) {
      resultado = resultado.slice(1).trim();
    } else if (termina && impar) {
      resultado = resultado.slice(0, -1).trim();
    }
  } while (resultado !== anterior);
  return resultado;
}

// Título, objetivo y clave: espacios, tabuladores y saltos de línea sobrantes, y comillas externas.
export function limpiarTexto(valor) {
  if (typeof valor !== 'string') return '';
  return quitarComillasExternas(limpiarEspacios(valor));
}

export const limpiarClave = (valor) => (typeof valor === 'string' ? limpiarEspacios(valor) : '');

// Separa el texto de participantes del sitio original: "/" entre nombres,
// y también tres o más espacios seguidos, que en algunos registros hacen de separador.
export function separarParticipantes(texto) {
  if (typeof texto !== 'string') return [];
  return texto
    .split(/\/|\s{3,}/)
    .map((fragmento) => limpiarEspacios(fragmento))
    .filter(Boolean);
}

function ajustarMayusculas(palabra, esPrimera) {
  const minusculas = palabra.toLocaleLowerCase('es');
  if (!esPrimera && PARTICULAS.has(minusculas)) return minusculas;
  if (NUMERO_ROMANO.test(palabra)) return palabra;

  const todoMinusculas = palabra === minusculas;
  const todoMayusculas = palabra === palabra.toLocaleUpperCase('es') && palabra.length > 2;
  if (todoMinusculas || todoMayusculas) {
    return minusculas.charAt(0).toLocaleUpperCase('es') + minusculas.slice(1);
  }
  return palabra;
}

// Limpia un nombre tal como se escribió. Devuelve el nombre y la lista de ajustes aplicados,
// para avisar al administrador de cada cambio.
export function limpiarNombre(valor) {
  const ajustes = [];
  let nombre = limpiarEspacios(typeof valor === 'string' ? valor : '');

  const prefijo = nombre.match(PREFIJO_INSTITUCION);
  if (prefijo) {
    ajustes.push(`se quitó la institución «${prefijo[1].trim()}:»`);
    nombre = nombre.slice(prefijo[0].length);
  }

  const titulo = nombre.match(TITULO_ACADEMICO);
  if (titulo) {
    ajustes.push(`se quitó el título «${titulo[0].trim()}»`);
    nombre = nombre.slice(titulo[0].length);
  }

  const sinPuntuacion = nombre.replace(/[.,;:]+$/, '').trim();
  if (sinPuntuacion !== nombre) {
    ajustes.push('se quitó la puntuación final');
    nombre = sinPuntuacion;
  }

  const capitalizado = nombre
    .split(' ')
    .filter(Boolean)
    .map((palabra, i) => ajustarMayusculas(palabra, i === 0))
    .join(' ');
  if (capitalizado !== nombre) {
    ajustes.push('se corrigieron mayúsculas');
    nombre = capitalizado;
  }

  return { nombre, ajustes };
}

// Clave para reconocer a la misma persona escrita de distintas formas:
// sin acentos, sin mayúsculas, sin puntuación y con las palabras ordenadas
// ("Ríos Marmolejo César" = "César Ríos Marmolejo", "Luevanos" = "Luévanos").
export const claveNombre = (nombre = '') =>
  normalizarTexto(nombre)
    .replace(/[^a-z0-9 ]/g, '')
    .split(' ')
    .filter(Boolean)
    .sort()
    .join(' ');

const palabrasSignificativas = (nombre) =>
  normalizarTexto(nombre)
    .split(' ')
    .filter((palabra) => palabra && !PARTICULAS.has(palabra));

function distancia(a, b) {
  const fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let anterior = fila[0];
    fila[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temporal = fila[j];
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, anterior + (a[i - 1] === b[j - 1] ? 0 : 1));
      anterior = temporal;
    }
  }
  return fila[b.length];
}

// Posible misma persona: al nombre corto le falta una palabra del largo
// ("Armando Cordero Escamilla" / "Armando José Cordero Escamilla") o difieren por una o dos letras.
export function sonParecidos(nombreA, nombreB) {
  const claveA = claveNombre(nombreA);
  const claveB = claveNombre(nombreB);
  if (claveA === claveB) return false;

  const palabrasA = claveA.split(' ');
  const palabrasB = claveB.split(' ');
  const [corto, largo] = palabrasA.length <= palabrasB.length ? [palabrasA, palabrasB] : [palabrasB, palabrasA];
  if (corto.length >= 3 && corto.every((palabra) => largo.includes(palabra))) return true;

  return Math.min(claveA.length, claveB.length) >= 12 && distancia(claveA, claveB) <= 2;
}

const contarAcentos = (texto) => (texto.normalize('NFD').match(/[̀-ͯ]/g) || []).length;

// Elige el nombre oficial entre las formas de escribir a una persona:
// la más completa, luego la más usada, luego la que tiene acentos.
export function elegirNombreOficial(usosPorForma) {
  return [...usosPorForma.entries()].sort(
    ([a, usosA], [b, usosB]) =>
      b.split(' ').length - a.split(' ').length ||
      usosB - usosA ||
      contarAcentos(b) - contarAcentos(a) ||
      a.localeCompare(b, 'es')
  )[0][0];
}

// Motivos para que el administrador revise un nombre a mano.
export function motivosDeRevision(nombre) {
  const motivos = [];
  if (palabrasSignificativas(nombre).length < 3) motivos.push('parece faltarle un apellido');
  if (nombre.split(' ').some((palabra) => NUMERO_ROMANO.test(palabra))) motivos.push('incluye un número romano');
  if (/\d/.test(nombre)) motivos.push('incluye números');
  if (nombre.length > LIMITE_NOMBRE) motivos.push(`supera ${LIMITE_NOMBRE} caracteres`);
  return motivos;
}
