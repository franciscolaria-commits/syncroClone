/**
 * multiStudentParser.js
 * Detecta bloques de alumnos dentro de un archivo (Excel/CSV/Word/PDF)
 * sin usar IA — solo heurística de estructura + matcheo parcial por tokens/bigrams.
 * Compatible con rutinas Clásicas y Modo Pro.
 *
 * Prioridad de detección:
 *   1. Nombre de hoja (cada hoja con estructura de rutina = un alumno)
 *   2. Columna con alias 'alumno/cliente/athlete/student/name/nombre alumno'
 *   3. Fila separadora (una celda con nombre de alumno, excluyendo separadores de Día/Semana)
 */

import { detectColumns, extractHeadersAndRows } from './fileParser.js';

// -------------------------------------------------------
// ALIAS para detectar columna de alumno
// -------------------------------------------------------
const STUDENT_COL_ALIASES = [
  'alumno', 'cliente', 'athlete', 'student', 'name', 'nombre alumno', 'nombre del alumno',
  'nombre cliente', 'atleta', 'member', 'miembro', 'participante', 'persona', 'jugador',
];

function normalizeStr(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isStudentColumnHeader(header, hasDedicatedExerciseCol = false) {
  const norm = normalizeStr(header);
  if (!norm) return false;
  if (norm === 'nombre' && hasDedicatedExerciseCol) return true;
  if (/\b(ejercicio|exercise|rutina|dia|day)\b/.test(norm)) return false;
  return STUDENT_COL_ALIASES.some(alias => norm === alias || norm.includes(alias));
}

/**
 * Dado un array de encabezados, detecta la columna de alumno.
 * Retorna el índice de columna o -1.
 */
function findStudentColumnIndex(headers) {
  const hasDedicatedExerciseCol = (headers || []).some(h => {
    const n = normalizeStr(h);
    return /\b(ejercicio|ejercicios|exercise|exercises|movimiento|actividad|activity)\b/.test(n);
  });
  for (let i = 0; i < headers.length; i++) {
    if (isStudentColumnHeader(headers[i], hasDedicatedExerciseCol)) return i;
  }
  return -1;
}

/**
 * Detecta si un texto de fila única corresponde a un separador de Día/Semana/Bloque
 * y NO al nombre de un alumno nuevo.
 */
function isRoutineSectionDivider(text) {
  const clean = String(text || '').replace(/^[-=*\s#]+|[-=*\s#]+$/g, '').trim();
  return /^(d[ií]a|day|semana|week|bloque|block|sesi[oó]n|sesion|jornada|mesociclo|etapa|fase|instrucciones|gu[ií]a)\b/i.test(clean);
}

/**
 * Detecta si una fila es un "separador de alumno":
 * - Exactamente una celda no vacía, el resto vacías
 * - La celda tiene texto de longitud razonable (2-60 chars) y no es "Día 1" / "Semana 1"
 */
function isSeparatorRow(row) {
  const nonEmpty = row.filter(c => c !== null && c !== undefined && String(c).trim() !== '');
  if (nonEmpty.length !== 1) return false;
  const text = String(nonEmpty[0]).trim();
  if (text.length < 2 || text.length > 60) return false;
  if (isRoutineSectionDivider(text)) return false;
  return true;
}

function cleanStudentLabel(raw) {
  return String(raw || '')
    .replace(/^[-=*\s#]+|[-=*\s#]+$/g, '')
    .replace(/^(alumno|cliente|atleta|student)\s*[:\-–—]\s*/i, '')
    .trim();
}

// -------------------------------------------------------
// DETECCIÓN PRINCIPAL DE BLOQUES DE ALUMNOS
// -------------------------------------------------------

/**
 * Dado un objeto workbook de SheetJS, intenta detectar bloques de alumnos.
 * Retorna: [{ studentName, rows, headers, detectionMethod }]
 */
export function detectStudentBlocksFromWorkbook(workbook) {
  const XLSX = workbook._xlsxLib;

  // ---- MÉTODO 1: múltiples hojas válidas de rutina ----
  if (workbook.SheetNames && workbook.SheetNames.length > 1) {
    const blocks = [];
    for (const sheetName of workbook.SheetNames) {
      if (/^(instrucciones|gu[ií]a|leeme|readme|info|extra_no_usar|portada)$/i.test(sheetName.trim())) {
        continue;
      }
      const sheet = workbook.Sheets[sheetName];
      const rawData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      if (!rawData || rawData.length < 2) continue;

      const { headers, rows } = extractHeadersAndRows(rawData);
      const colMap = detectColumns(headers);
      const fields = new Set(Object.values(colMap));
      // Ignorar hojas auxiliares que no tengan estructura de rutina
      if (!fields.has('ejercicio')) continue;

      blocks.push({
        studentName: sheetName.trim(),
        headers,
        rows,
        detectionMethod: 'sheet',
      });
    }
    if (blocks.length > 1) return blocks;
    // Si solo 1 hoja era válida (ej. la otra hoja era "Instrucciones"), continuar analizando esa hoja válida
    if (blocks.length === 1) {
      const singleValid = blocks[0];
      const subBlocks = detectBlocksWithinSheet(singleValid.headers, singleValid.rows);
      if (subBlocks.length > 1) return subBlocks;
      return [singleValid];
    }
  }

  // ---- Obtener datos de la primera hoja ----
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rawData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  if (!rawData || rawData.length < 2) return [];

  const { headers, rows: dataRows } = extractHeadersAndRows(rawData);
  const subBlocks = detectBlocksWithinSheet(headers, dataRows);
  if (subBlocks.length > 0) return subBlocks;

  return [{
    studentName: '',
    headers,
    rows: dataRows,
    detectionMethod: 'single',
  }];
}

function detectBlocksWithinSheet(headers, dataRows) {
  // ---- MÉTODO 2: columna de alumno ----
  const studentColIdx = findStudentColumnIndex(headers);
  if (studentColIdx >= 0) {
    const studentMap = new Map();
    let lastStudentName = '';
    for (const row of dataRows) {
      if (!row || row.every(c => String(c ?? '').trim() === '')) continue;
      const nameRaw = row[studentColIdx];
      const cleanName = nameRaw !== null && nameRaw !== undefined ? String(nameRaw).trim() : '';
      if (cleanName && normalizeStr(cleanName) !== normalizeStr(headers[studentColIdx])) {
        lastStudentName = cleanName;
      }
      if (!lastStudentName) continue;
      if (!studentMap.has(lastStudentName)) studentMap.set(lastStudentName, []);
      studentMap.get(lastStudentName).push(row);
    }
    if (studentMap.size >= 1) {
      return Array.from(studentMap.entries()).map(([name, rows]) => ({
        studentName: name,
        headers,
        rows,
        detectionMethod: 'column',
      }));
    }
  }

  // ---- MÉTODO 3: filas separadoras ----
  const blocks = [];
  let currentName = null;
  let currentRows = [];

  for (const row of dataRows) {
    if (isSeparatorRow(row)) {
      if (currentName && currentRows.length > 0) {
        blocks.push({ studentName: currentName, headers, rows: currentRows, detectionMethod: 'block' });
      }
      const nonEmpty = row.filter(c => String(c ?? '').trim() !== '');
      currentName = cleanStudentLabel(nonEmpty[0]);
      currentRows = [];
    } else if (currentName) {
      currentRows.push(row);
    }
  }
  if (currentName && currentRows.length > 0) {
    blocks.push({ studentName: currentName, headers, rows: currentRows, detectionMethod: 'block' });
  }

  if (blocks.length > 1) return blocks;

  return [{
    studentName: '',
    headers,
    rows: dataRows,
    detectionMethod: 'single',
  }];
}

// -------------------------------------------------------
// MATCHEO HEURÍSTICO alumno archivo → alumno plataforma
// -------------------------------------------------------

export function matchScore(fileStr, student) {
  if (!fileStr || !student) return 0;

  const norm = s => String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const fileNorm = norm(fileStr);

  const rawEmail   = student.email || student.usuario?.email || '';
  const emailLocal = norm(rawEmail.split('@')[0]);
  const emailFull  = norm(rawEmail);
  const nombre     = norm(student.nombre || student.usuario?.nombre || '');

  let best = 0;

  for (const target of [emailLocal, emailFull, nombre].filter(Boolean)) {
    if (!target) continue;

    if (target.includes(fileNorm) || fileNorm.includes(target)) {
      best = Math.max(best, 100);
      continue;
    }

    const fileTokens   = fileNorm.split(/\s+/).filter(t => t.length >= 3);
    const targetTokens = target.split(/[\s._-]+/).filter(t => t.length >= 3);
    if (fileTokens.length > 0 && targetTokens.length > 0) {
      const matched = fileTokens.filter(ft =>
        targetTokens.some(tt => tt.includes(ft) || ft.includes(tt))
      );
      const tokenScore = (matched.length / Math.max(fileTokens.length, targetTokens.length)) * 100;
      best = Math.max(best, tokenScore);
    }

    function bigrams(s) {
      const b = [];
      for (let i = 0; i < s.length - 1; i++) b.push(s.slice(i, i + 2));
      return b;
    }
    const fb = bigrams(fileNorm);
    const tb = bigrams(target);
    if (fb.length > 0 && tb.length > 0) {
      const common = fb.filter(b => tb.includes(b)).length;
      const dice = (2 * common / (fb.length + tb.length)) * 100;
      best = Math.max(best, dice);
    }
  }

  return Math.round(best);
}

export function matchStudentsToBlocks(blocks, students) {
  return blocks.map(block => {
    if (!block.studentName || block.detectionMethod === 'single') {
      return { block, bestMatch: null, candidates: [], needsManual: true };
    }

    const scored = (students || [])
      .map(s => ({ student: s, score: matchScore(block.studentName, s) }))
      .filter(r => r.score >= 40)
      .sort((a, b) => b.score - a.score);

    const bestMatch = scored.length > 0 ? scored[0] : null;
    const needsManual = !bestMatch || bestMatch.score < 60;

    return {
      block,
      bestMatch: bestMatch?.student ?? null,
      bestScore: bestMatch?.score ?? 0,
      candidates: scored.slice(0, 5),
      needsManual,
    };
  });
}
