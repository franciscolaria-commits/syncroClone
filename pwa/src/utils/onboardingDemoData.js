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
