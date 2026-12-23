import React, { useState, useEffect, useCallback, useLayoutEffect, useRef } from 'react';
import {
  Sparkles, ChevronRight, ChevronLeft, X, CheckCircle2,
  Hand, Users, Dumbbell, ClipboardList, DollarSign, Smartphone, UserCog
} from 'lucide-react';

const TOUR_STEPS = [
  {
    id: 'welcome',
    module: 'Inicio',
    icon: Sparkles,
    title: '¡Bienvenido a Syncro!',
    description:
      'En menos de 2 minutos te mostraremos cómo configurar tu perfil, personalizar valoraciones, usar RIR/RPE y aproximaciones, ver estadísticas pro y controlar tus cobros.',
    target: null,
    panel: 'students',
    openInvite: false,
    demoStudent: false,
    progressTab: 'training',
  },
  {
    id: 'profile-finance',
    module: 'Perfil',
    icon: UserCog,
    title: '1. Perfil, Cobros y Reglas de Vencimiento',
    description:
      'Aquí defines tu tarifa, el estado inicial (Activo/Suspendido) y cómo se calculan los vencimientos. El alumno nunca escribe su fecha al registrarse: en Estándar "Individual" se asigna hoy + 30 días, en "Fijo" el día elegido, y en "Día distinto" arranca vacía hasta que la cargues.',
    target: '[data-tour="profile-finance-config"]',
    panel: 'profile',
    profileSection: 'finance',
    openInvite: false,
    demoStudent: false,
    progressTab: 'training',
    placement: 'right',
  },
  {
    id: 'profile-gym',
    module: 'Perfil',
    icon: Dumbbell,
    title: '2. Modo Estándar o Modo Gimnasio',
    description:
      'Cambia entre Personal Trainer o Gimnasio (Pase Libre, Por Clases o Ambos) y crea tus paquetes. Importante: en Pase Libre con regla "Individual", el alumno arranca sin fecha de vencimiento hasta registrar el primer pago o asignarla manualmente con el lápiz en Finanzas.',
    target: '[data-tour="profile-gym-mode"]',
    panel: 'profile',
    profileSection: 'gym',
    openInvite: false,
    demoStudent: false,
    progressTab: 'training',
    placement: 'right',
    interactiveHint: 'Puedes hacer clic en Estándar o Gimnasio para ver las opciones.',
  },
  {
    id: 'profile-whatsapp',
    module: 'Perfil',
    icon: UserCog,
    title: '3. Recordatorios Automáticos WhatsApp',
    description:
      'Vincula tu WhatsApp escaneando un QR ($0/msg) y elige reglas independientes según tu cuenta: días antes, el mismo día o días después de vencido (Estándar y Pase Libre), y pocas/0 clases (Gimnasio Por Clases), con plantillas y horario diario configurables.',
    target: '[data-tour="profile-whatsapp"]',
    panel: 'profile',
    profileSection: 'whatsapp',
    openInvite: false,
    demoStudent: false,
    progressTab: 'training',
    placement: 'right',
  },
  {
    id: 'profile-assessments',
    module: 'Perfil',
    icon: ClipboardList,
    title: '3. Valoraciones, RIR/RPE y Visibilidad',
    description:
      'Configura a tu medida la Anamnesis Inicial y el Check-in Pre-Entreno (Readiness + preguntas extra). Además, define si trabajas clásico o con Aproximaciones/RIR-RPE y qué gráficos ve el alumno.',
    target: '[data-tour="profile-assessments"]',
    panel: 'profile',
    profileSection: 'assessments',
    openInvite: false,
    demoStudent: false,
    progressTab: 'training',
    placement: 'right',
    interactiveHint: 'Explora las 3 pestañas: Anamnesis, Check-in Pre-Entreno y RIR/RPE.',
  },
  {
    id: 'invite-generate',
    module: 'Alumnos',
    icon: Users,
    title: '4. Invita a tus Alumnos (¡Manos a la obra!)',
    description:
      'Para vincular alumnos necesitas generar tu enlace único. Con él obtendrás tus códigos QR de registro e inicio rápido, un Link Mágico para WhatsApp y vinculación por email.',
    target: '[data-tour="invite-card"]',
    panel: 'students',
    openInvite: true,
    demoStudent: false,
    progressTab: 'training',
    placement: 'right',
    requiresInviteAction: true,
    interactiveHint: '¡Haz clic en "Generar Mi Enlace" dentro del recuadro resaltado!',
  },
  {
    id: 'students-list',
    module: 'Alumnos',
    icon: Users,
    title: '5. Lista de Alumnos y Alertas de Molestias',
    description:
      'Aquí gestionas tus alumnos. Si alguno reporta una molestia o dolor en su Check-in o al cerrar el entreno, aparecerá una alerta automática arriba preguntándote si quieres modificar su rutina al instante.',
    target: '[data-tour="students-list"]',
    panel: 'students',
    openInvite: false,
    demoStudent: false,
    useDemoCard: true,
    progressTab: 'training',
    placement: 'left',
  },
  {
    id: 'student-progress',
    module: 'Progreso',
    icon: ClipboardList,
    title: '6. Mega Dashboard de Progreso y PDF',
    description:
      'Visualiza KPIs con deltas vs el mes anterior, e1RM ajustado por RIR/RPE, Mapa de Volumen por grupo muscular, Readiness vs Carga, sensaciones del alumno y botón para descargar un Reporte PDF.',
    target: '[data-tour="student-progress-training"]',
    panel: 'students',
    openInvite: false,
    demoStudent: true,
    progressTab: 'training',
    placement: 'bottom',
  },
  {
    id: 'student-anamnesis',
    module: 'Progreso',
    icon: ClipboardList,
    title: '7. Ficha Inicial (Anamnesis) del Alumno',
    description:
      'Consulta en un vistazo el objetivo, experiencia, hábitos de sueño/estrés, lesiones previas (destacadas en alerta) y lo que tu alumno te contó libremente antes de empezar.',
    target: '[data-tour="student-anamnesis-panel"]',
    panel: 'students',
    openInvite: false,
    demoStudent: true,
    progressTab: 'anamnesis',
    placement: 'bottom',
  },
  {
    id: 'student-evaluations',
    module: 'Progreso',
    icon: ClipboardList,
    title: '8. Evaluaciones Físicas y Corporales con Gráficos',
    description:
      'Registra tests físicos (1RM, CMJ, Cooper) y bioimpedancia (% grasa, músculo, perímetros) con gráficos automáticos de evolución y tarjetas de delta desde la primera medición.',
    target: '[data-tour="student-evaluations-panel"]',
    panel: 'students',
    openInvite: false,
    demoStudent: true,
    progressTab: 'evaluations',
    placement: 'bottom',
  },
  {
    id: 'exercises-catalog',
    module: 'Ejercicios',
    icon: Dumbbell,
    title: '9. Catálogo y Ejercicios Personalizados',
    description:
      'Syncro incluye un catálogo global listo para usar. Además, puedes añadir tus propios videos de YouTube a cualquier ejercicio o crear ejercicios nuevos con GIF y bandas.',
    target: '[data-tour="exercises-custom-form"]',
    panel: 'exercises',
    openInvite: false,
    demoStudent: false,
    progressTab: 'training',
    placement: 'bottom',
  },
  {
    id: 'routine-actions',
    module: 'Rutinas',
    icon: ClipboardList,
    title: '10. Rutinas Clásicas o Pro (Aprox. y RIR/RPE)',
    description:
      'Usa "Crear Rutina" para trabajar de forma clásica o activar el Modo Pro (series y guía de aproximación, RIR/RPE objetivo y rango de reps), o usa "Importar Rutina" desde Excel, CSV, Word o PDF con detección automática de todos los campos de Modo Pro.',
    target: '[data-tour="routine-actions"]',
    fallbackTarget: '[data-tour="mobile-menu-btn"]',
    panel: 'routines',
    openInvite: false,
    demoStudent: false,
    progressTab: 'training',
    placement: 'bottom',
  },
  {
    id: 'routines-list',
    module: 'Rutinas',
    icon: ClipboardList,
    title: '11. Versionado y Asignación Masiva',
    description:
      'Desde "Mis Rutinas" puedes editar (creando versiones inmutables), duplicar planes y usar "Asignar a Alumnos" para enviar la misma rutina a uno o varios alumnos de una sola vez.',
    target: '[data-tour="routines-list"]',
    panel: 'routines',
    openInvite: false,
    demoStudent: false,
    useDemoCard: true,
    progressTab: 'training',
    placement: 'top',
  },
  {
    id: 'finances',
    module: 'Finanzas',
    icon: DollarSign,
    title: '13. Control Total de Finanzas y Vencimientos',
    description:
      'Ve siempre la fecha de vencimiento y los días restantes en Estándar y Pase Libre, usa el ícono del lápiz para editar la fecha exacta (o ajustar clases en Por Clases), filtra alumnos avisados por WhatsApp y revisa el historial de cada envío.',
    target: '[data-tour="finances-summary"]',
    panel: 'finances',
    openInvite: false,
    demoStudent: false,
    useDemoCard: true,
    progressTab: 'training',
    placement: 'bottom',
  },
  {
    id: 'pwa-install',
    module: 'App',
    icon: Smartphone,
    title: '13. Instala Syncro en tu Celular',
    description:
      'En "Cómo usar" encontrarás la guía rápida para instalar Syncro como app en Android o iPhone, además de un botón para repetir este tour interactivo cuando quieras.',
    target: '[data-tour="pwa-install-card"]',
    panel: 'tutorial',
    openInvite: false,
    demoStudent: false,
    progressTab: 'training',
    placement: 'bottom',
  },
];

export default function CoachOnboardingTour({
  isOpen,
  onClose,
  onComplete,
  onNavigateState,
  invitationsCount = 0,
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const [cardHeight, setCardHeight] = useState(280);
  const popoverRef = useRef(null);
  const [viewport, setViewport] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1200,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const currentStep = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];

  // Resetear al abrir
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  // Sincronizar estado de CoachDashboard antes de cada paso
  useEffect(() => {
    if (!isOpen || !currentStep) return;
    onNavigateState({
      panel: currentStep.panel,
      openInvite: Boolean(currentStep.openInvite),
      demoStudent: Boolean(currentStep.demoStudent),
      useDemoCard: Boolean(currentStep.useDemoCard),
      progressTab: currentStep.progressTab || 'training',
      profileSection: currentStep.profileSection,
    });
  }, [isOpen, stepIndex]);

  const measureTarget = useCallback(() => {
    if (!isOpen) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport((prev) => (prev.width === vw && prev.height === vh ? prev : { width: vw, height: vh }));

    if (popoverRef.current) {
      const ch = Math.ceil(popoverRef.current.getBoundingClientRect().height);
      if (ch > 0) {
        setCardHeight((prev) => (Math.abs(prev - ch) > 2 ? ch : prev));
      }
    }

    if (!currentStep?.target) {
      setTargetRect((prev) => (prev === null ? prev : null));
      return;
    }

    let el = document.querySelector(currentStep.target);
    // Si el elemento está oculto (ej. nav desktop en móvil), usar fallbackTarget si existe
    if (el) {
      const style = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (style.display === 'none' || (r.width === 0 && r.height === 0)) {
        el = currentStep.fallbackTarget ? document.querySelector(currentStep.fallbackTarget) : null;
      }
    } else if (currentStep.fallbackTarget) {
      el = document.querySelector(currentStep.fallbackTarget);
    }

    if (!el) {
      setTargetRect((prev) => (prev === null ? prev : null));
      return;
    }

    const rect = el.getBoundingClientRect();
    const pad = 8;
    const nextRect = {
      top: Math.max(4, rect.top - pad),
      left: Math.max(4, rect.left - pad),
      width: Math.min(vw - 8, rect.width + pad * 2),
      height: rect.height + pad * 2,
      rawTop: rect.top,
      rawBottom: rect.bottom,
    };

    setTargetRect((prev) => {
      if (
        prev &&
        Math.abs(prev.top - nextRect.top) < 1 &&
        Math.abs(prev.left - nextRect.left) < 1 &&
        Math.abs(prev.width - nextRect.width) < 1 &&
        Math.abs(prev.height - nextRect.height) < 1
      ) {
        return prev;
      }
      return nextRect;
    });
  }, [isOpen, currentStep]);

  // Scroll suave al cambiar de paso y medición continua por cambios de DOM/lazy load
  useLayoutEffect(() => {
    if (!isOpen) return;

    const scrollTimer = setTimeout(() => {
      if (currentStep?.target) {
        let el = document.querySelector(currentStep.target);
        if (el) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0 && currentStep.fallbackTarget) {
            el = document.querySelector(currentStep.fallbackTarget);
          }
        }
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
      }
      measureTarget();
    }, 180);

    const retryTimer1 = setTimeout(measureTarget, 450);
    const retryTimer2 = setTimeout(measureTarget, 900);

    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);

    const observer = new MutationObserver(() => measureTarget());
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });

    return () => {
      clearTimeout(scrollTimer);
      clearTimeout(retryTimer1);
      clearTimeout(retryTimer2);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
      observer.disconnect();
    };
  }, [isOpen, stepIndex, currentStep, measureTarget]);

  if (!isOpen) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;
  const isMobile = viewport.width < 768;
  const StepIcon = currentStep.icon || Sparkles;
  const inviteCompleted = currentStep.requiresInviteAction && invitationsCount > 0;

  const handleNext = () => {
    if (isLast) {
      onComplete();
    } else {
      setStepIndex((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    if (!isFirst) {
      setStepIndex((prev) => prev - 1);
    }
  };

  // Calcular estilo de la tarjeta flotante evitando tapar el elemento resaltado
  const getPopoverStyle = () => {
    if (!targetRect) {
      return {};
    }
    if (isMobile) {
      const targetCenterY = targetRect.top + targetRect.height / 2;
      const targetInLowerHalf = targetCenterY > viewport.height * 0.5;
      return targetInLowerHalf
        ? { position: 'fixed', top: '16px', left: '16px', right: '16px', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto' }
        : { position: 'fixed', bottom: '16px', left: '16px', right: '16px', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto' };
    }

    const preferredWidth = 380;
    const minSideWidth = 280;
    const gap = 16;
    const margin = 16;
    const estHeight = Math.min(cardHeight || 280, viewport.height - margin * 2);

    const targetRight = targetRect.left + targetRect.width;
    const targetBottom = targetRect.top + targetRect.height;

    const spaceRight = viewport.width - targetRight - gap - margin;
    const spaceLeft = targetRect.left - gap - margin;
    const spaceBottom = viewport.height - targetBottom - gap - margin;
    const spaceTop = targetRect.top - gap - margin;

    const order = [];
    if (currentStep.placement) order.push(currentStep.placement);
    for (const dir of ['right', 'left', 'bottom', 'top']) {
      if (!order.includes(dir)) order.push(dir);
    }

    for (const dir of order) {
      if (dir === 'right' && spaceRight >= minSideWidth) {
        const width = Math.min(preferredWidth, spaceRight);
        const top = Math.max(margin, Math.min(viewport.height - estHeight - margin, targetRect.top));
        return { position: 'fixed', top: `${top}px`, left: `${targetRight + gap}px`, width: `${width}px` };
      }
      if (dir === 'left' && spaceLeft >= minSideWidth) {
        const width = Math.min(preferredWidth, spaceLeft);
        const top = Math.max(margin, Math.min(viewport.height - estHeight - margin, targetRect.top));
        return { position: 'fixed', top: `${top}px`, left: `${targetRect.left - gap - width}px`, width: `${width}px` };
      }
      if (dir === 'bottom' && spaceBottom >= estHeight) {
        const width = Math.min(preferredWidth, viewport.width - margin * 2);
        const left = Math.max(margin, Math.min(viewport.width - width - margin, targetRect.left));
        return { position: 'fixed', top: `${targetBottom + gap}px`, left: `${left}px`, width: `${width}px` };
      }
      if (dir === 'top' && spaceTop >= estHeight) {
        const width = Math.min(preferredWidth, viewport.width - margin * 2);
        const left = Math.max(margin, Math.min(viewport.width - width - margin, targetRect.left));
        return { position: 'fixed', top: `${targetRect.top - gap - estHeight}px`, left: `${left}px`, width: `${width}px` };
      }
    }

    // Fallback si la pantalla es muy chica para cualquier lado completo: usar el costado con más aire o esquina inferior derecha
    const bestSide = Math.max(spaceRight, spaceLeft);
    if (bestSide >= 240) {
      const width = Math.min(preferredWidth, bestSide);
      const top = Math.max(margin, Math.min(viewport.height - estHeight - margin, targetRect.top));
      const left = spaceRight >= spaceLeft ? targetRight + gap : targetRect.left - gap - width;
      return { position: 'fixed', top: `${top}px`, left: `${left}px`, width: `${width}px` };
    }

    const fallbackWidth = Math.min(340, viewport.width - margin * 2);
    return {
      position: 'fixed',
      bottom: `${margin}px`,
      right: `${margin}px`,
      width: `${fallbackWidth}px`,
      maxHeight: `calc(100vh - ${margin * 2}px)`,
      overflowY: 'auto',
    };
  };

  return (
    <div className="fixed inset-0 z-[120] pointer-events-none">
      {/* Overlay SVG con recorte dinámico (permite clics dentro del agujero) */}
      <svg className="fixed inset-0 w-full h-full pointer-events-none">
        <defs>
          <mask id="syncro-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx="16"
                ry="16"
                fill="black"
                className="transition-all duration-300 ease-out"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(9, 9, 11, 0.78)"
          mask="url(#syncro-spotlight-mask)"
        />
      </svg>

      {/* Bloqueadores alrededor del hueco para que el usuario no haga clic fuera por accidente */}
      {!targetRect ? (
        <div className="fixed inset-0 pointer-events-auto" />
      ) : (
        <>
          <div className="fixed left-0 right-0 top-0 pointer-events-auto" style={{ height: Math.max(0, targetRect.top) }} />
          <div className="fixed left-0 right-0 bottom-0 pointer-events-auto" style={{ top: targetRect.top + targetRect.height }} />
          <div className="fixed left-0 pointer-events-auto" style={{ top: targetRect.top, height: targetRect.height, width: Math.max(0, targetRect.left) }} />
          <div className="fixed right-0 pointer-events-auto" style={{ top: targetRect.top, height: targetRect.height, left: targetRect.left + targetRect.width }} />
          {/* Anillo luminoso alrededor del elemento resaltado */}
          <div
            className="fixed rounded-2xl ring-2 ring-blue-500 shadow-[0_0_30px_rgba(59,130,246,0.45)] pointer-events-none transition-all duration-300 ease-out"
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
            }}
          />
        </>
      )}

      {/* Tarjeta flotante o modal de bienvenida */}
      <div
        className={`pointer-events-auto z-[130] ${
          !targetRect
            ? 'fixed inset-0 flex items-center justify-center p-4'
            : ''
        }`}
      >
        <div
          ref={popoverRef}
          style={targetRect ? getPopoverStyle() : undefined}
          className={`${
            !targetRect ? 'w-full max-w-md' : ''
          } bg-zinc-900/95 backdrop-blur-xl border border-zinc-700/80 rounded-2xl p-5 shadow-2xl shadow-black/60 text-zinc-100 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-200`}
        >
          {/* Cabecera */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400 shrink-0">
                <StepIcon className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-500/20">
                    {currentStep.module}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-500">
                    Paso {stepIndex + 1} de {TOUR_STEPS.length}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mt-1 leading-snug">
                  {currentStep.title}
                </h3>
              </div>
            </div>
            <button
              onClick={onClose}
              title="Saltar tutorial"
              className="text-zinc-500 hover:text-white p-1 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Barra de progreso */}
          <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-300"
              style={{ width: `${((stepIndex + 1) / TOUR_STEPS.length) * 100}%` }}
            />
          </div>

          {/* Descripción */}
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            {currentStep.description}
          </p>

          {/* Hint interactivo "Manos a la obra" */}
          {currentStep.interactiveHint && (
            <div
              className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2.5 ${
                inviteCompleted
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-blue-500/10 border-blue-500/30 text-blue-300'
              }`}
            >
              {inviteCompleted ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>¡Excelente! Tu enlace y códigos QR ya están listos. Pulsa Siguiente para continuar.</span>
                </>
              ) : (
                <>
                  <Hand className="w-4 h-4 text-blue-400 shrink-0 animate-bounce" />
                  <span>{currentStep.interactiveHint}</span>
                </>
              )}
            </div>
          )}

          {/* Controles */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-800/80">
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-semibold text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer px-2 py-1.5"
            >
              Saltar tour
            </button>

            <div className="flex items-center gap-2">
              {!isFirst && (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Anterior
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold flex items-center gap-1 shadow-lg shadow-blue-500/20 transition-all cursor-pointer"
              >
                {isFirst ? 'Comenzar Tour' : isLast ? 'Finalizar Tour' : 'Siguiente'}
                {!isLast && <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
