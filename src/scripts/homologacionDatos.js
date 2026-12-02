// Cálculo y reporte de la homologación de los proyectos ya registrados.
// No toca la base de datos: recibe las filas de `proyecto` y devuelve qué cambiaría.
import {
  claveNombre,
  elegirNombreOficial,
  limpiarClave,
  limpiarEspacios,
  limpiarNombre,
  limpiarTexto,
  motivosDeRevision,
  separarParticipantes,
  sonParecidos,
} from '../utils/homologacion.js';

const LIMITES = { clave: 100, proyecto: 1000, objetivo: 1000, participantes: 500 };

function motivosDeTexto(original, limpio) {
  const motivos = [];
  const sinEspacios = limpiarEspacios(original ?? '');
  if (sinEspacios !== (original ?? '')) motivos.push('espacios, tabuladores o saltos de línea');
  if (limpio !== sinEspacios) motivos.push('comillas externas');
  return motivos;
}

export function homologarProyectos(proyectos, equivalencias = {}) {
  const forzados = new Map(
    Object.entries(equivalencias).map(([escrito, oficial]) => [claveNombre(escrito), limpiarNombre(oficial).nombre])
  );
  const grupos = new Map();
  const ajustesNombres = [];
  const clavesPorProyecto = new Map();

  for (const proyecto of proyectos) {
    const claves = [];
    for (const fragmento of separarParticipantes(proyecto.participantes)) {
      const { nombre, ajustes } = limpiarNombre(fragmento);
      if (!nombre) continue;

      const forzado = forzados.get(claveNombre(nombre));
      if (forzado && claveNombre(forzado) !== claveNombre(nombre)) {
        ajustes.push(`se unió con «${forzado}»`);
      }
      const clave = claveNombre(forzado ?? nombre);
      if (!grupos.has(clave)) grupos.set(clave, { usos: new Map(), forzado: null, proyectos: new Set() });
      const grupo = grupos.get(clave);
      grupo.usos.set(nombre, (grupo.usos.get(nombre) || 0) + 1);
      grupo.proyectos.add(proyecto.id);
      if (forzado) grupo.forzado = forzado;

      if (!claves.includes(clave)) claves.push(clave);
      if (ajustes.length > 0) ajustesNombres.push({ id: proyecto.id, escrito: fragmento, nombre, ajustes });
    }
    clavesPorProyecto.set(proyecto.id, claves);
  }

  const personas = [...grupos.entries()]
    .map(([clave, grupo]) => {
      const nombre = grupo.forzado ?? elegirNombreOficial(grupo.usos);
      return {
        clave,
        nombre,
        variantes: [...grupo.usos.keys()].filter((forma) => forma !== nombre),
        proyectos: [...grupo.proyectos],
        revisar: motivosDeRevision(nombre),
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const nombrePorClave = new Map(personas.map((persona) => [persona.clave, persona.nombre]));

  const parecidos = [];
  personas.forEach((a, i) => {
    personas.slice(i + 1).forEach((b) => {
      if (sonParecidos(a.nombre, b.nombre)) parecidos.push([a.nombre, b.nombre]);
    });
  });

  const errores = [];
  const usosDeClave = new Map();
  const cambios = proyectos.map((proyecto) => {
    const participantes = clavesPorProyecto.get(proyecto.id).map((clave) => nombrePorClave.get(clave));
    const datos = {
      clave: limpiarClave(proyecto.clave),
      proyecto: limpiarTexto(proyecto.proyecto),
      objetivo: limpiarTexto(proyecto.objetivo) || null,
      participantes: participantes.join(' / ') || null,
    };

    if (!datos.clave) errores.push(`Proyecto ${proyecto.id}: la clave queda vacía.`);
    if (!datos.proyecto) errores.push(`Proyecto ${proyecto.id}: el título queda vacío.`);
    for (const [campo, limite] of Object.entries(LIMITES)) {
      if ((datos[campo] ?? '').length > limite) {
        errores.push(`Proyecto ${proyecto.id}: ${campo} supera ${limite} caracteres.`);
      }
    }
    const claveComparable = datos.clave.toLowerCase();
    usosDeClave.set(claveComparable, [...(usosDeClave.get(claveComparable) || []), proyecto.id]);

    return {
      id: proyecto.id,
      original: proyecto,
      datos,
      nombres: participantes,
      motivos: {
        clave: datos.clave !== proyecto.clave ? ['espacios o tabuladores sobrantes'] : [],
        proyecto: motivosDeTexto(proyecto.proyecto, datos.proyecto),
        objetivo: motivosDeTexto(proyecto.objetivo, datos.objetivo ?? ''),
        participantes: datos.participantes !== (proyecto.participantes || null) ? ['nombres homologados'] : [],
      },
      comillasInternas: /["“”«»]/.test(`${datos.proyecto} ${datos.objetivo ?? ''}`),
    };
  });

  for (const [clave, ids] of usosDeClave) {
    if (ids.length > 1) errores.push(`La clave «${clave}» quedaría repetida en los proyectos ${ids.join(', ')}.`);
  }

  return { cambios, personas, parecidos, ajustesNombres, errores };
}

const recortar = (texto, largo = 160) => (texto.length > largo ? `${texto.slice(0, largo)}…` : texto);
const celda = (texto) => String(texto).replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function generarReporte(resultado, { baseDatos, aplicado, totalFormas }) {
  const { cambios, personas, parecidos, ajustesNombres, errores } = resultado;
  const conCambios = cambios.filter((cambio) => Object.values(cambio.motivos).some((m) => m.length > 0));
  const contar = (campo) => cambios.filter((cambio) => cambio.motivos[campo].length > 0).length;
  const porRevisar = personas.filter((persona) => persona.revisar.length > 0);
  const lineas = [];

  lineas.push('# Reporte de homologación', '');
  lineas.push(`- Base de datos: \`${baseDatos}\``);
  lineas.push(`- Fecha: ${new Date().toLocaleString('es-MX')}`);
  lineas.push(`- Modo: ${aplicado ? '**cambios aplicados**' : 'vista previa (no se modificó nada)'}`, '');

  lineas.push('## Resumen', '');
  lineas.push(`- Proyectos revisados: ${cambios.length}; con algún cambio: ${conCambios.length}`);
  lineas.push(`- Claves corregidas: ${contar('clave')} · Títulos: ${contar('proyecto')} · Objetivos: ${contar('objetivo')} · Participantes: ${contar('participantes')}`);
  lineas.push(`- Personas: ${totalFormas} formas de escribir distintas quedan en ${personas.length} personas`, '');

  if (errores.length > 0) {
    lineas.push('## Errores que impiden aplicar los cambios', '');
    errores.forEach((error) => lineas.push(`- ${error}`));
    lineas.push('');
  }

  lineas.push('## Para que decidas', '');
  lineas.push('Si algo de esta sección se debe corregir, agrégalo en `database/homologacion_nombres.json` y vuelve a ejecutar la vista previa.', '');
  lineas.push('### Posibles duplicados que no se unieron', '');
  if (parecidos.length === 0) lineas.push('Ninguno.');
  parecidos.forEach(([a, b]) => lineas.push(`- «${a}» y «${b}»`));
  lineas.push('', '### Nombres por revisar', '');
  if (porRevisar.length === 0) lineas.push('Ninguno.');
  porRevisar.forEach((persona) => lineas.push(`- «${persona.nombre}»: ${persona.revisar.join(', ')}`));
  lineas.push('', '### Títulos u objetivos con comillas internas', '');
  lineas.push('Las comillas internas se conservan. Revisa si alguno tiene datos fuera de lugar y corrígelo desde el panel.', '');
  const conComillas = cambios.filter((cambio) => cambio.comillasInternas);
  if (conComillas.length === 0) lineas.push('Ninguno.');
  conComillas.forEach((cambio) => {
    lineas.push(`- Proyecto ${cambio.id} (${cambio.datos.clave}): objetivo «${recortar(cambio.datos.objetivo ?? '', 120)}»`);
  });

  lineas.push('', '## Catálogo de personas', '');
  lineas.push('| Nombre oficial | Otras formas encontradas | Proyectos |', '|---|---|---|');
  personas.forEach((persona) => {
    lineas.push(`| ${celda(persona.nombre)} | ${celda(persona.variantes.join(' · ') || '—')} | ${persona.proyectos.join(', ')} |`);
  });

  lineas.push('', '## Ajustes en los nombres', '');
  lineas.push('| Proyecto | Escrito | Queda | Ajuste |', '|---|---|---|---|');
  ajustesNombres.forEach((ajuste) => {
    lineas.push(`| ${ajuste.id} | ${celda(ajuste.escrito)} | ${celda(ajuste.nombre)} | ${ajuste.ajustes.join('; ')} |`);
  });

  lineas.push('', '## Cambios por proyecto', '');
  conCambios.forEach((cambio) => {
    lineas.push(`### ${cambio.id} · ${cambio.datos.clave}`, '');
    if (cambio.motivos.clave.length) {
      lineas.push(`- **Clave**: ${cambio.motivos.clave.join(', ')}`);
    }
    if (cambio.motivos.proyecto.length) {
      lineas.push(`- **Título** (${cambio.motivos.proyecto.join(', ')}): ${recortar(cambio.datos.proyecto, 300)}`);
    }
    if (cambio.motivos.objetivo.length) {
      lineas.push(`- **Objetivo** (${cambio.motivos.objetivo.join(', ')}): ${recortar(cambio.datos.objetivo ?? '')}`);
    }
    if (cambio.motivos.participantes.length) {
      lineas.push(`- **Participantes**: ${celda(limpiarEspacios(cambio.original.participantes ?? ''))} → ${cambio.datos.participantes}`);
    }
    lineas.push('');
  });

  return lineas.join('\n');
}
