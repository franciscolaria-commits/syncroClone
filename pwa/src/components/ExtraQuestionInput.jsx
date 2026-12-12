import React from 'react';

export default function ExtraQuestionInput({ question, value, onChange, accent = 'emerald' }) {
  const activeClass =
    accent === 'blue'
      ? 'bg-blue-600 text-white border-blue-500'
      : 'bg-emerald-500 text-black border-emerald-400';

  const focusBorder =
    accent === 'blue' ? 'focus:border-blue-500' : 'focus:border-emerald-500';

  return (
    <div>
      <label className="text-xs font-bold text-zinc-300 block mb-1.5">{question.label}</label>
      {question.tipo === 'escala_1_5' ? (
        <div className="grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              className={`py-2 rounded-lg text-xs font-black border transition-all ${
                Number(value) === n
                  ? activeClass
                  : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-zinc-600'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      ) : question.tipo === 'si_no' ? (
        <div className="grid grid-cols-2 gap-2">
          {['Sí', 'No'].map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={`py-2 rounded-lg text-xs font-bold border transition-all ${
                value === opt
                  ? activeClass
                  : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-zinc-600'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      ) : question.tipo === 'opcion_multiple' ? (
        <select
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full bg-zinc-950 border border-zinc-800 ${focusBorder} rounded-xl px-3 py-2 text-xs text-white outline-none`}
        >
          <option value="">Seleccionar...</option>
          {(question.opciones || '')
            .split(',')
            .map((o) => o.trim())
            .filter(Boolean)
            .map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
        </select>
      ) : (
        <input
          type="text"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full bg-zinc-950 border border-zinc-800 ${focusBorder} rounded-xl px-3 py-2 text-xs text-white outline-none`}
        />
      )}
    </div>
  );
}
