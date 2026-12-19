import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api.js';
import {
  MessageCircle,
  QrCode,
  Wifi,
  WifiOff,
  Loader2,
  Send,
  CheckCircle2,
  AlertTriangle,
  Clock,
  RefreshCw,
} from 'lucide-react';

const RULE_META = [
  {
    key: 'antes_vencimiento',
    group: 'fecha',
    title: 'Antes del vencimiento',
    desc: 'Aviso preventivo X días antes de la fecha de vencimiento.',
    numField: 'dias',
    numLabel: 'Días antes',
    numMin: 1,
    numMax: 30,
    vars: ['{nombre}', '{vencimiento}', '{monto}', '{mes}', '{entrenador}'],
  },
  {
    key: 'dia_vencimiento',
    group: 'fecha',
    title: 'Día del vencimiento',
    desc: 'Aviso el mismo día en que vence la cuota del alumno.',
    vars: ['{nombre}', '{vencimiento}', '{monto}', '{mes}', '{entrenador}'],
  },
  {
    key: 'despues_vencimiento',
    group: 'fecha',
    title: 'Después de vencido (si no pagó)',
    desc: 'Segundo aviso automático Y días después del vencimiento si sigue pendiente.',
    numField: 'dias',
    numLabel: 'Días después',
    numMin: 1,
    numMax: 30,
    vars: ['{nombre}', '{vencimiento}', '{monto}', '{mes}', '{entrenador}'],
  },
  {
    key: 'pocas_clases',
    group: 'clases',
    title: 'Cuando le quedan pocas clases',
    desc: 'Se envía una vez por paquete cuando alcanza el umbral configurado.',
    numField: 'umbral_clases',
    numLabel: 'Clases restantes',
    numMin: 1,
    numMax: 20,
    vars: ['{nombre}', '{clases_restantes}', '{monto}', '{entrenador}'],
  },
  {
    key: 'sin_clases',
    group: 'clases',
    title: 'Cuando llega a 0 clases',
    desc: 'Aviso cuando el alumno consumió todas las clases de su paquete.',
    vars: ['{nombre}', '{clases_restantes}', '{monto}', '{entrenador}'],
  },
];

const HOURS = Array.from({ length: 16 }, (_, i) => {
  const h = String(i + 7).padStart(2, '0');
  return `${h}:00`;
});

const SAMPLE_CTX = {
  nombre: 'Juan',
  vencimiento: '10/05/2026',
  monto: '$25.000',
  clases_restantes: '2',
  mes: 'mayo 2026',
  entrenador: 'Coach Martín',
};

function previewTemplate(tpl) {
  if (!tpl) return '';
  return tpl.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) =>
    SAMPLE_CTX[k] !== undefined ? SAMPLE_CTX[k] : `{${k}}`
  );
}

export default function WhatsAppConfigPanel({ modal }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [testing, setTesting] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const textareaRefs = useRef({});

  const { data: config, isLoading: loadingConfig } = useQuery({
    queryKey: ['whatsappConfig'],
    queryFn: () => api.get('/api/v1/coaches/whatsapp/config'),
  });

  const {
    data: waStatus,
    refetch: refetchStatus,
  } = useQuery({
    queryKey: ['whatsappStatus'],
    queryFn: () => api.get('/api/v1/coaches/whatsapp/status'),
    refetchInterval: (query) => {
      const st = query.state.data?.status;
      return st === 'qr_ready' || st === 'connecting' ? 3000 : false;
    },
  });

  useEffect(() => {
    if (config) {
      setForm({
        activo: Boolean(config.activo),
        hora_envio: config.hora_envio || '10:00',
        reglas: config.reglas || {},
      });
    }
  }, [config]);

  const saveMutation = useMutation({
    mutationFn: (body) => api.patch('/api/v1/coaches/whatsapp/config', body),
    onSuccess: () => {
      setSaved(true);
      qc.invalidateQueries({ queryKey: ['whatsappConfig'] });
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const handleConnect = async () => {
    setConnecting(true);
    try {
      await api.post('/api/v1/coaches/whatsapp/connect', {});
      await refetchStatus();
    } catch (err) {
      const msg = err?.message || 'No se pudo iniciar la sesión de WhatsApp.';
      if (modal?.alert) await modal.alert(msg);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (modal?.confirm) {
      const ok = await modal.confirm('¿Desvincular tu WhatsApp de Syncro? Los envíos automáticos quedarán pausados hasta que vuelvas a escanear el QR.');
      if (!ok) return;
    }
    setDisconnecting(true);
    try {
      await api.post('/api/v1/coaches/whatsapp/disconnect', {});
      await refetchStatus();
    } catch (err) {
      if (modal?.alert) await modal.alert(err?.message || 'Error al desvincular.');
    } finally {
      setDisconnecting(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      await api.post('/api/v1/coaches/whatsapp/test', {
        telefono: testPhone.trim() || null,
      });
      if (modal?.alert) await modal.alert('Mensaje de prueba enviado correctamente.');
    } catch (err) {
      if (modal?.alert) await modal.alert(err?.message || 'Error al enviar el mensaje de prueba.');
    } finally {
      setTesting(false);
    }
  };

  const updateRule = (key, patch) => {
    setForm((prev) => ({
      ...prev,
      reglas: {
        ...prev.reglas,
        [key]: {
          ...(prev.reglas?.[key] || {}),
          ...patch,
        },
      },
    }));
  };

  const insertVariable = (ruleKey, variable) => {
    const el = textareaRefs.current[ruleKey];
    const current = form?.reglas?.[ruleKey]?.plantilla || '';
    if (!el) {
      updateRule(ruleKey, { plantilla: `${current} ${variable}`.trim() });
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const next = current.slice(0, start) + variable + current.slice(end);
    updateRule(ruleKey, { plantilla: next });
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + variable.length, start + variable.length);
    }, 0);
  };

  if (loadingConfig || !form) {
    return <div className="animate-pulse h-24 bg-zinc-800 rounded-xl" />;
  }

  const isGym = config?.tipo_cuenta === 'gimnasio';
  const showClasesRules =
    isGym &&
    (config?.gym_tipo_cobro === 'por_clases' || config?.gym_tipo_cobro === 'ambos');

  const status = waStatus?.status || 'disconnected';
  const isConnected = status === 'connected';
  const isQrReady = status === 'qr_ready' && waStatus?.qr_base64;
  const isConnecting = status === 'connecting';

  const dateRules = RULE_META.filter((r) => r.group === 'fecha');
  const classRules = RULE_META.filter((r) => r.group === 'clases');

  const renderRuleCard = (meta) => {
    const rule = form.reglas?.[meta.key] || {};
    const active = Boolean(rule.activo);
    return (
      <div
        key={meta.key}
        className={`rounded-xl border p-4 transition-all ${
          active
            ? 'border-emerald-500/40 bg-emerald-500/5'
            : 'border-zinc-800 bg-zinc-950/50'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-zinc-100">{meta.title}</p>
            <p className="text-xs text-zinc-400 mt-0.5">{meta.desc}</p>
          </div>
          <button
            type="button"
            onClick={() => updateRule(meta.key, { activo: !active })}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              active ? 'bg-emerald-500' : 'bg-zinc-700'
            }`}
            aria-label={`Activar ${meta.title}`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                active ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {active && (
          <div className="mt-4 space-y-3 border-t border-zinc-800/70 pt-3">
            {meta.numField && (
              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-zinc-300">
                  {meta.numLabel}:
                </label>
                <input
                  type="number"
                  min={meta.numMin}
                  max={meta.numMax}
                  value={rule[meta.numField] ?? meta.numMin}
                  onChange={(e) =>
                    updateRule(meta.key, {
                      [meta.numField]: Math.max(
                        meta.numMin,
                        Math.min(meta.numMax, parseInt(e.target.value, 10) || meta.numMin)
                      ),
                    })
                  }
                  className="w-20 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Mensaje (plantilla)
              </label>
              <textarea
                ref={(el) => {
                  textareaRefs.current[meta.key] = el;
                }}
                rows={3}
                value={rule.plantilla || ''}
                onChange={(e) => updateRule(meta.key, { plantilla: e.target.value })}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-2.5 text-xs text-zinc-100 outline-none focus:border-emerald-500"
              />
              <div className="flex flex-wrap gap-1.5">
                {meta.vars.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => insertVariable(meta.key, v)}
                    className="rounded-md border border-zinc-700 bg-zinc-800/80 px-2 py-0.5 text-[10px] font-mono text-emerald-300 hover:border-emerald-500/50 hover:bg-emerald-500/10"
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-zinc-900/80 border border-zinc-800/80 p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold mb-1">
                Vista previa
              </p>
              <p className="text-xs text-zinc-300 leading-relaxed">
                {previewTemplate(rule.plantilla)}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 1. Estado de conexión QR */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`p-2 rounded-lg ${
                isConnected
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : isQrReady || isConnecting
                  ? 'bg-amber-500/15 text-amber-400'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {isConnected ? (
                <Wifi className="w-5 h-5" />
              ) : isConnecting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <WifiOff className="w-5 h-5" />
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-zinc-100">
                {isConnected
                  ? 'WhatsApp conectado'
                  : isQrReady
                  ? 'Escaneá el QR con tu WhatsApp'
                  : isConnecting
                  ? 'Iniciando conexión...'
                  : 'WhatsApp desconectado'}
              </p>
              <p className="text-xs text-zinc-400">
                {isConnected && waStatus?.phone_number
                  ? `Número vinculado: +${waStatus.phone_number}`
                  : 'Costo $0/mensaje · funciona desde celular o PC'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => refetchStatus()}
              className="p-2 rounded-lg border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              title="Actualizar estado"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            {isConnected ? (
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={disconnecting}
                className="px-3 py-2 rounded-lg bg-red-500/15 border border-red-500/30 text-red-400 hover:bg-red-500/25 text-xs font-bold transition-colors disabled:opacity-50"
              >
                {disconnecting ? 'Desvinculando...' : 'Desconectar'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnect}
                disabled={connecting}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#25D366] hover:bg-[#20bd5a] text-black text-xs font-black transition-colors disabled:opacity-50"
              >
                <QrCode className="w-4 h-4" />
                {connecting ? 'Generando QR...' : isQrReady ? 'Regenerar QR' : 'Vincular WhatsApp'}
              </button>
            )}
          </div>
        </div>

        {waStatus?.last_error && !isConnected && (
          <div className="flex items-start gap-2 rounded-lg bg-amber-500/10 border border-amber-500/30 p-2.5 text-xs text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{waStatus.last_error}</span>
          </div>
        )}

        {isQrReady && (
          <div className="flex flex-col items-center gap-2 py-3 border-t border-zinc-800/80">
            <img
              src={waStatus.qr_base64}
              alt="Código QR para vincular WhatsApp"
              className="w-56 h-56 rounded-xl bg-white p-2 shadow-lg"
            />
            <p className="text-[11px] text-zinc-400 text-center max-w-xs">
              Abrí WhatsApp en tu celular → Dispositivos vinculados → Vincular un dispositivo y escaneá este código.
            </p>
          </div>
        )}

        {isConnected && (
          <div className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-zinc-800/80">
            <input
              type="text"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="Teléfono de prueba (opcional, si vacío usa el tuyo)"
              className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-bold transition-colors disabled:opacity-50"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Probar envío
            </button>
          </div>
        )}
      </div>

      {/* 2. Switch maestro y horario */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, activo: !prev.activo }))}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              form.activo ? 'bg-emerald-500' : 'bg-zinc-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                form.activo ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
          <div>
            <p className="text-sm font-bold text-zinc-100">
              Automatización {form.activo ? 'activada' : 'pausada'}
            </p>
            <p className="text-xs text-zinc-400">
              Envía los recordatorios una vez al día con pausas anti-ban (5–12 seg).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Clock className="w-4 h-4 text-emerald-400" />
          <label className="text-xs font-semibold text-zinc-300">Hora diaria:</label>
          <select
            value={form.hora_envio}
            onChange={(e) => setForm((prev) => ({ ...prev, hora_envio: e.target.value }))}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-emerald-500"
          >
            {HOURS.map((h) => (
              <option key={h} value={h}>
                {h} hs
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. Reglas por fecha (Estándar y Pase Libre) */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <MessageCircle className="w-4 h-4 text-emerald-400" />
          <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
            {isGym ? 'Reglas para Pase Libre (por vencimiento)' : 'Reglas de vencimiento (Cuenta Estándar)'}
          </p>
        </div>
        <div className="space-y-2.5">{dateRules.map(renderRuleCard)}</div>
      </div>

      {/* 4. Reglas por clases (solo Gimnasio con cobro por clases) */}
      {showClasesRules && (
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-widest text-amber-400">
            Reglas para Alumnos Por Clases (Modo Gimnasio)
          </p>
          <div className="space-y-2.5">{classRules.map(renderRuleCard)}</div>
        </div>
      )}

      {/* Botón guardar */}
      <button
        type="button"
        onClick={() => saveMutation.mutate(form)}
        disabled={saveMutation.isPending}
        className={`w-full py-3 rounded-xl font-black text-sm uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${
          saved
            ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-400'
            : 'bg-emerald-500 hover:bg-emerald-400 text-black'
        }`}
      >
        {saved ? (
          <>
            <CheckCircle2 className="w-4 h-4" /> Guardado
          </>
        ) : saveMutation.isPending ? (
          'Guardando...'
        ) : (
          'Guardar Reglas de WhatsApp'
        )}
      </button>
    </div>
  );
}
