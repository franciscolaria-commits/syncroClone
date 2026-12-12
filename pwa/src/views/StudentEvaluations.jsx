import React, { useState, useEffect, useMemo } from 'react';
import { Camera, Activity, FileText, Upload, Plus, Trash2, CheckCircle2, X } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend } from 'recharts';
import { api } from '../services/api.js';
import { DEMO_STUDENT_ID, DEMO_PHYSICAL_EVALS, DEMO_BODY_COMPS } from '../utils/onboardingDemoData.js';

const PHYS_METRICS = [
  { key: 'rm_sentadilla', label: 'Sentadilla 1RM (kg)', color: '#10b981' },
  { key: 'rm_banco', label: 'Banco 1RM (kg)', color: '#3b82f6' },
  { key: 'rm_peso_muerto', label: 'Peso Muerto 1RM (kg)', color: '#f59e0b' },
  { key: 'cmj_cm', label: 'Salto CMJ (cm)', color: '#a855f7' },
  { key: 'cooper_m', label: 'Test Cooper (m)', color: '#06b6d4' },
  { key: 'dominadas_reps', label: 'Dominadas (reps)', color: '#ec4899' },
];

const StudentEvaluations = ({ providedStudentId }) => {
  const [activeTab, setActiveTab] = useState('fisico');
  const [studentId, setStudentId] = useState(providedStudentId);
  const [userRole, setUserRole] = useState('alumno');
  
  // Data
  const [physicalEvals, setPhysicalEvals] = useState([]);
  const [bodyComps, setBodyComps] = useState([]);
  const [visuals, setVisuals] = useState([]);
  
  // Forms
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ visible_para_entrenador: true });
  const [uploading, setUploading] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [physMetric, setPhysMetric] = useState('rm_sentadilla');

  const physChartData = useMemo(() => {
    return [...physicalEvals]
      .sort((a, b) => new Date(a.fecha) - new Date(b.fecha))
      .map(ev => ({
        ...ev,
        fechaStr: new Date(ev.fecha).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }),
      }));
  }, [physicalEvals]);

  const bodyChartData = useMemo(() => {
    return [...bodyComps]
      .sort((a, b) => new Date(a.fecha) - new Date(b.fecha))
      .map(ev => ({
        ...ev,
        fechaStr: new Date(ev.fecha).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }),
      }));
  }, [bodyComps]);

  const getDelta = (arr, field) => {
    const valid = arr.filter(x => x[field] !== null && x[field] !== undefined);
    if (valid.length < 2) return null;
    const first = Number(valid[0][field]);
    const last = Number(valid[valid.length - 1][field]);
    return { first, last, diff: Number((last - first).toFixed(1)) };
  };

  useEffect(() => {
    if (providedStudentId) {
      setStudentId(providedStudentId);
      setUserRole('entrenador');
    } else {
      const userRaw = localStorage.getItem('fitness_user');
      if (userRaw) {
        try {
          const u = JSON.parse(userRaw);
          setStudentId(u.id_usuario);
          setUserRole(u.rol || 'alumno');
        } catch (e) {
          console.error(e);
        }
      }
    }
  }, [providedStudentId]);

  useEffect(() => {
    if (studentId) {
      fetchData();
    }
  }, [studentId, activeTab]);

  const fetchData = async () => {
    if (studentId === DEMO_STUDENT_ID) {
      if (activeTab === 'fisico') setPhysicalEvals(DEMO_PHYSICAL_EVALS);
      if (activeTab === 'cuerpo') setBodyComps(DEMO_BODY_COMPS);
      if (activeTab === 'fotos') setVisuals([]);
      return;
    }
    try {
      let endpoint = '';
      if (activeTab === 'fisico') endpoint = 'physical';
      if (activeTab === 'cuerpo') endpoint = 'body';
      if (activeTab === 'fotos') endpoint = 'visual';
      
      const res = await api.get(`/api/v1/students/${studentId}/evaluations/${endpoint}`);
      if (activeTab === 'fisico') setPhysicalEvals(res);
      if (activeTab === 'cuerpo') setBodyComps(res);
      if (activeTab === 'fotos') setVisuals(res);
    } catch (err) {
      console.error(err);
    }
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.type === 'number' ? parseFloat(e.target.value) : e.target.value });
  };

  const handleCheckbox = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.checked });
  };

  const handleUploadPhoto = async (e, field) => {
    if (e.target.files.length > 0) {
      setUploading(true);
      try {
        const file = e.target.files[0];
        const uploadData = new FormData();
        uploadData.append('file', file);
        
        const uploadRes = await api.post("/api/v1/storage/upload", uploadData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        
        setFormData({ ...formData, [field]: uploadRes.public_url });
      } catch (err) {
        console.error(err); alert("Error al subir imagen");
      }
      setUploading(false);
    }
  };

  const submitForm = async (e) => {
    e.preventDefault();
    try {
      let endpoint = '';
      if (activeTab === 'fisico') endpoint = 'physical';
      if (activeTab === 'cuerpo') endpoint = 'body';
      if (activeTab === 'fotos') endpoint = 'visual';

      
      let payload = { ...formData };
      if (userRole === 'entrenador') {
        payload.visible_para_entrenador = true;
      } else if (payload.visible_para_entrenador === undefined) {
        payload.visible_para_entrenador = true;
      }
      await api.post(`/api/v1/students/${studentId}/evaluations/${endpoint}`, payload);

      setShowForm(false);
      setFormData({ visible_para_entrenador: true });
      fetchData();
    } catch (err) {
      alert("Error al guardar");
    }
  };

  const deleteItem = async (id) => {
    if(!window.confirm("¿Borrar registro?")) return;
    try {
      let endpoint = '';
      if (activeTab === 'fisico') endpoint = 'physical';
      if (activeTab === 'cuerpo') endpoint = 'body';
      if (activeTab === 'fotos') endpoint = 'visual';

      await api.delete(`/api/v1/evaluations/${endpoint}/${id}`);
      fetchData();
    } catch (err) {
      alert("Error al borrar");
    }
  };

  return (
    <div data-tour="student-evaluations-panel" className="w-full text-white">
      <div className="flex gap-2 mb-6 border-b border-zinc-800 pb-2">
        <button onClick={() => {setActiveTab('fisico'); setShowForm(false);}} className={`px-4 py-2 rounded text-xs font-bold uppercase transition-colors ${activeTab === 'fisico' ? 'bg-zinc-800 text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'}`}>Físico</button>
        <button onClick={() => {setActiveTab('cuerpo'); setShowForm(false);}} className={`px-4 py-2 rounded text-xs font-bold uppercase transition-colors ${activeTab === 'cuerpo' ? 'bg-zinc-800 text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'}`}>Cuerpo</button>
        {/* Pestaña Fotos oculta en frontend */}
      </div>

      {!showForm && activeTab !== 'fotos' && (
        <button onClick={() => { setFormData({ visible_para_entrenador: true }); setShowForm(true); }} className="mb-4 bg-emerald-500 text-black px-4 py-2 rounded text-xs font-bold flex items-center gap-2">
          <Plus size={16} /> NUEVO REGISTRO
        </button>
      )}

      {/* FOMULARIOS */}
      {showForm && activeTab === 'fisico' && (
        <form onSubmit={submitForm} className="bg-zinc-900 border border-zinc-800 p-4 rounded mb-6 grid grid-cols-2 md:grid-cols-4 gap-4">
          <h3 className="col-span-full font-bold text-emerald-400 mb-2">Evaluación Física</h3>
          
          <label className="text-xs text-zinc-400">Sentadilla 1RM <input name="rm_sentadilla" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Banco 1RM <input name="rm_banco" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Peso Muerto 1RM <input name="rm_peso_muerto" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          
          <label className="text-xs text-zinc-400">Sentadilla 3RM <input name="rm3_sentadilla" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Banco 3RM <input name="rm3_banco" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Peso Muerto 3RM <input name="rm3_peso_muerto" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          
          <label className="text-xs text-zinc-400">Peso en RIR3 <input name="peso_rir3" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Peso en RIR5 <input name="peso_rir5" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>

          <label className="text-xs text-zinc-400">SJ (cm) <input name="sj_cm" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">CMJ (cm) <input name="cmj_cm" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Abalakov (cm) <input name="abalakov_cm" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">CMJ (W) <input name="cmj_potencia_w" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>

          <label className="text-xs text-zinc-400">Flexibilidad (cm) <input name="flexibilidad_cm" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Push-ups 45s <input name="push_ups_45s" type="number" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Sit-ups 45s <input name="sit_ups_45s" type="number" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          
          <label className="text-xs text-zinc-400">Cooper (m) <input name="cooper_m" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Plancha (s) <input name="plancha_s" type="number" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Dominadas <input name="dominadas_reps" type="number" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          
          {userRole !== 'entrenador' && (
            <div className="col-span-full my-2 p-3 bg-zinc-800/40 border border-zinc-800 rounded-xl">
              <label className="flex items-center gap-2.5 cursor-pointer text-xs md:text-sm text-zinc-300">
                <input 
                  type="checkbox" 
                  name="visible_para_entrenador" 
                  checked={formData.visible_para_entrenador !== false} 
                  onChange={handleCheckbox} 
                  className="rounded bg-zinc-900 border-zinc-700 text-emerald-500 focus:ring-emerald-500 h-4 w-4" 
                />
                <span className="font-semibold text-zinc-200">Permitir que mi entrenador vea esta evaluación</span>
              </label>
              <p className="text-[11px] text-zinc-400 mt-1 ml-6.5">
                {formData.visible_para_entrenador !== false 
                  ? 'Tu entrenador podrá consultar estos resultados en su panel de seguimiento.' 
                  : 'Esta evaluación será privada. Solo tú podrás verla en tu historial.'}
              </p>
            </div>
          )}

          <div className="col-span-full mt-2">
            <button type="submit" className="bg-emerald-500 text-black px-4 py-2 font-bold rounded">Guardar Evaluación</button>
            <button type="button" onClick={() => setShowForm(false)} className="ml-2 text-zinc-400">Cancelar</button>
          </div>
        </form>
      )}

      {showForm && activeTab === 'cuerpo' && (
        <form onSubmit={submitForm} className="bg-zinc-900 border border-zinc-800 p-4 rounded mb-6 grid grid-cols-2 md:grid-cols-4 gap-4">
          <h3 className="col-span-full font-bold text-emerald-400 mb-2">Composición Corporal</h3>
          <label className="text-xs text-zinc-400">Peso (kg) <input name="peso" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">% Grasa <input name="porcentaje_grasa" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">% Músculo <input name="porcentaje_musculo" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">% Agua <input name="porcentaje_agua" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          
          <label className="text-xs text-zinc-400">Masa Ósea <input name="masa_osea" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">BMI <input name="bmi" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          
          <h4 className="col-span-full font-bold text-emerald-400 mt-2 border-b border-zinc-700 pb-1">Perímetros (cm)</h4>
          <label className="text-xs text-zinc-400">Pecho <input name="perimetro_pecho" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Cintura <input name="perimetro_cintura" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Cadera <input name="perimetro_cadera" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Brazo Izq <input name="perimetro_brazo_i" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Brazo Der <input name="perimetro_brazo_d" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Pierna Izq <input name="perimetro_pierna_i" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>
          <label className="text-xs text-zinc-400">Pierna Der <input name="perimetro_pierna_d" type="number" step="0.1" onChange={handleChange} className="w-full bg-zinc-800 p-2 mt-1 rounded text-white" /></label>

          {userRole !== 'entrenador' && (
            <div className="col-span-full my-2 p-3 bg-zinc-800/40 border border-zinc-800 rounded-xl">
              <label className="flex items-center gap-2.5 cursor-pointer text-xs md:text-sm text-zinc-300">
                <input 
                  type="checkbox" 
                  name="visible_para_entrenador" 
                  checked={formData.visible_para_entrenador !== false} 
                  onChange={handleCheckbox} 
                  className="rounded bg-zinc-900 border-zinc-700 text-emerald-500 focus:ring-emerald-500 h-4 w-4" 
                />
                <span className="font-semibold text-zinc-200">Permitir que mi entrenador vea esta evaluación</span>
              </label>
              <p className="text-[11px] text-zinc-400 mt-1 ml-6.5">
                {formData.visible_para_entrenador !== false 
                  ? 'Tu entrenador podrá consultar estos resultados en su panel de seguimiento.' 
                  : 'Esta evaluación será privada. Solo tú podrás verla en tu historial.'}
              </p>
            </div>
          )}

          <div className="col-span-full mt-2">
            <button type="submit" className="bg-emerald-500 text-black px-4 py-2 font-bold rounded">Guardar Bioimpedancia</button>
            <button type="button" onClick={() => setShowForm(false)} className="ml-2 text-zinc-400">Cancelar</button>
          </div>
        </form>
      )}

      {/* Formulario de fotos oculto en frontend */}

      {/* HISTORIAL */}
      {!showForm && activeTab === 'fisico' && (
        <div className="space-y-6">
          {physChartData.length >= 2 && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-white">Evolución de Tests Físicos</h3>
                  <p className="text-[11px] text-zinc-400">Comparativa automática desde tu primera evaluación</p>
                </div>
                <select
                  value={physMetric}
                  onChange={(e) => setPhysMetric(e.target.value)}
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-bold text-white outline-none"
                >
                  {PHYS_METRICS.map(m => (
                    <option key={m.key} value={m.key}>{m.label}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                {PHYS_METRICS.slice(0, 4).map(m => {
                  const d = getDelta(physChartData, m.key);
                  if (!d) return null;
                  return (
                    <div key={m.key} className="bg-zinc-950 border border-zinc-800 rounded-xl p-3">
                      <span className="text-[10px] text-zinc-500 uppercase font-bold block truncate">{m.label}</span>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-lg font-black text-white">{d.last}</span>
                        <span className={`text-xs font-bold ${d.diff >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {d.diff >= 0 ? `+${d.diff}` : d.diff}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="w-full h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={physChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis dataKey="fechaStr" stroke="#a1a1aa" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
                    <YAxis stroke="#a1a1aa" tick={{ fill: '#a1a1aa', fontSize: 11 }} domain={['auto', 'auto']} />
                    <RechartsTooltip contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', color: '#fff' }} />
                    <Line
                      type="monotone"
                      dataKey={physMetric}
                      name={PHYS_METRICS.find(m => m.key === physMetric)?.label || physMetric}
                      stroke={PHYS_METRICS.find(m => m.key === physMetric)?.color || '#10b981'}
                      strokeWidth={3}
                      dot={{ r: 4 }}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-zinc-800">
                <th className="p-2 border-b border-zinc-700">Fecha</th>
                <th className="p-2 border-b border-zinc-700">1RM SQ/BP/DL</th>
                <th className="p-2 border-b border-zinc-700">Saltos (SJ/CMJ)</th>
                <th className="p-2 border-b border-zinc-700">Push/Sit-ups</th>
                <th className="p-2 border-b border-zinc-700">Cooper</th>
                <th className="p-2 border-b border-zinc-700">Dom.</th>
                {userRole !== 'entrenador' && <th className="p-2 border-b border-zinc-700">Visibilidad</th>}
                <th className="p-2 border-b border-zinc-700">Acción</th>
              </tr>
            </thead>
            <tbody>
              {physicalEvals.map(ev => (
                <tr key={ev.id_evaluacion} className="hover:bg-zinc-900 border-b border-zinc-800 cursor-pointer" onClick={() => setSelectedRecord({type: 'fisico', data: ev})}>
                  <td className="p-2">{new Date(ev.fecha).toLocaleDateString()}</td>
                  <td className="p-2">{ev.rm_sentadilla||'-'} / {ev.rm_banco||'-'} / {ev.rm_peso_muerto||'-'}</td>
                  <td className="p-2">{ev.sj_cm||'-'} / {ev.cmj_cm||'-'}</td>
                  <td className="p-2">{ev.push_ups_45s||'-'} / {ev.sit_ups_45s||'-'}</td>
                  <td className="p-2">{ev.cooper_m||'-'}m</td>
                  <td className="p-2">{ev.dominadas_reps||'-'}</td>
                  {userRole !== 'entrenador' && (
                    <td className="p-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${ev.visible_para_entrenador !== false ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-zinc-800 text-zinc-400 border border-zinc-700'}`}>
                        {ev.visible_para_entrenador !== false ? 'Visible' : 'Privado'}
                      </span>
                    </td>
                  )}
                  <td className="p-2"><button onClick={(e) => { e.stopPropagation(); deleteItem(ev.id_evaluacion); }}><Trash2 size={14} className="text-red-500"/></button></td>
                </tr>
              ))}
              {physicalEvals.length === 0 && <tr><td colSpan={userRole !== 'entrenador' ? "8" : "7"} className="p-4 text-center text-zinc-500">Sin registros físicos</td></tr>}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {!showForm && activeTab === 'cuerpo' && (
        <div className="space-y-6">
          {bodyChartData.length >= 2 && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
              <h3 className="text-sm font-black uppercase tracking-wider text-white mb-1">Evolución Corporal y Bioimpedancia</h3>
              <p className="text-[11px] text-zinc-400 mb-4">Cambios acumulados desde la primera medición</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                {[
                  { key: 'peso', label: 'Peso (kg)', invert: false },
                  { key: 'porcentaje_grasa', label: '% Grasa', invert: true },
                  { key: 'porcentaje_musculo', label: '% Músculo', invert: false },
                  { key: 'perimetro_cintura', label: 'Cintura (cm)', invert: true },
                ].map(item => {
                  const d = getDelta(bodyChartData, item.key);
                  if (!d) return null;
                  const good = item.invert ? d.diff <= 0 : d.diff >= 0;
                  return (
                    <div key={item.key} className="bg-zinc-950 border border-zinc-800 rounded-xl p-3">
                      <span className="text-[10px] text-zinc-500 uppercase font-bold block">{item.label}</span>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-lg font-black text-white">{d.last}</span>
                        <span className={`text-xs font-bold ${good ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {d.diff > 0 ? `+${d.diff}` : d.diff}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="w-full h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={bodyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis dataKey="fechaStr" stroke="#a1a1aa" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
                    <YAxis yAxisId="left" stroke="#3b82f6" tick={{ fill: '#3b82f6', fontSize: 11 }} domain={['auto', 'auto']} />
                    <YAxis yAxisId="right" orientation="right" stroke="#10b981" tick={{ fill: '#10b981', fontSize: 11 }} domain={['auto', 'auto']} />
                    <RechartsTooltip contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', color: '#fff' }} />
                    <Legend />
                    <Line yAxisId="left" type="monotone" dataKey="peso" name="Peso (kg)" stroke="#3b82f6" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
                    <Line yAxisId="right" type="monotone" dataKey="porcentaje_grasa" name="% Grasa" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
                    <Line yAxisId="right" type="monotone" dataKey="porcentaje_musculo" name="% Músculo" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-zinc-800">
                <th className="p-2 border-b border-zinc-700">Fecha</th>
                <th className="p-2 border-b border-zinc-700">Peso</th>
                <th className="p-2 border-b border-zinc-700">% Grasa</th>
                <th className="p-2 border-b border-zinc-700">% Músculo</th>
                <th className="p-2 border-b border-zinc-700">Cintura</th>
                {userRole !== 'entrenador' && <th className="p-2 border-b border-zinc-700">Visibilidad</th>}
                <th className="p-2 border-b border-zinc-700">Acción</th>
              </tr>
            </thead>
            <tbody>
              {bodyComps.map(ev => (
                <tr key={ev.id_composicion} className="hover:bg-zinc-900 border-b border-zinc-800 cursor-pointer" onClick={() => setSelectedRecord({type: 'cuerpo', data: ev})}>
                  <td className="p-2">{new Date(ev.fecha).toLocaleDateString()}</td>
                  <td className="p-2">{ev.peso||'-'} kg</td>
                  <td className="p-2">{ev.porcentaje_grasa||'-'}%</td>
                  <td className="p-2">{ev.porcentaje_musculo||'-'}%</td>
                  <td className="p-2">{ev.perimetro_cintura||'-'} cm</td>
                  {userRole !== 'entrenador' && (
                    <td className="p-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${ev.visible_para_entrenador !== false ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-zinc-800 text-zinc-400 border border-zinc-700'}`}>
                        {ev.visible_para_entrenador !== false ? 'Visible' : 'Privado'}
                      </span>
                    </td>
                  )}
                  <td className="p-2"><button onClick={(e) => { e.stopPropagation(); deleteItem(ev.id_composicion); }}><Trash2 size={14} className="text-red-500"/></button></td>
                </tr>
              ))}
              {bodyComps.length === 0 && <tr><td colSpan={userRole !== 'entrenador' ? "7" : "6"} className="p-4 text-center text-zinc-500">Sin registros de bioimpedancia</td></tr>}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {!showForm && activeTab === 'fotos' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visuals.map(ev => (
            <div key={ev.id_progreso} className="bg-zinc-900 border border-zinc-800 rounded p-4 relative">
              <button onClick={() => deleteItem(ev.id_progreso)} className="absolute top-2 right-2 p-1 bg-black/50 rounded hover:bg-red-500"><Trash2 size={14} className="text-white"/></button>
              <h4 className="font-bold text-zinc-400 mb-2">{new Date(ev.fecha).toLocaleDateString()}</h4>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {ev.url_frente && <img src={ev.url_frente} className="w-24 h-32 object-cover rounded" alt="Frente" />}
                {ev.url_perfil && <img src={ev.url_perfil} className="w-24 h-32 object-cover rounded" alt="Perfil" />}
                {ev.url_espalda && <img src={ev.url_espalda} className="w-24 h-32 object-cover rounded" alt="Espalda" />}
              </div>
              <div className="text-[10px] text-zinc-500 mt-2">
                {ev.visible_para_entrenador ? 'Visible para entrenador' : 'Privado'}
              </div>
            </div>
          ))}
          {visuals.length === 0 && <div className="col-span-full p-4 text-center text-zinc-500 border border-dashed border-zinc-800 rounded">Sin fotos de progreso</div>}
        </div>
      )}

    
      {/* MODAL DE DETALLES */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto relative">
            <button onClick={() => setSelectedRecord(null)} className="absolute top-4 right-4 text-zinc-400 hover:text-white"><X size={24} /></button>
            <h3 className="font-bold text-xl text-emerald-400 mb-4 uppercase tracking-wider border-b border-zinc-800 pb-2">
              {selectedRecord.type === 'fisico' ? 'Detalles Evaluación Física' : 'Detalles Composición Corporal'}
            </h3>
            
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-300 mb-6 pb-2 border-b border-zinc-800">
              <div>
                <span className="font-bold text-white">Fecha:</span> {new Date(selectedRecord.data.fecha).toLocaleDateString()}
              </div>
              {userRole !== 'entrenador' && (
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white text-xs">Visibilidad:</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${selectedRecord.data.visible_para_entrenador !== false ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-zinc-800 text-zinc-400 border border-zinc-700'}`}>
                    {selectedRecord.data.visible_para_entrenador !== false ? 'Visible para entrenador' : 'Privado'}
                  </span>
                </div>
              )}
            </div>

            {selectedRecord.type === 'fisico' && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                <div>
                  <h4 className="font-bold text-zinc-500 mb-2">Fuerza 1RM</h4>
                  <ul className="space-y-1">
                    <li><span className="text-zinc-400">Sentadilla:</span> {selectedRecord.data.rm_sentadilla || '-'} kg</li>
                    <li><span className="text-zinc-400">Banco:</span> {selectedRecord.data.rm_banco || '-'} kg</li>
                    <li><span className="text-zinc-400">Peso Muerto:</span> {selectedRecord.data.rm_peso_muerto || '-'} kg</li>
                  </ul>
                </div>
                <div>
                  <h4 className="font-bold text-zinc-500 mb-2">Fuerza 3RM</h4>
                  <ul className="space-y-1">
                    <li><span className="text-zinc-400">Sentadilla:</span> {selectedRecord.data.rm3_sentadilla || '-'} kg</li>
                    <li><span className="text-zinc-400">Banco:</span> {selectedRecord.data.rm3_banco || '-'} kg</li>
                    <li><span className="text-zinc-400">Peso Muerto:</span> {selectedRecord.data.rm3_peso_muerto || '-'} kg</li>
                  </ul>
                </div>
                <div>
                  <h4 className="font-bold text-zinc-500 mb-2">Cargas</h4>
                  <ul className="space-y-1">
                    <li><span className="text-zinc-400">Peso en RIR3:</span> {selectedRecord.data.peso_rir3 || '-'} kg</li>
                    <li><span className="text-zinc-400">Peso en RIR5:</span> {selectedRecord.data.peso_rir5 || '-'} kg</li>
                  </ul>
                </div>
                <div>
                  <h4 className="font-bold text-zinc-500 mb-2">Saltos</h4>
                  <ul className="space-y-1">
                    <li><span className="text-zinc-400">SJ:</span> {selectedRecord.data.sj_cm || '-'} cm</li>
                    <li><span className="text-zinc-400">CMJ:</span> {selectedRecord.data.cmj_cm || '-'} cm</li>
                    <li><span className="text-zinc-400">Abalakov:</span> {selectedRecord.data.abalakov_cm || '-'} cm</li>
                    <li><span className="text-zinc-400">Potencia CMJ:</span> {selectedRecord.data.cmj_potencia_w || '-'} W</li>
                  </ul>
                </div>
                <div>
                  <h4 className="font-bold text-zinc-500 mb-2">Resistencia / Otros</h4>
                  <ul className="space-y-1">
                    <li><span className="text-zinc-400">Flexibilidad:</span> {selectedRecord.data.flexibilidad_cm || '-'} cm</li>
                    <li><span className="text-zinc-400">Push-ups 45s:</span> {selectedRecord.data.push_ups_45s || '-'}</li>
                    <li><span className="text-zinc-400">Sit-ups 45s:</span> {selectedRecord.data.sit_ups_45s || '-'}</li>
                    <li><span className="text-zinc-400">Test Cooper:</span> {selectedRecord.data.cooper_m || '-'} m</li>
                    <li><span className="text-zinc-400">Plancha:</span> {selectedRecord.data.plancha_s || '-'} s</li>
                    <li><span className="text-zinc-400">Dominadas:</span> {selectedRecord.data.dominadas_reps || '-'}</li>
                  </ul>
                </div>
              </div>
            )}

            {selectedRecord.type === 'cuerpo' && (
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <h4 className="font-bold text-zinc-500 mb-2">Índices Generales</h4>
                  <ul className="space-y-1">
                    <li><span className="text-zinc-400">Peso:</span> {selectedRecord.data.peso || '-'} kg</li>
                    <li><span className="text-zinc-400">% Grasa:</span> {selectedRecord.data.porcentaje_grasa || '-'} %</li>
                    <li><span className="text-zinc-400">% Músculo:</span> {selectedRecord.data.porcentaje_musculo || '-'} %</li>
                    <li><span className="text-zinc-400">% Agua:</span> {selectedRecord.data.porcentaje_agua || '-'} %</li>
                    <li><span className="text-zinc-400">Masa Ósea:</span> {selectedRecord.data.masa_osea || '-'} kg</li>
                    <li><span className="text-zinc-400">BMI:</span> {selectedRecord.data.bmi || '-'}</li>
                  </ul>
                </div>
                <div>
                  <h4 className="font-bold text-zinc-500 mb-2">Perímetros (cm)</h4>
                  <ul className="space-y-1">
                    <li><span className="text-zinc-400">Pecho:</span> {selectedRecord.data.perimetro_pecho || '-'}</li>
                    <li><span className="text-zinc-400">Cintura:</span> {selectedRecord.data.perimetro_cintura || '-'}</li>
                    <li><span className="text-zinc-400">Cadera:</span> {selectedRecord.data.perimetro_cadera || '-'}</li>
                    <li><span className="text-zinc-400">Brazo Izquierdo:</span> {selectedRecord.data.perimetro_brazo_i || '-'}</li>
                    <li><span className="text-zinc-400">Brazo Derecho:</span> {selectedRecord.data.perimetro_brazo_d || '-'}</li>
                    <li><span className="text-zinc-400">Pierna Izquierda:</span> {selectedRecord.data.perimetro_pierna_i || '-'}</li>
                    <li><span className="text-zinc-400">Pierna Derecha:</span> {selectedRecord.data.perimetro_pierna_d || '-'}</li>
                  </ul>
                </div>
              </div>
            )}

            <div className="mt-8 pt-4 border-t border-zinc-800 text-right">
              <button onClick={() => setSelectedRecord(null)} className="bg-zinc-800 hover:bg-zinc-700 text-white px-6 py-2 rounded font-bold uppercase tracking-widest text-xs">Cerrar</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default StudentEvaluations;

