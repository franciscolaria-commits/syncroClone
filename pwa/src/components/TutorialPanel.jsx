import React, { useState } from 'react';
import { 
  Users, QrCode, Link as LinkIcon, Mail, Dumbbell, ClipboardList, 
  CheckCircle, DollarSign, Settings, RefreshCcw, Handshake, AlertCircle,
  ChevronDown, ChevronUp, Check, MousePointerClick, Smartphone, Apple, PlayCircle
} from 'lucide-react';

export default function TutorialPanel({ userType = 'coach', onStartInteractiveTour }) {
  const [openSections, setOpenSections] = useState({
    instalar: true,
    alumnos: userType === 'coach',
    rutinas: false,
    finanzas: false,
    gym: false
  });

  const toggleSection = (section) => {
    setOpenSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  return (
    <div className="flex flex-col gap-6 animate-fade-in w-full max-w-4xl mx-auto">
      <div className="glass-card rounded-2xl p-6 shadow-lg border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2 mb-2">
            <MousePointerClick className="text-blue-500 w-6 h-6" />
            Cómo Usar Syncro
          </h2>
          <p className="text-sm text-zinc-400">
            {userType === 'coach' 
              ? 'Bienvenido a la guía rápida. Aquí aprenderás a instalar la app, gestionar a tus alumnos, crear rutinas y llevar el control de tus finanzas.'
              : 'Bienvenido a la guía rápida. Aquí aprenderás cómo instalar la aplicación en tu celular para tener acceso directo a tus entrenamientos.'}
          </p>
        </div>
        {userType === 'coach' && onStartInteractiveTour && (
          <button
            type="button"
            onClick={onStartInteractiveTour}
            className="shrink-0 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-blue-500/20 transition-all cursor-pointer"
          >
            <PlayCircle className="w-4 h-4" />
            Iniciar Tour Interactivo
          </button>
        )}
      </div>

      {/* SECCIÓN 0: INSTALAR APP */}
      <div data-tour="pwa-install-card" className="glass-card rounded-2xl shadow-lg border border-zinc-800 overflow-hidden">
        <div 
          className="p-6 flex items-center justify-between cursor-pointer bg-zinc-900/40 hover:bg-zinc-800/60 transition-colors"
          onClick={() => toggleSection('instalar')}
        >
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-zinc-100">Instalar Syncro como App</h3>
              <p className="text-xs text-zinc-500">Agrega un acceso directo a la pantalla de inicio de tu celular</p>
            </div>
          </div>
          {openSections.instalar ? <ChevronUp className="text-zinc-400" /> : <ChevronDown className="text-zinc-400" />}
        </div>
        
        {openSections.instalar && (
          <div className="p-6 border-t border-zinc-800 bg-zinc-900/20 flex flex-col gap-6">
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Android */}
              <div className="p-5 bg-zinc-900/60 border border-zinc-800 rounded-xl flex flex-col gap-3">
                <div className="flex items-center gap-2 mb-2">
                  <Smartphone className="w-5 h-5 text-emerald-400" />
                  <h4 className="font-bold text-zinc-200 text-base">En Android (Google Chrome)</h4>
                </div>
                <ol className="list-decimal pl-5 space-y-3 text-sm text-zinc-400">
                  <li>Abre Syncro desde el navegador <strong>Google Chrome</strong>.</li>
                  <li>Toca el icono de los <strong>tres puntitos verticales</strong> en la esquina superior derecha del navegador.</li>
                  <li>Busca y selecciona la opción <strong>"Agregar a la pantalla principal"</strong> o <strong>"Instalar aplicación"</strong>.</li>
                  <li>Confirma tocando en <strong>Agregar</strong>. ¡Listo! Ahora verás el ícono de Syncro junto a tus otras apps.</li>
                </ol>
              </div>

              {/* iPhone */}
              <div className="p-5 bg-zinc-900/60 border border-zinc-800 rounded-xl flex flex-col gap-3">
                <div className="flex items-center gap-2 mb-2">
                  <Apple className="w-5 h-5 text-zinc-200" />
                  <h4 className="font-bold text-zinc-200 text-base">En iPhone (Safari)</h4>
                </div>
                <ol className="list-decimal pl-5 space-y-3 text-sm text-zinc-400">
                  <li>Abre Syncro desde el navegador <strong>Safari</strong> (es obligatorio usar Safari).</li>
                  <li>Toca el icono de <strong>Compartir</strong> en la barra inferior (el cuadrado con una flecha apuntando hacia arriba).</li>
                  <li>Desliza el menú hacia abajo y selecciona <strong>"Agregar a inicio"</strong> (Add to Home Screen).</li>
                  <li>Toca <strong>Agregar</strong> en la esquina superior derecha. ¡Listo! Ya tienes la app en tu pantalla de inicio.</li>
                </ol>
              </div>
            </div>

          </div>
        )}
      </div>

      {userType === 'coach' && (
        <>
          {/* SECCIÓN 1: ALUMNOS */}
          <div className="glass-card rounded-2xl shadow-lg border border-zinc-800 overflow-hidden">
            <div 
              className="p-6 flex items-center justify-between cursor-pointer bg-zinc-900/40 hover:bg-zinc-800/60 transition-colors"
              onClick={() => toggleSection('alumnos')}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-zinc-100">1. Vincular Alumnos</h3>
                  <p className="text-xs text-zinc-500">Formas de conectar a tus alumnos con tu cuenta</p>
                </div>
              </div>
              {openSections.alumnos ? <ChevronUp className="text-zinc-400" /> : <ChevronDown className="text-zinc-400" />}
            </div>
            
            {openSections.alumnos && (
              <div className="p-6 border-t border-zinc-800 bg-zinc-900/20 flex flex-col gap-6">
                <div className="p-4 bg-blue-900/10 border border-blue-500/20 rounded-xl flex gap-3">
                  <AlertCircle className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-zinc-300">
                    <strong className="text-white">¡Importante para entrenadores nuevos!</strong> Para poder ver las opciones de registro y vinculación para tus alumnos, primero debes tocar el botón <span className="bg-blue-600 text-white px-2 py-0.5 rounded text-xs mx-1">Generar Mi Enlace</span> en la pestaña de Alumnos.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-zinc-900/60 border border-zinc-800 rounded-xl">
                    <div className="flex items-center gap-2 mb-2">
                      <QrCode className="w-4 h-4 text-emerald-400" />
                      <h4 className="font-bold text-zinc-200 text-sm">QR de Registro</h4>
                    </div>
                    <p className="text-xs text-zinc-400">
                      En la pestaña de <strong>Alumnos</strong>, encontrarás un QR de registro. Al escanearlo con el celular, el alumno es llevado a la pantalla de creación de cuenta y se vincula automáticamente.
                    </p>
                  </div>

                  <div className="p-4 bg-zinc-900/60 border border-zinc-800 rounded-xl">
                    <div className="flex items-center gap-2 mb-2">
                      <LinkIcon className="w-4 h-4 text-indigo-400" />
                      <h4 className="font-bold text-zinc-200 text-sm">Link Mágico</h4>
                    </div>
                    <p className="text-xs text-zinc-400">
                      Copia el Link Mágico desde la sección <strong>Alumnos</strong> y envíalo por WhatsApp o Instagram. Al hacer clic, el alumno entrará a la app y quedará vinculado al instante.
                    </p>
                  </div>

                  <div className="p-4 bg-zinc-900/60 border border-zinc-800 rounded-xl">
                    <div className="flex items-center gap-2 mb-2">
                      <Mail className="w-4 h-4 text-orange-400" />
                      <h4 className="font-bold text-zinc-200 text-sm">Vinculación por Email</h4>
                    </div>
                    <p className="text-xs text-zinc-400">
                      El alumno puede registrarse normalmente y, cuando la app le pregunte por su entrenador, solo debe ingresar <strong>tu correo electrónico</strong> (el que usás para iniciar sesión).
                    </p>
                  </div>

                  <div className="p-4 bg-zinc-900/60 border border-zinc-800 rounded-xl">
                    <div className="flex items-center gap-2 mb-2">
                      <Handshake className="w-4 h-4 text-pink-400" />
                      <h4 className="font-bold text-zinc-200 text-sm">QR de Inicio Rápido</h4>
                    </div>
                    <p className="text-xs text-zinc-400">
                      Para los alumnos que ya tienen su cuenta, podés mostrarles el <strong>QR de Login</strong>. Al escanearlo, irán directo a la pantalla de iniciar sesión sin perder tiempo.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* SECCIÓN 2: RUTINAS */}
          <div className="glass-card rounded-2xl shadow-lg border border-zinc-800 overflow-hidden">
            <div 
              className="p-6 flex items-center justify-between cursor-pointer bg-zinc-900/40 hover:bg-zinc-800/60 transition-colors"
              onClick={() => toggleSection('rutinas')}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-zinc-100">2. Crear y Asignar Rutinas</h3>
                  <p className="text-xs text-zinc-500">Flujo de trabajo para armar planes de entrenamiento</p>
                </div>
              </div>
              {openSections.rutinas ? <ChevronUp className="text-zinc-400" /> : <ChevronDown className="text-zinc-400" />}
            </div>
            
            {openSections.rutinas && (
              <div className="p-6 border-t border-zinc-800 bg-zinc-900/20">
                
                <div className="space-y-6">
                  <div className="flex gap-4">
                    <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center font-bold text-zinc-300 flex-shrink-0">1</div>
                    <div>
                      <h4 className="font-bold text-zinc-200 mb-1 flex items-center gap-2">
                        <Dumbbell className="w-4 h-4 text-zinc-400" /> Ejercicios (Opcional)
                      </h4>
                      <p className="text-sm text-zinc-400">
                        La plataforma ya cuenta con ejercicios predeterminados. Si necesitás agregar uno específico tuyo (con tu propio video o GIF), podés crearlo desde la pestaña <strong>Ejercicios</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center font-bold text-zinc-300 flex-shrink-0">2</div>
                    <div>
                      <h4 className="font-bold text-zinc-200 mb-1 flex items-center gap-2">
                        <ClipboardList className="w-4 h-4 text-zinc-400" /> Crear o Importar una Rutina (Clásica o Modo Pro)
                      </h4>
                      <p className="text-sm text-zinc-400">
                        En el menú superior (o lateral), hacé clic en <strong className="text-indigo-400">Crear Rutina</strong> para armarla en el Workout Builder (con soporte de <strong>Modo Pro</strong>: series y guía de aproximación, rango de repeticiones, RIR/RPE objetivo, descansos y notas), o tocá <strong className="text-emerald-400">Importar Rutina</strong> para subir archivos Excel, CSV, Word o PDF de uno o múltiples alumnos detectando automáticamente todos los campos de Modo Pro.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="w-8 h-8 rounded-full bg-blue-600 border border-blue-500 flex items-center justify-center font-bold text-white flex-shrink-0">3</div>
                    <div>
                      <h4 className="font-bold text-zinc-200 mb-1 flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-zinc-400" /> Asignar al Alumno
                      </h4>
                      <p className="text-sm text-zinc-400">
                        Una vez creada la rutina, podés asignarla a tus alumnos directamente desde la pestaña <strong>Mis Rutinas</strong>.
                      </p>
                      <ul className="list-disc pl-5 mt-2 space-y-1 text-sm text-zinc-400">
                        <li>Tocá en "Opciones de la rutina" y luego <strong>Asignación Masiva</strong> para dársela a uno o varios alumnos a la vez.</li>
                      </ul>
                    </div>
                  </div>
                </div>

              </div>
            )}
          </div>

          {/* SECCIÓN 3: FINANZAS */}
          <div className="glass-card rounded-2xl shadow-lg border border-zinc-800 overflow-hidden mb-8">
            <div 
              className="p-6 flex items-center justify-between cursor-pointer bg-zinc-900/40 hover:bg-zinc-800/60 transition-colors"
              onClick={() => toggleSection('finanzas')}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-zinc-100">3. Control de Finanzas</h3>
                  <p className="text-xs text-zinc-500">Gestión de pagos, cobros y vencimientos</p>
                </div>
              </div>
              {openSections.finanzas ? <ChevronUp className="text-zinc-400" /> : <ChevronDown className="text-zinc-400" />}
            </div>
            
            {openSections.finanzas && (
              <div className="p-6 border-t border-zinc-800 bg-zinc-900/20 flex flex-col gap-6">
                
                <div className="bg-zinc-900/50 border border-zinc-700/50 rounded-xl p-5">
                  <h4 className="font-bold text-white flex items-center gap-2 mb-3">
                    <Settings className="w-4 h-4 text-zinc-400" /> Configuración Principal (Sección Perfil)
                  </h4>
                  <p className="text-sm text-zinc-400 mb-4">
                    En tu <strong className="text-blue-400">Perfil</strong>, podés configurar cómo se comportan los nuevos alumnos:
                  </p>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-zinc-950/50 p-3.5 rounded-lg border border-zinc-800">
                      <span className="text-xs font-bold text-zinc-200 block mb-1">Estado Inicial</span>
                      <p className="text-xs text-zinc-500 leading-relaxed">Podés hacer que entren <strong>Activos</strong> directo a la app, o que entren <strong>Suspendidos</strong> y no puedan hacer nada hasta que vos los habilites (ideal si cobrás por adelantado).</p>
                    </div>
                    <div className="bg-zinc-950/50 p-3.5 rounded-lg border border-zinc-800">
                      <span className="text-xs font-bold text-zinc-200 block mb-1">¿El alumno elige su fecha de vencimiento?</span>
                      <p className="text-xs text-zinc-500 leading-relaxed"><strong>No.</strong> El alumno nunca escribe su fecha de vencimiento al registrarse. El sistema la calcula automáticamente según tu tipo de cuenta y regla de cobro (o vos la asignás con el lápiz en Finanzas).</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                    <div className="bg-zinc-950/50 p-4 rounded-lg border border-blue-500/20">
                      <span className="text-xs font-bold text-blue-400 block mb-2">Cuenta Estándar (Personal Trainer)</span>
                      <ul className="text-xs text-zinc-400 space-y-1.5 list-disc pl-4 leading-relaxed">
                        <li><strong>Individual (por defecto):</strong> al registrarse, se le asigna automáticamente <strong>hoy + 30 días</strong>.</li>
                        <li><strong>Fijo para todos:</strong> ej. día 10; se le asigna ese día del mes actual (o del mes siguiente si ya pasó).</li>
                        <li><strong>Día distinto por alumno:</strong> arranca <strong>vacía</strong> hasta que vos se la asignes al activarlo o con el lápiz en Finanzas.</li>
                      </ul>
                    </div>
                    <div className="bg-zinc-950/50 p-4 rounded-lg border border-emerald-500/20">
                      <span className="text-xs font-bold text-emerald-400 block mb-2">Modo Gimnasio — Pase Libre</span>
                      <ul className="text-xs text-zinc-400 space-y-1.5 list-disc pl-4 leading-relaxed">
                        <li><strong>Individual:</strong> a diferencia del modo Estándar, al registrarse <strong>NO se asigna fecha automáticamente</strong> (arranca vacía). Recién se le asigna <strong>hoy + 30 días</strong> cuando marcás el primer pago o cuando vos cargás la fecha con el lápiz en Finanzas.</li>
                        <li><strong>Fijo para todos:</strong> se asigna automáticamente el día fijo configurado.</li>
                        <li><strong>Día distinto por alumno:</strong> arranca <strong>vacía</strong> hasta que vos la asignes.</li>
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="bg-zinc-900/50 border border-zinc-700/50 rounded-xl p-5">
                  <h4 className="font-bold text-white flex items-center gap-2 mb-3">
                    <RefreshCcw className="w-4 h-4 text-zinc-400" /> El Panel de Finanzas
                  </h4>
                  <p className="text-sm text-zinc-400 mb-4">
                    Aquí verás la lista de alumnos según su estado (Al Día, Pendientes o Suspendidos). 
                  </p>
                  
                  <ul className="space-y-3 text-sm text-zinc-300">
                    <li className="flex gap-2">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" /> 
                      <span><strong>Marcar Pagado:</strong> Al tocar el botón verde, registrás el pago. El sistema le suma un mes a su vencimiento o acomoda la fecha automáticamente según tus reglas.</span>
                    </li>
                    <li className="flex gap-2">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" /> 
                      <span><strong>Anular Pago:</strong> Si te equivocaste, podés anular el pago registrado de este mes y volver al alumno a estado "Pendiente".</span>
                    </li>
                    <li className="flex gap-2">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" /> 
                      <span><strong>Editar Fecha de Vencimiento (icono del lápiz):</strong> Para todos los alumnos <strong>Estándar</strong> y <strong>Pase Libre</strong> (sin importar la regla de cobro), verás un <strong className="text-emerald-400">icono de un lápiz</strong> en la fila de acciones para asignar o modificar la fecha exacta de vencimiento. Para alumnos <strong>Por Clases</strong>, el lápiz sirve para ajustar las clases restantes.</span>
                    </li>
                    <li className="flex gap-2">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" /> 
                      <span><strong>Fechas y Días Restantes siempre visibles:</strong> En cada fila de <strong>Estándar</strong> y <strong>Pase Libre</strong> siempre ves la fecha exacta de vencimiento y cuántos días faltan o hace cuánto venció (incluso si ya pagó, para ver su próximo vencimiento).</span>
                    </li>
                    <li className="flex gap-2">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" /> 
                      <span><strong>Recordatorios Automáticos de WhatsApp:</strong> Vinculá tu WhatsApp por QR en <strong>Perfil → Recordatorios Automáticos WhatsApp</strong>. Podés activar avisos antes del vencimiento, el mismo día, y/o días después si no pagó (y por pocas/0 clases en Gimnasio), editar plantillas con variables y ver en Finanzas el badge <strong>Avisado · Auto / Manual</strong> con historial y filtro.</span>
                    </li>
                    <li className="flex gap-2">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" /> 
                      <span><strong>Suspender/Reactivar:</strong> Con el botón de suspender/reactivar podés bloquear el acceso de un alumno a la app o devolverle el acceso.</span>
                    </li>
                  </ul>
                </div>

                {/* Aviso y buenas prácticas sobre WhatsApp automático ($0/mes) */}
                <div className="bg-amber-500/5 border border-amber-500/25 rounded-xl p-5 space-y-3">
                  <h4 className="font-bold text-amber-300 flex items-center gap-2 text-sm sm:text-base">
                    <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                    Recordatorios Automáticos por WhatsApp: cómo funcionan y buenas prácticas
                  </h4>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    Para mantener esta función a <strong className="text-emerald-400">costo $0</strong> (sin cobrarte extra por mensaje ni depender de la API paga de Meta), la vinculación por QR utiliza un protocolo de sesión vinculada similar a <strong>WhatsApp Web</strong>.
                  </p>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    <strong>¿Qué tenés que saber?</strong> Al no ser la API oficial paga de WhatsApp Business, existe un riesgo bajo de que WhatsApp limite o suspenda temporalmente una cuenta si detecta comportamiento parecido a spam. Con un uso normal (alumnos reales que ya te conocen y pocos mensajes al día) el riesgo es muy bajo, y Syncro ya incluye protecciones automáticas: <strong>pausas aleatorias de 5 a 12 segundos</strong> entre cada envío y <strong>deduplicación</strong> para no repetir avisos en el mismo ciclo.
                  </p>
                  <ul className="text-xs text-zinc-300 space-y-1.5 list-disc pl-5 leading-relaxed">
                    <li><strong>Usá tu número habitual:</strong> evitá chips recién comprados sin historial de chats.</li>
                    <li><strong>Escribí mensajes naturales y cortos:</strong> aprovechá variables como <code>{'{nombre}'}</code> y <code>{'{vencimiento}'}</code> para que cada mensaje sea distinto, y evitá incluir enlaces sospechosos.</li>
                    <li><strong>Enviá solo a tus alumnos:</strong> idealmente a personas que ya tengan una conversación previa con vos.</li>
                    <li><strong>Es 100% opcional:</strong> si preferís no vincular tu WhatsApp por QR, siempre podés usar el botón manual (abre <code>wa.me</code>) o los recordatorios por correo electrónico.</li>
                  </ul>
                  <p className="text-[11px] text-zinc-500 leading-relaxed pt-1 border-t border-amber-500/15">
                    Al activar y vincular voluntariamente tu WhatsApp en Syncro, aceptás estas condiciones y los posibles riesgos asociados conforme a nuestros Términos y Condiciones.
                  </p>
                </div>

              </div>
            )}
          </div>

          {/* SECCIÓN 4: MODO GIMNASIO */}
          <div className="glass-card rounded-2xl shadow-lg border border-zinc-800 overflow-hidden mb-8">
            <div 
              className="p-6 flex items-center justify-between cursor-pointer bg-zinc-900/40 hover:bg-zinc-800/60 transition-colors"
              onClick={() => toggleSection('gym')}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/20 text-amber-400 rounded-lg">
                  <Dumbbell className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-zinc-100">4. Modo Gimnasio y Asistencias</h3>
                  <p className="text-xs text-zinc-500">Configuración de clases, pase libre y kiosko de check-in</p>
                </div>
              </div>
              {openSections.gym ? <ChevronUp className="text-zinc-400" /> : <ChevronDown className="text-zinc-400" />}
            </div>
            
            {openSections.gym && (
              <div className="p-6 border-t border-zinc-800 bg-zinc-900/20 flex flex-col gap-6">
                
                <div className="bg-zinc-900/50 border border-zinc-700/50 rounded-xl p-5">
                  <h4 className="font-bold text-white flex items-center gap-2 mb-3">
                    <Settings className="w-4 h-4 text-zinc-400" /> 1. Activar el Modo Gimnasio
                  </h4>
                  <p className="text-sm text-zinc-400 mb-2">
                    Para empezar, ve a la pestaña <strong>Perfil</strong>. Abajo de todo, encontrarás la sección <strong>Modo Gimnasio</strong>. Cambia tu tipo de cuenta de 'Estándar' a 'Gimnasio'.
                  </p>
                  <p className="text-sm text-zinc-400">
                    Allí podrás elegir el modelo de cobro (Pase Libre, Por Clases, o Ambos). También podrás fijar la tarifa para el pase libre mensual y el precio del paquete de clases.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 flex flex-col gap-2">
                    <h5 className="font-bold text-emerald-400 text-sm flex items-center gap-2">
                      Pase Libre
                    </h5>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Tus alumnos podrán asistir ilimitadamente. Solo deben registrar su asistencia escaneando el QR, pero no se les descontará nada. En modo <strong>Fijo</strong> la fecha se asigna sola; en <strong>Individual</strong> o <strong>Día distinto</strong> arranca vacía al registrarse y se completa al marcar el primer pago o con el <strong>lápiz</strong> en Finanzas.
                    </p>
                  </div>
                  <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 flex flex-col gap-2">
                    <h5 className="font-bold text-amber-400 text-sm flex items-center gap-2">
                      Por Clases (Paquetes)
                    </h5>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Vendes paquetes (ej: 8 o 12 clases mensuales). En el panel de <strong>Finanzas</strong> verás un botón especial para recargarle las clases a cada alumno cuando te paguen. Cada vez que escanean el QR en tu gimnasio, se les descuenta automáticamente 1 clase.
                    </p>
                  </div>
                </div>

                <div className="bg-zinc-900/50 border border-zinc-700/50 rounded-xl p-5">
                  <h4 className="font-bold text-white flex items-center gap-2 mb-3">
                    <Smartphone className="w-4 h-4 text-zinc-400" /> 2. Registro de Asistencia (Check-in)
                  </h4>
                  <p className="text-sm text-zinc-400 mb-3">
                    Para registrar su asistencia, los alumnos van a tener que escanear el QR que está en tu pestaña <strong>Perfil</strong> (el botón de color verde).
                  </p>
                  <ul className="text-xs text-zinc-400 space-y-2 list-disc pl-4">
                    <li>Se <strong>recomienda imprimirlo</strong> y pegarlo en la recepción de tu gimnasio, al igual que los QRs para registrarse e iniciar sesión.</li>
                    <li>Tus alumnos abren la app de Syncro en sus celulares y usan la cámara o escáner de la app para escanear este QR físico al llegar.</li>
                    <li>El sistema les dirá al instante si están al día, descontará su clase de forma automática si corresponde, o les avisará si están suspendidos por falta de pago.</li>
                  </ul>
                </div>

            <div className="bg-zinc-900/50 border border-zinc-700/50 rounded-xl p-5 mt-4">
              <h4 className="font-bold text-white flex items-center gap-2 mb-3">
                <ClipboardList className="w-4 h-4 text-zinc-400" /> 3. Configuración de Paquetes de Clases
              </h4>
              <p className="text-sm text-zinc-400 mb-3">
                Si configuras tu gimnasio con el modelo "Por Clases" o "Ambos", puedes crear paquetes de clases personalizados desde tu <strong>Perfil</strong>.
              </p>
              <ul className="text-xs text-zinc-400 space-y-2 list-disc pl-4">
                <li>Puedes definir múltiples opciones como "8 clases por mes" o "12 clases por mes" con sus respectivos precios.</li>
                <li>Cuando los alumnos nuevos se registren mediante tu código QR, <strong>el sistema les pedirá elegir uno de estos paquetes</strong> en lugar de escribir a mano cuántas clases quieren comprar.</li>
                <li>Al registrarse con un paquete, el sistema asignará automáticamente esa cantidad de clases a su cuenta.</li>
                <li>En el panel de <strong>Finanzas</strong>, tendrás filtros rápidos en la barra superior para agrupar y ver solo a los alumnos que compraron determinado paquete, facilitando tu organización.</li>
              </ul>
            </div>

              </div>
            )}
          </div>

        </>
      )}

    </div>
  );
}
