import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { api } from '../services/api.js';

const BODY_ZONES = ['Hombro', 'Espalda baja', 'Rodilla', 'Cuello', 'Muñeca', 'Cadera', 'Tobillo', 'Otro'];

const METRIC_META = {
  energia: { label: 'Energía física', low: 'Agotado', high: 'A tope', inverted: false },
  sueno: { label: 'Calidad de sueño', low: 'Dormí mal', high: 'Descansado', inverted: false },
  estres: { label: 'Nivel de estrés', low: 'Relajado', high: 'Muy estresado', inverted: true },
  dolor_muscular: { label: 'Dolor / Fatiga muscular', low: 'Sin dolor', high: 'Muy cargado', inverted: true },
};

export default function PreWorkoutCheckinModal({ config, onProceed, onCancel }) {
  const activeMetrics = config?.metricas_estandar || ['energia', 'sueno', 'estres', 'dolor_muscular'];
  const extras = config?.preguntas_extra || [];

  const [values, setValues] = useState({ energia: 4, sueno: 4, estres: 2, dolor_muscular: 2 });
  const [tieneMolestia, setTieneMolestia] = useState(false);
  const [zonasMolestia, setZonasMolestia] = useState([]);
  const [comentario, setComentario] = useState('');
  const [respuestasExtra, setRespuestasExtra] = useState({});

  const computeLiveReadiness = () => {
    const scores = [];
    if (activeMetrics.includes('energia')) scores.push(values.energia);
    if (activeMetrics.includes('sueno')) scores.push(values.sueno);
    if (activeMetrics.includes('estres')) scores.push(6 - values.estres);
    if (activeMetrics.includes('dolor_muscular')) scores.push(6 - values.dolor_muscular);
    if (scores.length === 0) return null;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    return Math.round(((avg - 1) / 4) * 100);
  };

  const readiness = computeLiveReadiness();

  const mutation = useMutation({
    mutationFn: (payload) => api.post('/api/v1/students/me/pre-checkin', payload),
    onSuccess: () => onProceed(),
    onError: () => onProceed(), // Si falla red, no bloqueamos el entrenamiento
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    mutation.mutate({
      energia: activeMetrics.includes('energia') ? values.energia : null,
      sueno: activeMetrics.includes('sueno') ? values.sueno : null,
      estres: activeMetrics.includes('estres') ? values.estres : null,
      dolor_muscular: activeMetrics.includes('dolor_muscular') ? values.dolor_muscular : null,
      tiene_molestia: tieneMolestia,
      zonas_molestia: tieneMolestia ? zonasMolestia : [],
      comentario_libre: comentario.trim() || null,
      respuestas_extra: respuestasExtra,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-md p-6 shadow-2xl my-auto flex flex-col gap-4"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-white uppercase tracking-tight">Check-in Pre-Entreno</h3>
              <p className="text-[11px] text-zinc-400">¿Cómo llegás hoy antes de entrenar?</p>
            </div>
          </div>
          {readiness !== null && (
            <div className="text-right">
              <span className="text-[10px] uppercase text-zinc-500 font-bold block">Readiness</span>
              <span className={`text-lg font-black ${readiness >= 70 ? 'text-emerald-400' : readiness >= 45 ? 'text-amber-400' : 'text-red-400'}`}>
                {readiness}%
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3.5 max-h-[60vh] overflow-y-auto pr-1">
          {activeMetrics.map(key => {
            const meta = METRIC_META[key];
            if (!meta) return null;
            return (
              <div key={key} className="bg-zinc-950 p-3 rounded-xl border border-zinc-800">
                <div className="flex justify-between text-xs font-bold text-zinc-200 mb-2">
                  <span>{meta.label}</span>
                  <span className="text-emerald-400">{values[key]}/5</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map(n => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setValues(prev => ({ ...prev, [key]: n }))}
                      className={`py-2 rounded-lg text-xs font-black border transition-all ${
                        values[key] === n
                          ? 'bg-emerald-500 text-black border-emerald-400'
                          : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between text-[10px] text-zinc-500 mt-1">
                  <span>{meta.low}</span>
                  <span>{meta.high}</span>
                </div>
              </div>
            );
          })}

          {config?.permitir_molestia !== false && (
            <div className="bg-zinc-950 p-3 rounded-xl border border-zinc-800">
              <label className="flex items-center justify-between cursor-pointer text-xs font-bold text-zinc-200">
                <span>¿Traés alguna molestia o dolor previo hoy?</span>
                <input
                  type="checkbox"
                  checked={tieneMolestia}
                  onChange={(e) => setTieneMolestia(e.target.checked)}
                  className="accent-amber-500 w-4 h-4"
                />
              </label>
              {tieneMolestia && (
                <div className="flex flex-wrap gap-1.5 mt-3 pt-2 border-t border-zinc-800">
                  {BODY_ZONES.map(z => {
                    const active = zonasMolestia.includes(z);
                    return (
                      <button
                        key={z}
                        type="button"
                        onClick={() => setZonasMolestia(prev => active ? prev.filter(x => x !== z) : [...prev, z])}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${active ? 'bg-amber-500/20 border-amber-500 text-amber-300' : 'bg-zinc-900 border-zinc-800 text-zinc-400'}`}
                      >
                        {z}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {extras.map(q => (
            <div key={q.id}>
              <label className="text-xs font-bold text-zinc-300 block mb-1">{q.label}</label>
              <input
                type="text"
                value={respuestasExtra[q.id] || ''}
                onChange={(e) => setRespuestasExtra(prev => ({ ...prev, [q.id]: e.target.value }))}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none"
              />
            </div>
          ))}

          {config?.permitir_texto_libre !== false && (
            <div>
              <label className="text-xs font-bold text-zinc-400 block mb-1">¿Algo para contarle a tu entrenador? (Opcional)</label>
              <textarea
                rows={2}
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
                placeholder="Ej: Dormí poco pero con ganas / vengo cansado de la facu..."
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
              />
            </div>
          )}
        </div>

        <div className="flex gap-2.5 pt-2 border-t border-zinc-800">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2.5 rounded-xl border border-zinc-800 text-zinc-400 text-xs font-bold hover:text-white"
          >
            Cancelar
          </button>
          {!config?.obligatorio && (
            <button
              type="button"
              onClick={onProceed}
              className="px-3 py-2.5 rounded-xl border border-zinc-700 text-zinc-300 text-xs font-bold hover:bg-zinc-800"
            >
              Saltar hoy
            </button>
          )}
          <button
            type="submit"
            disabled={mutation.isPending}
            className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase tracking-wider disabled:opacity-50"
          >
            {mutation.isPending ? 'Iniciando...' : 'Empezar a Entrenar →'}
          </button>
        </div>
      </form>
    </div>
  );
}
