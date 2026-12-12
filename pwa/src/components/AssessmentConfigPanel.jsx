import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, Activity, Sliders, Plus, Trash2, Save } from 'lucide-react';
import { api } from '../services/api.js';
import { useModal } from './ModalProvider.jsx';

const STANDARD_METRICS = [
  { key: 'energia', label: 'Nivel de Energía (1-5)' },
  { key: 'sueno', label: 'Calidad de Sueño (1-5)' },
  { key: 'estres', label: 'Nivel de Estrés (1-5)' },
  { key: 'dolor_muscular', label: 'Dolor / Fatiga Muscular (1-5)' },
];

export default function AssessmentConfigPanel() {
  const queryClient = useQueryClient();
  const modal = useModal();
  const [tab, setTab] = useState('anamnesis'); // anamnesis | checkin | training

  const { data: assessmentCfg, isLoading: loadingAssess } = useQuery({
    queryKey: ['coachAssessmentConfig'],
    queryFn: () => api.get('/api/v1/coaches/assessment-config'),
  });

  const { data: trainingCfg, isLoading: loadingTrain } = useQuery({
    queryKey: ['coachTrainingConfig'],
    queryFn: () => api.get('/api/v1/coaches/training-config'),
  });

  const [anamnesis, setAnamnesis] = useState(null);
  const [checkinPre, setCheckinPre] = useState(null);
  const [training, setTraining] = useState(null);
  const [visibility, setVisibility] = useState(null);

  useEffect(() => {
    if (assessmentCfg) {
      setAnamnesis(assessmentCfg.config_anamnesis);
      setCheckinPre(assessmentCfg.config_checkin_pre);
    }
  }, [assessmentCfg]);

  useEffect(() => {
    if (trainingCfg) {
      setTraining(trainingCfg.config_entrenamiento);
      setVisibility(trainingCfg.config_visibilidad_alumno);
    }
  }, [trainingCfg]);

  const saveAssessMutation = useMutation({
    mutationFn: (payload) => api.put('/api/v1/coaches/assessment-config', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['coachAssessmentConfig'] });
      modal.alert('Configuración de valoraciones guardada.');
    },
    onError: (err) => modal.alert('Error al guardar: ' + err.message),
  });

  const saveTrainMutation = useMutation({
    mutationFn: (payload) => api.put('/api/v1/coaches/training-config', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['coachTrainingConfig'] });
      modal.alert('Preferencias de entrenamiento y visibilidad guardadas.');
    },
    onError: (err) => modal.alert('Error al guardar: ' + err.message),
  });

  const addExtraQuestion = (target) => {
    const newQ = {
      id: `q_${Date.now()}`,
      label: 'Nueva pregunta',
      tipo: 'texto_libre', // texto_libre | escala_1_5 | si_no | opcion_multiple
      opciones: '',
    };
    if (target === 'anamnesis') {
      setAnamnesis(prev => ({ ...prev, preguntas_extra: [...(prev.preguntas_extra || []), newQ] }));
    } else {
      setCheckinPre(prev => ({ ...prev, preguntas_extra: [...(prev.preguntas_extra || []), newQ] }));
    }
  };

  const updateExtraQuestion = (target, idx, field, value) => {
    const setter = target === 'anamnesis' ? setAnamnesis : setCheckinPre;
    setter(prev => {
      const next = [...(prev.preguntas_extra || [])];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, preguntas_extra: next };
    });
  };

  const removeExtraQuestion = (target, idx) => {
    const setter = target === 'anamnesis' ? setAnamnesis : setCheckinPre;
    setter(prev => ({
      ...prev,
      preguntas_extra: (prev.preguntas_extra || []).filter((_, i) => i !== idx),
    }));
  };

  if (loadingAssess || loadingTrain || !anamnesis || !checkinPre || !training || !visibility) {
    return <p className="text-xs text-zinc-500 py-4">Cargando configuración de valoraciones...</p>;
  }

  return (
    <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-5 flex flex-col gap-4">
      <div>
        <h3 className="text-base font-black text-white uppercase tracking-tight">
          Valoraciones, RIR/RPE y Visibilidad
        </h3>
        <p className="text-xs text-zinc-400 mt-0.5">
          Elegí qué formularios completan tus alumnos, personalizá preguntas y definí tus defaults.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        <button
          type="button"
          onClick={() => setTab('anamnesis')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${tab === 'anamnesis' ? 'bg-blue-600 text-white' : 'bg-zinc-950 text-zinc-400 hover:text-white'}`}
        >
          <ClipboardCheck className="w-3.5 h-3.5" /> Anamnesis Inicial
        </button>
        <button
          type="button"
          onClick={() => setTab('checkin')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${tab === 'checkin' ? 'bg-emerald-600 text-white' : 'bg-zinc-950 text-zinc-400 hover:text-white'}`}
        >
          <Activity className="w-3.5 h-3.5" /> Check-in Pre-Entreno
        </button>
        <button
          type="button"
          onClick={() => setTab('training')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${tab === 'training' ? 'bg-indigo-600 text-white' : 'bg-zinc-950 text-zinc-400 hover:text-white'}`}
        >
          <Sliders className="w-3.5 h-3.5" /> RIR/RPE y Visibilidad
        </button>
      </div>

      {/* TAB 1: ANAMNESIS */}
      {tab === 'anamnesis' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-4 bg-zinc-950 p-3 rounded-xl border border-zinc-800">
            <label className="flex items-center gap-2 text-xs font-bold text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={!!anamnesis.activo}
                onChange={(e) => setAnamnesis({ ...anamnesis, activo: e.target.checked })}
                className="accent-blue-500 w-4 h-4"
              />
              Activar Anamnesis Inicial para alumnos
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                disabled={!anamnesis.activo}
                checked={!!anamnesis.obligatorio}
                onChange={(e) => setAnamnesis({ ...anamnesis, obligatorio: e.target.checked })}
                className="accent-amber-500 w-4 h-4"
              />
              Pedirla al ingresar por primera vez
            </label>
          </div>

          {anamnesis.activo && (
            <>
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase text-zinc-400">Preguntas Base (podés editarlas o desactivarlas)</p>
                {Object.entries(anamnesis.campos_base || {}).map(([key, cfg]) => (
                  <div key={key} className="flex items-center gap-2 bg-zinc-950 p-2.5 rounded-xl border border-zinc-800">
                    <input
                      type="checkbox"
                      checked={cfg.activo !== false}
                      onChange={(e) => setAnamnesis(prev => ({
                        ...prev,
                        campos_base: { ...prev.campos_base, [key]: { ...cfg, activo: e.target.checked } }
                      }))}
                      className="accent-blue-500"
                    />
                    <input
                      type="text"
                      value={cfg.label}
                      onChange={(e) => setAnamnesis(prev => ({
                        ...prev,
                        campos_base: { ...prev.campos_base, [key]: { ...cfg, label: e.target.value } }
                      }))}
                      className="flex-1 bg-transparent text-xs text-zinc-200 outline-none border-b border-transparent focus:border-blue-500 py-0.5"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <p className="text-[11px] font-bold uppercase text-zinc-400">Preguntas Personalizadas Extra</p>
                  <button
                    type="button"
                    onClick={() => addExtraQuestion('anamnesis')}
                    className="px-2.5 py-1 rounded-lg bg-blue-600/20 text-blue-400 border border-blue-500/30 text-[11px] font-bold flex items-center gap-1 hover:bg-blue-600/30"
                  >
                    <Plus className="w-3 h-3" /> Agregar pregunta
                  </button>
                </div>
                {(anamnesis.preguntas_extra || []).map((q, idx) => (
                  <div key={q.id} className="bg-zinc-950 p-3 rounded-xl border border-zinc-800 flex flex-col gap-2">
                    <div className="flex gap-2 items-center">
                      <input
                        type="text"
                        value={q.label}
                        onChange={(e) => updateExtraQuestion('anamnesis', idx, 'label', e.target.value)}
                        placeholder="Texto de la pregunta"
                        className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                      />
                      <select
                        value={q.tipo}
                        onChange={(e) => updateExtraQuestion('anamnesis', idx, 'tipo', e.target.value)}
                        className="bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs text-zinc-200 outline-none"
                      >
                        <option value="texto_libre">Texto libre</option>
                        <option value="escala_1_5">Escala 1-5</option>
                        <option value="si_no">Sí / No</option>
                        <option value="opcion_multiple">Opción múltiple</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => removeExtraQuestion('anamnesis', idx)}
                        className="p-1.5 text-red-400 hover:bg-red-500/10 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {q.tipo === 'opcion_multiple' && (
                      <input
                        type="text"
                        value={q.opciones || ''}
                        onChange={(e) => updateExtraQuestion('anamnesis', idx, 'opciones', e.target.value)}
                        placeholder="Opciones separadas por coma (ej: Casa, Gimnasio, Aire libre)"
                        className="bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-300 outline-none"
                      />
                    )}
                  </div>
                ))}
              </div>
            </>
          )}

          <button
            type="button"
            disabled={saveAssessMutation.isPending}
            onClick={() => saveAssessMutation.mutate({ config_anamnesis: anamnesis })}
            className="self-start px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> Guardar Anamnesis
          </button>
        </div>
      )}

      {/* TAB 2: CHECK-IN PRE-ENTRENO */}
      {tab === 'checkin' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-4 bg-zinc-950 p-3 rounded-xl border border-zinc-800">
            <label className="flex items-center gap-2 text-xs font-bold text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={!!checkinPre.activo}
                onChange={(e) => setCheckinPre({ ...checkinPre, activo: e.target.checked })}
                className="accent-emerald-500 w-4 h-4"
              />
              Activar Check-in Pre-Entreno antes de entrenar
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                disabled={!checkinPre.activo}
                checked={!!checkinPre.obligatorio}
                onChange={(e) => setCheckinPre({ ...checkinPre, obligatorio: e.target.checked })}
                className="accent-amber-500 w-4 h-4"
              />
              Obligatorio (sin botón "Saltar hoy")
            </label>
          </div>

          {checkinPre.activo && (
            <>
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase text-zinc-400">
                  Métricas Estandarizadas <span className="text-emerald-400">(Alimentan el gráfico Readiness)</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {STANDARD_METRICS.map(m => {
                    const active = (checkinPre.metricas_estandar || []).includes(m.key);
                    return (
                      <label key={m.key} className="flex items-center gap-2 bg-zinc-950 p-2.5 rounded-xl border border-zinc-800 text-xs text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={(e) => {
                            const curr = checkinPre.metricas_estandar || [];
                            setCheckinPre({
                              ...checkinPre,
                              metricas_estandar: e.target.checked ? [...curr, m.key] : curr.filter(k => k !== m.key),
                            });
                          }}
                          className="accent-emerald-500"
                        />
                        {m.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 bg-zinc-950 p-3 rounded-xl border border-zinc-800">
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checkinPre.permitir_molestia !== false}
                    onChange={(e) => setCheckinPre({ ...checkinPre, permitir_molestia: e.target.checked })}
                    className="accent-amber-500"
                  />
                  Preguntar si trae alguna molestia
                </label>
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checkinPre.permitir_texto_libre !== false}
                    onChange={(e) => setCheckinPre({ ...checkinPre, permitir_texto_libre: e.target.checked })}
                    className="accent-indigo-500"
                  />
                  Espacio libre para expresarse
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <p className="text-[11px] font-bold uppercase text-zinc-400">Preguntas Extra Pre-Entreno</p>
                  <button
                    type="button"
                    onClick={() => addExtraQuestion('checkin')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold flex items-center gap-1 hover:bg-emerald-600/30"
                  >
                    <Plus className="w-3 h-3" /> Agregar pregunta
                  </button>
                </div>
                {(checkinPre.preguntas_extra || []).map((q, idx) => (
                  <div key={q.id} className="bg-zinc-950 p-3 rounded-xl border border-zinc-800 flex flex-col gap-2">
                    <div className="flex gap-2 items-center">
                      <input
                        type="text"
                        value={q.label}
                        onChange={(e) => updateExtraQuestion('checkin', idx, 'label', e.target.value)}
                        placeholder="Texto de la pregunta"
                        className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                      />
                      <select
                        value={q.tipo}
                        onChange={(e) => updateExtraQuestion('checkin', idx, 'tipo', e.target.value)}
                        className="bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs text-zinc-200 outline-none"
                      >
                        <option value="texto_libre">Texto libre</option>
                        <option value="escala_1_5">Escala 1-5</option>
                        <option value="si_no">Sí / No</option>
                        <option value="opcion_multiple">Opción múltiple</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => removeExtraQuestion('checkin', idx)}
                        className="p-1.5 text-red-400 hover:bg-red-500/10 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {q.tipo === 'opcion_multiple' && (
                      <input
                        type="text"
                        value={q.opciones || ''}
                        onChange={(e) => updateExtraQuestion('checkin', idx, 'opciones', e.target.value)}
                        placeholder="Opciones separadas por coma (ej: Mañana, Tarde, Noche)"
                        className="bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-300 outline-none"
                      />
                    )}
                  </div>
                ))}
              </div>
            </>
          )}

          <button
            type="button"
            disabled={saveAssessMutation.isPending}
            onClick={() => saveAssessMutation.mutate({ config_checkin_pre: checkinPre })}
            className="self-start px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> Guardar Check-in Pre-Entreno
          </button>
        </div>
      )}

      {/* TAB 3: RIR/RPE Y VISIBILIDAD DEL ALUMNO */}
      {tab === 'training' && (
        <div className="flex flex-col gap-4">
          <div className="bg-zinc-950 p-3.5 rounded-xl border border-zinc-800 space-y-3">
            <p className="text-[11px] font-bold uppercase text-indigo-400">Defaults al Crear Rutinas</p>
            <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={!!training.usar_aproximaciones}
                onChange={(e) => setTraining({ ...training, usar_aproximaciones: e.target.checked })}
                className="accent-amber-500 w-4 h-4"
              />
              Sugerir series de aproximación por defecto en ejercicios nuevos
            </label>
            <div className="flex items-center gap-3">
              <span className="text-xs text-zinc-400">Escala de intensidad por defecto:</span>
              <select
                value={training.escala_intensidad_default || 'ninguna'}
                onChange={(e) => setTraining({ ...training, escala_intensidad_default: e.target.value })}
                className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
              >
                <option value="ninguna">Clásico (Solo Series × Reps)</option>
                <option value="rir">RIR (Reps en recámara)</option>
                <option value="rpe">RPE (Esfuerzo 1-10)</option>
              </select>
            </div>
          </div>

          <div className="bg-zinc-950 p-3.5 rounded-xl border border-zinc-800 space-y-2.5">
            <p className="text-[11px] font-bold uppercase text-emerald-400">Módulos Avanzados Visibles para el Alumno</p>
            <p className="text-[11px] text-zinc-500">Por defecto el alumno ve una vista motivacional limpia; activá los módulos técnicos que quieras mostrarle.</p>
            {[
              { key: 'mapa_volumen', label: 'Mapa de Volumen por Grupo Muscular' },
              { key: 'readiness_vs_carga', label: 'Gráfico de Bienestar (Readiness) vs Carga' },
              { key: 'detalle_rir_rpe', label: 'Tendencia de RIR/RPE Real vs Objetivo' },
              { key: 'graficos_evaluaciones', label: 'Gráficos de Evaluaciones Físicas y Corporales' },
            ].map(item => (
              <label key={item.key} className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!visibility[item.key]}
                  onChange={(e) => setVisibility({ ...visibility, [item.key]: e.target.checked })}
                  className="accent-emerald-500 w-4 h-4"
                />
                {item.label}
              </label>
            ))}
          </div>

          <button
            type="button"
            disabled={saveTrainMutation.isPending}
            onClick={() => saveTrainMutation.mutate({ config_entrenamiento: training, config_visibilidad_alumno: visibility })}
            className="self-start px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> Guardar Preferencias
          </button>
        </div>
      )}
    </div>
  );
}
