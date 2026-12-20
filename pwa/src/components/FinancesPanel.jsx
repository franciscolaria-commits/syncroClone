import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, DollarSign, Ban, CheckCircle, MessageCircle, BarChart2, TrendingUp, Users, Dumbbell, Ticket, AlertCircle, AlertTriangle, RotateCcw, Send, X, History } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { DEMO_FINANCE_SUMMARY, DEMO_PAYMENT_ROW } from '../utils/onboardingDemoData.js';

export default function FinancesPanel({ students, api, loadStudents, modal, profile, gymConfig, tourDemoMode = false }) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  
  const [filter, setFilter] = useState('todos'); // todos, pagados, pendientes, vencen_2_dias, vencen_hoy, vencidos
  const [waFilter, setWaFilter] = useState('todos'); // todos, avisados, sin_avisar, error
  const [chartMonths, setChartMonths] = useState(6);
  const [searchQuery, setSearchQuery] = useState('');
  const [reloadModal, setReloadModal] = useState({ isOpen: false, studentId: null, defaultPkgId: null });
  const [waStatus, setWaStatus] = useState(null);
  const [waConfig, setWaConfig] = useState(null);
  const [waHistoryModal, setWaHistoryModal] = useState({ isOpen: false, student: null, logs: [], loading: false });
  const [waManualModal, setWaManualModal] = useState({ isOpen: false, student: null, message: '', sending: false });
  const [dueDateModal, setDueDateModal] = useState({ isOpen: false, student: null, dateValue: '', saving: false });

  const isGymMode = gymConfig?.tipo_cuenta === 'gimnasio';
  const gymTipoCobro = gymConfig?.gym_tipo_cobro || '';

  const monthYearString = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;
  const displayMonthYear = currentDate.toLocaleString('es-ES', { month: 'long', year: 'numeric' });

  useEffect(() => {
    loadFinances();
  }, [currentDate]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/api/v1/coaches/whatsapp/status').catch(() => null),
      api.get('/api/v1/coaches/whatsapp/config').catch(() => null),
    ]).then(([st, cfg]) => {
      if (!active) return;
      if (st) setWaStatus(st);
      if (cfg) setWaConfig(cfg);
    });
    return () => { active = false; };
  }, []);

  const loadFinances = async () => {
    setLoading(true);
    try {
      const [paymentsData, summaryData] = await Promise.all([
        api.get(`/api/v1/coaches/payments?anio_mes=${monthYearString}`),
        api.get(`/api/v1/coaches/finances/summary`)
      ]);
      setPayments(paymentsData);
      setSummary(summaryData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handlePrevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  const handleNextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));

  const handleToggleSuspend = async (studentId, currentStatus) => {
    const action = currentStatus ? "suspender" : "restaurar";
    if (!(await modal.confirm(`¿Estás seguro de que deseas ${action} el acceso de este alumno?`))) return;
    
    let dia_vencimiento_personalizado = null;
    
    if (!currentStatus && profile?.config_vencimiento_tipo === "fijo_por_alumno") {
      const student = payments.find(p => p.id_alumno === studentId);
      if (student && !student.fecha_vencimiento_pago) {
        const diaStr = window.prompt("Configuración: Día distinto por alumno.\n\nIngresa el DÍA DEL MES (1-31) en que este alumno debe pagar siempre:");
        if (!diaStr) {
           await modal.alert("Debes ingresar un día para poder activar a este alumno.");
           return;
        }
        const dia = parseInt(diaStr);
        if (isNaN(dia) || dia < 1 || dia > 31) {
           await modal.alert("Día inválido. Debe ser un número entre 1 y 31.");
           return;
        }
        dia_vencimiento_personalizado = dia;
      }
    }
    
    try {
      await api.patch(`/api/v1/coaches/students/${studentId}/suspend`, { 
          estado_activo: !currentStatus,
          dia_vencimiento_personalizado
      });
      await loadStudents();
      await loadFinances();
      await modal.alert(`Acceso del alumno ${!currentStatus ? 'restaurado' : 'suspendido'} exitosamente.`);
    } catch (e) {
      await modal.alert("Error al actualizar el estado del alumno.");
    }
  };

  const handleOpenDueDateModal = (student) => {
    let initial = '';
    if (student?.fecha_vencimiento_pago) {
      const d = new Date(student.fecha_vencimiento_pago);
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, '0');
      const day = String(d.getUTCDate()).padStart(2, '0');
      initial = `${y}-${m}-${day}`;
    } else {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      initial = `${y}-${m}-${day}`;
    }
    setDueDateModal({ isOpen: true, student, dateValue: initial, saving: false });
  };

  const handleSaveDueDate = async () => {
    const { student, dateValue } = dueDateModal;
    if (!student || !dateValue) {
      await modal.alert("Debes seleccionar una fecha de vencimiento válida.");
      return;
    }
    setDueDateModal(prev => ({ ...prev, saving: true }));
    try {
      await api.patch(`/api/v1/coaches/students/${student.id_alumno}/payment_date`, {
        fecha_vencimiento_pago: dateValue,
      });
      setDueDateModal({ isOpen: false, student: null, dateValue: '', saving: false });
      await loadStudents();
      await loadFinances();
    } catch (error) {
      setDueDateModal(prev => ({ ...prev, saving: false }));
      await modal.alert(`Error al actualizar la fecha de vencimiento: ${error.message}`);
    }
  };

  const handleMarkPaid = async (studentId) => {
    const student = payments?.find(p => p.id_alumno === studentId);
    
    let expectedAmount = null;
    if (isGymMode && student) {
      if (student.tipo_membresia === 'pase_libre') {
        expectedAmount = gymConfig?.gym_monto_pase_libre || 0;
      } else if (student.tipo_membresia === 'por_clases') {
        const pkg = gymConfig?.gym_paquetes_clases?.find(pkg => pkg.id === student.gym_paquete_id);
        if (pkg) expectedAmount = pkg.precio || 0;
      }
    }

    const isPaid = await modal.confirm("¿Confirmas que el alumno ya realizó el pago?");
    if (!isPaid) return;
    
    let amount = null;
    if (isGymMode && expectedAmount !== null && expectedAmount > 0) {
      amount = expectedAmount;
    } else {
      const amountStr = window.prompt("Opcional: Ingresa el monto pagado (ej: 1500)", "");
      if (amountStr !== null && amountStr.trim() !== "") {
          amount = parseFloat(amountStr);
          if (isNaN(amount)) amount = null;
      }
    }

    try {
      await api.post(`/api/v1/coaches/payments`, {
        id_alumno: studentId,
        anio_mes: monthYearString,
        monto: amount,
        metodo_pago: null,
        notas: null
      });
      await loadFinances();
    } catch (e) {
      await modal.alert("Error al registrar el pago.");
    }
  };

  const handleReloadClasses = async (studentId, gym_paquete_id) => {
    if (isGymMode) {
      if (gymConfig?.gym_paquetes_clases?.length > 0) {
        const student = payments?.find(p => p.id_alumno === studentId);
        const pkgId = gym_paquete_id || student?.gym_paquete_id;
        setReloadModal({ isOpen: true, studentId, defaultPkgId: pkgId });
      } else {
        await modal.alert("Debes crear al menos un paquete de clases en la sección Perfil para poder asignar clases.");
      }
      return;
    }

    // Fallback logic for non-gym
    const student = payments?.find(p => p.id_alumno === studentId);
    let defaultClases = "8";
    const clasesStr = window.prompt("¿Cuántas clases deseas recargar?", defaultClases);
    if (!clasesStr) return;
    const clases = parseInt(clasesStr);
    if (isNaN(clases) || clases <= 0) {
      await modal.alert("Cantidad inválida.");
      return;
    }
    
    const registrarPago = await modal.confirm("¿Deseas registrar un pago por esta recarga de clases?");
    if (registrarPago) {
      const amountStr = window.prompt("Ingresa el monto cobrado (opcional):", "");
      let amount = null;
      if (amountStr !== null && amountStr.trim() !== "") {
          amount = parseFloat(amountStr);
          if (isNaN(amount)) amount = null;
      }
      try {
        await api.post(`/api/v1/coaches/payments`, {
          id_alumno: studentId,
          anio_mes: monthYearString,
          monto: amount,
          metodo_pago: null,
          notas: `Recarga de ${clases} clases`
        });
      } catch (e) {}
    }

    try {
      await api.post(`/api/v1/coaches/students/${studentId}/reload_classes`, { clases });
      await loadFinances();
      await modal.alert(`Se recargaron ${clases} clases exitosamente.`);
    } catch (e) {
      await modal.alert("Error al recargar clases.");
    }
  };

  const handleAdjustClasses = async (studentId) => {
    const student = payments?.find(p => p.id_alumno === studentId);
    const currentClasses = student?.clases_restantes || 0;

    const clasesStr = window.prompt(
      `Ajuste manual de clases restantes.\n\n` +
      `Clases actuales: ${currentClasses}\n` +
      `Paquete actual: ${student?.clases_compradas || '?'} clases\n\n` +
      `Ingresa la cantidad CORRECTA de clases que le quedan al alumno:`,
      String(currentClasses)
    );

    if (clasesStr === null) return;
    const clases = parseInt(clasesStr, 10);

    if (isNaN(clases) || clases < 0) {
      await modal.alert("Cantidad inválida. Debe ser un número mayor o igual a 0.");
      return;
    }

    if (clases === currentClasses) return;

    const confirmed = await modal.confirm(
      `¿Confirmas que deseas ajustar las clases restantes de ` +
      `${student?.nombre_alumno} de ${currentClasses} → ${clases}?\n\n` +
      `El paquete asignado NO se modificará.`
    );
    if (!confirmed) return;

    try {
      await api.patch(
        `/api/v1/coaches/students/${studentId}/adjust_classes`,
        { clases_restantes: clases }
      );
      await loadFinances();
      await modal.alert(
        `Clases ajustadas correctamente.\n` +
        `${student?.nombre_alumno} ahora tiene ${clases} clases restantes.`
      );
    } catch (e) {
      await modal.alert("Error al ajustar clases: " + (e.message || "Error desconocido"));
    }
  };

  const handleConfirmReloadPackage = async (pkgId) => {
    const studentId = reloadModal.studentId;
    const pkg = gymConfig.gym_paquetes_clases.find(p => p.id === pkgId);
    setReloadModal({ isOpen: false });

    if (!pkg) return;

    const registrarPago = await modal.confirm(`¿Deseas registrar un pago automático de $${pkg.precio} por este paquete de ${pkg.clases} clases?`);
    if (registrarPago) {
      try {
        await api.post(`/api/v1/coaches/payments`, {
          id_alumno: studentId,
          anio_mes: monthYearString,
          monto: pkg.precio,
          metodo_pago: null,
          notas: `Recarga: paquete de ${pkg.clases} clases`
        });
      } catch (e) {
        console.error(e);
      }
    }

    try {
      await api.post(`/api/v1/coaches/students/${studentId}/reload_classes`, { 
        clases: pkg.clases,
        gym_paquete_id: pkg.id
      });
      await loadFinances();
      await modal.alert(`El alumno ahora tiene ${pkg.clases} clases y su paquete fue actualizado.`);
    } catch (e) {
      await modal.alert("Error al asignar paquete.");
    }
  };

  const handleRevertPayment = async (pagoId) => {
    if (!(await modal.confirm("¿Estás seguro de anular este pago?"))) return;
    try {
      await api.delete(`/api/v1/coaches/payments/${pagoId}`);
      await loadFinances();
    } catch (e) {
      await modal.alert("Error al anular el pago.");
    }
  };

  const handleSendWhatsApp = async (student) => {
    if (!student.telefono_alumno) {
      await modal.alert("El alumno no ha registrado su número de WhatsApp en su perfil.");
      return;
    }
    const defaultMsg = `Hola ${student.nombre_alumno}, te recuerdo que tu pago mensual de ${displayMonthYear} está pendiente. ¡Saludos!`;

    if (waStatus?.status === 'connected') {
      setWaManualModal({ isOpen: true, student, message: defaultMsg, sending: false });
      return;
    }

    const encodedMessage = encodeURIComponent(defaultMsg);
    const wurl = `https://wa.me/${student.telefono_alumno}?text=${encodedMessage}`;
    window.open(wurl, '_blank');

    try {
      await api.post('/api/v1/coaches/whatsapp/send-manual', {
        id_alumno: student.id_alumno,
        mensaje: defaultMsg,
        via_wa_me: true,
        anio_mes: monthYearString,
      });
      await loadFinances();
    } catch (_) {
      // No bloquear al entrenador si falla el registro
    }
  };

  const handleConfirmSendManualWA = async () => {
    const { student, message } = waManualModal;
    if (!student || !message.trim()) return;
    setWaManualModal(prev => ({ ...prev, sending: true }));
    try {
      await api.post('/api/v1/coaches/whatsapp/send-manual', {
        id_alumno: student.id_alumno,
        mensaje: message.trim(),
        via_wa_me: false,
        anio_mes: monthYearString,
      });
      setWaManualModal({ isOpen: false, student: null, message: '', sending: false });
      await loadFinances();
      await modal.alert(`Recordatorio enviado por WhatsApp a ${student.nombre_alumno}.`);
    } catch (err) {
      setWaManualModal(prev => ({ ...prev, sending: false }));
      await modal.alert(err?.message || 'Error enviando mensaje por WhatsApp.');
    }
  };

  const handleOpenWaHistory = async (student) => {
    setWaHistoryModal({ isOpen: true, student, logs: [], loading: true });
    try {
      const logs = await api.get(`/api/v1/coaches/whatsapp/logs/${student.id_alumno}`);
      setWaHistoryModal({ isOpen: true, student, logs: Array.isArray(logs) ? logs : [], loading: false });
    } catch (e) {
      setWaHistoryModal({ isOpen: true, student, logs: [], loading: false });
    }
  };

  const handleRetryWaLog = async (logId) => {
    try {
      await api.post(`/api/v1/coaches/whatsapp/logs/${logId}/retry`, {});
      if (waHistoryModal.student) {
        const logs = await api.get(`/api/v1/coaches/whatsapp/logs/${waHistoryModal.student.id_alumno}`);
        setWaHistoryModal(prev => ({ ...prev, logs: Array.isArray(logs) ? logs : [] }));
      }
      await loadFinances();
      await modal.alert('Recordatorio reenviado correctamente.');
    } catch (err) {
      await modal.alert(err?.message || 'Error al reintentar el envío.');
    }
  };

  const formatDueDate = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    const day = String(d.getUTCDate()).padStart(2, '0');
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const year = d.getUTCFullYear();
    return `${day}/${month}/${year}`;
  };

  const formatShortDate = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });
  };

  const formatRuleLabel = (tipo) => {
    const map = {
      antes_vencimiento: 'Antes de vencer',
      dia_vencimiento: 'Día de vencimiento',
      despues_vencimiento: 'Vencido',
      pocas_clases: 'Pocas clases',
      sin_clases: 'Sin clases',
      manual: 'Manual',
    };
    return map[tipo] || tipo;
  };

  const realPayments = Array.isArray(payments) ? payments : [];
  const isShowingDemo = tourDemoMode && realPayments.length === 0;
  const safePayments = isShowingDemo ? [DEMO_PAYMENT_ROW] : realPayments;
  const effectiveSummary = isShowingDemo ? DEMO_FINANCE_SUMMARY : summary;
  
  const filteredPayments = safePayments.filter(p => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const name = (p.nombre_alumno || '').toLowerCase();
      const email = (p.email_alumno || '').toLowerCase();
      if (!name.includes(q) && !email.includes(q)) return false;
    }
    if (waFilter === 'avisados') {
      if (p.ultimo_recordatorio_wa?.estado !== 'enviado') return false;
    } else if (waFilter === 'sin_avisar') {
      if (p.ultimo_recordatorio_wa?.estado === 'enviado') return false;
    } else if (waFilter === 'error') {
      const st = p.ultimo_recordatorio_wa?.estado;
      if (!st || st === 'enviado') return false;
    }
    if (filter === 'pagados') return p.pagado;
    if (filter === 'pendientes') return !p.pagado;
    if (filter === 'vencen_2_dias') return !p.pagado && p.dias_para_vencer === 2;
    if (filter === 'vencen_hoy') return !p.pagado && p.dias_para_vencer === 0;
    if (filter === 'vencidos') return !p.pagado && p.dias_para_vencer !== null && p.dias_para_vencer < 0;
    if (filter === 'pase_libre') return p.tipo_membresia === 'pase_libre';
    if (filter === 'por_clases') return p.tipo_membresia === 'por_clases';
    if (filter.startsWith('pkg_')) {
      const pkgId = filter.split('_')[1];
      return p.tipo_membresia === 'por_clases' && p.gym_paquete_id === pkgId;
    }
    return true; // todos
  });

  // Gym mode KPIs
  const gymStudentsPaseLibre = safePayments.filter(p => p.tipo_membresia === 'pase_libre');
  const gymStudentsPorClases = safePayments.filter(p => p.tipo_membresia === 'por_clases');
  const gymStudentsSinClases = gymStudentsPorClases.filter(p => (p.clases_restantes || 0) <= 2);

  const chartData = Array.isArray(effectiveSummary?.historial) ? [...effectiveSummary.historial].reverse().slice(-chartMonths) : [];

  return (
    <div className="space-y-6">

      {/* Alerta si automatización está activa pero WhatsApp QR está desconectado */}
      {waConfig?.activo && waStatus && waStatus.status !== 'connected' && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-amber-200">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <p className="font-bold text-amber-300">WhatsApp automático desconectado</p>
            <p className="mt-0.5 text-amber-200/80">
              Tenés la automatización activada, pero tu sesión QR no está conectada. Andá a <strong>Perfil → Recordatorios Automáticos WhatsApp</strong> para volver a vincular tu teléfono.
            </p>
          </div>
        </div>
      )}

      {/* === GYM MODE SUMMARY PANELS === */}
      {isGymMode && (gymTipoCobro === 'ambos' || gymTipoCobro === 'pase_libre' || gymTipoCobro === 'por_clases') && (
        <section className="glass-card rounded-2xl p-6 shadow-lg">
          <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <Dumbbell className="w-5 h-5 text-amber-400" /> Panel Modo Gimnasio
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">

            {/* Pase Libre card */}
            {(gymTipoCobro === 'pase_libre' || gymTipoCobro === 'ambos') && (
              <div className="p-5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex flex-col gap-2 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-10"><Ticket className="w-14 h-14 text-emerald-400" /></div>
                <p className="text-emerald-400 text-xs font-bold uppercase tracking-widest">Pase Libre</p>
                <h3 className="text-3xl font-black text-white">{safePayments.filter(p => p.tipo_membresia === 'pase_libre').length}</h3>
                <p className="text-emerald-200/60 text-xs">alumnos activos</p>
                {gymConfig?.gym_monto_pase_libre && (
                  <p className="text-emerald-400 font-bold text-sm mt-1">
                    Esperado: ${(safePayments.filter(p => p.tipo_membresia === 'pase_libre').length * gymConfig.gym_monto_pase_libre).toLocaleString('es-AR')} / mes
                  </p>
                )}
              </div>
            )}

            {/* Por Clases cards (dinámicos) */}
            {(gymTipoCobro === 'por_clases' || gymTipoCobro === 'ambos') && gymConfig?.gym_paquetes_clases?.map(pkg => {
              const studentsInPkg = safePayments.filter(p => p.tipo_membresia === 'por_clases' && p.gym_paquete_id === pkg.id);
              const studentsSinClases = studentsInPkg.filter(p => (p.clases_restantes || 0) <= 2);
              return (
                <div key={pkg.id} className="p-5 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex flex-col gap-2 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-4 opacity-10"><Dumbbell className="w-14 h-14 text-amber-400" /></div>
                  <p className="text-amber-400 text-xs font-bold uppercase tracking-widest">{pkg.clases} Clases</p>
                  <h3 className="text-3xl font-black text-white">{studentsInPkg.length}</h3>
                  <p className="text-amber-200/60 text-xs">alumnos en este paquete</p>
                  <p className="text-amber-400 font-bold text-sm mt-1">
                    Esperado: ${(studentsInPkg.length * (pkg.precio || 0)).toLocaleString('es-AR')} / mes
                  </p>
                  {studentsSinClases.length > 0 && (
                    <div className="mt-2 flex items-center gap-1 text-xs text-red-400 font-bold bg-red-400/10 px-2 py-1 rounded-lg w-fit">
                      <AlertCircle className="w-3 h-3" /> {studentsSinClases.length} por recargar
                    </div>
                  )}
                </div>
              );
            })}

            {/* Total Alumnos Gym */}
            <div className="p-5 bg-zinc-800/60 border border-zinc-700/50 rounded-2xl flex flex-col gap-2 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-10"><DollarSign className="w-14 h-14 text-zinc-400" /></div>
              <p className="text-zinc-400 text-xs font-bold uppercase tracking-widest">Total Alumnos Gym</p>
              <h3 className="text-3xl font-black text-white">{safePayments.filter(p => p.tipo_membresia === 'pase_libre' || p.tipo_membresia === 'por_clases').length}</h3>
              <p className="text-zinc-500 text-xs">registrados en este gimnasio</p>
            </div>
          </div>
{/* Gym filter tabs */}
          {(gymTipoCobro === 'ambos' || gymTipoCobro === 'por_clases' || gymTipoCobro === 'pase_libre') && (
            <div className="flex gap-2 border-b border-zinc-800 pb-4 overflow-x-auto no-scrollbar">
              <button onClick={() => setFilter('todos')}
                className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors whitespace-nowrap ${filter === 'todos' ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:bg-zinc-800/50'}`}>
                Todos
              </button>
              {(gymTipoCobro === 'pase_libre' || gymTipoCobro === 'ambos') && (
                <button onClick={() => setFilter('pase_libre')}
                  className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors whitespace-nowrap ${filter === 'pase_libre' ? 'bg-emerald-500/20 text-emerald-400' : 'text-zinc-400 hover:bg-zinc-800/50'}`}>
                  Pase Libre
                </button>
              )}
              {(gymTipoCobro === 'por_clases' || gymTipoCobro === 'ambos') && gymConfig?.gym_paquetes_clases?.map(pkg => (
                <button key={pkg.id} onClick={() => setFilter(`pkg_${pkg.id}`)}
                  className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors whitespace-nowrap ${filter === `pkg_${pkg.id}` ? 'bg-amber-500/20 text-amber-400' : 'text-zinc-400 hover:bg-zinc-800/50'}`}>
                  {pkg.clases} Clases
                </button>
              ))}
            </div>
          )}
          </section>
      )}

      {/* KPIs */}
      {effectiveSummary && (
        <div data-tour="finances-summary" className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${isGymMode ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
          <div className="glass-card p-6 rounded-2xl flex flex-col gap-2 relative overflow-hidden">
             <div className="absolute top-0 right-0 p-4 opacity-20"><DollarSign className="w-16 h-16 text-emerald-500"/></div>
             <p className="text-zinc-400 text-sm font-medium z-10">Ingresos del Mes</p>
             <h3 className="text-3xl font-black text-emerald-400 z-10">${effectiveSummary.ingreso_real_mes}</h3>
          </div>
          <div className="glass-card p-6 rounded-2xl flex flex-col gap-2 relative overflow-hidden">
             <div className="absolute top-0 right-0 p-4 opacity-20"><TrendingUp className="w-16 h-16 text-orange-500"/></div>
             <p className="text-zinc-400 text-sm font-medium z-10">Pendiente de Cobro</p>
             <h3 className="text-3xl font-black text-orange-400 z-10">${effectiveSummary.deuda_pendiente !== null ? effectiveSummary.deuda_pendiente : '---'}</h3>
             {effectiveSummary.deuda_pendiente === null && <p className="text-xs text-zinc-500">Configura tu tarifa en Perfil</p>}
          </div>
          <div className="glass-card p-6 rounded-2xl flex flex-col gap-2 relative overflow-hidden">
             <div className="absolute top-0 right-0 p-4 opacity-20"><CheckCircle className="w-16 h-16 text-emerald-500"/></div>
             <p className="text-zinc-400 text-sm font-medium z-10">Alumnos Pagados</p>
             <h3 className="text-3xl font-black text-zinc-100 z-10">{effectiveSummary.alumnos_pagados}</h3>
          </div>
          {!isGymMode && (
            <div className="glass-card p-6 rounded-2xl flex flex-col gap-2 relative overflow-hidden">
               <div className="absolute top-0 right-0 p-4 opacity-20"><Users className="w-16 h-16 text-zinc-500"/></div>
               <p className="text-zinc-400 text-sm font-medium z-10">Total Alumnos</p>
               <h3 className="text-3xl font-black text-zinc-100 z-10">{effectiveSummary.cant_alumnos}</h3>
            </div>
          )}
        </div>
      )}

      {/* Gráfico */}
      {effectiveSummary && effectiveSummary.historial && effectiveSummary.historial.length > 0 && (
        <section className="glass-card rounded-2xl p-6 shadow-lg flex flex-col gap-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
              <BarChart2 className="w-5 h-5 text-emerald-500" /> Historial de Ingresos
            </h2>
            <select 
              value={chartMonths} 
              onChange={(e) => setChartMonths(Number(e.target.value))}
              className="bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs rounded-lg px-3 py-1.5 focus:border-emerald-500 outline-none"
            >
              <option value={3}>Últimos 3 meses</option>
              <option value={6}>Últimos 6 meses</option>
              <option value={12}>Últimos 12 meses</option>
            </select>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="mes" stroke="#71717a" tick={{fill: '#71717a', fontSize: 12}} />
                <YAxis stroke="#71717a" tick={{fill: '#71717a', fontSize: 12}} tickFormatter={(v) => `$${v}`} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', borderRadius: '0.5rem', color: '#fff' }}
                  itemStyle={{ color: '#34d399', fontWeight: 'bold' }}
                  formatter={(value) => [`$${value}`, 'Ingresos']}
                />
                <Bar dataKey="ingresos" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={50} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Tabla y Controles */}
      <section className="glass-card rounded-2xl p-6 shadow-lg flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-4">
            <button onClick={handlePrevMonth} className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-zinc-300 transition-colors">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="text-lg font-bold text-white capitalize min-w-[140px] text-center">
              {displayMonthYear}
            </div>
            <button onClick={handleNextMonth} className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-zinc-300 transition-colors">
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        <h2 className="text-xl font-bold text-white mb-6">Estado de Pagos del Mes</h2>

        <div className="mb-4">
          <div className="relative">
            <svg xmlns="http://www.w3.org/2000/svg"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500"
              fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Buscar alumno por nombre o email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-10 pr-4
                         py-2.5 text-sm text-white placeholder-zinc-500 outline-none
                         focus:border-emerald-500 transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500
                           hover:text-zinc-300 transition-colors"
                type="button"
                aria-label="Limpiar búsqueda"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4"
                  fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"
                    d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
          {searchQuery && (
            <p className="text-xs text-zinc-500 mt-1.5 ml-1">
              {filteredPayments.length} resultado{filteredPayments.length !== 1 ? 's' : ''} encontrado{filteredPayments.length !== 1 ? 's' : ''}
            </p>
          )}
        </div>

        {/* Tabs de Filtro */}
        {!isGymMode && (
          <div className="flex flex-wrap gap-2 mb-3">
            <button onClick={() => setFilter('todos')} className={`px-4 py-2 rounded-lg font-medium transition-colors ${filter === 'todos' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'}`}>Todos</button>
            <button onClick={() => setFilter('pagados')} className={`px-4 py-2 rounded-lg font-medium transition-colors ${filter === 'pagados' ? 'bg-emerald-500/20 text-emerald-400' : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'}`}>Pagados</button>
            <button onClick={() => setFilter('pendientes')} className={`px-4 py-2 rounded-lg font-medium transition-colors ${filter === 'pendientes' ? 'bg-red-500/20 text-red-400' : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'}`}>Pendientes</button>
            <button onClick={() => setFilter('vencen_2_dias')} className={`px-4 py-2 rounded-lg font-medium transition-colors ${filter === 'vencen_2_dias' ? 'bg-yellow-500/20 text-yellow-400' : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'}`}>Vencen en 2 días</button>
            <button onClick={() => setFilter('vencen_hoy')} className={`px-4 py-2 rounded-lg font-medium transition-colors ${filter === 'vencen_hoy' ? 'bg-orange-500/20 text-orange-400' : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'}`}>Vencen Hoy</button>
            <button onClick={() => setFilter('vencidos')} className={`px-4 py-2 rounded-lg font-medium transition-colors ${filter === 'vencidos' ? 'bg-red-500/20 text-red-400' : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'}`}>Vencidos</button>
          </div>
        )}

        {/* Filtro rápido de avisos WhatsApp */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mr-1 flex items-center gap-1">
            <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" /> Avisos WA:
          </span>
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'avisados', label: 'Avisados' },
            { id: 'sin_avisar', label: 'Sin avisar' },
            { id: 'error', label: 'Con error' },
          ].map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setWaFilter(opt.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors border ${
                waFilter === opt.id
                  ? opt.id === 'avisados'
                    ? 'bg-[#25D366]/15 border-[#25D366]/40 text-[#25D366]'
                    : opt.id === 'error'
                    ? 'bg-red-500/15 border-red-500/40 text-red-400'
                    : 'bg-zinc-700 border-zinc-600 text-white'
                  : 'border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-12 text-center text-zinc-500">Cargando pagos...</div>
        ) : (
          <div className="flex flex-col">
            {/* Cabecera (sólo desktop) */}
            <div className="hidden md:grid md:grid-cols-[2fr_1fr_1fr_auto] gap-4 px-4 py-3 bg-zinc-900/50 text-xs uppercase text-zinc-500 rounded-t-lg">
              <div>Alumno</div>
              <div>Estado</div>
              <div>Monto</div>
              <div className="text-right">Acciones</div>
            </div>
            
            <div className="flex flex-col gap-3 md:gap-0 md:divide-y md:divide-zinc-800 mt-2 md:mt-0">
              {filteredPayments.map(p => (
                <div key={p.id_alumno} className="flex flex-col md:grid md:grid-cols-[2fr_1fr_1fr_auto] gap-4 p-4 bg-zinc-900/40 md:bg-transparent hover:bg-zinc-800/50 rounded-xl md:rounded-none transition-colors items-start md:items-center border border-zinc-800/50 md:border-none">
                  {/* Alumno */}
                  <div className="flex flex-col gap-1 w-full">
                    <span className="font-medium text-zinc-100">{p.nombre_alumno}</span>
                        <div className="flex flex-wrap items-center gap-2 text-sm mt-1">
                      {p.pagado ? (
                        <span className="text-emerald-400 flex items-center gap-1">
                          <CheckCircle className="w-4 h-4" /> Pagado
                        </span>
                      ) : (
                        <span className="text-red-400">Pendiente</span>
                      )}
                      
                      {p.tipo_membresia !== 'por_clases' && p.dias_para_vencer !== null && p.dias_para_vencer !== undefined && (
                        <span className={`text-xs px-2 py-0.5 rounded-full ${
                          p.pagado ? 'bg-emerald-500/10 text-emerald-300/80 border border-emerald-500/20' :
                          p.dias_para_vencer < 0 ? 'bg-red-500/20 text-red-400' : 
                          p.dias_para_vencer === 0 ? 'bg-orange-500/20 text-orange-400' : 
                          p.dias_para_vencer <= 2 ? 'bg-yellow-500/20 text-yellow-400' : 
                          'bg-zinc-800 text-zinc-300'
                        }`}>
                          {p.dias_para_vencer < 0
                            ? `Vencido hace ${Math.abs(p.dias_para_vencer)} ${Math.abs(p.dias_para_vencer) === 1 ? 'día' : 'días'}`
                            : p.dias_para_vencer === 0
                            ? 'Vence hoy'
                            : `Faltan ${p.dias_para_vencer} ${p.dias_para_vencer === 1 ? 'día' : 'días'}`}
                        </span>
                      )}
                      
                      {p.bloqueado_por_pago && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-red-600/30 text-red-300 font-bold border border-red-500/50">
                          BLOQUEADO
                        </span>
                      )}

                      {/* Gym mode membership badge */}
                      {isGymMode && p.tipo_membresia && (
                        <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                          p.tipo_membresia === 'pase_libre' 
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}>
                          {p.tipo_membresia === 'pase_libre' ? 'Pase Libre' : 'Por Clases'}
                        </span>
                      )}

                      {/* Badge de estado de aviso WhatsApp */}
                      {p.ultimo_recordatorio_wa ? (
                        <button
                          type="button"
                          onClick={() => handleOpenWaHistory(p)}
                          title="Ver historial de recordatorios WhatsApp"
                          className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full font-semibold border transition-colors ${
                            p.ultimo_recordatorio_wa.estado === 'enviado'
                              ? 'bg-[#25D366]/10 border-[#25D366]/30 text-[#25D366] hover:bg-[#25D366]/20'
                              : 'bg-red-500/15 border-red-500/30 text-red-300 hover:bg-red-500/25'
                          }`}
                        >
                          <History className="w-3 h-3" />
                          {p.ultimo_recordatorio_wa.estado === 'enviado'
                            ? `Avisado ${formatShortDate(p.ultimo_recordatorio_wa.fecha_envio)} · ${p.ultimo_recordatorio_wa.origen === 'automatico' ? 'Auto' : 'Manual'}`
                            : p.ultimo_recordatorio_wa.estado === 'sin_telefono'
                            ? 'Sin tel. WA'
                            : p.ultimo_recordatorio_wa.estado === 'sesion_desconectada'
                            ? 'WA desconectado'
                            : 'Error WA'}
                        </button>
                      ) : !p.pagado ? (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-800/80 text-zinc-500 border border-zinc-700/60">
                          Sin avisar
                        </span>
                      ) : null}
                    </div>
                    
                    {/* Detalles Adicionales */}
                    <div className="flex flex-col gap-0.5 mt-1">
                      {p.tipo_membresia === 'por_clases' && (
                        <span className="text-xs font-bold text-amber-400 mt-1 flex items-center gap-1">
                          Clases Restantes: {p.clases_restantes || 0}
                          {(p.clases_restantes || 0) <= 2 && <span className="bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded-full ml-1 text-[10px]">¡POCAS!</span>}
                        </span>
                      )}
                      {p.pagado && p.pago?.fecha_pago && (
                        <span className="text-xs text-zinc-500">
                          Pagó el {new Date(p.pago.fecha_pago).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                        </span>
                      )}
                      {p.tipo_membresia !== 'por_clases' && (
                        p.fecha_vencimiento_pago ? (
                          <span className={`text-xs ${!p.pagado && p.dias_para_vencer < 0 ? 'text-red-400/90' : 'text-zinc-400'}`}>
                            {p.pagado ? 'Próximo vencimiento' : 'Vencimiento'}:{' '}
                            <span className="font-semibold text-zinc-200">{formatDueDate(p.fecha_vencimiento_pago)}</span>
                            {profile?.config_vencimiento_tipo === "fijo_por_alumno" && (
                              <span className="text-zinc-500"> (día {new Date(p.fecha_vencimiento_pago).getUTCDate()} de cada mes)</span>
                            )}
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-500">Sin fecha de vencimiento asignada</span>
                        )
                      )}
                    </div>
                  </div>

                  {/* Estado */}
                  <div className="flex items-center justify-between w-full md:w-auto">
                    <span className="text-zinc-500 text-xs uppercase md:hidden">Estado:</span>
                    {!p.estado_activo ? (
                       <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20">
                          Suspendido
                       </span>
                    ) : p.pagado ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        <CheckCircle className="w-3.5 h-3.5" /> Pagado
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-orange-500/10 text-orange-400 border border-orange-500/20">
                         Pendiente
                      </span>
                    )}
                  </div>

                  {/* Monto */}
                  <div className="flex items-center justify-between w-full md:w-auto">
                    <span className="text-zinc-500 text-xs uppercase md:hidden">Monto:</span>
                    <div className="font-medium text-emerald-400 flex items-center gap-2">
                      {p.pago?.monto ? `$${p.pago.monto}` : (p.pagado ? 'Sí' : '-')}
                    </div>
                  </div>

                  {/* Acciones */}
                  <div className="flex flex-wrap items-center justify-start md:justify-end gap-2 w-full mt-2 md:mt-0 pt-3 md:pt-0 border-t border-zinc-800/50 md:border-none">
                    <button
                      onClick={() => handleSendWhatsApp(p)}
                      className="p-2 rounded-lg bg-[#25D366]/10 text-[#25D366] hover:bg-[#25D366]/20 transition-colors"
                      title="Enviar WhatsApp de recordatorio"
                    >
                      <MessageCircle className="w-5 h-5" />
                    </button>
                    {p.tipo_membresia === 'por_clases' && (
                      <>
                      <button onClick={() => handleReloadClasses(p.id_alumno, p.gym_paquete_id)} className="px-3 py-2 text-sm bg-amber-600/20 text-amber-400 hover:bg-amber-600 hover:text-white rounded-lg transition-colors font-medium" title="Recargar Clases">
                        + Clases
                      </button>
                      <button
                        onClick={() => handleAdjustClasses(p.id_alumno)}
                        className="p-2 bg-zinc-800 text-zinc-400 hover:text-amber-400
                                   hover:bg-amber-500/10 rounded-lg transition-colors"
                        title="Ajustar clases manualmente"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5"
                          fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round"
                            strokeWidth="2"
                            d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                        </svg>
                      </button>
                      </>
                    )}
                    {p.tipo_membresia !== 'por_clases' && (
                      <button
                        type="button"
                        onClick={() => handleOpenDueDateModal(p)}
                        className="p-2 bg-zinc-800 text-zinc-400 hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg transition-colors"
                        title="Editar fecha de vencimiento"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5"
                          fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round"
                            strokeWidth="2"
                            d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                        </svg>
                      </button>
                    )}
                    {!p.pagado ? (
                      <button onClick={() => handleMarkPaid(p.id_alumno)} className="p-2 bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white rounded-lg transition-colors" title="Marcar Pagado">
                        <DollarSign className="w-5 h-5" />
                      </button>
                    ) : (
                      <button onClick={() => handleRevertPayment(p.pago.id_pago)} className="px-3 py-2 text-sm bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700 rounded-lg transition-colors font-medium" title="Anular Pago">
                         Anular
                      </button>
                    )}
                    <button onClick={() => handleToggleSuspend(p.id_alumno, p.estado_activo)} className={`p-2 rounded-lg transition-colors ml-auto md:ml-0 ${p.estado_activo ? 'bg-zinc-800 text-zinc-500 hover:text-red-400 hover:bg-red-500/10' : 'bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/40'}`} title={p.estado_activo ? "Suspender Alumno" : "Reactivar Alumno"}>
                      {p.estado_activo ? <Ban className="w-5 h-5" /> : <CheckCircle className="w-5 h-5" />}
                    </button>
                  </div>
                </div>
              ))}
              {filteredPayments.length === 0 && (
                <div className="p-8 text-center text-zinc-500 bg-zinc-900/20 rounded-xl">
                  No hay alumnos en esta categoría.
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* MODAL DE SELECCIÓN DE PAQUETE (GYM MODE) */}
      {reloadModal.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/80 backdrop-blur-sm p-4 font-sans text-zinc-200">
           <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 p-6 flex flex-col gap-6 shadow-2xl rounded-2xl animate-in fade-in zoom-in-95 duration-200">
              <div>
                <h3 className="text-xl font-bold text-white">Seleccionar Paquete</h3>
                <p className="text-sm text-zinc-400 mt-1">Elige el paquete que el alumno desea comprar o recargar.</p>
              </div>
              
              <div className="flex flex-col gap-3 max-h-[50vh] overflow-y-auto no-scrollbar">
                {gymConfig?.gym_paquetes_clases?.map(pkg => (
                  <button 
                    key={pkg.id} 
                    onClick={() => handleConfirmReloadPackage(pkg.id)}
                    className={`p-4 rounded-xl border flex justify-between items-center transition-all ${pkg.id === reloadModal.defaultPkgId ? 'border-amber-500 bg-amber-500/10' : 'border-zinc-700 bg-zinc-800/50 hover:bg-zinc-800 hover:border-zinc-600'}`}
                  >
                    <div className="flex flex-col text-left">
                       <span className="font-bold text-amber-400">{pkg.clases} Clases</span>
                       <span className="text-xs text-zinc-400 mt-0.5">{pkg.id === reloadModal.defaultPkgId ? 'Paquete actual' : 'Cambiar a este paquete'}</span>
                    </div>
                    <span className="font-bold text-white text-lg">${pkg.precio}</span>
                  </button>
                ))}
              </div>

              <div className="flex justify-end gap-3 mt-2">
                 <button onClick={() => setReloadModal({isOpen: false})} className="px-4 py-2 text-sm font-bold tracking-widest uppercase text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-all">Cancelar</button>
              </div>
           </div>
        </div>
      )}

      {/* MODAL DE ENVÍO MANUAL WHATSAPP (QR VINCULADO) */}
      {waManualModal.isOpen && waManualModal.student && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/80 backdrop-blur-sm p-4 font-sans text-zinc-200">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 p-6 flex flex-col gap-4 shadow-2xl rounded-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-[#25D366]" /> Enviar WhatsApp
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Para: <span className="text-zinc-200 font-semibold">{waManualModal.student.nombre_alumno}</span> ({waManualModal.student.telefono_alumno})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWaManualModal({ isOpen: false, student: null, message: '', sending: false })}
                className="p-1 text-zinc-500 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea
              rows={4}
              value={waManualModal.message}
              onChange={(e) => setWaManualModal(prev => ({ ...prev, message: e.target.value }))}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 text-sm text-zinc-100 outline-none focus:border-[#25D366]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWaManualModal({ isOpen: false, student: null, message: '', sending: false })}
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmSendManualWA}
                disabled={waManualModal.sending || !waManualModal.message.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-black uppercase tracking-wider bg-[#25D366] hover:bg-[#20bd5a] text-black rounded-lg disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {waManualModal.sending ? 'Enviando...' : 'Enviar ahora'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE EDICIÓN DE FECHA DE VENCIMIENTO (ESTÁNDAR / PASE LIBRE) */}
      {dueDateModal.isOpen && dueDateModal.student && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/80 backdrop-blur-sm p-4 font-sans text-zinc-200">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 p-6 flex flex-col gap-4 shadow-2xl rounded-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-white">Editar Fecha de Vencimiento</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Alumno: <span className="text-zinc-200 font-semibold">{dueDateModal.student.nombre_alumno}</span>
                  {dueDateModal.student.tipo_membresia === 'pase_libre' ? ' · Pase Libre' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDueDateModal({ isOpen: false, student: null, dateValue: '', saving: false })}
                className="p-1 text-zinc-500 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400">Nueva fecha de vencimiento</label>
              <input
                type="date"
                value={dueDateModal.dateValue}
                onChange={(e) => setDueDateModal(prev => ({ ...prev, dateValue: e.target.value }))}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              />
              <p className="text-[11px] text-zinc-500">
                Los recordatorios automáticos de WhatsApp y el contador de días se calcularán en base a esta fecha.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDueDateModal({ isOpen: false, student: null, dateValue: '', saving: false })}
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveDueDate}
                disabled={dueDateModal.saving || !dueDateModal.dateValue}
                className="px-4 py-2 text-xs font-black uppercase tracking-wider bg-emerald-500 hover:bg-emerald-400 text-black rounded-lg disabled:opacity-50"
              >
                {dueDateModal.saving ? 'Guardando...' : 'Guardar Fecha'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE HISTORIAL DE RECORDATORIOS WHATSAPP */}
      {waHistoryModal.isOpen && waHistoryModal.student && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/80 backdrop-blur-sm p-4 font-sans text-zinc-200">
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 p-6 flex flex-col gap-4 shadow-2xl rounded-2xl max-h-[85vh]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <History className="w-5 h-5 text-[#25D366]" /> Historial WhatsApp
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">{waHistoryModal.student.nombre_alumno}</p>
              </div>
              <button
                type="button"
                onClick={() => setWaHistoryModal({ isOpen: false, student: null, logs: [], loading: false })}
                className="p-1 text-zinc-500 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-2.5 pr-1">
              {waHistoryModal.loading ? (
                <p className="text-center text-sm text-zinc-500 py-8">Cargando historial...</p>
              ) : waHistoryModal.logs.length === 0 ? (
                <p className="text-center text-sm text-zinc-500 py-8">Sin recordatorios registrados.</p>
              ) : (
                waHistoryModal.logs.map((lg) => (
                  <div key={lg.id_log} className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          lg.estado === 'enviado'
                            ? 'bg-[#25D366]/15 text-[#25D366]'
                            : 'bg-red-500/15 text-red-400'
                        }`}>
                          {lg.estado === 'enviado' ? 'Enviado' : lg.estado}
                        </span>
                        <span className="text-zinc-300 font-semibold">{formatRuleLabel(lg.tipo_regla)}</span>
                        <span className="text-zinc-500">· {lg.origen === 'automatico' ? 'Auto' : 'Manual'}</span>
                      </div>
                      <span className="text-zinc-500 text-[11px]">
                        {new Date(lg.fecha_envio).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">{lg.mensaje_enviado}</p>
                    {lg.error_detalle && (
                      <p className="text-[11px] text-red-400">{lg.error_detalle}</p>
                    )}
                    {lg.estado !== 'enviado' && lg.estado !== 'sin_telefono' && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => handleRetryWaLog(lg.id_log)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200"
                        >
                          <RotateCcw className="w-3 h-3" /> Reintentar
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
