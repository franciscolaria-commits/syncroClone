import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Wrench, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api.js';

export default function DiscomfortAlertBanner({ studentId, onModifyRoutine }) {
  const queryClient = useQueryClient();

  const { data: alerts = [] } = useQuery({
    queryKey: ['discomfortAlerts', studentId || 'all'],
    queryFn: () => {
      const qs = studentId ? `?id_alumno=${encodeURIComponent(studentId)}` : '';
      return api.get(`/api/v1/coaches/discomfort-alerts${qs}`);
    },
    staleTime: 30000,
  });

  const resolveMutation = useMutation({
    mutationFn: (idSesion) => api.put(`/api/v1/coaches/sessions/${idSesion}/resolve-discomfort`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['discomfortAlerts'] });
    },
  });

  if (!alerts || alerts.length === 0) return null;

  return (
    <div className="flex flex-col gap-3 mb-4">
      {alerts.map((alert) => {
        const det = alert.detalle_molestia || {};
        const zonas = Array.isArray(det.zonas) && det.zonas.length > 0 ? det.zonas.join(', ') : 'Zona no especificada';
        const fechaStr = new Date(alert.fecha).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

        return (
          <div
            key={alert.id_sesion}
            className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-lg"
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 shrink-0 mt-0.5">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-400">
                    Molestia reportada · {alert.alumno_nombre}
                  </span>
                  <span className="text-[11px] text-zinc-400">{fechaStr}</span>
                  {det.intensidad && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/30">
                      Dolor {det.intensidad}/10
                    </span>
                  )}
                </div>
                <p className="text-sm text-zinc-100 font-semibold mt-1">
                  {zonas}
                  {det.ejercicio_nombre ? ` · en ${det.ejercicio_nombre}` : ''}
                </p>
                {(det.descripcion || alert.comentario_alumno) && (
                  <p className="text-xs text-zinc-300 italic mt-1">
                    "{det.descripcion || alert.comentario_alumno}"
                  </p>
                )}
                <p className="text-xs text-amber-300 font-bold mt-2">
                  ¿Querés modificar la rutina de {alert.alumno_nombre} según esta molestia?
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {alert.id_rutina_activa && onModifyRoutine && (
                <button
                  type="button"
                  onClick={() => onModifyRoutine(alert)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-colors"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Modificar rutina ahora
                </button>
              )}
              <button
                type="button"
                disabled={resolveMutation.isPending}
                onClick={() => resolveMutation.mutate(alert.id_sesion)}
                className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 font-bold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                Marcar atendida
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
