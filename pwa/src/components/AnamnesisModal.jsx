import React, { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X, ClipboardCheck } from 'lucide-react';
import { api } from '../services/api.js';
import { useModal } from './ModalProvider.jsx';

export default function AnamnesisModal({ config, onClose, onSaved }) {
  const queryClient = useQueryClient();
  const modal = useModal();
  const campos = config?.campos_base || {};
  const extras = config?.preguntas_extra || [];

  const { data: existing } = useQuery({
    queryKey: ['myAnamnesis'],
    queryFn: () => api.get('/api/v1/students/me/anamnesis').catch(() => null),
  });

  const [form, setForm] = useState({
    objetivo_principal: '',
    experiencia_previa: '',
    dias_disponibles: 3,
    lesiones_o_molestias: '',
    habitos_sueno_estres: '',
    comentario_libre: '',
    respuestas_personalizadas: {},
  });

  useEffect(() => {
    if (existing) {
      setForm({
        objetivo_principal: existing.objetivo_principal || '',
        experiencia_previa: existing.experiencia_previa || '',
        dias_disponibles: existing.dias_disponibles ?? 3,
        lesiones_o_molestias: existing.lesiones_o_molestias || '',
        habitos_sueno_estres: existing.habitos_sueno_estres || '',
        comentario_libre: existing.comentario_libre || '',
        respuestas_personalizadas: existing.respuestas_personalizadas || {},
      });
    }
  }, [existing]);

  const mutation = useMutation({
    mutationFn: (payload) => api.put('/api/v1/students/me/anamnesis', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['studentAssessmentConfig'] });
      queryClient.invalidateQueries({ queryKey: ['myAnamnesis'] });
      modal.alert('¡Ficha inicial guardada! Tu entrenador ya puede ver tus respuestas.');
      if (onSaved) onSaved();
      onClose();
    },
    onError: (err) => modal.alert('Error al guardar: ' + err.message),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    mutation.mutate({
      ...form,
      dias_disponibles: form.dias_disponibles ? parseInt(form.dias_disponibles, 10) : null,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-xl p-6 shadow-2xl my-auto flex flex-col gap-4"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-500/15 text-blue-400">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white uppercase tracking-tight">Valoración Inicial (Anamnesis)</h3>
              <p className="text-xs text-zinc-400">Contale a tu entrenador tu punto de partida y tus necesidades.</p>
            </div>
          </div>
          {!config?.obligatorio && (
            <button type="button" onClick={onClose} className="text-zinc-500 hover:text-white p-1">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex flex-col gap-3.5 max-h-[65vh] overflow-y-auto pr-1">
          {campos.objetivo_principal?.activo !== false && (
            <div>
              <label className="text-xs font-bold text-zinc-300 block mb-1">
                {campos.objetivo_principal?.label || '¿Cuál es tu objetivo principal?'}
              </label>
              <input
                type="text"
                value={form.objetivo_principal}
                onChange={(e) => setForm({ ...form, objetivo_principal: e.target.value })}
                placeholder="Ej: Ganar masa muscular, bajar grasa, rendir más en fútbol..."
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-blue-500 rounded-xl px-3 py-2 text-sm text-white outline-none"
              />
            </div>
          )}

          {campos.experiencia_previa?.activo !== false && (
            <div>
              <label className="text-xs font-bold text-zinc-300 block mb-1">
                {campos.experiencia_previa?.label || '¿Cuál es tu experiencia entrenando?'}
              </label>
              <input
                type="text"
                value={form.experiencia_previa}
                onChange={(e) => setForm({ ...form, experiencia_previa: e.target.value })}
                placeholder="Ej: Principiante, 1 año en gimnasio, dejé hace 6 meses..."
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-blue-500 rounded-xl px-3 py-2 text-sm text-white outline-none"
              />
            </div>
          )}

          {campos.dias_disponibles?.activo !== false && (
            <div>
              <label className="text-xs font-bold text-zinc-300 block mb-1">
                {campos.dias_disponibles?.label || '¿Cuántos días por semana podés entrenar?'}
              </label>
              <select
                value={form.dias_disponibles}
                onChange={(e) => setForm({ ...form, dias_disponibles: e.target.value })}
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-blue-500 rounded-xl px-3 py-2 text-sm text-white outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 7].map(d => (
                  <option key={d} value={d}>{d} {d === 1 ? 'día' : 'días'} por semana</option>
                ))}
              </select>
            </div>
          )}

          {campos.lesiones_o_molestias?.activo !== false && (
            <div>
              <label className="text-xs font-bold text-amber-300 block mb-1">
                {campos.lesiones_o_molestias?.label || '¿Tenés lesiones, dolores o cirugías previas?'}
              </label>
              <textarea
                rows={2}
                value={form.lesiones_o_molestias}
                onChange={(e) => setForm({ ...form, lesiones_o_molestias: e.target.value })}
                placeholder="Ej: Molestia en hombro derecho al hacer press, hernia lumbar, o 'Ninguna'..."
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-amber-500 rounded-xl px-3 py-2 text-sm text-white outline-none"
              />
            </div>
          )}

          {campos.habitos_sueno_estres?.activo !== false && (
            <div>
              <label className="text-xs font-bold text-zinc-300 block mb-1">
                {campos.habitos_sueno_estres?.label || '¿Cómo dormís y qué nivel de estrés manejás?'}
              </label>
              <input
                type="text"
                value={form.habitos_sueno_estres}
                onChange={(e) => setForm({ ...form, habitos_sueno_estres: e.target.value })}
                placeholder="Ej: Duermo 7h, trabajo sentado todo el día, estrés medio..."
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-blue-500 rounded-xl px-3 py-2 text-sm text-white outline-none"
              />
            </div>
          )}

          {extras.map(q => {
            const val = form.respuestas_personalizadas?.[q.id] ?? '';
            const setVal = (v) => setForm(prev => ({
              ...prev,
              respuestas_personalizadas: { ...prev.respuestas_personalizadas, [q.id]: v },
            }));
            return (
              <div key={q.id}>
                <label className="text-xs font-bold text-zinc-300 block mb-1">{q.label}</label>
                {q.tipo === 'escala_1_5' ? (
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map(n => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setVal(n)}
                        className={`flex-1 py-2 rounded-lg text-xs font-black border ${val === n ? 'bg-blue-600 text-white border-blue-500' : 'bg-zinc-950 text-zinc-400 border-zinc-800'}`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                ) : q.tipo === 'si_no' ? (
                  <div className="flex gap-2">
                    {['Sí', 'No'].map(opt => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setVal(opt)}
                        className={`flex-1 py-2 rounded-lg text-xs font-bold border ${val === opt ? 'bg-blue-600 text-white border-blue-500' : 'bg-zinc-950 text-zinc-400 border-zinc-800'}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : q.tipo === 'opcion_multiple' ? (
                  <select
                    value={val}
                    onChange={(e) => setVal(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white outline-none"
                  >
                    <option value="">Seleccionar...</option>
                    {(q.opciones || '').split(',').map(o => o.trim()).filter(Boolean).map(opt => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={val}
                    onChange={(e) => setVal(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 focus:border-blue-500 rounded-xl px-3 py-2 text-sm text-white outline-none"
                  />
                )}
              </div>
            );
          })}

          {campos.comentario_libre?.activo !== false && (
            <div>
              <label className="text-xs font-bold text-indigo-300 block mb-1">
                {campos.comentario_libre?.label || 'Espacio libre para expresarte'}
              </label>
              <textarea
                rows={3}
                value={form.comentario_libre}
                onChange={(e) => setForm({ ...form, comentario_libre: e.target.value })}
                placeholder="Contale lo que quieras a tu entrenador: qué ejercicios disfrutás, miedos, expectativas..."
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm text-white outline-none"
              />
            </div>
          )}
        </div>

        <div className="flex gap-3 pt-2 border-t border-zinc-800">
          {!config?.obligatorio && (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-zinc-700 text-zinc-300 font-bold text-xs hover:bg-zinc-800"
            >
              Más tarde
            </button>
          )}
          <button
            type="submit"
            disabled={mutation.isPending}
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase tracking-wider disabled:opacity-50"
          >
            {mutation.isPending ? 'Guardando...' : 'Guardar Ficha Inicial'}
          </button>
        </div>
      </form>
    </div>
  );
}
