export const DEMO_STUDENT_ID = 'demo-onboarding-student';

export const DEMO_STUDENT_CARD = {
  id_usuario: DEMO_STUDENT_ID,
  id_entrenador: 'demo-coach',
  estado_activo: true,
  objetivo: 'Hipertrofia y Fuerza',
  clasificacion: 'Intermedio (Demo)',
  rutina_nombre: 'Full Body Fuerza v1',
  fecha_vencimiento_pago: new Date(Date.now() + 12 * 86400000).toISOString(),
  tipo_membresia: 'pase_libre',
  requiere_autorizacion_tutor: false,
  autorizacion_tutor_completada: true,
  usuario: {
    id_usuario: DEMO_STUDENT_ID,
    email: 'alumno.ejemplo@syncro.app',
    rol: 'alumno',
    fecha_creacion: new Date().toISOString(),
    telefono: '+5491100000000',
  },
};

export const DEMO_ROUTINE_CARD = {
  id_rutina: 'demo-onboarding-routine',
  nombre_rutina: 'Full Body Fuerza (Ejemplo)',
  version_id: 1,
  is_active: true,
  frecuencia_semanal: 3,
  fecha_creacion: new Date().toISOString(),
  dias: [
    { id_dia: 'demo-d1', nombre_dia: 'Día 1 - Empuje y Pierna', orden: 1, ejercicios: [] },
    { id_dia: 'demo-d2', nombre_dia: 'Día 2 - Tracción y Core', orden: 2, ejercicios: [] },
  ],
};

export const DEMO_STATS = {
  total_sessions: 18,
  total_volume_kg: 42850,
  total_reps: 1420,
  win_rate_percentage: 78,
  rolling_adherence: 92,
  rep_maxes: {
    'Sentadilla Libre': 120,
    'Press de Banca': 92.5,
    'Peso Muerto': 145,
  },
};

export const DEMO_ATTENDANCE = {
  frecuencia_objetivo: 3,
  asistencias_por_semana: [
    { semana: new Date(Date.now() - 28 * 86400000).toISOString(), asistencias: 3 },
    { semana: new Date(Date.now() - 21 * 86400000).toISOString(), asistencias: 2 },
    { semana: new Date(Date.now() - 14 * 86400000).toISOString(), asistencias: 3 },
    { semana: new Date(Date.now() - 7 * 86400000).toISOString(), asistencias: 3 },
  ],
};

export const DEMO_PROGRESS_CHART = [
  { ejercicio_nombre: 'Sentadilla Libre', fecha: 'Sem 1', max_e1rm: 105, max_peso: 90 },
  { ejercicio_nombre: 'Sentadilla Libre', fecha: 'Sem 2', max_e1rm: 110, max_peso: 95 },
  { ejercicio_nombre: 'Sentadilla Libre', fecha: 'Sem 3', max_e1rm: 115, max_peso: 100 },
  { ejercicio_nombre: 'Sentadilla Libre', fecha: 'Sem 4', max_e1rm: 120, max_peso: 105 },
  { ejercicio_nombre: 'Press de Banca', fecha: 'Sem 1', max_e1rm: 82, max_peso: 70 },
  { ejercicio_nombre: 'Press de Banca', fecha: 'Sem 2', max_e1rm: 86, max_peso: 75 },
  { ejercicio_nombre: 'Press de Banca', fecha: 'Sem 3', max_e1rm: 90, max_peso: 77.5 },
  { ejercicio_nombre: 'Press de Banca', fecha: 'Sem 4', max_e1rm: 92.5, max_peso: 80 },
];

export const DEMO_LEAGUES = [
  {
    ejercicio_nombre: 'Sentadilla Libre',
    nivel_actual: 'Oro',
    subnivel_actual: 2,
    e1rm_actual: 120,
    multiplicador_actual: 1.54,
    peso_faltante_proximo_nivel: 7.5,
    proximo_nivel: 'Oro',
    proximo_subnivel: 3,
    is_pending_audit: false,
  },
  {
    ejercicio_nombre: 'Press de Banca',
    nivel_actual: 'Plata',
    subnivel_actual: 3,
    e1rm_actual: 92.5,
    multiplicador_actual: 1.19,
    peso_faltante_proximo_nivel: 5,
    proximo_nivel: 'Oro',
    proximo_subnivel: 1,
    is_pending_audit: false,
  },
];

export const DEMO_HISTORY = [];

export const DEMO_PHYSICAL_EVALS = [
  {
    id_evaluacion: 'demo-eval-0',
    id_alumno: DEMO_STUDENT_ID,
    fecha: new Date(Date.now() - 40 * 86400000).toISOString(),
    rm_sentadilla: 105,
    rm_banco: 82.5,
    rm_peso_muerto: 130,
    cmj_cm: 36.0,
    cooper_m: 2500,
    plancha_s: 100,
    observaciones: 'Evaluación base inicial.',
    visible_para_entrenador: true,
  },
  {
    id_evaluacion: 'demo-eval-1',
    id_alumno: DEMO_STUDENT_ID,
    fecha: new Date(Date.now() - 10 * 86400000).toISOString(),
    rm_sentadilla: 115,
    rm_banco: 90,
    rm_peso_muerto: 140,
    cmj_cm: 38.5,
    cooper_m: 2650,
    plancha_s: 120,
    observaciones: 'Excelente técnica y progresión estable.',
    visible_para_entrenador: true,
  },
];

export const DEMO_BODY_COMPS = [
  {
    id_composicion: 'demo-body-0',
    id_alumno: DEMO_STUDENT_ID,
    fecha: new Date(Date.now() - 40 * 86400000).toISOString(),
    peso: 79.5,
    porcentaje_grasa: 15.8,
    porcentaje_musculo: 43.2,
    bmi: 24.5,
    perimetro_cintura: 82,
    perimetro_brazo_d: 36.8,
    visible_para_entrenador: true,
  },
  {
    id_composicion: 'demo-body-1',
    id_alumno: DEMO_STUDENT_ID,
    fecha: new Date(Date.now() - 10 * 86400000).toISOString(),
    peso: 78.2,
    porcentaje_grasa: 14.2,
    porcentaje_musculo: 44.5,
    bmi: 24.1,
    perimetro_cintura: 80,
    perimetro_brazo_d: 37.5,
    visible_para_entrenador: true,
  },
];

export const DEMO_ANAMNESIS = {
  id_anamnesis: 'demo-anamnesis-1',
  id_alumno: DEMO_STUDENT_ID,
  fecha_creacion: new Date(Date.now() - 45 * 86400000).toISOString(),
  fecha_actualizacion: new Date(Date.now() - 45 * 86400000).toISOString(),
  objetivo_principal: 'Ganar fuerza e hipertrofia manteniendo buena movilidad.',
  experiencia_previa: '1 año y medio en gimnasio comercial.',
  dias_disponibles: 4,
  lesiones_o_molestias: 'Leve molestia en hombro derecho en press inclinado con barra.',
  habitos_sueno_estres: 'Duermo 7hs diarias, trabajo de oficina con estrés moderado.',
  comentario_libre: 'Prefiero entrenar a la tarde y me motiva ver mi progreso semanal.',
  respuestas_personalizadas: {},
};

export const DEMO_ANALYTICS = {
  range: '30d',
  visibilidad_alumno: {
    mapa_volumen: true,
    readiness_vs_carga: true,
    detalle_rir_rpe: true,
    graficos_evaluaciones: true,
  },
  kpis: {
    volumen_efectivo_kg: { valor: 18450, delta_pct: 12.4 },
    series_efectivas: { valor: 142, delta_pct: 8.2 },
    sesiones_completadas: { valor: 11, delta_pct: 10.0 },
    adherencia_pct: { valor: 92, delta_pct: 5.5 },
    racha_semanas: { valor: 4, delta_pct: null },
    prs_periodo: { valor: 3, delta_pct: null },
    rir_promedio: { valor: 2.1, delta_pct: -4.5 },
    rpe_promedio: { valor: 7.9, delta_pct: 2.6 },
    readiness_promedio: { valor: 84, delta_pct: 6.3 },
  },
  ejercicios_detalle: {
    'Sentadilla Libre': [
      { fecha: 'Sem 1', max_e1rm: 105, max_e1rm_ajustado: 112, max_peso: 90, volumen_efectivo: 2800, rir_real: 2.5, rir_objetivo: 2, rpe_real: 7.5, rpe_objetivo: 8 },
      { fecha: 'Sem 2', max_e1rm: 110, max_e1rm_ajustado: 116, max_peso: 95, volumen_efectivo: 3100, rir_real: 2.0, rir_objetivo: 2, rpe_real: 8.0, rpe_objetivo: 8 },
      { fecha: 'Sem 3', max_e1rm: 115, max_e1rm_ajustado: 122, max_peso: 100, volumen_efectivo: 3350, rir_real: 2.0, rir_objetivo: 2, rpe_real: 8.0, rpe_objetivo: 8 },
      { fecha: 'Sem 4', max_e1rm: 120, max_e1rm_ajustado: 126, max_peso: 105, volumen_efectivo: 3600, rir_real: 1.5, rir_objetivo: 2, rpe_real: 8.5, rpe_objetivo: 8 },
    ],
    'Press de Banca': [
      { fecha: 'Sem 1', max_e1rm: 82, max_e1rm_ajustado: 88, max_peso: 70, volumen_efectivo: 2100, rir_real: 2.0, rir_objetivo: 2, rpe_real: 8.0, rpe_objetivo: 8 },
      { fecha: 'Sem 2', max_e1rm: 86, max_e1rm_ajustado: 91, max_peso: 75, volumen_efectivo: 2250, rir_real: 2.0, rir_objetivo: 2, rpe_real: 8.0, rpe_objetivo: 8 },
      { fecha: 'Sem 3', max_e1rm: 90, max_e1rm_ajustado: 95, max_peso: 77.5, volumen_efectivo: 2400, rir_real: 1.5, rir_objetivo: 2, rpe_real: 8.5, rpe_objetivo: 8 },
      { fecha: 'Sem 4', max_e1rm: 92.5, max_e1rm_ajustado: 98, max_peso: 80, volumen_efectivo: 2550, rir_real: 2.0, rir_objetivo: 2, rpe_real: 8.0, rpe_objetivo: 8 },
    ],
  },
  volumen_por_musculo: [
    { grupo: 'Piernas', series_totales: 56, series_semanales: 14.0, volumen_kg: 7200 },
    { grupo: 'Pecho', series_totales: 48, series_semanales: 12.0, volumen_kg: 4300 },
    { grupo: 'Espalda', series_totales: 52, series_semanales: 13.0, volumen_kg: 4950 },
    { grupo: 'Hombros', series_totales: 36, series_semanales: 9.0, volumen_kg: 1950 },
    { grupo: 'Brazos', series_totales: 32, series_semanales: 8.0, volumen_kg: 1600 },
  ],
  bienestar_vs_carga: [
    { fecha: 'Sem 1', readiness: 78, volumen_kg: 4100, srpe: 7 },
    { fecha: 'Sem 2', readiness: 82, volumen_kg: 4450, srpe: 8 },
    { fecha: 'Sem 3', readiness: 88, volumen_kg: 4800, srpe: 8 },
    { fecha: 'Sem 4', readiness: 86, volumen_kg: 5100, srpe: 8 },
  ],
  timeline_feedback: [
    { fecha: new Date(Date.now() - 2 * 86400000).toISOString(), tipo: 'post_entreno', srpe: 8, tiene_molestia: false, texto: 'Muy buenas sensaciones en sentadilla, me sentí súper firme.' },
    { fecha: new Date(Date.now() - 4 * 86400000).toISOString(), tipo: 'pre_checkin', readiness: 85, tiene_molestia: false, texto: 'Dormí 8hs, con mucha energía para entrenar hoy.' },
  ],
  evaluaciones_tendencias: {
    corporal: [
      { fecha: 'Hace 40d', peso: 79.5, porcentaje_grasa: 15.8, porcentaje_musculo: 43.2 },
      { fecha: 'Hace 10d', peso: 78.2, porcentaje_grasa: 14.2, porcentaje_musculo: 44.5 },
    ],
    fisica: [],
  },
};

export const DEMO_FINANCE_SUMMARY = {
  ingreso_real_mes: 150000,
  ingreso_esperado_mes: 210000,
  deuda_pendiente: 60000,
  alumnos_pagados: 5,
  alumnos_pendientes: 2,
  cant_alumnos: 7,
  historial: [
    { mes: '2026-06', ingresos: 120000 },
    { mes: '2026-07', ingresos: 150000 },
    { mes: '2026-08', ingresos: 180000 },
    { mes: '2026-09', ingresos: 150000 },
  ],
};

export const DEMO_PAYMENT_ROW = {
  id_alumno: DEMO_STUDENT_ID,
  nombre_alumno: 'alumno.ejemplo',
  email_alumno: 'alumno.ejemplo@syncro.app',
  telefono_alumno: '+5491100000000',
  estado_activo: true,
  pagado: false,
  pago: null,
  fecha_vencimiento_pago: new Date(Date.now() + 2 * 86400000).toISOString(),
  dias_para_vencer: 2,
  bloqueado_por_pago: false,
  tipo_membresia: 'pase_libre',
};
