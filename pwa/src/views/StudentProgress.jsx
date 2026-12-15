import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api.js';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip,
  LineChart, Line, XAxis, YAxis, CartesianGrid, Legend,
  BarChart, Bar, ComposedChart, ReferenceLine
} from 'recharts';
import { FileDown, TrendingUp, TrendingDown } from 'lucide-react';
import SessionHistory from '../components/SessionHistory.jsx';
import StudentEvaluations from './StudentEvaluations.jsx';
import ProgressReportModal from '../components/ProgressReportModal.jsx';
import {
  DEMO_STUDENT_ID,
  DEMO_STATS,
  DEMO_LEAGUES,
  DEMO_PROGRESS_CHART,
  DEMO_ATTENDANCE,
  DEMO_HISTORY,
  DEMO_ANALYTICS,
  DEMO_ANAMNESIS,
} from '../utils/onboardingDemoData.js';

// Helper para obtener estilo visual según el nivel
const getTierStyle = (tier) => {
  switch (tier?.toLowerCase()) {
    case 'cobre': return { border: 'border-orange-900', bg: 'bg-orange-950/30', text: 'text-orange-700', shield: 'text-orange-900' };
    case 'bronce': return { border: 'border-amber-700', bg: 'bg-amber-950/40', text: 'text-amber-600', shield: 'text-amber-700' };
    case 'plata': return { border: 'border-slate-400', bg: 'bg-slate-900/50', text: 'text-slate-300', shield: 'text-slate-400' };
    case 'oro': return { border: 'border-yellow-400', bg: 'bg-yellow-950/50', text: 'text-yellow-400', shield: 'text-yellow-400' };
    case 'platino': return { border: 'border-cyan-400', bg: 'bg-cyan-950/50', text: 'text-cyan-400', shield: 'text-cyan-400' };
    case 'diamante': return { border: 'border-blue-500', bg: 'bg-blue-950/50', text: 'text-blue-400', shield: 'text-blue-500' };
    default: return { border: 'border-zinc-800', bg: 'bg-zinc-950', text: 'text-zinc-500', shield: 'text-zinc-800' };
  }
};

const ShieldIcon = ({ className }) => (
  <svg viewBox="0 0 100 100" className={className} fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M50 100 L10 75 V25 L50 0 L90 25 V75 Z" opacity="0.3" />
    <path d="M50 90 L20 70 V30 L50 10 L80 30 V70 Z" opacity="0.6" />
    <path d="M50 80 L30 65 V35 L50 20 L70 35 V65 Z" />
    <path d="M50 20 L50 80 L70 65 V35 Z" fill="white" opacity="0.15" />
  </svg>
);

export default function StudentProgress({ studentId, forcedTab }) {
  const [selectedExercise, setSelectedExercise] = React.useState('');
  const [progressTab, setProgressTab] = React.useState(forcedTab || 'training'); // training, evaluations, anamnesis
  const [range, setRange] = React.useState('30d');
  const [showReportModal, setShowReportModal] = React.useState(false);
  const [chartMetrics, setChartMetrics] = React.useState({
    e1rm: true,
    e1rmAdj: false,
    peso: true,
    volumen: false,
  });
  const isCoach = !!studentId;
  const isDemo = studentId === DEMO_STUDENT_ID;

  React.useEffect(() => {
    if (forcedTab) {
      setProgressTab(forcedTab);
    }
  }, [forcedTab]);

  const { data: stats, isLoading: loadingStats } = useQuery({
    queryKey: ['studentStats', studentId || 'me'],
    queryFn: () => isDemo ? DEMO_STATS : api.get(studentId ? `/api/v1/coaches/students/${studentId}/stats` : '/api/v1/students/me/stats')
  });

  const { data: leagues, isLoading: loadingLeagues } = useQuery({
    queryKey: ['studentLeagues', studentId || 'me'],
    queryFn: () => isDemo ? DEMO_LEAGUES : api.get(studentId ? `/api/v1/coaches/students/${studentId}/league` : '/api/v1/students/me/league')
  });

  const { data: chartData, isLoading: loadingChart } = useQuery({
    queryKey: ['studentChart', studentId || 'me'],
    queryFn: () => isDemo ? DEMO_PROGRESS_CHART : api.get(studentId ? `/api/v1/coaches/students/${studentId}/progress_chart` : '/api/v1/students/me/progress_chart')
  });

  const { data: attendanceData, isLoading: loadingAttendance } = useQuery({
    queryKey: ['studentAttendance', studentId || 'me'],
    queryFn: () => isDemo ? DEMO_ATTENDANCE : api.get(studentId ? `/api/v1/coaches/students/${studentId}/attendance` : '/api/v1/students/me/attendance')
  });

  const { data: historyData, isLoading: loadingHistory } = useQuery({
    queryKey: ['studentHistory', studentId || 'me'],
    queryFn: () => isDemo ? DEMO_HISTORY : api.get(studentId ? `/api/v1/coaches/students/${studentId}/history` : '/api/v1/students/me/history')
  });

  const { data: studentAnamnesis } = useQuery({
    queryKey: ['coachStudentAnamnesis', studentId],
    queryFn: () => isDemo ? DEMO_ANAMNESIS : api.get(`/api/v1/coaches/students/${studentId}/anamnesis`).catch(() => null),
    enabled: !!studentId,
  });

  const { data: analyticsData } = useQuery({
    queryKey: ['studentAnalytics', studentId || 'me', range],
    queryFn: () => isDemo ? DEMO_ANALYTICS : api.get(studentId ? `/api/v1/coaches/students/${studentId}/analytics?range=${range}` : `/api/v1/students/me/analytics?range=${range}`).catch(() => null),
  });

  const detailExercisesMap = analyticsData?.ejercicios_detalle || {};
  const detailExerciseNames = Object.keys(detailExercisesMap);
  const availableExercises = detailExerciseNames.length > 0
    ? detailExerciseNames
    : (chartData ? [...new Set(chartData.map(d => d.ejercicio_nombre))] : []);
  
  React.useEffect(() => {
    if (availableExercises.length > 0 && (!selectedExercise || !availableExercises.includes(selectedExercise))) {
      setSelectedExercise(availableExercises[0]);
    }
  }, [availableExercises, selectedExercise]);

  const filteredChartData = detailExerciseNames.length > 0
    ? (detailExercisesMap[selectedExercise] || [])
    : (chartData ? chartData.filter(d => d.ejercicio_nombre === selectedExercise) : []);

  const vis = analyticsData?.visibilidad_alumno || {};
  const showMuscleMap = isCoach || !!vis.mapa_volumen;
  const showReadinessLoad = isCoach || !!vis.readiness_vs_carga;
  const showRirRpeDetail = isCoach || !!vis.detalle_rir_rpe;
  const kpis = analyticsData?.kpis || null;

  if (loadingStats) {
    return (
      <div className="p-12 flex flex-col items-center justify-center gap-4">
        <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-zinc-500 font-mono uppercase tracking-widest text-xs">Cargando datos de progreso...</p>
      </div>
    );
  }

  const safeStats = stats || {
    total_sessions: 0,
    total_volume_kg: 0,
    total_reps: 0,
    win_rate_percentage: 0,
    rolling_adherence: 0,
    rep_maxes: {}
  };

  const winRate = safeStats.win_rate_percentage || 0;
  const pieData = [
    { name: 'Victorias (PRs)', value: winRate },
    { name: 'Mantenimiento', value: 100 - winRate }
  ];
  const COLORS = ['#10b981', '#18181b'];

  const repMaxes = safeStats.rep_maxes || {};
  const exercises = Object.keys(repMaxes);

  return (
    <div className="w-full">
      <div className="flex gap-4 mb-4 border-b border-zinc-800 pb-2">
        <button 
          onClick={() => setProgressTab('training')}
          className={`text-xs font-bold uppercase tracking-widest px-4 py-2 rounded transition-colors ${progressTab === 'training' ? 'bg-zinc-800 text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'}`}
        >
          Progreso Deportivo
        </button>
        <button 
          onClick={() => setProgressTab('evaluations')}
          className={`text-xs font-bold uppercase tracking-widest px-4 py-2 rounded transition-colors ${progressTab === 'evaluations' ? 'bg-zinc-800 text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'}`}
        >
          Evaluaciones Físicas
        </button>
        {studentId && (
          <button 
            onClick={() => setProgressTab('anamnesis')}
            className={`text-xs font-bold uppercase tracking-widest px-4 py-2 rounded transition-colors ${progressTab === 'anamnesis' ? 'bg-zinc-800 text-blue-400' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            Ficha Inicial (Anamnesis)
          </button>
        )}
      </div>
      
      {progressTab === 'anamnesis' && studentId ? (
        <div data-tour="student-anamnesis-panel" className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
          <h3 className="text-xl font-black text-white uppercase tracking-tight mb-4">Ficha Inicial del Alumno (Anamnesis)</h3>
          {!studentAnamnesis ? (
            <p className="text-sm text-zinc-400">El alumno aún no ha completado su ficha inicial.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {studentAnamnesis.lesiones_o_molestias && (
                <div className="md:col-span-2 bg-amber-500/10 border border-amber-500/40 rounded-xl p-4">
                  <span className="text-[10px] font-black uppercase text-amber-400 block mb-1">⚠ Lesiones / Molestias declaradas</span>
                  <p className="text-sm text-amber-100 font-semibold">{studentAnamnesis.lesiones_o_molestias}</p>
                </div>
              )}
              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
                <span className="text-[10px] font-bold uppercase text-zinc-500 block mb-1">Objetivo Principal</span>
                <p className="text-sm text-white">{studentAnamnesis.objetivo_principal || '-'}</p>
              </div>
              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
                <span className="text-[10px] font-bold uppercase text-zinc-500 block mb-1">Experiencia Previa</span>
                <p className="text-sm text-white">{studentAnamnesis.experiencia_previa || '-'}</p>
              </div>
              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
                <span className="text-[10px] font-bold uppercase text-zinc-500 block mb-1">Días Disponibles</span>
                <p className="text-sm text-white">{studentAnamnesis.dias_disponibles ? `${studentAnamnesis.dias_disponibles} días/semana` : '-'}</p>
              </div>
              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
                <span className="text-[10px] font-bold uppercase text-zinc-500 block mb-1">Hábitos de Sueño y Estrés</span>
                <p className="text-sm text-white">{studentAnamnesis.habitos_sueno_estres || '-'}</p>
              </div>
              {studentAnamnesis.comentario_libre && (
                <div className="md:col-span-2 bg-indigo-500/10 border border-indigo-500/30 rounded-xl p-4">
                  <span className="text-[10px] font-bold uppercase text-indigo-400 block mb-1">Expresión Libre del Alumno</span>
                  <p className="text-sm text-indigo-100 italic">"{studentAnamnesis.comentario_libre}"</p>
                </div>
              )}
              {studentAnamnesis.respuestas_personalizadas && Object.keys(studentAnamnesis.respuestas_personalizadas).length > 0 && (
                <div className="md:col-span-2 bg-zinc-950 border border-zinc-800 rounded-xl p-4">
                  <span className="text-[10px] font-bold uppercase text-zinc-500 block mb-2">Respuestas Personalizadas</span>
                  <div className="space-y-1.5 text-sm text-zinc-200">
                    {Object.entries(studentAnamnesis.respuestas_personalizadas).map(([k, v]) => (
                      <div key={k} className="flex justify-between border-b border-zinc-800/60 pb-1">
                        <span className="text-zinc-400 text-xs">{k}</span>
                        <span className="font-semibold">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : progressTab === 'evaluations' ? (
        <StudentEvaluations providedStudentId={studentId} />
      ) : (
      <div data-tour="student-progress-training" className="grid grid-cols-1 lg:grid-cols-12 gap-4 auto-rows-min">

      {/* BARRA SUPERIOR DE CONTROL + EXPORTACIÓN PDF */}
      {(
        <div className="lg:col-span-12 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase text-zinc-400 mr-2">Período:</span>
            {[
              { id: '30d', label: '30 Días' },
              { id: '90d', label: '90 Días' },
              { id: '180d', label: '6 Meses' },
              { id: 'all', label: 'Todo' },
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  range === opt.id ? 'bg-emerald-500 text-black' : 'bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {analyticsData && (
            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 self-start sm:self-auto"
            >
              <FileDown className="w-4 h-4" /> Exportar Reporte (PDF)
            </button>
          )}
        </div>
      )}

      {/* SECCIÓN 1: KPIs EJECUTIVOS CON DELTAS */}
      {kpis && (
        <div className="lg:col-span-12 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {[
            {
              label: 'Volumen Efectivo',
              val: `${Math.round(kpis.volumen_efectivo_kg?.valor || 0).toLocaleString()} kg`,
              delta: kpis.volumen_efectivo_kg?.delta_pct,
              sub: `${kpis.series_efectivas?.valor || 0} series efectivas`,
            },
            {
              label: 'Adherencia',
              val: `${kpis.adherencia_pct?.valor ?? 0}%`,
              delta: kpis.adherencia_pct?.delta_pct,
              sub: `${kpis.sesiones_completadas?.valor || 0} sesiones`,
            },
            {
              label: 'Racha Activa',
              val: `${kpis.racha_semanas?.valor ?? 0} sem`,
              delta: null,
              sub: 'Semanas consecutivas',
            },
            {
              label: 'PRs Superados',
              val: `${kpis.prs_periodo?.valor ?? 0}`,
              delta: null,
              sub: 'En el período',
            },
            {
              label: 'Readiness Prom.',
              val: kpis.readiness_promedio?.valor !== null && kpis.readiness_promedio?.valor !== undefined ? `${kpis.readiness_promedio.valor}%` : '-',
              delta: kpis.readiness_promedio?.delta_pct,
              sub: 'Check-in Pre-Entreno',
            },
            {
              label: 'Intensidad Prom.',
              val: kpis.rir_promedio?.valor !== null && kpis.rir_promedio?.valor !== undefined
                ? `RIR ${kpis.rir_promedio.valor}`
                : (kpis.rpe_promedio?.valor !== null && kpis.rpe_promedio?.valor !== undefined ? `RPE ${kpis.rpe_promedio.valor}` : '-'),
              delta: null,
              sub: 'Autorregulación',
            },
          ].map((card, i) => (
            <div key={i} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">{card.label}</span>
              <div className="flex items-baseline gap-2 my-1.5 flex-wrap">
                <span className="text-2xl font-black text-white tracking-tight">{card.val}</span>
                {card.delta !== null && card.delta !== undefined && (
                  <span className={`inline-flex items-center gap-0.5 text-[11px] font-bold px-1.5 py-0.5 rounded ${card.delta >= 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                    {card.delta >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {card.delta >= 0 ? `+${card.delta}%` : `${card.delta}%`}
                  </span>
                )}
              </div>
              <span className="text-[10px] text-zinc-500">{card.sub}</span>
            </div>
          ))}
        </div>
      )}

      {/* ASISTENCIA HERO */}
      <div className="lg:col-span-12 border border-zinc-800 bg-zinc-900 p-6 md:p-10 flex flex-col">
        <h2 className="text-2xl md:text-4xl font-black text-white uppercase tracking-tighter mb-8 border-b border-zinc-800 pb-4">
          CONTROL DE ASISTENCIA
        </h2>
        {loadingAttendance ? (
          <p className="text-zinc-700 font-black text-2xl uppercase tracking-tighter">CARGANDO ASISTENCIA...</p>
        ) : !attendanceData || attendanceData.asistencias_por_semana.length === 0 ? (
          <p className="text-zinc-700 font-black text-2xl uppercase tracking-tighter">SIN DATOS DE ASISTENCIA.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {attendanceData.asistencias_por_semana.map((weekData, idx) => {
              const target = attendanceData.frecuencia_objetivo || 3;
              const achieved = weekData.asistencias;
              const percent = Math.min(100, Math.round((achieved / target) * 100));
              
              // Formatear la fecha para que sea legible (ej: "Semana del 12/10")
              const weekDate = new Date(weekData.semana);
              const dateStr = `${weekDate.getDate().toString().padStart(2, '0')}/${(weekDate.getMonth() + 1).toString().padStart(2, '0')}`;
              
              let colorClass = "bg-red-500/20 border-red-500/50 text-red-400"; // < 50%
              let barColor = "bg-red-500";
              
              if (percent >= 100) {
                colorClass = "bg-green-500/20 border-green-500/50 text-green-400";
                barColor = "bg-green-500";
              } else if (percent >= 60) {
                colorClass = "bg-yellow-500/20 border-yellow-500/50 text-yellow-400";
                barColor = "bg-yellow-500";
              }

              return (
                <div key={idx} className={`border p-4 rounded-xl flex flex-col items-center justify-center text-center ${colorClass}`}>
                  <span className="text-xs font-bold uppercase tracking-widest opacity-80 mb-1">Semana {dateStr}</span>
                  <span className="text-3xl font-black">{achieved}<span className="text-xl opacity-60">/{target}</span></span>
                  
                  <div className="w-full bg-black/40 h-2 rounded-full mt-3 overflow-hidden">
                    <div className={`h-full ${barColor} transition-all duration-500`} style={{ width: `${percent}%` }}></div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      
      {/* CHART HERO */}
      <div className="lg:col-span-12 border border-zinc-800 bg-zinc-900 p-6 md:p-10 rounded-2xl">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6 border-b border-zinc-800 pb-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-black text-white uppercase tracking-tighter">EVOLUCIÓN POR EJERCICIO</h2>
            <div className="flex flex-wrap gap-2 mt-3">
              {[
                { key: 'e1rm', label: 'e1RM (kg)', color: 'text-blue-400 border-blue-500/40 bg-blue-500/10' },
                { key: 'e1rmAdj', label: 'e1RM Ajustado RIR', color: 'text-cyan-400 border-cyan-500/40 bg-cyan-500/10' },
                { key: 'peso', label: 'Peso Máx (kg)', color: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10' },
                { key: 'volumen', label: 'Volumen (kg)', color: 'text-amber-400 border-amber-500/40 bg-amber-500/10' },
              ].map(m => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setChartMetrics(prev => ({ ...prev, [m.key]: !prev[m.key] }))}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${chartMetrics[m.key] ? m.color : 'border-zinc-800 bg-zinc-950 text-zinc-500'}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          {availableExercises.length > 0 && (
            <select 
              value={selectedExercise}
              onChange={e => setSelectedExercise(e.target.value)}
              className="bg-zinc-950 border border-zinc-700 text-white px-3 py-2 rounded-xl outline-none font-bold text-sm uppercase tracking-wider cursor-pointer"
            >
              {availableExercises.map(ex => (
                <option key={ex} value={ex}>{ex}</option>
              ))}
            </select>
          )}
        </div>
        
        {loadingChart ? (
           <p className="text-zinc-700 font-black text-3xl uppercase tracking-tighter">CARGANDO GRÁFICO...</p>
        ) : filteredChartData.length === 0 ? (
           <p className="text-zinc-700 font-black text-2xl uppercase tracking-tighter">SIN DATOS PARA GRAFICAR.</p>
        ) : (
           <div className="space-y-6">
             <div className="w-full h-[360px]">
               <ResponsiveContainer width="100%" height="100%">
                 <LineChart data={filteredChartData}>
                   <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                   <XAxis dataKey="fecha" stroke="#a1a1aa" tick={{fill: '#a1a1aa', fontSize: 12}} tickMargin={10} minTickGap={30} />
                   <YAxis yAxisId="left" stroke="#3b82f6" tick={{fill: '#3b82f6', fontSize: 12}} domain={['auto', 'auto']} />
                   <YAxis yAxisId="right" orientation="right" stroke="#10b981" tick={{fill: '#10b981', fontSize: 12}} domain={['auto', 'auto']} />
                   <RechartsTooltip 
                     contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', color: '#fff' }}
                     itemStyle={{ fontWeight: 'bold' }}
                   />
                   <Legend wrapperStyle={{ paddingTop: '16px' }} />
                   {chartMetrics.e1rm && (
                     <Line yAxisId="left" type="monotone" dataKey="max_e1rm" name="e1RM [KG]" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4 }} />
                   )}
                   {chartMetrics.e1rmAdj && detailExerciseNames.length > 0 && (
                     <Line yAxisId="left" type="monotone" dataKey="max_e1rm_ajustado" name="e1RM Ajustado RIR [KG]" stroke="#06b6d4" strokeWidth={2.5} strokeDasharray="5 5" dot={{ r: 3 }} />
                   )}
                   {chartMetrics.peso && (
                     <Line yAxisId="right" type="monotone" dataKey="max_peso" name="Peso Real Máx [KG]" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} />
                   )}
                   {chartMetrics.volumen && detailExerciseNames.length > 0 && (
                     <Line yAxisId="right" type="monotone" dataKey="volumen_efectivo" name="Volumen Sesión [KG]" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
                   )}
                 </LineChart>
               </ResponsiveContainer>
             </div>

             {showRirRpeDetail && filteredChartData.some(d => d.rir_real !== null && d.rir_real !== undefined || d.rpe_real !== null && d.rpe_real !== undefined) && (
               <div className="pt-4 border-t border-zinc-800">
                 <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-400 mb-3">Autorregulación: RIR / RPE Real vs Objetivo</h3>
                 <div className="w-full h-52">
                   <ResponsiveContainer width="100%" height="100%">
                     <LineChart data={filteredChartData}>
                       <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                       <XAxis dataKey="fecha" stroke="#a1a1aa" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
                       <YAxis stroke="#a1a1aa" tick={{ fill: '#a1a1aa', fontSize: 11 }} domain={[0, 10]} />
                       <RechartsTooltip contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', color: '#fff' }} />
                       <Legend />
                       <Line type="monotone" dataKey="rir_real" name="RIR Real" stroke="#10b981" strokeWidth={2.5} connectNulls />
                       <Line type="monotone" dataKey="rir_objetivo" name="RIR Objetivo" stroke="#10b981" strokeDasharray="4 4" strokeWidth={2} dot={false} connectNulls />
                       <Line type="monotone" dataKey="rpe_real" name="RPE Real" stroke="#818cf8" strokeWidth={2.5} connectNulls />
                       <Line type="monotone" dataKey="rpe_objetivo" name="RPE Objetivo" stroke="#818cf8" strokeDasharray="4 4" strokeWidth={2} dot={false} connectNulls />
                     </LineChart>
                   </ResponsiveContainer>
                 </div>
               </div>
             )}
           </div>
        )}
      </div>

      {/* SECCIÓN 3: MAPA DE VOLUMEN POR GRUPO MUSCULAR */}
      {showMuscleMap && analyticsData?.volumen_por_musculo?.length > 0 && (
        <div className="lg:col-span-6 border border-zinc-800 bg-zinc-900 rounded-2xl p-6">
          <h3 className="text-lg font-black text-white uppercase tracking-tight mb-1">Mapa de Volumen Muscular</h3>
          <p className="text-xs text-zinc-400 mb-4">Series efectivas semanales promedio (referencia óptima: 10–20/sem)</p>
          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analyticsData.volumen_por_musculo} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
                <XAxis type="number" stroke="#a1a1aa" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
                <YAxis type="category" dataKey="grupo" stroke="#e4e4e7" tick={{ fill: '#e4e4e7', fontSize: 12, fontWeight: 'bold' }} width={85} />
                <RechartsTooltip contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', color: '#fff' }} />
                <ReferenceLine x={10} stroke="#10b981" strokeDasharray="3 3" />
                <ReferenceLine x={20} stroke="#f59e0b" strokeDasharray="3 3" />
                <Bar dataKey="series_semanales" name="Series / semana" fill="#3b82f6" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* SECCIÓN 4: BIENESTAR Y FATIGA (READINESS VS CARGA) */}
      {showReadinessLoad && analyticsData && (
        <div className={`${showMuscleMap && analyticsData?.volumen_por_musculo?.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'} border border-zinc-800 bg-zinc-900 rounded-2xl p-6 flex flex-col gap-4`}>
          <div>
            <h3 className="text-lg font-black text-white uppercase tracking-tight mb-1">Bienestar (Readiness) vs Carga</h3>
            <p className="text-xs text-zinc-400">Cruce entre Check-in Pre-Entreno y volumen entrenado</p>
          </div>
          {analyticsData.bienestar_vs_carga?.length > 0 ? (
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={analyticsData.bienestar_vs_carga}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis dataKey="fecha" stroke="#a1a1aa" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
                  <YAxis yAxisId="left" stroke="#10b981" domain={[0, 100]} tick={{ fill: '#10b981', fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" stroke="#6366f1" tick={{ fill: '#6366f1', fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', color: '#fff' }} />
                  <Legend />
                  <Bar yAxisId="right" dataKey="volumen_kg" name="Volumen (kg)" fill="#4f46e5" opacity={0.65} radius={[4, 4, 0, 0]} />
                  <Line yAxisId="left" type="monotone" dataKey="readiness" name="Readiness (%)" stroke="#10b981" strokeWidth={3} dot={{ r: 3 }} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-zinc-500 py-8 text-center">Sin datos de check-in pre-entreno en el período.</p>
          )}
        </div>
      )}

      {/* FEED DE EXPRESIÓN DEL ALUMNO */}
      {showReadinessLoad && analyticsData?.timeline_feedback?.length > 0 && (
        <div className="lg:col-span-12 border border-zinc-800 bg-zinc-900 rounded-2xl p-6">
          <h3 className="text-lg font-black text-white uppercase tracking-tight mb-4">Expresión y Sensaciones del Alumno</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
            {analyticsData.timeline_feedback.map((item, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-xl border text-xs ${
                  item.tiene_molestia
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-100'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                }`}
              >
                <div className="flex justify-between items-center mb-1">
                  <span className={`font-black uppercase text-[10px] ${item.tipo === 'pre_checkin' ? 'text-emerald-400' : 'text-indigo-400'}`}>
                    {item.tipo === 'pre_checkin' ? 'Check-in Pre-Entreno' : 'Post-Entreno'}
                    {item.readiness !== undefined && item.readiness !== null ? ` · Readiness ${item.readiness}%` : ''}
                    {item.srpe ? ` · sRPE ${item.srpe}/10` : ''}
                  </span>
                  <span className="text-[10px] text-zinc-500">{new Date(item.fecha).toLocaleDateString('es-AR')}</span>
                </div>
                {item.texto && <p className="italic">"{item.texto}"</p>}
                {item.tiene_molestia && (
                  <p className="text-[11px] font-bold text-amber-300 mt-1">
                    ⚠ Molestia: {(item.zonas || item.detalle_molestia?.zonas || []).join(', ') || 'Reportada'}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LIGAS HERO (Fase 4.5) */}
      <div className="lg:col-span-12 border border-zinc-800 bg-zinc-900 p-6 md:p-10">
        <h2 className="text-2xl md:text-4xl font-black text-white uppercase tracking-tighter mb-8 border-b border-zinc-800 pb-4">FUERZA RELATIVA / MI LIGA</h2>
        
        {loadingLeagues ? (
          <p className="text-zinc-700 font-black text-5xl uppercase tracking-tighter">CARGANDO...</p>
        ) : !leagues || leagues.length === 0 ? (
          <p className="text-zinc-700 font-black text-5xl uppercase tracking-tighter">SIN DATOS DE LIGA.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {leagues.map((league) => {
              const tierStyle = getTierStyle(league.nivel_actual);
              
              return (
              <div key={league.ejercicio_nombre} className={`border p-6 md:p-8 flex flex-col relative overflow-hidden transition-colors ${league.is_pending_audit ? 'border-amber-500 bg-zinc-950' : `${tierStyle.border} ${tierStyle.bg}`}`}>
                
                {league.is_pending_audit && (
                  <div className="absolute inset-0 bg-amber-500/10 backdrop-blur-md z-10 flex flex-col items-center justify-center p-6 text-center border-4 border-amber-500">
                    <span className="text-6xl mb-4">⏳</span>
                    <p className="text-amber-500 font-black uppercase tracking-widest text-lg bg-zinc-950 px-4 py-2 border border-amber-500/50">EN REVISIÓN</p>
                  </div>
                )}
                
                <div className="flex flex-col mb-6 lg:mb-8 border-b border-zinc-800/50 pb-4 relative">
                  <div className="flex justify-between items-start mb-3">
                    <h3 className="text-lg sm:text-xl lg:text-2xl font-black text-white uppercase tracking-tighter pr-2 leading-tight">{league.ejercicio_nombre}</h3>
                    <ShieldIcon className={`w-10 h-10 shrink-0 ${tierStyle.shield} drop-shadow-lg`} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-auto">
                    <span className={`block text-2xl sm:text-3xl font-black leading-none uppercase ${tierStyle.text}`}>{league.nivel_actual}</span>
                    {league.nivel_actual !== "Sin Nivel" && (
                      <span className="block text-white font-bold uppercase tracking-widest text-[10px] bg-zinc-950 px-2 py-0.5 border border-zinc-800">NIVEL {league.subnivel_actual}</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:gap-4 mb-6 lg:mb-8 flex-grow">
                  <div className="border-r border-zinc-800 pr-2 lg:pr-4">
                    <span className="block text-[9px] sm:text-[10px] text-zinc-500 font-bold uppercase tracking-widest mb-1 truncate">e1RM ACTUAL</span>
                    <span className="block text-xl sm:text-2xl lg:text-3xl font-black text-white">{Math.round(league.e1rm_actual)}<span className="text-xs lg:text-sm text-zinc-600">KG</span></span>
                  </div>
                  <div className="pl-1 sm:pl-2">
                    <span className="block text-[9px] sm:text-[10px] text-zinc-500 font-bold uppercase tracking-widest mb-1 truncate">MULTIPLICADOR</span>
                    <span className="block text-xl sm:text-2xl lg:text-3xl font-black text-indigo-400">{league.multiplicador_actual.toFixed(2)}x</span>
                  </div>
                </div>
                
                {league.proximo_nivel ? (
                  <div className="mt-auto bg-zinc-900 border border-zinc-800 p-5">
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest mb-3">
                      <span className="text-zinc-500">PRÓX: <span className="text-zinc-300">{league.proximo_nivel} {league.proximo_subnivel}</span></span>
                      <span className="text-amber-500 font-black">FALTAN {Math.round(league.peso_faltante_proximo_nivel)}KG</span>
                    </div>
                    <div className="w-full bg-zinc-950 h-3 border border-zinc-800">
                      <div className="bg-amber-500 h-full transition-all duration-1000 ease-out" style={{ width: '50%' }}></div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-auto bg-emerald-500/10 border border-emerald-500/50 p-5 text-center">
                    <span className="text-emerald-500 font-black uppercase tracking-widest text-sm">RANGO MÁXIMO ALCANZADO</span>
                  </div>
                )}
              </div>
              );
            })}
          </div>
        )}
      </div>

      {/* WIN RATE & RECORDS GRID */}
      <div className="lg:col-span-4 border border-zinc-800 bg-zinc-900 p-8 flex flex-col min-h-[300px]">
        <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-6">TASA DE VICTORIA (WIN RATE)</h3>
        <div className="relative w-full flex-grow flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%" minHeight={200}>
            <PieChart>
              <Pie data={pieData} cx="50%" cy="50%" innerRadius={80} outerRadius={110} stroke="none" dataKey="value">
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-6xl font-black text-white tracking-tighter">{Math.round(winRate)}%</span>
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mt-1">PRs LOGRADOS</span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-8 border border-zinc-800 bg-zinc-900 p-6 md:p-10">
        <h3 className="text-2xl font-black text-white uppercase tracking-tighter mb-8 border-b border-zinc-800 pb-4">PRs ABSOLUTOS HISTÓRICOS</h3>
        {exercises.length === 0 ? (
          <p className="text-zinc-700 font-black text-5xl uppercase tracking-tighter">SIGUE ENTRENANDO.</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {exercises.map((ejercicio) => (
              <div key={ejercicio} className="border border-zinc-800 bg-zinc-950 p-6">
                <h4 className="text-lg font-black text-zinc-300 uppercase tracking-tighter mb-6 truncate">{ejercicio}</h4>
                <div className="grid grid-cols-4 gap-3">
                  {['1RM', '5RM', '8RM', '10RM'].map(rango => {
                    let peso = repMaxes[ejercicio]?.[rango];
                    if (!peso) {
                      if (rango === '1RM' || rango === '5RM') peso = repMaxes[ejercicio]?.['1-5'];
                      else if (rango === '8RM' || rango === '10RM') peso = repMaxes[ejercicio]?.['6-10'];
                    }
                    return (
                      <div key={rango} className={`flex flex-col items-center justify-center p-3 border ${peso ? 'border-amber-500/50 bg-amber-500/10 text-amber-500' : 'border-zinc-800 bg-zinc-900 text-zinc-600'}`}>
                        <span className="text-[10px] font-bold uppercase tracking-widest mb-2">{rango}</span>
                        <span className="text-lg md:text-xl font-black">{peso ? peso : '-'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* HISTORIAL DETALLADO */}
      <div className="lg:col-span-12 border border-zinc-800 bg-zinc-900 p-6 md:p-10">
        <h3 className="text-2xl font-black text-white uppercase tracking-tighter mb-8 border-b border-zinc-800 pb-4">HISTORIAL DE SESIONES</h3>
        {loadingHistory ? (
          <p className="text-zinc-700 font-black text-2xl uppercase tracking-tighter">CARGANDO HISTORIAL...</p>
        ) : (
          <SessionHistory sessions={historyData} />
        )}
      </div>

    </div>
    )}

    {showReportModal && analyticsData && (
      <ProgressReportModal
        analytics={analyticsData}
        range={range}
        leagues={leagues}
        onClose={() => setShowReportModal(false)}
      />
    )}
    </div>
  );
}
