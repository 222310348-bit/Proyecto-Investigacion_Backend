// Validación y limpieza de los datos de un proyecto. Las usan el CRUD y la carga masiva.
import { limpiarClave, limpiarEspacios, limpiarTexto } from './homologacion.js';
import { ICONOS_PROYECTO } from './iconosProyecto.js';

// Longitudes máximas según las columnas de la tabla `proyecto`.
export const LIMITES = { clave: 100, proyecto: 1000, objetivo: 1000 };
export const TIPOS = ['interno', 'externo'];
export const MAXIMO_PARTICIPANTES = 30;

const NOMBRE_CAMPO = { clave: 'la clave', proyecto: 'el título', objetivo: 'el objetivo' };

function avisoDeLimpieza(campo, original, limpio) {
  if (typeof original !== 'string') return null;
  const sinEspacios = limpiarEspacios(original);
  const motivos = [];
  if (sinEspacios !== original.trim()) motivos.push('espacios, tabuladores o saltos de línea sobrantes');
  if ((limpio ?? '') !== sinEspacios) motivos.push('comillas al inicio o al final');
  return motivos.length > 0 ? `Se quitaron ${motivos.join(' y ')} en ${NOMBRE_CAMPO[campo]}.` : null;
}

// Recibe { clave, tipo, proyecto, objetivo, icono } tal como llegan.
// Devuelve los datos limpios, los errores por campo y los avisos de lo que se corrigió.
export function prepararProyecto(entrada) {
  const errores = {};
  const avisos = [];
  const datos = {
    clave: limpiarClave(entrada.clave),
    proyecto: limpiarTexto(entrada.proyecto),
    objetivo: limpiarTexto(entrada.objetivo) || null,
  };

  for (const campo of ['clave', 'proyecto', 'objetivo']) {
    const aviso = avisoDeLimpieza(campo, entrada[campo], datos[campo]);
    if (aviso) avisos.push({ campo, mensaje: aviso });
    if ((datos[campo] ?? '').length > LIMITES[campo]) {
      errores[campo] = `Máximo ${LIMITES[campo]} caracteres.`;
    }
  }
  if (!datos.clave) errores.clave = 'Este campo es obligatorio.';
  if (!datos.proyecto) errores.proyecto = 'Este campo es obligatorio.';

  const tipo = typeof entrada.tipo === 'string' ? entrada.tipo.trim().toLowerCase() : '';
  if (!TIPOS.includes(tipo)) errores.tipo = 'Elige Interno o Externo.';
  datos.tipo = tipo;

  // Sin icono elegido se guarda NULL y la página usa el del área de la clave.
  const icono = typeof entrada.icono === 'string' ? entrada.icono.trim() : '';
  if (icono && !ICONOS_PROYECTO.includes(icono)) {
    errores.icono = 'El icono no es válido; elige uno de la lista o déjalo vacío.';
  }
  datos.icono = icono || null;

  return { datos, errores, avisos };
}
