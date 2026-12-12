import React, { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api.js';
import { enqueueSession } from '../services/offlineSync.js';
import Confetti from 'react-confetti';
import ExerciseAnimations from '../components/ExerciseAnimations.jsx';
import { useModal } from '../components/ModalProvider.jsx';

const BODY_ZONES = ['Hombro', 'Espalda baja', 'Rodilla', 'Cuello', 'Muñeca', 'Codo', 'Cadera', 'Tobillo', 'Otro'];
const RIR_OPTIONS = [0, 1, 2, 3, 4];
const RPE_OPTIONS = [6, 7, 8, 9, 10];

const getYouTubeEmbedUrl = (url) => {
  if (!url) return null;
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|shorts\/|watch\?v=|watch\?.+&v=))([^&?]+)/);
  return match ? `https://www.youtube.com/embed/${match[1]}?autoplay=1&mute=1&loop=1&playlist=${match[1]}` : url;
};

export default function ActiveWorkout({ routine, initialDayIdx, onComplete, onCancel }) {
  const queryClient = useQueryClient();
  const [currentDayIdx, setCurrentDayIdx] = useState(initialDayIdx !== undefined ? initialDayIdx : 0);
  const [sets, setSets] = useState([]);
  const [restTime, setRestTime] = useState(0);
  const [isResting, setIsResting] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [prs, setPrs] = useState([]);
  const [demoExercise, setDemoExercise] = useState(null);
  const modal = useModal();

  // Estado por ejercicio para tipo_serie, rir/rpe, notas y apertura de nota
  const [seriesModeByEx, setSeriesModeByEx] = useState({}); // { [id_rutina_ejercicio]: 'aproximacion' | 'efectiva' }
  const [intensityByEx, setIntensityByEx] = useState({});   // { [id_rutina_ejercicio]: number | null }
  const [showOptIntensity, setShowOptIntensity] = useState({});
  const [notesByEx, setNotesByEx] = useState({});
  const [openNoteEx, setOpenNoteEx] = useState({});

  // Modal de cierre Post-Entreno
  const [showPostModal, setShowPostModal] = useState(false);
  const [pendingFinalSets, setPendingFinalSets] = useState([]);
  const [srpe, setSrpe] = useState(7);
  const [comentarioAlumno, setComentarioAlumno] = useState('');
  const [reportoMolestia, setReportoMolestia] = useState(false);
  const [molestiaZonas, setMolestiaZonas] = useState([]);
  const [molestiaIntensidad, setMolestiaIntensidad] = useState(5);
  const [molestiaEjercicioId, setMolestiaEjercicioId] = useState('');
  const [molestiaDetalle, setMolestiaDetalle] = useState('');

  const { data: lastPerformance = {} } = useQuery({
    queryKey: ['studentLastPerformance'],
    queryFn: () => navigator.onLine ? api.get('/api/v1/students/me/last-performance').catch(() => ({})) : {},
    staleTime: 60000,
  });
  
  const currentDay = routine.dias[currentDayIdx];

  useEffect(() => {
    let interval = null;
    if (isResting && restTime > 0) {
      interval = setInterval(() => setRestTime(r => r - 1), 1000);
    } else if (restTime === 0 && isResting) {
      setIsResting(false);
      modal.alert("¡Tiempo de descanso finalizado!");
    }
    return () => clearInterval(interval);
  }, [isResting, restTime]);

  if (!currentDay) return null;

  const mutation = useMutation({
    mutationFn: async (sessionData) => {
      if (!navigator.onLine) {
        throw new Error("OFFLINE");
      }
      const sessionStart = await api.post('/api/v1/sessions/start', { id_rutina: sessionData.id_rutina });
      const completeResponse = await api.put(`/api/v1/sessions/${sessionStart.id_sesion}/complete`, {
        fecha_fin: sessionData.fecha_fin,
        sets: sessionData.sets,
        srpe: sessionData.srpe,
        comentario_alumno: sessionData.comentario_alumno,
        reporto_molestia: sessionData.reporto_molestia,
        detalle_molestia: sessionData.detalle_molestia,
        notas_ejercicios: sessionData.notas_ejercicios
      });
      return completeResponse;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['studentStats'] });
      queryClient.invalidateQueries({ queryKey: ['studentLeagues'] });
      queryClient.invalidateQueries({ queryKey: ['studentHistory'] });
      queryClient.invalidateQueries({ queryKey: ['studentChart'] });
      queryClient.invalidateQueries({ queryKey: ['studentAttendance'] });
      
      if (data && data.nuevos_prs && data.nuevos_prs.length > 0) {
        setShowConfetti(true);
        setPrs(data.nuevos_prs);
        setTimeout(() => {
          setShowConfetti(false);
          onComplete();
        }, 5000);
      } else {
        modal.alert("Entrenamiento guardado en servidor (Sincronizado).").then(() => onComplete());
      }
    },
    onError: async (error, variables) => {
      if (error.message === "OFFLINE") {
        console.warn("Fallo de red o modo offline detectado, guardando en cola offline...");
        // Disparar en background y continuar inmediatamente
        enqueueSession(variables).catch(e => console.error("Fallo al encolar session", e));
        await modal.alert("Sin conexión. Guardado localmente. Se sincronizará automáticamente cuando haya conexión a Internet.");
        onComplete();
      } else {
        await modal.alert("Ocurrió un error: " + error.message);
      }
    }
  });

  const handleFinish = async () => {
    let finalSets = [...sets];

    // Recolectar automáticamente cualquier serie con datos cargados en inputs que no haya presionado "✓ Set"
    if (currentDay && currentDay.ejercicios) {
      currentDay.ejercicios.forEach(ex => {
        const isConPeso = ex.ejercicio?.es_con_peso !== false;
        const pesoInput = document.getElementById(`peso-${ex.id_rutina_ejercicio}`);
        const repsInput = document.getElementById(`reps-${ex.id_rutina_ejercicio}`);

        const pesoVal = isConPeso ? (pesoInput ? pesoInput.value : '') : '0';
        const repsVal = repsInput ? repsInput.value : '';

        const existingCount = finalSets.filter(s => s.id_rutina_ejercicio === ex.id_rutina_ejercicio).length;
        if (existingCount === 0 && repsVal && (!isConPeso || pesoVal)) {
          const p = parseFloat(pesoVal || 0);
          const r = parseInt(repsVal, 10);
          if (p >= 0 && p <= 400 && r > 0) {
            const scale = ex.tipo_intensidad || (showOptIntensity[ex.id_rutina_ejercicio] ? 'rpe' : null);
            const valInt = intensityByEx[ex.id_rutina_ejercicio] ?? null;
            finalSets.push({
              id_rutina_ejercicio: ex.id_rutina_ejercicio,
              peso_usado: isConPeso ? p : 0,
              reps_logradas: r,
              tipo_serie: seriesModeByEx[ex.id_rutina_ejercicio] || 'efectiva',
              rir: scale === 'rir' ? valInt : null,
              rpe: scale === 'rpe' ? valInt : null,
              orden_serie: 1,
              nota_alumno: notesByEx[ex.id_rutina_ejercicio] || null
            });
          }
        }
      });
    }

    if (finalSets.length === 0) {
      await modal.alert("Debes registrar al menos una serie (usando el botón '✓ Set') antes de finalizar el entrenamiento.");
      return;
    }

    setPendingFinalSets(finalSets);
    setShowPostModal(true);
  };

  const confirmFinishSession = () => {
    const nextDay = (currentDayIdx + 1) % routine.dias.length;
    localStorage.setItem(`last_day_${routine.id_rutina}`, nextDay);

    const selectedExObj = currentDay?.ejercicios?.find(e => String(e.id_ejercicio) === String(molestiaEjercicioId));
    const detalleMolestia = reportoMolestia ? {
      zonas: molestiaZonas,
      intensidad: molestiaIntensidad,
      ejercicio_id: molestiaEjercicioId || null,
      ejercicio_nombre: selectedExObj?.ejercicio?.nombre || null,
      descripcion: molestiaDetalle.trim() || null
    } : null;

    setShowPostModal(false);
    mutation.mutate({
      id_rutina: routine.id_rutina,
      fecha_fin: new Date().toISOString(),
      sets: pendingFinalSets,
      srpe,
      comentario_alumno: comentarioAlumno.trim() || null,
      reporto_molestia: reportoMolestia,
      detalle_molestia: detalleMolestia,
      notas_ejercicios: notesByEx
    });
  };

  const startRest = (seconds) => {
    setRestTime(seconds || 60);
    setIsResting(true);
  };

  const handleCancel = async () => {
    if (sets.length > 0) {
      const isConfirmed = await modal.confirm("¿Seguro que querés salir? Todo el progreso de este entrenamiento se perderá.");
      if (!isConfirmed) return;
    }
    onCancel();
  };

  return (
    <div className="fixed inset-0 bg-zinc-950 z-50 overflow-y-auto p-4 sm:p-8 flex flex-col">
      <header className="flex justify-between items-center mb-6 border-b border-zinc-800 pb-4">
        <h2 className="text-xl font-bold text-indigo-400">Entrenando: <span className="text-white">{routine.nombre_rutina}</span></h2>
        <button onClick={handleCancel} className="text-zinc-400 hover:text-red-400 font-bold transition-all">Cancelar</button>
      </header>

      {isResting && (
        <div className="bg-indigo-600/20 border border-indigo-500/50 rounded-2xl p-4 mb-6 flex justify-between items-center">
          <div>
            <p className="text-indigo-400 text-xs font-bold uppercase">Descanso Activo</p>
            <p className="text-2xl font-mono text-white mt-1">{Math.floor(restTime / 60)}:{(restTime % 60).toString().padStart(2, '0')}</p>
          </div>
          <button onClick={() => setIsResting(false)} className="px-4 py-2 bg-indigo-500 hover:bg-indigo-400 text-white font-bold rounded-lg text-sm transition-all shadow-lg shadow-indigo-500/20">Saltar</button>
        </div>
      )}

      <div className="flex-1 max-w-2xl mx-auto w-full">
        <h3 className="text-2xl font-black text-white mb-6">{currentDay.nombre_dia || `Día ${currentDayIdx + 1}`}</h3>
        
        {currentDay.ejercicios.map((ex, exIdx) => {
          const exSets = sets.filter(s => s.id_rutina_ejercicio === ex.id_rutina_ejercicio);
          const aproxSets = exSets.filter(s => s.tipo_serie === 'aproximacion');
          const effectiveSets = exSets.filter(s => s.tipo_serie !== 'aproximacion');
          const hasAproxConfig = (ex.series_aproximacion || 0) > 0;
          const activeMode = seriesModeByEx[ex.id_rutina_ejercicio] || (hasAproxConfig && aproxSets.length < ex.series_aproximacion ? 'aproximacion' : 'efectiva');
          const activeScale = ex.tipo_intensidad || (showOptIntensity[ex.id_rutina_ejercicio] ? 'rpe' : null);
          const activeIntensityVal = intensityByEx[ex.id_rutina_ejercicio] ?? (ex.valor_intensidad_objetivo ?? null);
          const lastPerf = lastPerformance[String(ex.id_ejercicio)];
          const repsLabel = (ex.reps_min && ex.reps_max) ? `${ex.reps_min}-${ex.reps_max}` : ex.reps_esperadas;

          return (
          <div key={ex.id_rutina_ejercicio} className="bg-zinc-900 rounded-2xl p-6 mb-6 border border-zinc-800 shadow-xl">
            <div className="flex justify-between items-start mb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-indigo-500 bg-indigo-500/10 px-2 py-1 rounded">Ejercicio {exIdx + 1}</span>
                  {ex.tipo_intensidad && (
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      Obj: {ex.tipo_intensidad.toUpperCase()} {ex.valor_intensidad_objetivo ?? ''}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <h4 className="font-bold text-zinc-100 text-lg">{ex.ejercicio ? ex.ejercicio.nombre : `ID: ${ex.id_ejercicio}`}</h4>
                  {ex.ejercicio && (
                    <button 
                      onClick={() => setDemoExercise(ex.ejercicio)}
                      className="text-emerald-500 hover:text-emerald-400 p-1 bg-emerald-500/10 rounded border border-emerald-500/20 transition-colors"
                      title="Ver Técnica"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M10 12a2 2 0 100-4 2 2 0 000 4z" />
                        <path fillRule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd" />
                      </svg>
                    </button>
                  )}
                </div>
                {lastPerf && (
                  <p className="text-[11px] text-zinc-400 mt-1">
                    Última vez: <span className="text-zinc-200 font-semibold">{lastPerf.peso_usado}kg × {lastPerf.reps_logradas}</span>
                    {lastPerf.rir !== null && lastPerf.rir !== undefined ? ` @ RIR ${lastPerf.rir}` : ''}
                    {lastPerf.rpe !== null && lastPerf.rpe !== undefined ? ` @ RPE ${lastPerf.rpe}` : ''}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-zinc-300">{ex.series_esperadas} x {repsLabel}</p>
                <p className="text-xs text-zinc-500">{ex.descanso_segundos || 60}s descanso</p>
                {ex.ejercicio?.es_con_peso === false && (
                  <p className="text-[10px] font-bold text-blue-400 bg-blue-500/10 px-2 py-1 rounded inline-block mt-1 uppercase border border-blue-500/20">
                    {ex.ejercicio.tipo_banda ? `BANDA ${ex.ejercicio.tipo_banda}` : 'SIN PESO'}
                  </p>
                )}
              </div>
            </div>

            {hasAproxConfig && (
              <div className="bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2 mb-3 flex items-center justify-between gap-2 text-xs">
                <span className="text-amber-300 font-semibold">
                  🔥 {ex.series_aproximacion} {ex.series_aproximacion === 1 ? 'serie' : 'series'} de aproximación
                  {ex.detalle_aproximacion ? ` · ${ex.detalle_aproximacion}` : ''}
                </span>
                <span className="text-amber-400 font-mono text-[11px]">{aproxSets.length}/{ex.series_aproximacion}</span>
              </div>
            )}

            {ex.nota_entrenador && (
              <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-lg p-3 mb-4 flex gap-3 items-start">
                <span className="text-lg">💬</span>
                <div>
                  <p className="text-[10px] text-indigo-400 font-bold uppercase tracking-widest mb-0.5">Nota del Entrenador</p>
                  <p className="text-sm text-indigo-100 font-medium italic">"{ex.nota_entrenador}"</p>
                </div>
              </div>
            )}

            {/* Toggle Aproximación / Efectiva */}
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="inline-flex rounded-lg bg-zinc-950 p-0.5 border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setSeriesModeByEx(prev => ({ ...prev, [ex.id_rutina_ejercicio]: 'aproximacion' }))}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${activeMode === 'aproximacion' ? 'bg-amber-500/20 text-amber-300' : 'text-zinc-500 hover:text-zinc-300'}`}
                >
                  Aprox.
                </button>
                <button
                  type="button"
                  onClick={() => setSeriesModeByEx(prev => ({ ...prev, [ex.id_rutina_ejercicio]: 'efectiva' }))}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${activeMode === 'efectiva' ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-500 hover:text-zinc-300'}`}
                >
                  Efectiva
                </button>
              </div>
              <div className="flex items-center gap-2">
                {!ex.tipo_intensidad && (
                  <button
                    type="button"
                    onClick={() => setShowOptIntensity(prev => ({ ...prev, [ex.id_rutina_ejercicio]: !prev[ex.id_rutina_ejercicio] }))}
                    className="text-[11px] text-zinc-400 hover:text-emerald-400 px-2 py-1 rounded border border-zinc-800 bg-zinc-950"
                  >
                    {showOptIntensity[ex.id_rutina_ejercicio] ? 'Ocultar RPE' : '+ RPE'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpenNoteEx(prev => ({ ...prev, [ex.id_rutina_ejercicio]: !prev[ex.id_rutina_ejercicio] }))}
                  className={`text-[11px] px-2 py-1 rounded border transition-colors ${notesByEx[ex.id_rutina_ejercicio] ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300' : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'}`}
                >
                  💬 Nota
                </button>
              </div>
            </div>

            {openNoteEx[ex.id_rutina_ejercicio] && (
              <div className="mb-3">
                <input
                  type="text"
                  value={notesByEx[ex.id_rutina_ejercicio] || ''}
                  onChange={(e) => setNotesByEx(prev => ({ ...prev, [ex.id_rutina_ejercicio]: e.target.value }))}
                  placeholder="Ej: Me tiró un poco el hombro en la última / salió liviano..."
                  className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-zinc-200 outline-none"
                />
              </div>
            )}
            
            <div className="flex gap-3 items-center mt-2">
              {ex.ejercicio?.es_con_peso !== false && (
                <div className="flex-1">
                  <label className="text-[10px] text-zinc-500 font-bold uppercase ml-1 block mb-1">Peso (kg)</label>
                  <input type="number" step="0.5" defaultValue={lastPerf?.peso_usado ?? ''} className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl p-3 text-white transition-all" id={`peso-${ex.id_rutina_ejercicio}`} />
                </div>
              )}
              <div className="flex-1">
                <label className="text-[10px] text-zinc-500 font-bold uppercase ml-1 block mb-1">Reps</label>
                <input type="number" defaultValue={ex.reps_esperadas} className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl p-3 text-white transition-all" id={`reps-${ex.id_rutina_ejercicio}`} />
              </div>
              <div className="mt-5">
                <button 
                  onClick={async () => {
                    const isConPeso = ex.ejercicio?.es_con_peso !== false;
                    const pesoInput = document.getElementById(`peso-${ex.id_rutina_ejercicio}`);
                    const peso = isConPeso ? pesoInput?.value : '0';
                    const reps = document.getElementById(`reps-${ex.id_rutina_ejercicio}`).value;
                    
                    if(isConPeso && !peso) return;
                    if(!reps) return;
                    
                    if(isConPeso && parseFloat(peso) > 400) {
                      await modal.alert("Peso inválido. Máximo permitido: 400 kg");
                      return;
                    }
                    if((isConPeso && parseFloat(peso) < 0) || parseInt(reps) <= 0) {
                      await modal.alert("Los valores deben ser positivos.");
                      return;
                    }

                    const newSet = {
                      id_rutina_ejercicio: ex.id_rutina_ejercicio,
                      peso_usado: isConPeso ? parseFloat(peso) : 0,
                      reps_logradas: parseInt(reps),
                      tipo_serie: activeMode,
                      rir: activeScale === 'rir' ? activeIntensityVal : null,
                      rpe: activeScale === 'rpe' ? activeIntensityVal : null,
                      orden_serie: exSets.length + 1,
                      nota_alumno: notesByEx[ex.id_rutina_ejercicio] || null
                    };
                    
                    setSets([...sets, newSet]);
                    if (activeMode === 'aproximacion' && hasAproxConfig && aproxSets.length + 1 >= ex.series_aproximacion) {
                      setSeriesModeByEx(prev => ({ ...prev, [ex.id_rutina_ejercicio]: 'efectiva' }));
                    }
                    startRest(activeMode === 'aproximacion' ? Math.min(60, ex.descanso_segundos || 45) : (ex.descanso_segundos || 60));
                  }}
                  className={`${activeMode === 'aproximacion' ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-500/20' : 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-500/20'} text-white px-5 py-3 rounded-xl font-bold shadow-lg transition-all h-full`}
                >
                  {activeMode === 'aproximacion' ? '✓ Aprox' : '✓ Set'}
                </button>
              </div>
            </div>

            {/* Selector táctil de RIR / RPE */}
            {activeScale && (
              <div className="mt-3 pt-3 border-t border-zinc-800/80 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  {activeScale === 'rir' ? 'RIR (Reps en recámara):' : 'RPE (Esfuerzo 1-10):'}
                </span>
                <div className="flex gap-1.5">
                  {(activeScale === 'rir' ? RIR_OPTIONS : RPE_OPTIONS).map(val => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setIntensityByEx(prev => ({ ...prev, [ex.id_rutina_ejercicio]: activeIntensityVal === val ? null : val }))}
                      className={`w-8 h-8 rounded-lg text-xs font-black transition-all border ${
                        activeIntensityVal === val
                          ? 'bg-emerald-500 text-black border-emerald-400'
                          : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      {activeScale === 'rir' && val === 4 ? '4+' : val}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Chips de series cargadas */}
            {exSets.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {exSets.map((s, idx) => {
                  const globalIdx = sets.indexOf(s);
                  const isAprox = s.tipo_serie === 'aproximacion';
                  return (
                    <span key={idx} className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-mono border ${isAprox ? 'bg-amber-500/10 border-amber-500/30 text-amber-300' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'}`}>
                      {isAprox ? 'A' : 'S'}{idx + 1}: {s.peso_usado}kg×{s.reps_logradas}
                      {s.rir !== null && s.rir !== undefined ? ` RIR${s.rir}` : ''}
                      {s.rpe !== null && s.rpe !== undefined ? ` RPE${s.rpe}` : ''}
                      <button
                        type="button"
                        onClick={() => setSets(prev => prev.filter((_, i) => i !== globalIdx))}
                        className="ml-0.5 text-zinc-500 hover:text-red-400 font-bold"
                        title="Eliminar serie"
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            <p className="text-xs mt-3 text-emerald-400 font-medium">
              {effectiveSets.length} / {ex.series_esperadas} efectivas completadas
              {aproxSets.length > 0 && <span className="text-amber-400 ml-2">({aproxSets.length} aprox.)</span>}
            </p>
          </div>
          );
        })}
        <button disabled={mutation.isPending} onClick={handleFinish} className="w-full mt-8 bg-blue-600 hover:bg-blue-500 text-white font-black py-4 rounded-xl shadow-xl shadow-blue-500/20 transition-all text-lg uppercase tracking-wider disabled:opacity-50">
          {mutation.isPending ? 'Procesando...' : 'Finalizar y Sincronizar'}
        </button>
      </div>
      
      {showPostModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl my-auto">
            <h3 className="text-xl font-black text-white uppercase tracking-tight mb-1">Cierre de Entrenamiento</h3>
            <p className="text-xs text-zinc-400 mb-5">Contale a tu entrenador cómo te sentiste hoy.</p>

            <div className="mb-5">
              <div className="flex justify-between items-center mb-2">
                <label className="text-xs font-bold uppercase text-zinc-300">Esfuerzo Global de la Sesión (sRPE)</label>
                <span className="text-sm font-black text-emerald-400">{srpe} / 10</span>
              </div>
              <div className="grid grid-cols-10 gap-1">
                {[1,2,3,4,5,6,7,8,9,10].map(n => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSrpe(n)}
                    className={`py-2 rounded-lg text-xs font-black border transition-all ${
                      srpe === n
                        ? (n >= 9 ? 'bg-red-500 text-white border-red-400' : n >= 7 ? 'bg-amber-500 text-black border-amber-400' : 'bg-emerald-500 text-black border-emerald-400')
                        : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-zinc-600'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-[10px] text-zinc-500 mt-1">
                <span>Muy liviano</span>
                <span>Exigente</span>
                <span>Máximo esfuerzo</span>
              </div>
            </div>

            <div className="mb-5 p-3.5 rounded-xl border border-zinc-800 bg-zinc-950">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs font-bold text-zinc-200">¿Sentiste alguna molestia o dolor hoy?</span>
                <input
                  type="checkbox"
                  checked={reportoMolestia}
                  onChange={(e) => setReportoMolestia(e.target.checked)}
                  className="w-4 h-4 accent-amber-500"
                />
              </label>

              {reportoMolestia && (
                <div className="mt-4 space-y-3 pt-3 border-t border-zinc-800">
                  <div>
                    <p className="text-[11px] font-bold text-zinc-400 uppercase mb-1.5">Zona afectada</p>
                    <div className="flex flex-wrap gap-1.5">
                      {BODY_ZONES.map(zone => {
                        const active = molestiaZonas.includes(zone);
                        return (
                          <button
                            key={zone}
                            type="button"
                            onClick={() => setMolestiaZonas(prev => active ? prev.filter(z => z !== zone) : [...prev, zone])}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                              active ? 'bg-amber-500/20 border-amber-500 text-amber-300' : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                            }`}
                          >
                            {zone}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-bold text-zinc-400 uppercase">Intensidad de molestia</span>
                      <span className="font-black text-amber-400">{molestiaIntensidad}/10</span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="10"
                      value={molestiaIntensidad}
                      onChange={(e) => setMolestiaIntensidad(parseInt(e.target.value))}
                      className="w-full accent-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-zinc-400 uppercase block mb-1">¿En qué ejercicio?</label>
                    <select
                      value={molestiaEjercicioId}
                      onChange={(e) => setMolestiaEjercicioId(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white outline-none"
                    >
                      <option value="">General / No especificado</option>
                      {(currentDay?.ejercicios || []).map(ex => (
                        <option key={ex.id_rutina_ejercicio} value={ex.id_ejercicio}>
                          {ex.ejercicio?.nombre || 'Ejercicio'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <textarea
                    rows={2}
                    value={molestiaDetalle}
                    onChange={(e) => setMolestiaDetalle(e.target.value)}
                    placeholder="Describí brevemente qué sentiste (ej: pinchazo al bajar en el press)..."
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
              )}
            </div>

            <div className="mb-5">
              <label className="text-xs font-bold uppercase text-zinc-400 block mb-1.5">Comentarios libres de la sesión (Opcional)</label>
              <textarea
                rows={3}
                value={comentarioAlumno}
                onChange={(e) => setComentarioAlumno(e.target.value)}
                placeholder="¿Cómo te sentiste de energía, técnica o carga hoy?"
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 rounded-xl p-3 text-sm text-white outline-none"
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowPostModal(false)}
                className="flex-1 py-3 rounded-xl border border-zinc-700 text-zinc-300 font-bold text-sm hover:bg-zinc-800"
              >
                Volver
              </button>
              <button
                type="button"
                disabled={mutation.isPending}
                onClick={confirmFinishSession}
                className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm uppercase tracking-wider shadow-lg shadow-blue-500/20 disabled:opacity-50"
              >
                {mutation.isPending ? 'Guardando...' : 'Confirmar y Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showConfetti && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <Confetti width={window.innerWidth} height={window.innerHeight} recycle={false} numberOfPieces={500} />
          <div className="bg-zinc-900 border-2 border-amber-500 rounded-3xl p-8 max-w-sm text-center shadow-[0_0_50px_rgba(245,158,11,0.5)] transform scale-110 transition-transform">
            <div className="text-6xl mb-4">🏆</div>
            <h2 className="text-2xl font-black text-amber-400 mb-2 uppercase tracking-widest">¡NUEVO PR!</h2>
            <p className="text-zinc-300 font-medium mb-4">¡Felicitaciones! Has roto tus propias marcas en:</p>
            <div className="flex flex-wrap justify-center gap-2 mb-6">
              {prs.map(pr => (
                <span key={pr} className="bg-amber-500/20 text-amber-300 px-3 py-1 rounded-lg text-sm font-bold border border-amber-500/30">
                  {pr}
                </span>
              ))}
            </div>
            <p className="text-xs text-zinc-500">Guardando tu progreso glorioso...</p>
          </div>
        </div>
      )}

      {demoExercise && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl w-full max-w-2xl overflow-hidden flex flex-col shadow-2xl">
            <div className="flex justify-between items-center p-4 border-b border-zinc-800 bg-zinc-900/50">
              <h3 className="font-black text-white uppercase tracking-tight truncate pr-4">{demoExercise.nombre}</h3>
              <button onClick={() => setDemoExercise(null)} className="text-zinc-500 hover:text-white p-1">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6 bg-zinc-950 flex flex-col items-center justify-center min-h-[300px]">
              {demoExercise.url_gif ? (
                <div className="w-full max-w-sm aspect-square bg-black rounded-lg overflow-hidden border border-zinc-800 flex items-center justify-center relative">
                  <img 
                    src={demoExercise.url_gif} 
                    alt={demoExercise.nombre} 
                    className="w-full h-full object-contain" 
                    onError={(e) => {
                      e.target.style.display = 'none';
                      e.target.nextElementSibling.style.display = 'flex';
                    }}
                  />
                  <div className="fallback-icon absolute inset-0 bg-zinc-900 hidden flex-col items-center justify-center p-8">
                    <span className="text-sm text-zinc-500 font-bold uppercase text-center leading-tight">Sin Imagen Disponible</span>
                  </div>
                </div>
              ) : demoExercise.url_media ? (
                <div className="w-full aspect-video rounded-lg overflow-hidden border border-zinc-800 bg-black flex flex-col items-center justify-center">
                  {getYouTubeEmbedUrl(demoExercise.url_media) !== demoExercise.url_media ? (
                    <iframe 
                      width="100%" 
                      height="100%" 
                      src={getYouTubeEmbedUrl(demoExercise.url_media)} 
                      title="YouTube video player" 
                      frameBorder="0" 
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                      allowFullScreen
                    ></iframe>
                  ) : (
                    <div className="flex flex-col items-center gap-4 text-center p-6">
                      <span className="text-zinc-400 text-sm">El entrenador proporcionó un enlace externo para este ejercicio.</span>
                      <a href={demoExercise.url_media} target="_blank" rel="noopener noreferrer" className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg uppercase tracking-widest text-xs transition-colors">
                        Abrir Enlace Externo 🚀
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-full max-w-sm aspect-square bg-zinc-900 border border-zinc-800 rounded-2xl flex items-center justify-center p-8">
                  <ExerciseAnimations exerciseName={demoExercise.nombre} />
                </div>
              )}
              {demoExercise.descripcion && (
                <p className="mt-6 text-zinc-400 text-sm text-center italic">{demoExercise.descripcion}</p>
              )}
            </div>
            <div className="p-4 border-t border-zinc-800 bg-zinc-900/50 text-center">
              <button onClick={() => setDemoExercise(null)} className="w-full sm:w-auto px-8 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg uppercase tracking-widest text-xs transition-colors">
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
