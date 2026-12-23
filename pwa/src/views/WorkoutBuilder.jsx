import React, { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api.js';
import { useModal } from '../components/ModalProvider.jsx';

export default function WorkoutBuilder({ initialData, highlightExerciseId, onClose, onSaveSuccess }) {
  const { data: exercisesCatalog = [] } = useQuery({
    queryKey: ['exercises'],
    queryFn: () => api.get("/api/v1/exercises"),
  });
  const { data: coachConfig } = useQuery({
    queryKey: ['coachTrainingConfig'],
    queryFn: () => api.get("/api/v1/coaches/training-config").catch(() => null),
  });
  const catalogNameById = useMemo(() => {
    const map = new Map();
    for (const item of exercisesCatalog) {
      if (item?.id_ejercicio && item?.nombre) {
        map.set(String(item.id_ejercicio), item.nombre);
      }
    }
    return map;
  }, [exercisesCatalog]);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const categories = ['Todos', 'Pecho', 'Espalda', 'Piernas', 'Hombros', 'Brazos', 'Core', 'General'];
  const modal = useModal();
  
  // Si tenemos initialData, inicializamos con esos datos. Si no, datos por defecto.
  const [routineName, setRoutineName] = useState(initialData ? initialData.nombre_rutina : 'Mi Nueva Rutina');
  const [frecuenciaSemanal, setFrecuenciaSemanal] = useState(initialData?.frecuencia_semanal || 3);
  
  const hasAdvancedInInitial = useMemo(() => {
    if (!initialData?.dias) return false;
    return initialData.dias.some(d =>
      (d.ejercicios || []).some(ex =>
        (ex.series_aproximacion && Number(ex.series_aproximacion) > 0) ||
        Boolean(ex.detalle_aproximacion && String(ex.detalle_aproximacion).trim()) ||
        Boolean(ex.tipo_intensidad) ||
        (ex.valor_intensidad_objetivo !== null && ex.valor_intensidad_objetivo !== undefined && ex.valor_intensidad_objetivo !== '') ||
        (ex.reps_min !== null && ex.reps_min !== undefined && ex.reps_min !== '') ||
        (ex.reps_max !== null && ex.reps_max !== undefined && ex.reps_max !== '')
      )
    );
  }, [initialData]);

  const [advancedMode, setAdvancedMode] = useState(hasAdvancedInInitial);

  useEffect(() => {
    if (hasAdvancedInInitial) {
      setAdvancedMode(true);
    }
  }, [hasAdvancedInInitial]);

  useEffect(() => {
    if (!hasAdvancedInInitial && coachConfig?.config_entrenamiento) {
      const cfg = coachConfig.config_entrenamiento;
      if (cfg.usar_aproximaciones || (cfg.escala_intensidad_default && cfg.escala_intensidad_default !== 'ninguna')) {
        setAdvancedMode(true);
      }
    }
  }, [coachConfig, hasAdvancedInInitial]);

  const initialDays = initialData && initialData.dias ? initialData.dias.map((d, dIdx) => ({
    id: d.id_dia || `dia-${dIdx}`,
    name: d.nombre_dia,
    exercises: d.ejercicios.map((ex, exIdx) => ({
      localId: ex.id_rutina_ejercicio || `ex-${dIdx}-${exIdx}`,
      id_ejercicio: ex.id_ejercicio,
      nombre: ex.ejercicio?.nombre || catalogNameById.get(String(ex.id_ejercicio)) || '',
      series_esperadas: ex.series_esperadas,
      reps_esperadas: ex.reps_esperadas,
      descanso_segundos: ex.descanso_segundos ?? 60,
      nota_entrenador: ex.nota_entrenador || '',
      series_aproximacion: ex.series_aproximacion || 0,
      detalle_aproximacion: ex.detalle_aproximacion || '',
      reps_min: ex.reps_min ?? '',
      reps_max: ex.reps_max ?? '',
      tipo_intensidad: ex.tipo_intensidad || '',
      valor_intensidad_objetivo: ex.valor_intensidad_objetivo ?? ''
    }))
  })) : [
    { id: 'dia-1', name: 'Día 1 (Ej: Piernas)', exercises: [] }
  ];

  const [days, setDays] = useState(initialDays);

  // Completar nombres desde el catálogo cuando termina de cargar si algún ejercicio venía sin objeto anidado
  useEffect(() => {
    if (catalogNameById.size === 0) return;
    setDays(prevDays => {
      let changed = false;
      const nextDays = prevDays.map(day => ({
        ...day,
        exercises: day.exercises.map(ex => {
          if (!ex.nombre && catalogNameById.has(String(ex.id_ejercicio))) {
            changed = true;
            return { ...ex, nombre: catalogNameById.get(String(ex.id_ejercicio)) };
          }
          return ex;
        })
      }));
      return changed ? nextDays : prevDays;
    });
  }, [catalogNameById]);

  const [loading, setLoading] = useState(false);

  const addDay = () => {
    setDays([...days, { id: `dia-${Date.now()}`, name: `Día ${days.length + 1}`, exercises: [] }]);
  };

  const updateDayName = (dayIndex, newName) => {
    const updated = [...days];
    updated[dayIndex].name = newName;
    setDays(updated);
  };

  const removeDay = (dayIndex) => {
    const updated = days.filter((_, idx) => idx !== dayIndex);
    setDays(updated);
  };

  const addExerciseToDay = (dayIndex, exerciseFromCatalog) => {
    const defaultScale = coachConfig?.config_entrenamiento?.escala_intensidad_default;
    const defaultTipoIntensidad = defaultScale && defaultScale !== 'ninguna' ? defaultScale : '';
    const updated = [...days];
    updated[dayIndex].exercises.push({
      localId: `ex-${Date.now()}`,
      id_ejercicio: exerciseFromCatalog.id_ejercicio,
      nombre: exerciseFromCatalog.nombre,
      series_esperadas: 4,
      reps_esperadas: 10,
      descanso_segundos: 60,
      nota_entrenador: '',
      series_aproximacion: coachConfig?.config_entrenamiento?.usar_aproximaciones ? 2 : 0,
      detalle_aproximacion: '',
      reps_min: '',
      reps_max: '',
      tipo_intensidad: defaultTipoIntensidad,
      valor_intensidad_objetivo: defaultTipoIntensidad === 'rir' ? 2 : (defaultTipoIntensidad === 'rpe' ? 8 : '')
    });
    setDays(updated);
  };

  const updateExercise = (dayIndex, exIndex, field, value) => {
    const updated = [...days];
    updated[dayIndex].exercises[exIndex][field] = value;
    setDays(updated);
  };

  const removeExercise = (dayIndex, exIndex) => {
    const updated = [...days];
    updated[dayIndex].exercises = updated[dayIndex].exercises.filter((_, idx) => idx !== exIndex);
    setDays(updated);
  };

  const handleSave = async () => {
    const trimmedName = (routineName || '').trim();
    if (!trimmedName) {
      await modal.alert("Por favor ingresa un nombre para la rutina.");
      return;
    }

    if (!days || days.length === 0) {
      await modal.alert("Debes agregar al menos un día a la rutina.");
      return;
    }

    const totalExercises = days.reduce((acc, d) => acc + (d.exercises ? d.exercises.length : 0), 0);
    if (totalExercises === 0) {
      await modal.alert("Por favor agrega al menos un ejercicio a la rutina antes de guardar.");
      return;
    }

    try {
      setLoading(true);
      // Preparar payload para la API (Schemas: RutinaCreate, RutinaDiaCreate, RutinaEjercicioCreate)
      const payload = {
        nombre_rutina: trimmedName,
        frecuencia_semanal: parseInt(frecuenciaSemanal) || 3,
        dias: days.map((day, dIndex) => ({
          nombre_dia: (day.name || '').trim() || `Día ${dIndex + 1}`,
          orden: dIndex + 1,
          ejercicios: (day.exercises || []).map((ex, exIndex) => ({
            id_ejercicio: ex.id_ejercicio,
            series_esperadas: parseInt(ex.series_esperadas) || 1,
            reps_esperadas: parseInt(ex.reps_esperadas) || 1,
            descanso_segundos: ex.descanso_segundos !== '' && ex.descanso_segundos !== null && ex.descanso_segundos !== undefined
              ? Math.max(0, parseInt(ex.descanso_segundos, 10) || 0)
              : null,
            nota_entrenador: ex.nota_entrenador || null,
            series_aproximacion: parseInt(ex.series_aproximacion) || 0,
            detalle_aproximacion: ex.detalle_aproximacion?.trim() || null,
            reps_min: ex.reps_min ? parseInt(ex.reps_min) : null,
            reps_max: ex.reps_max ? parseInt(ex.reps_max) : null,
            tipo_intensidad: ex.tipo_intensidad || null,
            valor_intensidad_objetivo: ex.tipo_intensidad && ex.valor_intensidad_objetivo !== '' && ex.valor_intensidad_objetivo !== null
              ? parseFloat(ex.valor_intensidad_objetivo)
              : null,
            orden: exIndex + 1
          }))
        }))
      };

      if (initialData && initialData.id_rutina) {
        // Modo Edición Inmutable (PUT)
        await api.put(`/api/v1/routines/${initialData.id_rutina}`, payload);
        await modal.alert("¡Rutina editada con éxito! Se ha generado una nueva versión inmutable.");
      } else {
        // Modo Creación (POST)
        await api.post("/api/v1/routines", payload);
        await modal.alert("¡Rutina creada y guardada con éxito!");
      }
      onSaveSuccess();
    } catch (err) {
      await modal.alert(`Error al guardar: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#09090b] overflow-y-auto flex flex-col">
      {/* Header Fijo */}
      <div className="sticky top-0 z-10 glass-card border-b border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-4">
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-zinc-800 text-zinc-400 transition-all shrink-0">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </button>
          <div className="flex-1">
            <h1 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-indigo-300 bg-clip-text text-transparent truncate">Workout Builder</h1>
            <p className="text-xs text-zinc-400 truncate">Creación de estructura jerárquica inmutable</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setAdvancedMode(v => !v)}
            className={`px-3 py-2 rounded-xl border text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 shrink-0 ${
              advancedMode
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-400'
                : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200'
            }`}
            title="Activa aproximaciones, rango de reps y RIR/RPE opcionales"
          >
            <span className={`w-2 h-2 rounded-full ${advancedMode ? 'bg-emerald-400' : 'bg-zinc-600'}`} />
            {advancedMode ? 'Modo Pro: ON' : 'Modo Clásico'}
          </button>
          <input 
            type="text" 
            value={routineName} 
            onChange={(e) => setRoutineName(e.target.value)}
            className="bg-zinc-900 border border-zinc-700 text-sm font-bold text-white px-4 py-2 rounded-xl focus:border-blue-500 outline-none flex-1 sm:flex-none sm:w-64 min-w-0"
            placeholder="Nombre de Rutina"
          />
          <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 shrink-0">
            <span className="text-xs font-bold text-zinc-400 uppercase">Días/Sem:</span>
            <select
              value={frecuenciaSemanal}
              onChange={(e) => setFrecuenciaSemanal(e.target.value)}
              className="bg-transparent text-white font-bold text-sm outline-none cursor-pointer"
            >
              {[1, 2, 3, 4, 5, 6, 7].map(num => (
                <option key={num} value={num} className="bg-zinc-900">{num}</option>
              ))}
            </select>
          </div>
          <button 
            onClick={handleSave} 
            disabled={loading}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 font-bold text-sm shadow-lg shadow-blue-500/20 disabled:opacity-50 shrink-0"
          >
            {loading ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>

      <div className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-4 gap-6 max-w-[1600px] mx-auto w-full">
        
        {/* Catálogo lateral izquierdo */}
        <div className="lg:col-span-1 glass-card rounded-2xl p-4 flex flex-col gap-4 h-[500px] lg:h-[calc(100vh-120px)] relative lg:sticky lg:top-24 mb-6 lg:mb-0 border-2 border-emerald-500/20 lg:border-zinc-800/50">
          <h2 className="text-sm font-bold text-emerald-400 lg:text-zinc-100 uppercase tracking-wider">Catálogo de Ejercicios</h2>
          
          <input 
            type="text" 
            placeholder="🔍 Buscar ejercicio..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-sm text-zinc-200 outline-none focus:border-blue-500"
          />

          <div className="flex flex-wrap gap-2 pb-2">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-all ${selectedCategory === cat ? 'bg-blue-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'}`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto pr-2 flex flex-col gap-3">
            {exercisesCatalog
              .filter(ex => selectedCategory === 'Todos' || ex.categoria === selectedCategory)
              .filter(ex => ex.nombre.toLowerCase().includes(searchTerm.toLowerCase()))
              .map(ex => (
              <div key={ex.id_ejercicio} className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl hover:border-blue-500/50 transition-all flex flex-col gap-2">
                <div className="flex items-start gap-3 relative">
                  <div>
                    <p className="text-sm font-semibold text-zinc-200 leading-tight">{ex.nombre}</p>
                    <span className="text-[10px] font-bold text-emerald-400 uppercase">{ex.categoria || 'General'}</span>
                  </div>
                </div>
                <div className="mt-1 flex gap-2 flex-wrap">
                  {/* Botones para agregar a días específicos */}
                  {days.map((day, idx) => (
                    <button 
                      key={day.id} 
                      onClick={() => addExerciseToDay(idx, ex)}
                      className="px-2 py-1 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 text-[10px] rounded border border-blue-500/20"
                    >
                      {`+ ${day.name || 'Sin nombre'}`}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Zona central constructora */}
        <div className="lg:col-span-3 flex flex-col gap-6">
          {days.map((day, dIndex) => (
            <div key={day.id} className="glass-card rounded-2xl p-6 shadow-lg border border-zinc-800/60">
              <div className="flex items-center justify-between mb-4 border-b border-zinc-800/50 pb-4">
                <input 
                  type="text" 
                  value={day.name} 
                  onChange={(e) => updateDayName(dIndex, e.target.value)}
                  className="bg-transparent text-xl font-bold text-zinc-100 outline-none border-b border-transparent focus:border-blue-500 transition-colors w-1/2"
                />
                <button onClick={() => removeDay(dIndex)} className="text-xs text-red-400 hover:text-red-300 px-3 py-1.5 bg-red-500/10 rounded-lg">Eliminar Día</button>
              </div>

              <div className="flex flex-col gap-3">
                {day.exercises.length === 0 ? (
                  <div className="p-8 border-2 border-dashed border-zinc-800 rounded-xl text-center flex flex-col items-center justify-center gap-2">
                    <p className="text-zinc-500 text-sm font-medium">No hay ejercicios en este día</p>
                    <p className="text-zinc-600 text-xs">Usa el catálogo lateral para agregar ejercicios aquí.</p>
                  </div>
                ) : (
                  day.exercises.map((ex, exIndex) => {
                    const isHighlighted = highlightExerciseId && String(ex.id_ejercicio) === String(highlightExerciseId);
                    return (
                    <div
                      key={ex.localId}
                      className={`flex flex-col gap-3 p-4 rounded-xl relative group border transition-colors ${
                        isHighlighted
                          ? 'bg-amber-500/10 border-amber-500/70 shadow-lg shadow-amber-500/10'
                          : 'bg-zinc-900/80 border-zinc-700/50'
                      }`}
                    >
                      {isHighlighted && (
                        <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                          <span>⚠</span> El alumno reportó molestia en este ejercicio
                        </div>
                      )}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                        <div className="flex-1">
                          <p className="font-bold text-zinc-200 text-sm flex items-center gap-2">
                            <span className="text-blue-500 opacity-50 font-mono">{exIndex + 1}.</span> {ex.nombre || catalogNameById.get(String(ex.id_ejercicio)) || (exercisesCatalog.length === 0 ? 'Cargando...' : 'Ejercicio')}
                          </p>
                        </div>
                        
                        <div className="grid grid-cols-3 gap-2 w-full sm:w-auto mt-2 sm:mt-0">
                          <div className="flex flex-col">
                            <label className="text-[10px] text-zinc-500 uppercase font-bold mb-1">Series</label>
                            <input type="number" min="1" value={ex.series_esperadas} onChange={e => updateExercise(dIndex, exIndex, 'series_esperadas', e.target.value)} className="w-full sm:w-16 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm text-center text-zinc-200 focus:border-blue-500 outline-none" />
                          </div>
                          <div className="flex flex-col">
                            <label className="text-[10px] text-zinc-500 uppercase font-bold mb-1">Reps</label>
                            <input type="number" min="1" value={ex.reps_esperadas} onChange={e => updateExercise(dIndex, exIndex, 'reps_esperadas', e.target.value)} className="w-full sm:w-16 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm text-center text-zinc-200 focus:border-blue-500 outline-none" />
                          </div>
                          <div className="flex flex-col">
                            <label className="text-[10px] text-zinc-500 uppercase font-bold mb-1 truncate">Descanso (s)</label>
                            <input type="number" step="15" min="0" value={ex.descanso_segundos} onChange={e => updateExercise(dIndex, exIndex, 'descanso_segundos', e.target.value)} className="w-full sm:w-20 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm text-center text-zinc-200 focus:border-blue-500 outline-none" />
                          </div>
                        </div>

                        <div className="w-full mt-3 sm:mt-0 sm:flex-1">
                          <label className="text-[10px] text-zinc-500 uppercase font-bold mb-1 truncate">Nota de Profe (Opcional)</label>
                          <input type="text" value={ex.nota_entrenador || ''} onChange={e => updateExercise(dIndex, exIndex, 'nota_entrenador', e.target.value)} placeholder="Ej: Tira con 90kg" className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-zinc-200 focus:border-blue-500 outline-none" />
                        </div>

                        <button onClick={() => removeExercise(dIndex, exIndex)} className="p-2 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-lg sm:opacity-0 sm:group-hover:opacity-100 transition-opacity self-start sm:self-center">
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                      </div>

                      {advancedMode && (
                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-3 border-t border-zinc-800/80">
                          <div className="flex flex-col">
                            <label className="text-[10px] text-amber-400/90 uppercase font-bold mb-1">Aprox.</label>
                            <input
                              type="number"
                              min="0"
                              max="10"
                              value={ex.series_aproximacion ?? 0}
                              onChange={e => updateExercise(dIndex, exIndex, 'series_aproximacion', e.target.value)}
                              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-center text-amber-300 focus:border-amber-500 outline-none"
                            />
                          </div>
                          <div className="flex flex-col sm:col-span-2">
                            <label className="text-[10px] text-amber-400/90 uppercase font-bold mb-1">Guía Aprox. (Opcional)</label>
                            <input
                              type="text"
                              value={ex.detalle_aproximacion || ''}
                              onChange={e => updateExercise(dIndex, exIndex, 'detalle_aproximacion', e.target.value)}
                              placeholder="Ej: 50%x8, 75%x4"
                              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-200 focus:border-amber-500 outline-none"
                            />
                          </div>
                          <div className="flex flex-col">
                            <label className="text-[10px] text-emerald-400/90 uppercase font-bold mb-1">Intensidad</label>
                            <select
                              value={ex.tipo_intensidad || ''}
                              onChange={e => updateExercise(dIndex, exIndex, 'tipo_intensidad', e.target.value)}
                              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-zinc-200 focus:border-emerald-500 outline-none"
                            >
                              <option value="">Clásico</option>
                              <option value="rir">RIR</option>
                              <option value="rpe">RPE</option>
                            </select>
                          </div>
                          <div className="flex flex-col">
                            <label className="text-[10px] text-emerald-400/90 uppercase font-bold mb-1">
                              {ex.tipo_intensidad === 'rir' ? 'RIR Obj.' : ex.tipo_intensidad === 'rpe' ? 'RPE Obj.' : 'Valor Obj.'}
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              min={ex.tipo_intensidad === 'rpe' ? 5 : 0}
                              max={ex.tipo_intensidad === 'rpe' ? 10 : 6}
                              disabled={!ex.tipo_intensidad}
                              value={ex.valor_intensidad_objetivo ?? ''}
                              onChange={e => updateExercise(dIndex, exIndex, 'valor_intensidad_objetivo', e.target.value)}
                              placeholder={ex.tipo_intensidad === 'rir' ? '2' : ex.tipo_intensidad === 'rpe' ? '8' : '-'}
                              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-center text-emerald-300 disabled:opacity-40 focus:border-emerald-500 outline-none"
                            />
                          </div>
                          <div className="flex flex-col">
                            <label className="text-[10px] text-zinc-400 uppercase font-bold mb-1">Rango Reps</label>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min="1"
                                placeholder="Min"
                                value={ex.reps_min ?? ''}
                                onChange={e => updateExercise(dIndex, exIndex, 'reps_min', e.target.value)}
                                className="w-1/2 bg-zinc-950 border border-zinc-700 rounded-lg px-1.5 py-1.5 text-xs text-center text-zinc-200 outline-none"
                              />
                              <span className="text-zinc-600 text-xs">-</span>
                              <input
                                type="number"
                                min="1"
                                placeholder="Max"
                                value={ex.reps_max ?? ''}
                                onChange={e => updateExercise(dIndex, exIndex, 'reps_max', e.target.value)}
                                className="w-1/2 bg-zinc-950 border border-zinc-700 rounded-lg px-1.5 py-1.5 text-xs text-center text-zinc-200 outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                  })
                )}
              </div>
            </div>
          ))}

          <button onClick={addDay} className="py-4 border-2 border-dashed border-zinc-700 hover:border-blue-500 text-zinc-400 hover:text-blue-400 rounded-2xl flex items-center justify-center gap-2 font-bold transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" /></svg>
            Agregar Nuevo Día
          </button>
        </div>

      </div>
    </div>
  );
}
