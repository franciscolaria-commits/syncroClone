import React, { useState } from 'react';
import { X, Printer, Download } from 'lucide-react';
import { jsPDF } from 'jspdf';

export default function ProgressReportModal({ analytics, range, leagues, onClose }) {
  const [coachNote, setCoachNote] = useState('');
  const kpis = analytics?.kpis || {};
  const muscles = analytics?.volumen_por_musculo || [];
  const bodySeries = analytics?.evaluaciones_tendencias?.corporal || [];
  const latestBody = bodySeries.length > 0 ? bodySeries[bodySeries.length - 1] : null;
  const firstBody = bodySeries.length > 1 ? bodySeries[0] : null;

  const rangeLabels = {
    '30d': 'Últimos 30 días',
    '90d': 'Últimos 90 días',
    '180d': 'Últimos 6 meses',
    'all': 'Histórico completo',
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 15;
    let y = 18;

    const ensureSpace = (needed = 14) => {
      if (y + needed > pageH - 15) {
        doc.addPage();
        y = 18;
      }
    };

    // Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text('REPORTE DE PROGRESO DEPORTIVO', margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    y += 6;
    doc.text(`Periodo: ${rangeLabels[range] || range}`, margin, y);
    doc.text(`Generado el ${new Date().toLocaleDateString('es-AR')}`, pageW - margin, y, { align: 'right' });

    y += 4;
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.6);
    doc.line(margin, y, pageW - margin, y);
    y += 9;

    // KPIs
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text('RESUMEN DE RENDIMIENTO', margin, y);
    y += 5;

    const kpiItems = [
      { label: 'Volumen Efectivo', val: `${Math.round(kpis.volumen_efectivo_kg?.valor || 0).toLocaleString()} kg`, delta: kpis.volumen_efectivo_kg?.delta_pct },
      { label: 'Sesiones Completadas', val: String(kpis.sesiones_completadas?.valor ?? 0), delta: kpis.sesiones_completadas?.delta_pct },
      { label: 'Adherencia', val: `${kpis.adherencia_pct?.valor ?? 0}%`, delta: kpis.adherencia_pct?.delta_pct },
      { label: 'Racha Activa', val: `${kpis.racha_semanas?.valor ?? 0} sem.` },
      { label: 'PRs Superados', val: String(kpis.prs_periodo?.valor ?? 0) },
      { label: 'Readiness Promedio', val: kpis.readiness_promedio?.valor !== null && kpis.readiness_promedio?.valor !== undefined ? `${kpis.readiness_promedio.valor}%` : '-' },
    ];

    const boxW = (pageW - margin * 2 - 8) / 3;
    const boxH = 18;
    kpiItems.forEach((item, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const bx = margin + col * (boxW + 4);
      const by = y + row * (boxH + 4);

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(bx, by, boxW, boxH, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(item.label.toUpperCase(), bx + 3, by + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      doc.text(item.val, bx + 3, by + 13.5);

      if (item.delta !== null && item.delta !== undefined) {
        doc.setFontSize(8.5);
        doc.setTextColor(item.delta >= 0 ? 5 : 220, item.delta >= 0 ? 150 : 38, item.delta >= 0 ? 105 : 38);
        doc.text(`${item.delta >= 0 ? '+' : ''}${item.delta}%`, bx + boxW - 3, by + 13.5, { align: 'right' });
      }
    });

    y += Math.ceil(kpiItems.length / 3) * (boxH + 4) + 6;

    // Volumen por Grupo Muscular
    if (muscles.length > 0) {
      ensureSpace(25);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text('DISTRIBUCION POR GRUPO MUSCULAR (SERIES EFECTIVAS)', margin, y);
      y += 5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      muscles.forEach((m) => {
        ensureSpace(7);
        doc.setTextColor(15, 23, 42);
        doc.text(String(m.grupo), margin + 2, y);
        doc.setTextColor(71, 85, 105);
        doc.text(`${m.series_semanales} series/sem (${m.series_totales} totales)`, pageW - margin - 2, y, { align: 'right' });
        y += 6;
      });
      y += 4;
    }

    // Composición Corporal
    if (latestBody) {
      ensureSpace(26);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text('COMPOSICION CORPORAL', margin, y);
      y += 5;

      const bodyItems = [
        { label: 'Peso Actual', val: `${latestBody.peso ?? '-'} kg`, sub: firstBody?.peso && latestBody.peso ? `Inicio: ${firstBody.peso} kg` : '' },
        { label: '% Grasa', val: `${latestBody.porcentaje_grasa ?? '-'}%`, sub: '' },
        { label: '% Musculo', val: `${latestBody.porcentaje_musculo ?? '-'}%`, sub: '' },
      ];
      bodyItems.forEach((b, idx) => {
        const bx = margin + idx * (boxW + 4);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(bx, y, boxW, 18, 2, 2, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(b.label.toUpperCase(), bx + 3, y + 5.5);
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text(b.val, bx + 3, y + 12.5);
        if (b.sub) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(100, 116, 139);
          doc.text(b.sub, bx + 3, y + 16.5);
        }
      });
      y += 24;
    }

    // Ligas
    if (Array.isArray(leagues) && leagues.length > 0) {
      ensureSpace(22);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text('FUERZA RELATIVA', margin, y);
      y += 5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      leagues.forEach((l) => {
        ensureSpace(7);
        doc.setTextColor(15, 23, 42);
        doc.text(String(l.ejercicio_nombre), margin + 2, y);
        doc.setTextColor(71, 85, 105);
        doc.text(`${l.nivel_actual} ${l.subnivel_actual || ''} - e1RM ${Math.round(l.e1rm_actual)} kg`, pageW - margin - 2, y, { align: 'right' });
        y += 6;
      });
      y += 4;
    }

    // Observaciones
    ensureSpace(24);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageW - margin, y);
    y += 7;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text('OBSERVACIONES DEL ENTRENADOR', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    const noteText = (coachNote || '').trim() || 'Excelente constancia en el periodo. Seguimos progresando!';
    const wrapped = doc.splitTextToSize(noteText, pageW - margin * 2);
    doc.text(wrapped, margin, y);

    doc.save(`reporte-progreso-${range}-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm overflow-y-auto p-4 print:p-0 print:bg-white">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #printable-report, #printable-report * { visibility: visible; }
          #printable-report {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: #ffffff !important;
            color: #09090b !important;
            border: none !important;
            box-shadow: none !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="max-w-3xl mx-auto my-4">
        <div className="no-print flex justify-between items-center mb-3 bg-zinc-900 border border-zinc-800 rounded-xl p-3">
          <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider">Vista previa de Reporte PDF</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Descargar PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs uppercase flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Imprimir
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-zinc-800 text-zinc-300 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div id="printable-report" className="bg-white text-zinc-900 rounded-2xl p-8 shadow-2xl border border-zinc-200 space-y-6">
          <div className="flex justify-between items-start border-b-2 border-zinc-900 pb-4">
            <div>
              <h1 className="text-2xl font-black uppercase tracking-tight">Reporte de Progreso Deportivo</h1>
              <p className="text-sm text-zinc-600 font-medium mt-0.5">Período: {rangeLabels[range] || range}</p>
            </div>
            <div className="text-right">
              <span className="text-xs font-bold uppercase text-zinc-500 block">Generado el</span>
              <span className="text-sm font-bold">{new Date().toLocaleDateString('es-AR')}</span>
            </div>
          </div>

          {/* KPIs */}
          <div>
            <h2 className="text-xs font-black uppercase tracking-widest text-zinc-500 mb-3">Resumen de Rendimiento</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: 'Volumen Efectivo', val: `${Math.round(kpis.volumen_efectivo_kg?.valor || 0).toLocaleString()} kg`, delta: kpis.volumen_efectivo_kg?.delta_pct },
                { label: 'Sesiones Completadas', val: kpis.sesiones_completadas?.valor ?? 0, delta: kpis.sesiones_completadas?.delta_pct },
                { label: 'Adherencia', val: `${kpis.adherencia_pct?.valor ?? 0}%`, delta: kpis.adherencia_pct?.delta_pct },
                { label: 'Racha Activa', val: `${kpis.racha_semanas?.valor ?? 0} sem.` },
                { label: 'PRs Superados', val: kpis.prs_periodo?.valor ?? 0 },
                { label: 'Readiness Promedio', val: kpis.readiness_promedio?.valor !== null && kpis.readiness_promedio?.valor !== undefined ? `${kpis.readiness_promedio.valor}%` : '-' },
              ].map((item, idx) => (
                <div key={idx} className="border border-zinc-200 rounded-xl p-3 bg-zinc-50">
                  <span className="text-[10px] font-bold uppercase text-zinc-500 block">{item.label}</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-xl font-black">{item.val}</span>
                    {item.delta !== null && item.delta !== undefined && (
                      <span className={`text-xs font-bold ${item.delta >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {item.delta >= 0 ? `+${item.delta}%` : `${item.delta}%`}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Volumen por Grupo Muscular */}
          {muscles.length > 0 && (
            <div>
              <h2 className="text-xs font-black uppercase tracking-widest text-zinc-500 mb-3">Distribución por Grupo Muscular (Series Efectivas)</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {muscles.map(m => (
                  <div key={m.grupo} className="border border-zinc-200 rounded-lg px-3 py-2 flex justify-between items-center text-xs">
                    <span className="font-bold">{m.grupo}</span>
                    <span className="font-mono text-zinc-700">{m.series_semanales} ser/sem ({m.series_totales})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Evolución Corporal */}
          {latestBody && (
            <div>
              <h2 className="text-xs font-black uppercase tracking-widest text-zinc-500 mb-3">Composición Corporal</h2>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div className="border border-zinc-200 rounded-lg p-3">
                  <span className="text-[10px] uppercase text-zinc-500 block">Peso Actual</span>
                  <span className="font-black text-lg">{latestBody.peso ?? '-'} kg</span>
                  {firstBody?.peso && latestBody.peso && (
                    <span className="text-xs text-zinc-600 block">Inicio: {firstBody.peso} kg</span>
                  )}
                </div>
                <div className="border border-zinc-200 rounded-lg p-3">
                  <span className="text-[10px] uppercase text-zinc-500 block">% Grasa</span>
                  <span className="font-black text-lg">{latestBody.porcentaje_grasa ?? '-'}%</span>
                </div>
                <div className="border border-zinc-200 rounded-lg p-3">
                  <span className="text-[10px] uppercase text-zinc-500 block">% Músculo</span>
                  <span className="font-black text-lg">{latestBody.porcentaje_musculo ?? '-'}%</span>
                </div>
              </div>
            </div>
          )}

          {/* Ligas */}
          {Array.isArray(leagues) && leagues.length > 0 && (
            <div>
              <h2 className="text-xs font-black uppercase tracking-widest text-zinc-500 mb-2">Fuerza Relativa</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {leagues.map(l => (
                  <div key={l.ejercicio_nombre} className="border border-zinc-200 rounded-lg p-2.5 text-xs">
                    <span className="font-bold block">{l.ejercicio_nombre}</span>
                    <span className="text-zinc-600">{l.nivel_actual} {l.subnivel_actual || ''} · e1RM {Math.round(l.e1rm_actual)}kg</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Nota del Entrenador */}
          <div className="border-t border-zinc-200 pt-4">
            <h2 className="text-xs font-black uppercase tracking-widest text-zinc-500 mb-2">Observaciones del Entrenador</h2>
            <textarea
              rows={3}
              value={coachNote}
              onChange={(e) => setCoachNote(e.target.value)}
              placeholder="Escribí una devolución o foco para el próximo mes antes de exportar..."
              className="no-print w-full border border-zinc-300 rounded-lg p-2.5 text-sm text-zinc-900 outline-none mb-2"
            />
            {coachNote && <p className="hidden print:block text-sm text-zinc-800 whitespace-pre-line">{coachNote}</p>}
            {!coachNote && <p className="hidden print:block text-sm text-zinc-500 italic">Excelente constancia en el período. ¡Seguimos progresando!</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
