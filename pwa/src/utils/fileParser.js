/**
 * fileParser.js - Parser heurístico para importación de rutinas (Modo Clásico y Modo Pro)
 * Soporta: Excel (.xlsx/.xls), CSV, Word (.docx), PDF
 *
 * Detecta todos los campos del WorkoutBuilder y su Modo Pro:
 * - Día / Bloque / Jornada (con arrastre de celdas combinadas y filas encabezado de día)
 * - Ejercicio
 * - Series efectivas
 * - Reps esperadas y Rango de Reps (reps_min / reps_max, ej. "8-12", "8 a 12" o columnas separadas)
 * - Descanso en segundos (ej. 90, "90s", "1.5 min", "1:30", columna en minutos)
 * - Nota de Profe / Observaciones (+ Tempo opcional integrado)
 * - Series de Aproximación (series_aproximacion)
 * - Guía / Detalle de Aproximación (detalle_aproximacion, ej. "50%x8, 75%x4")
 * - Escala y Valor Objetivo de Intensidad: RIR / RPE (columnas RIR, RPE, Intensidad, Tipo Intensidad o inline)
 * - Tipo de serie por fila (aproximación vs efectiva en planillas serie por serie)
 * - Peso / Carga sugerida e historial de series
 */

const COLUMN_SPECS = [
  {
    canonical: 'detalle_aproximacion',
    specificity: 20,
    aliases: [
      'guia aprox', 'guia aproximacion', 'guia de aproximacion', 'guia aproximaciones',
      'detalle aprox', 'detalle aproximacion', 'detalle de aproximacion',
      'esquema aprox', 'esquema aproximacion', 'progresion aprox', 'progresion aproximacion',
      'guia calentamiento', 'detalle calentamiento', 'warmup guide', 'warmup detail', 'warm up detail'
    ],
  },
  {
    canonical: 'series_aproximacion',
    specificity: 18,
    aliases: [
      'series aprox', 'series aproximacion', 'series de aproximacion',
      'nro aprox', 'n aprox', 'cant aprox', 'cantidad aprox',
      'aproximaciones', 'aproximacion', 'aprox',
      'series calentamiento', 'calentamiento', 'warmup sets', 'warm up sets', 'warmup'
    ],
  },
  {
    canonical: 'reps_min',
    specificity: 18,
    aliases: [
      'reps min', 'rep min', 'min reps', 'minimo reps', 'reps minimas',
      'repeticiones min', 'repeticiones minimas', 'rango min'
    ],
  },
  {
    canonical: 'reps_max',
    specificity: 18,
    aliases: [
      'reps max', 'rep max', 'max reps', 'maximo reps', 'reps maximas',
      'repeticiones max', 'repeticiones maximas', 'rango max'
    ],
  },
  {
    canonical: 'tipo_intensidad',
    specificity: 18,
    aliases: [
      'tipo intensidad', 'tipo de intensidad', 'escala intensidad',
      'escala de intensidad', 'modo intensidad', 'escala esfuerzo'
    ],
  },
  {
    canonical: 'tipo_serie',
    specificity: 18,
    aliases: [
      'tipo serie', 'tipo de serie', 'categoria serie', 'clase serie', 'set type'
    ],
  },
  {
    canonical: 'rir',
    specificity: 14,
    aliases: [
      'rir', 'rir obj', 'rir objetivo', 'target rir',
      'repeticiones en reserva', 'reps en reserva', 'reps in reserve'
    ],
  },
  {
    canonical: 'rpe',
    specificity: 14,
    aliases: [
      'rpe', 'rpe obj', 'rpe objetivo', 'target rpe'
    ],
  },
  {
    canonical: 'intensidad',
    specificity: 10,
    aliases: [
      'intensidad', 'intensidad obj', 'intensidad objetivo',
      'valor intensidad', 'valor intensidad objetivo', 'valor obj', 'valor objetivo',
      'rir rpe', 'rpe rir', 'esfuerzo', 'effort'
    ],
  },
  {
    canonical: 'descanso',
    specificity: 12,
    aliases: [
      'descanso', 'descanso s', 'descanso seg', 'descanso segundos',
      'descanso min', 'descanso minutos', 'pausa', 'pausa s', 'pausa seg',
      'tiempo descanso', 'tiempo de descanso', 'pausa entre series',
      'rest', 'rest time', 'rest sec', 'rest seconds'
    ],
  },
  {
    canonical: 'tempo',
    specificity: 12,
    aliases: ['tempo', 'cadencia'],
  },
  {
    canonical: 'nota',
    specificity: 10,
    aliases: [
      'nota', 'notas', 'nota entrenador', 'notas entrenador',
      'nota profe', 'nota de profe', 'notas profe', 'notas coach', 'nota coach',
      'observaciones', 'observacion', 'indicaciones', 'indicacion',
      'comentarios', 'comentario', 'notes', 'coach notes'
    ],
  },
  {
    canonical: 'ejercicio',
    specificity: 10,
    aliases: [
      'ejercicio', 'ejercicios', 'nombre ejercicio', 'nombre del ejercicio',
      'exercise', 'exercises', 'movimiento', 'movimientos',
      'actividad', 'activity', 'nombre', 'ex', 'mov'
    ],
  },
  {
    canonical: 'dia',
    specificity: 8,
    aliases: [
      'dia', 'dias', 'dia entrenamiento', 'dia de entrenamiento',
      'bloque', 'bloque dia', 'jornada', 'sesion', 'grupo',
      'grupo muscular', 'split', 'day', 'block', 'session', 'muscle group'
    ],
  },
  {
    canonical: 'series',
    specificity: 8,
    aliases: [
      'series', 'series efectivas', 'series trabajo', 'nro series', 'n series',
      'numero de series', 'cant series', 'cantidad de series',
      'sets', 'work sets', 'num sets', 's'
    ],
  },
  {
    canonical: 'reps',
    specificity: 8,
    aliases: [
      'repeticiones', 'reps', 'rep', 'reps objetivo', 'repeticiones objetivo',
      'objetivo reps', 'rango reps', 'rango de reps', 'rango repeticiones',
      'rango de repeticiones', 'repeticion', 'repetitions', 'reps goal',
      'reps target', 'rep range', 'r'
    ],
  },
  {
    canonical: 'peso',
    specificity: 8,
    aliases: [
      'peso', 'peso kg', 'peso sugerido', 'peso usado', 'peso real', 'peso trabajo',
      'carga', 'carga kg', 'kg', 'kilos', 'weight', 'weight kg',
      'load', 'load kg', 'working weight', 'w'
    ],
  },
];

// Encabezados que pertenecen a metadatos de alumno/estado y NO deben confundirse con ejercicio ("nombre") u otros
const IGNORED_HEADERS = new Set([
  'alumno', 'cliente', 'atleta', 'student', 'athlete', 'nombre alumno', 'nombre del alumno', 'nombre cliente',
  'fecha', 'fecha sesion', 'date', 'completado', 'ok', 'avanzado', '1rm', 'porcentaje 1rm', 'semana', 'week'
]);

export function normalizeHeader(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreHeaderForSpec(normHeader, spec) {
  if (!normHeader || IGNORED_HEADERS.has(normHeader)) return 0;
  // Evitar que "nombre alumno" matchee "nombre" de ejercicio
  if (spec.canonical === 'ejercicio' && /\b(alumno|cliente|atleta|student|athlete)\b/.test(normHeader)) {
    return 0;
  }
  // Evitar que "series aprox..." matchee "series" normal
  if (spec.canonical === 'series' && /\b(aprox\w*|calent\w*|warm\w*)\b/.test(normHeader)) {
    return 0;
  }
  // Evitar que "reps en reserva" matchee "reps"
  if (spec.canonical === 'reps' && /\b(reserva|reserve|rir|min\w*|max\w*)\b/.test(normHeader)) {
    return 0;
  }

  const headerTokens = normHeader.split(' ');
  let best = 0;

  for (const alias of spec.aliases) {
    const normAlias = normalizeHeader(alias);
    if (!normAlias) continue;

    if (normHeader === normAlias) {
      best = Math.max(best, 100 + normAlias.length + spec.specificity);
      continue;
    }

    // Aliases cortos (1-2 chars como 's', 'r', 'w', 'ex', 'kg') requieren coincidencia exacta de palabra/header
    if (normAlias.length <= 2) {
      if (headerTokens.length === 1 && headerTokens[0] === normAlias) {
        best = Math.max(best, 90 + spec.specificity);
      }
      continue;
    }

    const aliasTokens = normAlias.split(' ');
    const allTokensMatch = aliasTokens.every(at =>
      headerTokens.some(ht => ht === at || (at.length >= 4 && ht.startsWith(at)))
    );
    if (allTokensMatch) {
      best = Math.max(best, 75 + normAlias.length + spec.specificity);
      continue;
    }

    if (normAlias.length >= 4 && normHeader.includes(normAlias)) {
      best = Math.max(best, 65 + normAlias.length + spec.specificity);
    }
  }

  return best;
}

export function detectColumns(headers) {
  const candidates = [];
  (headers || []).forEach((header, idx) => {
    const norm = normalizeHeader(header);
    if (!norm) return;
    for (const spec of COLUMN_SPECS) {
      const score = scoreHeaderForSpec(norm, spec);
      if (score > 0) {
        candidates.push({ idx, canonical: spec.canonical, score });
      }
    }
  });

  candidates.sort((a, b) => b.score - a.score || a.idx - b.idx);

  const columnMap = {};
  const usedCols = new Set();
  const usedCanonicals = new Set();

  for (const cand of candidates) {
    if (usedCols.has(cand.idx) || usedCanonicals.has(cand.canonical)) continue;
    columnMap[cand.idx] = cand.canonical;
    usedCols.add(cand.idx);
    usedCanonicals.add(cand.canonical);
  }

  return columnMap;
}

/**
 * Encuentra la fila de encabezados real dentro de una matriz de celdas (soporta títulos/banners superiores).
 */
export function extractHeadersAndRows(rawData) {
  if (!rawData || rawData.length === 0) return { headers: [], rows: [] };

  const maxScan = Math.min(12, rawData.length);
  for (let i = 0; i < maxScan; i++) {
    const row = rawData[i];
    if (!Array.isArray(row)) continue;
    const candidateHeaders = row.map(h => String(h ?? '').trim());
    const nonEmptyCount = candidateHeaders.filter(Boolean).length;
    if (nonEmptyCount < 2) continue;

    const colMap = detectColumns(candidateHeaders);
    const fields = new Set(Object.values(colMap));
    if (fields.has('ejercicio') && (fields.has('reps') || fields.has('reps_min') || fields.has('reps_max') || fields.has('series'))) {
      return {
        headers: candidateHeaders,
        rows: rawData.slice(i + 1),
      };
    }
  }

  // Fallback: primera fila con contenido
  const firstNonEmpty = rawData.findIndex(r => Array.isArray(r) && r.some(c => String(c ?? '').trim() !== ''));
  const idx = firstNonEmpty >= 0 ? firstNonEmpty : 0;
  return {
    headers: (rawData[idx] || []).map(h => String(h ?? '').trim()),
    rows: rawData.slice(idx + 1),
  };
}

// -------------------------------------------------------
// PARSERS DE VALORES MODO PRO
// -------------------------------------------------------

function parsePositiveInt(val) {
  if (val === null || val === undefined || String(val).trim() === '') return null;
  const m = String(val).trim().match(/\d+/);
  if (!m) return null;
  const n = parseInt(m[0], 10);
  return n > 0 ? n : null;
}

function parseIntensityNumber(raw) {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().replace(/(\d),(\d)/g, '$1.$2');
  if (!s) return null;

  // Rango como "1-2", "8 - 9", "7.5 a 8.5" -> punto medio redondeado a 0.5
  const rangeMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:[-–—/]|a|al|to)\s*(\d+(?:\.\d+)?)/i);
  if (rangeMatch) {
    const a = parseFloat(rangeMatch[1]);
    const b = parseFloat(rangeMatch[2]);
    if (!Number.isNaN(a) && !Number.isNaN(b)) {
      return Math.round(((a + b) / 2) * 2) / 2;
    }
  }

  const singleMatch = s.match(/\d+(?:\.\d+)?/);
  if (!singleMatch) return null;
  const val = parseFloat(singleMatch[0]);
  return Number.isNaN(val) ? null : val;
}

export function parseRepRange(repsRaw, repsMinRaw = null, repsMaxRaw = null) {
  const explicitMin = parsePositiveInt(repsMinRaw);
  const explicitMax = parsePositiveInt(repsMaxRaw);

  let inlineIntensityText = null;
  let parsedMin = null;
  let parsedMax = null;
  let singleReps = null;

  if (repsRaw !== null && repsRaw !== undefined && String(repsRaw).trim() !== '') {
    let rawStr = String(repsRaw).trim();

    // Extraer posible intensidad inline en la celda de reps, ej: "8-10 @ RPE 8" o "10 (RIR 2)"
    const inlineMatch = rawStr.match(/(?:@|\b(?:rir|rpe)\b).*$/i);
    if (inlineMatch) {
      inlineIntensityText = inlineMatch[0];
      rawStr = rawStr.slice(0, inlineMatch.index).trim();
    }

    const rangeMatch = rawStr.match(/(\d+)\s*(?:[-–—/]|a|al|to)\s*(\d+)/i);
    if (rangeMatch) {
      let a = parseInt(rangeMatch[1], 10);
      let b = parseInt(rangeMatch[2], 10);
      if (a > 0 && b > 0) {
        if (a > b) [a, b] = [b, a];
        if (a !== b) {
          parsedMin = a;
          parsedMax = b;
        } else {
          singleReps = a;
        }
      }
    } else {
      singleReps = parsePositiveInt(rawStr);
    }
  }

  let reps_min = explicitMin ?? parsedMin;
  let reps_max = explicitMax ?? parsedMax;
  if (reps_min && reps_max && reps_min > reps_max) {
    [reps_min, reps_max] = [reps_max, reps_min];
  }
  if (reps_min && reps_max && reps_min === reps_max && !explicitMin && !explicitMax) {
    reps_min = null;
    reps_max = null;
  }

  const reps_esperadas = singleReps || reps_min || reps_max || 10;
  const reps_objetivo = reps_min && reps_max ? `${reps_min}-${reps_max}` : String(reps_esperadas);

  return { reps_esperadas, reps_min, reps_max, reps_objetivo, inlineIntensityText };
}

export function parseAproximacion(aproxRaw, detalleRaw = null, seriesRaw = null) {
  let series_aproximacion = 0;
  let detalle_aproximacion = detalleRaw !== null && detalleRaw !== undefined
    ? String(detalleRaw).trim()
    : '';
  let effectiveSeriesOverride = null;

  // Verificar si en la columna Series escribieron algo como "2 aprox + 4" o "4 (+2 aprox)"
  if (seriesRaw !== null && seriesRaw !== undefined) {
    const sStr = String(seriesRaw).trim();
    if (/(?:aprox|calent|warm)/i.test(sStr)) {
      const aproxFirst = sStr.match(/(\d+)\s*(?:series?\s*(?:de\s*)?)?(?:aprox\w*|calent\w*|warm\s*-?\s*up)\s*[+,y/]\s*(\d+)/i);
      const effFirst = sStr.match(/(\d+)\s*(?:efect\w*|trab\w*|work)?\s*[+(,]\s*\+?(\d+)\s*(?:series?\s*(?:de\s*)?)?(?:aprox\w*|calent\w*|warm\s*-?\s*up)/i);
      if (aproxFirst) {
        series_aproximacion = parseInt(aproxFirst[1], 10) || 0;
        effectiveSeriesOverride = parseInt(aproxFirst[2], 10) || null;
      } else if (effFirst) {
        effectiveSeriesOverride = parseInt(effFirst[1], 10) || null;
        series_aproximacion = parseInt(effFirst[2], 10) || 0;
      }
    }
  }

  if (aproxRaw !== null && aproxRaw !== undefined && String(aproxRaw).trim() !== '') {
    const s = String(aproxRaw).trim();
    if (/^(no|ninguna|ninguno|false|-|0|sin\s*aprox\w*)$/i.test(s)) {
      series_aproximacion = 0;
    } else if (/^(s[ií]|yes|true)$/i.test(s)) {
      series_aproximacion = 2;
    } else if (/^\d+$/.test(s)) {
      series_aproximacion = Math.max(0, parseInt(s, 10));
    } else {
      // Ej: "2 (50%x8, 75%x4)" o "2: 50%x8, 75%x4" o "2 - 50%x8, 75%x4"
      const countAndDetail = s.match(/^(\d+)\s*(?:series?|sets?|aprox\w*)?\s*[:(\-–—]\s*(.+?)\)?$/i);
      if (countAndDetail) {
        series_aproximacion = Math.max(0, parseInt(countAndDetail[1], 10));
        if (!detalle_aproximacion) {
          detalle_aproximacion = countAndDetail[2].replace(/\)$/, '').trim();
        }
      } else if (/[%×x]|kg|,|\//i.test(s) && /\d/.test(s)) {
        // Es directamente la guía de aproximación, ej: "50%x8, 75%x4"
        if (!detalle_aproximacion) detalle_aproximacion = s;
        const parts = s.split(/[,;/+]+/).map(p => p.trim()).filter(Boolean);
        series_aproximacion = Math.max(1, parts.length);
      } else {
        const leadingNum = s.match(/^(\d+)/);
        if (leadingNum) series_aproximacion = Math.max(0, parseInt(leadingNum[1], 10));
      }
    }
  }

  // Si hay guía de aproximación pero no cantidad explícita, inferir cantidad de bloques
  if (series_aproximacion === 0 && detalle_aproximacion) {
    const parts = detalle_aproximacion.split(/[,;/+]+/).map(p => p.trim()).filter(Boolean);
    series_aproximacion = Math.max(1, parts.length);
  }

  return {
    series_aproximacion,
    detalle_aproximacion: detalle_aproximacion || null,
    effectiveSeriesOverride,
  };
}

export function parseIntensidad({
  tipoIntRaw = null,
  rirRaw = null,
  rpeRaw = null,
  intensidadRaw = null,
  inlineText = null,
}) {
  let explicitScale = null;
  if (tipoIntRaw !== null && tipoIntRaw !== undefined && String(tipoIntRaw).trim() !== '') {
    const normTipo = normalizeHeader(tipoIntRaw);
    if (normTipo.includes('rir')) explicitScale = 'rir';
    else if (normTipo.includes('rpe')) explicitScale = 'rpe';
    else if (/^(clasico|ninguna|ninguno|sin|no|none)$/.test(normTipo)) explicitScale = 'none';
  }

  if (explicitScale === 'rir' || explicitScale === 'rpe') {
    const source = intensidadRaw ?? (explicitScale === 'rir' ? rirRaw : rpeRaw) ?? rirRaw ?? rpeRaw;
    const val = parseIntensityNumber(source);
    return { tipo_intensidad: explicitScale, valor_intensidad_objetivo: val };
  }

  if (rirRaw !== null && rirRaw !== undefined && String(rirRaw).trim() !== '') {
    const s = String(rirRaw).trim();
    if (/rpe/i.test(s)) {
      const val = parseIntensityNumber(s);
      if (val !== null) return { tipo_intensidad: 'rpe', valor_intensidad_objetivo: val };
    } else {
      const val = parseIntensityNumber(s);
      if (val !== null) return { tipo_intensidad: 'rir', valor_intensidad_objetivo: val };
    }
  }

  if (rpeRaw !== null && rpeRaw !== undefined && String(rpeRaw).trim() !== '') {
    const s = String(rpeRaw).trim();
    if (/rir/i.test(s)) {
      const val = parseIntensityNumber(s);
      if (val !== null) return { tipo_intensidad: 'rir', valor_intensidad_objetivo: val };
    } else {
      const val = parseIntensityNumber(s);
      if (val !== null) return { tipo_intensidad: 'rpe', valor_intensidad_objetivo: val };
    }
  }

  if (intensidadRaw !== null && intensidadRaw !== undefined && String(intensidadRaw).trim() !== '') {
    const s = String(intensidadRaw).trim();
    const val = parseIntensityNumber(s);
    if (/rir/i.test(s)) {
      return { tipo_intensidad: 'rir', valor_intensidad_objetivo: val };
    }
    if (/rpe|@/i.test(s)) {
      return { tipo_intensidad: 'rpe', valor_intensidad_objetivo: val };
    }
    if (val !== null) {
      return {
        tipo_intensidad: val >= 6 ? 'rpe' : 'rir',
        valor_intensidad_objetivo: val,
      };
    }
  }

  if (explicitScale === 'none') {
    return { tipo_intensidad: null, valor_intensidad_objetivo: null };
  }

  if (inlineText) {
    const s = String(inlineText).trim();
    const val = parseIntensityNumber(s);
    if (val !== null) {
      if (/rir/i.test(s)) return { tipo_intensidad: 'rir', valor_intensidad_objetivo: val };
      if (/rpe|@/i.test(s)) return { tipo_intensidad: val < 5 ? 'rir' : 'rpe', valor_intensidad_objetivo: val };
    }
  }

  return { tipo_intensidad: null, valor_intensidad_objetivo: null };
}

export function parseDescansoSegundos(descansoRaw, descansoHeader = '') {
  if (descansoRaw === null || descansoRaw === undefined || String(descansoRaw).trim() === '') {
    return 60;
  }
  const s = String(descansoRaw).trim().toLowerCase().replace(/(\d),(\d)/g, '$1.$2');
  const headerIsMinutes = /\bmin/.test(normalizeHeader(descansoHeader));

  // Formato mm:ss o m'ss" (ej: "1:30", "02:00", "1'30\"", "1'30")
  const clockMatch = s.match(/^(\d+)\s*[:']\s*(\d+)\s*"?$/);
  if (clockMatch) {
    return parseInt(clockMatch[1], 10) * 60 + parseInt(clockMatch[2], 10);
  }

  // Formato compuesto "1m 30s" o "1 min 30 seg"
  const compMatch = s.match(/(\d+(?:\.\d+)?)\s*m(?:in\w*)?\s*(\d+)\s*s(?:eg\w*)?/);
  if (compMatch) {
    return Math.round(parseFloat(compMatch[1]) * 60 + parseInt(compMatch[2], 10));
  }

  const hasMinUnit = /\bmin|m\b|'/.test(s) && !/\bseg|\bs\b/.test(s);
  const hasSecUnit = /\bseg|\bsec|\bs\b|"/.test(s);

  // Rango como "1-2 min" o "60-90s" o "90-120"
  const rangeMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:[-–—/]|a|al|to)\s*(\d+(?:\.\d+)?)/);
  if (rangeMatch) {
    const mid = (parseFloat(rangeMatch[1]) + parseFloat(rangeMatch[2])) / 2;
    if (hasMinUnit || (!hasSecUnit && headerIsMinutes && mid <= 15)) {
      return Math.round(mid * 60);
    }
    return Math.round(mid);
  }

  const numMatch = s.match(/\d+(?:\.\d+)?/);
  if (!numMatch) return 60;
  const val = parseFloat(numMatch[0]);
  if (Number.isNaN(val) || val < 0) return 60;

  if (hasMinUnit || (!hasSecUnit && headerIsMinutes && val > 0 && val <= 15)) {
    return Math.round(val * 60);
  }
  return Math.round(val);
}

export function hasModoProInDias(dias) {
  if (!Array.isArray(dias)) return false;
  return dias.some(d =>
    (d.ejercicios || []).some(ex =>
      (ex.series_aproximacion && Number(ex.series_aproximacion) > 0) ||
      Boolean(ex.detalle_aproximacion && String(ex.detalle_aproximacion).trim()) ||
      Boolean(ex.tipo_intensidad) ||
      (ex.valor_intensidad_objetivo !== null && ex.valor_intensidad_objetivo !== undefined && ex.valor_intensidad_objetivo !== '') ||
      (ex.reps_min !== null && ex.reps_min !== undefined && ex.reps_min !== '') ||
      (ex.reps_max !== null && ex.reps_max !== undefined && ex.reps_max !== '')
    )
  );
}

function isDayBannerText(text) {
  return /^(d[ií]a|day|bloque|jornada|sesi[oó]n|sesion|torso|piernas?|push|pull|legs|full\s*body|upper|lower)\b/i.test(
    String(text || '').trim()
  );
}

function isPureWarmupTag(text) {
  if (!text) return false;
  return /^(serie\s+de\s+)?(aproximaci[oó]n|aprox\.?|calentamiento|warm\s*-?\s*up)$/i.test(String(text).trim());
}

function isGenericWorkSetTag(text) {
  if (!text) return false;
  return /^(work\s*set|serie\s*efectiva|efectiva|trabajo)$/i.test(String(text).trim());
}

// -------------------------------------------------------
// NORMALIZACIÓN COMPLETA DE FILAS A ESTRUCTURA DE DÍAS
// -------------------------------------------------------

export function normalizeData(headers, rows, columnMap) {
  const fieldIndex = {};
  for (const [idx, canonical] of Object.entries(columnMap || {})) {
    fieldIndex[canonical] = parseInt(idx, 10);
  }

  const descansoHeader = fieldIndex.descanso !== undefined ? (headers?.[fieldIndex.descanso] || '') : '';
  const ejercicioHeaderNorm = fieldIndex.ejercicio !== undefined
    ? normalizeHeader(headers?.[fieldIndex.ejercicio] || '')
    : '';

  const diasRawMap = new Map(); // diaNombre -> Map<ejercicioKey, { nombre_ejercicio, rows: [] }>
  let currentDiaNombre = 'Día 1';

  for (const row of rows || []) {
    if (!row || row.every(cell => (cell === null || cell === undefined || String(cell).trim() === '') && cell !== 0)) {
      continue;
    }

    const getCell = (field) => {
      const idx = fieldIndex[field];
      if (idx === undefined) return null;
      const val = row[idx];
      return val !== undefined && val !== null && String(val).trim() !== '' ? val : null;
    };

    const diaRaw = getCell('dia');
    if (diaRaw) {
      currentDiaNombre = String(diaRaw).trim();
    }

    const ejercicioRaw = getCell('ejercicio');
    if (!ejercicioRaw) {
      // Si es una fila separadora de día (una sola celda tipo "Día 2 - Piernas")
      const nonEmpty = row.map(c => String(c ?? '').trim()).filter(Boolean);
      if (nonEmpty.length === 1 && isDayBannerText(nonEmpty[0])) {
        currentDiaNombre = nonEmpty[0].replace(/^[-=*\s]+|[-=*\s]+$/g, '').trim() || currentDiaNombre;
      }
      continue;
    }

    const ejercicioNombre = String(ejercicioRaw).trim();
    if (!ejercicioNombre) continue;

    // Ignorar encabezados repetidos en medio de la tabla
    const ejNorm = normalizeHeader(ejercicioNombre);
    if (ejNorm === ejercicioHeaderNorm || ejNorm === 'ejercicio' || ejNorm === 'exercise') {
      continue;
    }
    // Si una fila tiene solo la primera celda con "Día X..." y el resto de columnas clave vacías
    const nonEmptyCells = row.map(c => String(c ?? '').trim()).filter(Boolean);
    if (nonEmptyCells.length === 1 && isDayBannerText(ejercicioNombre)) {
      currentDiaNombre = ejercicioNombre;
      continue;
    }

    const diaNombre = currentDiaNombre || 'Día 1';
    if (!diasRawMap.has(diaNombre)) diasRawMap.set(diaNombre, new Map());
    const diaExercises = diasRawMap.get(diaNombre);

    const exKey = ejercicioNombre.toLowerCase();
    if (!diaExercises.has(exKey)) {
      diaExercises.set(exKey, { nombre_ejercicio: ejercicioNombre, entries: [] });
    }

    const seriesCell = getCell('series');
    const aproxParsed = parseAproximacion(
      getCell('series_aproximacion'),
      getCell('detalle_aproximacion'),
      seriesCell
    );
    const series = aproxParsed.effectiveSeriesOverride
      ?? (seriesCell !== null ? Math.max(1, parseInt(String(seriesCell).trim(), 10) || 3) : 3);

    const repParsed = parseRepRange(getCell('reps'), getCell('reps_min'), getCell('reps_max'));

    const intensidadParsed = parseIntensidad({
      tipoIntRaw: getCell('tipo_intensidad'),
      rirRaw: getCell('rir'),
      rpeRaw: getCell('rpe'),
      intensidadRaw: getCell('intensidad'),
      inlineText: repParsed.inlineIntensityText,
    });

    const pesoRaw = getCell('peso');
    const peso = pesoRaw !== null
      ? parseFloat(String(pesoRaw).replace(/(\d),(\d)/g, '$1.$2').replace(/[^0-9.-]/g, '')) || 0
      : 0;

    const descanso_segundos = fieldIndex.descanso !== undefined
      ? parseDescansoSegundos(getCell('descanso'), descansoHeader)
      : 60;

    const notaRaw = getCell('nota');
    const tempoRaw = getCell('tempo');
    const notaText = notaRaw !== null ? String(notaRaw).trim() : '';
    const tempoText = tempoRaw !== null ? String(tempoRaw).trim() : '';

    const tipoSerieRaw = getCell('tipo_serie');
    const isExplicitWarmupRow =
      (tipoSerieRaw !== null && /aprox|calent|warm/i.test(String(tipoSerieRaw))) ||
      (tipoSerieRaw === null && isPureWarmupTag(notaText));

    diaExercises.get(exKey).entries.push({
      series,
      ...repParsed,
      ...aproxParsed,
      ...intensidadParsed,
      peso,
      descanso_segundos,
      notaText,
      tempoText,
      isExplicitWarmupRow,
    });
  }

  const dias = [];
  let diaOrden = 1;

  for (const [diaNombre, diaExercises] of diasRawMap) {
    const ejercicios = [];

    for (const { nombre_ejercicio, entries } of diaExercises.values()) {
      const warmupEntries = entries.filter(e => e.isExplicitWarmupRow);
      const effectiveEntries = entries.filter(e => !e.isExplicitWarmupRow);
      // Si todas las filas eran de calentamiento (ej. ejercicio de movilidad), tratarlas como efectivas
      const workEntries = effectiveEntries.length > 0 ? effectiveEntries : entries;
      const actualWarmups = effectiveEntries.length > 0 ? warmupEntries : [];

      const isMultiRowWork = workEntries.length > 1;
      const totalEffectiveSeries = isMultiRowWork
        ? workEntries.reduce((sum, e) => sum + (e.series || 1), 0)
        : workEntries[0].series;

      // Reps y rango de reps
      let reps_esperadas = workEntries[0].reps_esperadas;
      let reps_min = workEntries[0].reps_min;
      let reps_max = workEntries[0].reps_max;
      if (isMultiRowWork && !reps_min && !reps_max) {
        const allReps = workEntries.map(e => e.reps_esperadas).filter(Boolean);
        const minR = Math.min(...allReps);
        const maxR = Math.max(...allReps);
        if (minR > 0 && maxR > minR) {
          reps_min = minR;
          reps_max = maxR;
          reps_esperadas = minR;
        }
      }
      const reps_objetivo = reps_min && reps_max ? `${reps_min}-${reps_max}` : String(reps_esperadas);

      // Aproximaciones (de columnas Modo Pro o de filas de calentamiento en tablas serie por serie)
      let series_aproximacion = Math.max(...entries.map(e => e.series_aproximacion || 0), 0);
      let detalle_aproximacion = entries.map(e => e.detalle_aproximacion).find(Boolean) || '';

      if (actualWarmups.length > 0) {
        const warmCount = actualWarmups.reduce((sum, e) => sum + (e.series || 1), 0);
        if (series_aproximacion === 0) series_aproximacion = warmCount;
        if (!detalle_aproximacion) {
          detalle_aproximacion = actualWarmups
            .map(w => (w.peso > 0 ? `${w.peso}kg x ${w.reps_esperadas}` : `${w.reps_esperadas} reps`))
            .join(', ');
        }
      }

      // Intensidad objetivo (priorizar filas efectivas)
      const intEntry = workEntries.find(e => e.tipo_intensidad) || entries.find(e => e.tipo_intensidad);
      const tipo_intensidad = intEntry?.tipo_intensidad || null;
      const valor_intensidad_objetivo = intEntry?.valor_intensidad_objetivo ?? null;

      // Descanso
      const descanso_segundos = workEntries[0].descanso_segundos ?? 60;

      // Notas y tempo
      const notesSet = new Set();
      for (const e of workEntries) {
        if (e.tempoText) notesSet.add(`Tempo: ${e.tempoText}`);
        if (e.notaText && !isPureWarmupTag(e.notaText) && !(isMultiRowWork && isGenericWorkSetTag(e.notaText))) {
          notesSet.add(e.notaText);
        }
      }
      const nota_entrenador = Array.from(notesSet).join(' · ') || '';

      // Peso sugerido e historial de series
      const peso_sugerido = Math.max(...workEntries.map(e => e.peso || 0), 0);
      const historial = [];

      for (const e of actualWarmups) {
        if (e.peso > 0 && e.reps_esperadas > 0) {
          for (let i = 0; i < (e.series || 1); i++) {
            historial.push({
              peso_usado: e.peso,
              reps_logradas: e.reps_esperadas,
              tipo_serie: 'aproximacion',
              rir: e.tipo_intensidad === 'rir' ? e.valor_intensidad_objetivo : null,
              rpe: e.tipo_intensidad === 'rpe' ? e.valor_intensidad_objetivo : null,
            });
          }
        }
      }
      for (const e of workEntries) {
        if (e.peso > 0 && e.reps_esperadas > 0) {
          for (let i = 0; i < (e.series || 1); i++) {
            historial.push({
              peso_usado: e.peso,
              reps_logradas: e.reps_esperadas,
              tipo_serie: 'efectiva',
              rir: e.tipo_intensidad === 'rir' ? e.valor_intensidad_objetivo : null,
              rpe: e.tipo_intensidad === 'rpe' ? e.valor_intensidad_objetivo : null,
            });
          }
        }
      }

      ejercicios.push({
        nombre_ejercicio,
        series: totalEffectiveSeries,
        reps_esperadas,
        reps_objetivo,
        reps_min: reps_min ?? null,
        reps_max: reps_max ?? null,
        descanso_segundos,
        nota_entrenador,
        series_aproximacion,
        detalle_aproximacion: detalle_aproximacion || '',
        tipo_intensidad,
        valor_intensidad_objetivo,
        peso_sugerido,
        rir: tipo_intensidad === 'rir' && valor_intensidad_objetivo !== null ? valor_intensidad_objetivo : null,
        rpe: tipo_intensidad === 'rpe' && valor_intensidad_objetivo !== null ? valor_intensidad_objetivo : null,
        historial,
      });
    }

    if (ejercicios.length > 0) {
      dias.push({
        nombre_dia: diaNombre || `Día ${diaOrden}`,
        ejercicios,
      });
      diaOrden++;
    }
  }

  return {
    dias,
    modoProDetectado: hasModoProInDias(dias),
  };
}

// -------------------------------------------------------
// LECTORES DE ARCHIVO (Excel, CSV, Word, PDF)
// -------------------------------------------------------

export async function parseExcel(file) {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });

  // Elegir la primera hoja que contenga columnas válidas de rutina (o la primera hoja como fallback)
  let chosenRaw = null;
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rawData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (!rawData || rawData.length < 2) continue;
    if (!chosenRaw) chosenRaw = rawData;
    const { headers } = extractHeadersAndRows(rawData);
    const detected = new Set(Object.values(detectColumns(headers)));
    if (detected.has('ejercicio')) {
      chosenRaw = rawData;
      break;
    }
  }

  if (!chosenRaw || chosenRaw.length < 2) {
    throw new Error('El archivo Excel está vacío o no tiene datos suficientes.');
  }
  return extractHeadersAndRows(chosenRaw);
}

export async function parseCsv(file) {
  const Papa = await import('papaparse');
  return new Promise((resolve, reject) => {
    Papa.default.parse(file, {
      skipEmptyLines: true,
      complete: (results) => {
        if (!results.data || results.data.length < 2) {
          reject(new Error('El archivo CSV está vacío.'));
          return;
        }
        resolve(extractHeadersAndRows(results.data));
      },
      error: (err) => reject(new Error(`Error al parsear CSV: ${err.message}`)),
    });
  });
}

export async function parseDocx(file) {
  const mammoth = await import('mammoth');
  const buffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
  const html = result.value;
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const tables = doc.querySelectorAll('table');
  if (!tables.length) {
    throw new Error('No se encontraron tablas en el archivo Word. Los datos deben estar en formato de tabla.');
  }

  // Si hay múltiples tablas (ej. una por día), combinarlas si comparten esquema o tomar la mejor
  const parsedTables = [];
  for (const table of tables) {
    const tableRows = table.querySelectorAll('tr');
    const allRows = Array.from(tableRows).map(tr =>
      Array.from(tr.querySelectorAll('td, th')).map(cell => cell.textContent.trim())
    );
    if (allRows.length >= 2) {
      const extracted = extractHeadersAndRows(allRows);
      const colMap = detectColumns(extracted.headers);
      if (Object.values(colMap).includes('ejercicio')) {
        parsedTables.push(extracted);
      }
    }
  }

  if (parsedTables.length === 1) {
    return parsedTables[0];
  }
  if (parsedTables.length > 1) {
    const baseHeaders = parsedTables[0].headers;
    const mergedRows = [];
    parsedTables.forEach((pt, idx) => {
      if (pt.headers.length === baseHeaders.length) {
        if (!Object.values(detectColumns(baseHeaders)).includes('dia')) {
          mergedRows.push([`Día ${idx + 1}`]);
        }
        mergedRows.push(...pt.rows);
      }
    });
    if (mergedRows.length > 0) {
      return { headers: baseHeaders, rows: mergedRows };
    }
    return parsedTables[0];
  }

  let bestTable = null;
  let maxCols = 0;
  for (const table of tables) {
    const firstRow = table.querySelector('tr');
    if (!firstRow) continue;
    const cols = firstRow.querySelectorAll('td, th').length;
    if (cols > maxCols) { maxCols = cols; bestTable = table; }
  }
  if (!bestTable) throw new Error('No se encontró una tabla válida en el archivo Word.');

  const tableRows = bestTable.querySelectorAll('tr');
  const allRows = Array.from(tableRows).map(tr =>
    Array.from(tr.querySelectorAll('td, th')).map(cell => cell.textContent.trim())
  );
  if (allRows.length < 2) throw new Error('La tabla del archivo Word tiene muy pocas filas.');
  return extractHeadersAndRows(allRows);
}

export async function parsePdf(file) {
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
  }
  const buffer = await file.arrayBuffer();
  const pdfDoc = await pdfjsLib.getDocument({ data: buffer }).promise;
  const allLines = [];

  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const lineMap = new Map();
    for (const item of textContent.items) {
      if (!item.str.trim()) continue;
      const y = Math.round(item.transform[5]);
      if (!lineMap.has(y)) lineMap.set(y, []);
      lineMap.get(y).push({ x: item.transform[4], text: item.str });
    }
    const sortedYs = Array.from(lineMap.keys()).sort((a, b) => b - a);
    for (const y of sortedYs) {
      const items = lineMap.get(y).sort((a, b) => a.x - b.x);
      const lineText = items.map(i => i.text.trim()).filter(Boolean).join('\t');
      if (lineText.trim()) allLines.push(lineText);
    }
  }

  if (allLines.length < 2) {
    throw new Error('No se pudo extraer texto del PDF. Verifica que tenga texto seleccionable (no una imagen escaneada).');
  }

  const rows = allLines.map(line => line.split(/\t+|\s{2,}/).map(c => c.trim()).filter(Boolean));
  const extracted = extractHeadersAndRows(rows);
  if (Object.values(detectColumns(extracted.headers)).includes('ejercicio')) {
    return extracted;
  }

  let maxCols = 0;
  let headerRowIdx = 0;
  rows.forEach((row, idx) => {
    if (row.length > maxCols) { maxCols = row.length; headerRowIdx = idx; }
  });
  if (maxCols < 2) throw new Error('No se encontró una estructura de tabla clara en el PDF.');

  return { headers: rows[headerRowIdx], rows: rows.slice(headerRowIdx + 1) };
}

export async function parseFile(file) {
  const name = file.name.toLowerCase();
  let result;
  let fileType;

  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    result = await parseExcel(file);
    fileType = 'Excel';
  } else if (name.endsWith('.csv')) {
    result = await parseCsv(file);
    fileType = 'CSV';
  } else if (name.endsWith('.docx') || name.endsWith('.doc')) {
    result = await parseDocx(file);
    fileType = 'Word';
  } else if (name.endsWith('.pdf')) {
    result = await parsePdf(file);
    fileType = 'PDF';
  } else {
    throw new Error('Formato no soportado. Usa Excel (.xlsx), CSV, Word (.docx) o PDF.');
  }

  const { headers, rows } = result;
  const columnMap = detectColumns(headers);
  const detectedFields = new Set(Object.values(columnMap));

  if (!detectedFields.has('ejercicio')) {
    throw new Error(
      `No se detectó una columna de ejercicios. Encabezados encontrados: ${headers.join(', ')}. ` +
      `Asegúrate de tener una columna llamada: Ejercicio, Nombre, Movimiento o Exercise.`
    );
  }
  if (!detectedFields.has('reps') && !detectedFields.has('reps_min') && !detectedFields.has('reps_max')) {
    throw new Error(
      `No se detectó una columna de repeticiones o rango de reps. Encabezados encontrados: ${headers.join(', ')}. ` +
      `Asegúrate de tener una columna llamada: Reps, Repeticiones, Rango Reps, Reps Min o Reps Max.`
    );
  }

  const normalizedData = normalizeData(headers, rows, columnMap);
  return {
    headers,
    rows,
    columnMap,
    normalizedData,
    modoProDetectado: normalizedData.modoProDetectado,
    fileType,
    totalRows: rows.length,
  };
}
