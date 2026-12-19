import uuid
from datetime import datetime, date
from sqlalchemy import Column, JSON, String, Boolean, Integer, ForeignKey, DateTime, Float, Numeric, Date, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.database import Base

class Usuario(Base):
    __tablename__ = "usuarios"
    id_usuario = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    rol = Column(String, nullable=False) # 'entrenador' o 'alumno'
    fecha_creacion = Column(DateTime, default=datetime.utcnow)
    telefono = Column(String, nullable=True) # WhatsApp number

class Entrenador(Base):
    __tablename__ = "entrenadores"
    id_usuario = Column(UUID(as_uuid=True), ForeignKey("usuarios.id_usuario"), primary_key=True)
    nombre = Column(String)
    especialidad = Column(String)
    biografia = Column(String)
    anios_experiencia = Column(Integer)
    url_foto_perfil = Column(String) # Se alojarÃƒÂ¡ en Cloudflare R2
    limite_alumnos = Column(Integer, default=10, nullable=False)
    fecha_vencimiento = Column(DateTime, nullable=True)
    estado_financiero = Column(String, default="activo", nullable=False) # 'activo', 'suspendido'
    en_periodo_prueba = Column(Boolean, default=False, nullable=False)
    fecha_fin_prueba = Column(DateTime, nullable=True)
    estado_activo = Column(Boolean, default=True, nullable=False, index=True) # Soft delete
    
    # Cancelación de suscripción y prórroga
    suscripcion_cancelada = Column(Boolean, default=False, nullable=False, index=True)
    fecha_cancelacion = Column(DateTime, nullable=True)
    prorroga_dias = Column(Integer, default=0, nullable=False)
    fecha_fin_prorroga = Column(DateTime, nullable=True)
    
    modelo_pago = Column(String, default="por_alumno", nullable=False) # 'fijo', 'por_alumno'
    monto_fijo = Column(Float, nullable=True)
    tipo_cobro_alumnos = Column(String, nullable=True) # 'fijo' o 'por_clase' etc.
    precio_cobro_alumnos = Column(Float, nullable=True)
    
    # Configuración del estado de los alumnos
    config_estado_alumno_default = Column(String, default="activo", nullable=False) # 'activo' o 'suspendido'
    config_vencimiento_tipo = Column(String, default="individual", nullable=False) # 'fijo' o 'individual'
    config_vencimiento_dia = Column(Integer, nullable=True) # 1-31
    config_bloqueo_morosos = Column(String, default="nunca", nullable=False) # 'nunca', 'inmediato', 'dias_despues'
    config_bloqueo_dias = Column(Integer, default=0, nullable=False)
    
    # ── Modo Gimnasio ──────────────────────────────────────────
    tipo_cuenta              = Column(String, default='estandar', nullable=False)  # 'estandar' | 'gimnasio'
    gym_tipo_cobro           = Column(String, nullable=True)   # 'pase_libre' | 'por_clases' | 'ambos'
    gym_frecuencia_tipo      = Column(String, nullable=True)   # 'por_semana' | 'por_mes'
    gym_frecuencia_valor     = Column(Integer, nullable=True)  # ej: 3 (días/semana)
    gym_monto_pase_libre     = Column(Numeric(10, 2), nullable=True)
    gym_monto_clases         = Column(Numeric(10, 2), nullable=True)
    gym_paquetes_clases      = Column(JSON, default=list, server_default='[]')

    # Onboarding / Primer uso guiado
    onboarding_completado    = Column(Boolean, default=False, server_default='false', nullable=False)

    # Configuración avanzada opcional (Aproximaciones, RIR/RPE, Visibilidad Alumno)
    config_entrenamiento       = Column(JSON, default=dict, server_default='{}')
    config_visibilidad_alumno  = Column(JSON, default=dict, server_default='{}')
    config_anamnesis           = Column(JSON, default=dict, server_default='{}')
    config_checkin_pre         = Column(JSON, default=dict, server_default='{}')
    config_whatsapp            = Column(JSON, default=dict, server_default='{}')

    usuario = relationship("Usuario")

class PagoEntrenador(Base):
    __tablename__ = "pagos_entrenadores"
    id_pago = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_entrenador = Column(UUID(as_uuid=True), ForeignKey("entrenadores.id_usuario"), nullable=False)
    anio_mes = Column(String, nullable=False, index=True) # ej: '2026-08'
    fecha_pago = Column(DateTime, default=datetime.utcnow)
    monto = Column(Float, nullable=False)
    metodo_pago = Column(String, nullable=True)
    notas = Column(String, nullable=True)
    
    entrenador = relationship("Entrenador")

class Alumno(Base):
    __tablename__ = "alumnos"
    id_usuario = Column(UUID(as_uuid=True), ForeignKey("usuarios.id_usuario"), primary_key=True)
    id_entrenador = Column(UUID(as_uuid=True), ForeignKey("entrenadores.id_usuario"), nullable=False, index=True)
    peso_corporal_actual = Column(Float)
    fecha_nacimiento = Column(Date, nullable=True)
    fecha_ultimo_peso = Column(DateTime, default=datetime.utcnow)
    objetivo = Column(String)
    estado_activo = Column(Boolean, default=True, index=True)
    id_rutina_activa = Column(UUID(as_uuid=True), ForeignKey("rutinas.id_rutina"), nullable=True, index=True)
    clasificacion = Column(String, nullable=True)
    
    # Control de pagos
    fecha_vencimiento_pago = Column(DateTime, nullable=True)
    bloqueado_por_pago = Column(Boolean, default=False, nullable=False)
    recordatorio_enviado_2_dias = Column(Boolean, default=False, nullable=False)
    recordatorio_enviado_hoy = Column(Boolean, default=False, nullable=False)
    
    # ── Membresía por Clases (Modo Gimnasio) ──────────────────
    tipo_membresia           = Column(String, nullable=True)   # 'pase_libre' | 'por_clases'
    clases_compradas         = Column(Integer, nullable=True)  # último paquete
    gym_paquete_id           = Column(String, nullable=True)
    clases_usadas_total      = Column(Integer, default=0, nullable=False)
    clases_restantes         = Column(Integer, nullable=True)
    fecha_inicio_paquete     = Column(Date, nullable=True)     # primer QR scan
    vencimiento_estimado_clases = Column(Date, nullable=True)  # calculado

    # Recordatorios de Evaluaciones
    frecuencia_evaluacion_dias = Column(Integer, nullable=True)
    ultima_evaluacion_fecha = Column(DateTime, nullable=True)
    
    # Protección de Menores y Consentimiento Parental
    requiere_autorizacion_tutor = Column(Boolean, default=False, nullable=False)
    autorizacion_tutor_completada = Column(Boolean, default=True, nullable=False)
    email_tutor = Column(String, nullable=True)
    
    usuario = relationship("Usuario")
    entrenador = relationship("Entrenador")

class GamificacionUmbral(Base):
    __tablename__ = "gamificacion_umbrales"
    id_umbral = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ejercicio_nombre = Column(String, nullable=False)
    nivel_nombre = Column(String, nullable=False) # ej: Cobre, Bronce, Plata, Oro, Platino, Diamante
    subnivel = Column(Integer, nullable=False) # ej: 1, 2, 3
    multiplicador_requerido = Column(Float, nullable=False)

class LogLigaAlumno(Base):
    __tablename__ = "log_ligas_alumnos"
    id_log = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_alumno = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), nullable=False)
    ejercicio_nombre = Column(String, nullable=False)
    nivel_alcanzado = Column(String, nullable=False)
    subnivel_alcanzado = Column(Integer, nullable=False)
    fecha_logro = Column(DateTime, default=datetime.utcnow)
    estado_validacion = Column(String, nullable=False) # aprobado_automatico, pendiente_auditoria, aprobado_manual, rechazado
    e1rm_logrado = Column(Float, nullable=False)

class Ejercicio(Base):
    __tablename__ = "ejercicios"
    id_ejercicio = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    nombre = Column(String, nullable=False)
    descripcion = Column(String)
    categoria = Column(String, default="General") # Pecho, Espalda, Piernas, etc.
    url_media = Column(String) # URL de YouTube o similar (opcional)
    url_gif = Column(String) # URL del GIF demostrativo en Cloudflare R2
    es_con_peso = Column(Boolean, default=True) # Indica si lleva peso
    tipo_banda = Column(String, nullable=True) # "liviana", "media", "fuerte" o null
    # Si es null, es un ejercicio global del sistema. Si tiene UUID, es custom del entrenador.
    id_entrenador = Column(UUID(as_uuid=True), ForeignKey("entrenadores.id_usuario"), nullable=True, index=True)

class EjercicioMediaCoach(Base):
    __tablename__ = "ejercicios_media_coaches"
    id_override = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_ejercicio = Column(UUID(as_uuid=True), ForeignKey("ejercicios.id_ejercicio"), nullable=False)
    id_entrenador = Column(UUID(as_uuid=True), ForeignKey("entrenadores.id_usuario"), nullable=False)
    url_media = Column(String, nullable=True) # Permitir null si solo sube GIF
    url_gif = Column(String, nullable=True) # Override del GIF

class Rutina(Base):
    __tablename__ = "rutinas"
    id_rutina = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_entrenador = Column(UUID(as_uuid=True), ForeignKey("entrenadores.id_usuario"), nullable=False, index=True)
    nombre_rutina = Column(String, nullable=False)
    version_id = Column(Integer, default=1)
    is_active = Column(Boolean, default=True)
    fecha_creacion = Column(DateTime, default=datetime.utcnow)
    frecuencia_semanal = Column(Integer, default=3)
    
    dias = relationship("RutinaDia", cascade="all, delete-orphan", order_by="RutinaDia.orden")

class RutinaDia(Base):
    __tablename__ = "rutinas_dias"
    id_dia = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_rutina = Column(UUID(as_uuid=True), ForeignKey("rutinas.id_rutina"), nullable=False, index=True)
    nombre_dia = Column(String, nullable=False)
    orden = Column(Integer, nullable=False)
    
    ejercicios = relationship("RutinaEjercicio", cascade="all, delete-orphan")

class RutinaEjercicio(Base):
    __tablename__ = "rutinas_ejercicios"
    id_rutina_ejercicio = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_dia = Column(UUID(as_uuid=True), ForeignKey("rutinas_dias.id_dia"), nullable=False, index=True)
    id_ejercicio = Column(UUID(as_uuid=True), ForeignKey("ejercicios.id_ejercicio"), nullable=False, index=True)
    series_esperadas = Column(Integer, nullable=False)
    reps_esperadas = Column(Integer, nullable=False)
    descanso_segundos = Column(Integer)
    orden = Column(Integer, nullable=False)
    nota_entrenador = Column(String, nullable=True)

    # Configuración opcional de Aproximaciones, Rango de Reps e Intensidad (RIR/RPE)
    series_aproximacion = Column(Integer, default=0, server_default='0', nullable=False)
    detalle_aproximacion = Column(String, nullable=True)
    reps_min = Column(Integer, nullable=True)
    reps_max = Column(Integer, nullable=True)
    tipo_intensidad = Column(String, nullable=True) # None, 'rir', 'rpe'
    valor_intensidad_objetivo = Column(Float, nullable=True)

    ejercicio = relationship("Ejercicio")
    dia = relationship("RutinaDia", overlaps="ejercicios")

class EntrenamientoSesion(Base):
    __tablename__ = "entrenamiento_sesiones"
    id_sesion = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_alumno = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), nullable=False, index=True)
    id_rutina = Column(UUID(as_uuid=True), ForeignKey("rutinas.id_rutina"), nullable=False, index=True)
    fecha_inicio = Column(DateTime, default=datetime.utcnow)
    fecha_fin = Column(DateTime, nullable=True)
    estado = Column(String, nullable=False) # 'completado', 'incompleto'

    # Feedback Post-Entreno y Alertas de Molestia
    srpe = Column(Integer, nullable=True)
    comentario_alumno = Column(String, nullable=True)
    reporto_molestia = Column(Boolean, default=False, server_default='false', nullable=False)
    detalle_molestia = Column(JSON, nullable=True)
    alerta_molestia_resuelta = Column(Boolean, default=False, server_default='false', nullable=False)
    notas_ejercicios = Column(JSON, default=dict, server_default='{}')

    sets = relationship("EntrenamientoSetReal", cascade="all, delete-orphan", backref="sesion")

class EntrenamientoSetReal(Base):
    __tablename__ = "entrenamiento_sets_reales"
    id_set = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_sesion = Column(UUID(as_uuid=True), ForeignKey("entrenamiento_sesiones.id_sesion"), nullable=False, index=True)
    id_rutina_ejercicio = Column(UUID(as_uuid=True), ForeignKey("rutinas_ejercicios.id_rutina_ejercicio"), nullable=False, index=True)
    peso_usado = Column(Float, nullable=False)
    reps_logradas = Column(Integer, nullable=False)
    rpe = Column(Float, nullable=True)
    rir = Column(Float, nullable=True)
    tipo_serie = Column(String, default="efectiva", server_default="efectiva", nullable=False) # 'aproximacion' | 'efectiva'
    orden_serie = Column(Integer, nullable=True)
    nota_alumno = Column(String, nullable=True)

    rutina_ejercicio = relationship("RutinaEjercicio")

class HistorialEjercicioAlumno(Base):
    __tablename__ = "historial_ejercicios_alumnos"
    id_historial = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_alumno = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), nullable=False)
    id_ejercicio = Column(UUID(as_uuid=True), ForeignKey("ejercicios.id_ejercicio"), nullable=False)
    last_e1rm = Column(Float, nullable=False, default=0.0)
    fecha_actualizacion = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Invitacion(Base):
    __tablename__ = "invitaciones"
    id_invitacion = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_entrenador = Column(UUID(as_uuid=True), ForeignKey("entrenadores.id_usuario"), nullable=False)
    codigo_unico = Column(String, unique=True, index=True, nullable=False)
    email_destinatario = Column(String, nullable=True)
    is_used = Column(Boolean, default=False, nullable=False)
    fecha_creacion = Column(DateTime, default=datetime.utcnow)
    fecha_expiracion = Column(DateTime, nullable=False)
    
    entrenador = relationship("Entrenador")

class PagoAlumno(Base):
    __tablename__ = "pagos_alumnos"
    id_pago = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_alumno = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), nullable=False)
    id_entrenador = Column(UUID(as_uuid=True), ForeignKey("entrenadores.id_usuario"), nullable=False)
    anio_mes = Column(String, nullable=False, index=True) # ej: '2026-06'
    fecha_pago = Column(DateTime, default=datetime.utcnow)
    monto = Column(Float, nullable=True)
    metodo_pago = Column(String, nullable=True) # efvo, transferencia, etc.
    notas = Column(String, nullable=True)
    
    alumno = relationship("Alumno")
    entrenador = relationship("Entrenador")



class EvaluacionFisica(Base):
    __tablename__ = "evaluaciones_fisicas"
    id_evaluacion = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_alumno = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), nullable=False, index=True)
    fecha = Column(DateTime, default=datetime.utcnow, nullable=False)
    
    cuadriceps_d = Column(Float, nullable=True)
    cuadriceps_i = Column(Float, nullable=True)
    isquios_d = Column(Float, nullable=True)
    isquios_i = Column(Float, nullable=True)
    sj_cm = Column(Float, nullable=True)
    cmj_cm = Column(Float, nullable=True)
    abalakov_cm = Column(Float, nullable=True)
    cmj_potencia_w = Column(Float, nullable=True)
    flexibilidad_cm = Column(Float, nullable=True)
    push_ups_45s = Column(Integer, nullable=True)
    sit_ups_45s = Column(Integer, nullable=True)
    
    rm_sentadilla = Column(Float, nullable=True)
    rm_banco = Column(Float, nullable=True)
    rm_peso_muerto = Column(Float, nullable=True)
    rm3_sentadilla = Column(Float, nullable=True)
    rm3_banco = Column(Float, nullable=True)
    rm3_peso_muerto = Column(Float, nullable=True)
    peso_rir3 = Column(Float, nullable=True)
    peso_rir5 = Column(Float, nullable=True)
    
    cooper_m = Column(Float, nullable=True)
    plancha_s = Column(Integer, nullable=True)
    dominadas_reps = Column(Integer, nullable=True)
    
    observaciones = Column(String, nullable=True)
    visible_para_entrenador = Column(Boolean, default=True, nullable=False)
    
    alumno = relationship("Alumno")

class ComposicionCorporal(Base):
    __tablename__ = "composicion_corporal"
    id_composicion = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_alumno = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), nullable=False, index=True)
    fecha = Column(DateTime, default=datetime.utcnow, nullable=False)
    
    peso = Column(Float, nullable=True)
    porcentaje_grasa = Column(Float, nullable=True)
    porcentaje_musculo = Column(Float, nullable=True)
    porcentaje_agua = Column(Float, nullable=True)
    masa_osea = Column(Float, nullable=True)
    bmi = Column(Float, nullable=True)
    
    perimetro_pecho = Column(Float, nullable=True)
    perimetro_cintura = Column(Float, nullable=True)
    perimetro_cadera = Column(Float, nullable=True)
    perimetro_brazo_d = Column(Float, nullable=True)
    perimetro_brazo_i = Column(Float, nullable=True)
    perimetro_pierna_d = Column(Float, nullable=True)
    perimetro_pierna_i = Column(Float, nullable=True)
    
    observaciones = Column(String, nullable=True)
    visible_para_entrenador = Column(Boolean, default=True, nullable=False)
    
    alumno = relationship("Alumno")

class ProgresoVisual(Base):
    __tablename__ = "progreso_visual"
    id_progreso = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_alumno = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), nullable=False, index=True)
    fecha = Column(DateTime, default=datetime.utcnow, nullable=False)
    
    url_frente = Column(String, nullable=True)
    url_perfil = Column(String, nullable=True)
    url_espalda = Column(String, nullable=True)
    
    visible_para_entrenador = Column(Boolean, default=False, nullable=False)
    
    observaciones = Column(String, nullable=True)
    
    alumno = relationship("Alumno")


class AsistenciaQR(Base):
    """Registro de asistencia al gimnasio via QR. 1 asistencia por alumno por día."""
    __tablename__ = "asistencias_qr"
    __table_args__ = (
        UniqueConstraint('id_alumno', 'fecha', name='uq_asistencia_alumno_fecha'),
    )
    id_asistencia  = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_alumno      = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), nullable=False, index=True)
    id_entrenador  = Column(UUID(as_uuid=True), ForeignKey("entrenadores.id_usuario"), nullable=False, index=True)
    fecha          = Column(Date, nullable=False)
    hora           = Column(String, nullable=False)  # HH:MM
    creado_en      = Column(DateTime, default=datetime.utcnow)

    alumno     = relationship("Alumno")
    entrenador = relationship("Entrenador")


class ConsentimientoMenor(Base):
    __tablename__ = "consentimientos_menores"
    id_consentimiento = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_alumno = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), nullable=False, index=True)
    email_tutor = Column(String, nullable=False, index=True)
    nombre_tutor = Column(String, nullable=True)
    vinculo_tutor = Column(String, nullable=True) # 'padre', 'madre', 'tutor_legal'
    token_autorizacion = Column(String, unique=True, index=True, nullable=False)
    fecha_solicitud = Column(DateTime, default=datetime.utcnow, nullable=False)
    fecha_autorizacion = Column(DateTime, nullable=True)
    fecha_expiracion = Column(DateTime, nullable=False)
    ip_autorizacion = Column(String, nullable=True)
    user_agent_autorizacion = Column(String, nullable=True)
    version_politica = Column(String, default="v1.0-2026-10", nullable=False)
    estado = Column(String, default="pendiente", nullable=False) # 'pendiente', 'autorizado', 'revocado'

    alumno = relationship("Alumno")


class AnamnesisAlumno(Base):
    __tablename__ = "anamnesis_alumnos"
    id_anamnesis = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_alumno = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), unique=True, nullable=False, index=True)
    fecha_creacion = Column(DateTime, default=datetime.utcnow, nullable=False)
    fecha_actualizacion = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    objetivo_principal = Column(String, nullable=True)
    experiencia_previa = Column(String, nullable=True)
    dias_disponibles = Column(Integer, nullable=True)
    lesiones_o_molestias = Column(String, nullable=True)
    habitos_sueno_estres = Column(String, nullable=True)
    comentario_libre = Column(String, nullable=True)
    respuestas_personalizadas = Column(JSON, default=dict, server_default='{}')

    alumno = relationship("Alumno")


class CheckinPreEntreno(Base):
    __tablename__ = "checkins_pre_entreno"
    id_checkin = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_alumno = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), nullable=False, index=True)
    id_sesion = Column(UUID(as_uuid=True), ForeignKey("entrenamiento_sesiones.id_sesion"), nullable=True, index=True)
    fecha = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    energia = Column(Integer, nullable=True)         # 1-5
    sueno = Column(Integer, nullable=True)           # 1-5
    estres = Column(Integer, nullable=True)          # 1-5 (5 = muy estresado)
    dolor_muscular = Column(Integer, nullable=True)  # 1-5 (5 = mucho dolor)
    readiness_score = Column(Float, nullable=True)   # 0-100 autocalculado

    tiene_molestia = Column(Boolean, default=False, server_default='false', nullable=False)
    zonas_molestia = Column(JSON, default=list, server_default='[]')
    comentario_libre = Column(String, nullable=True)
    respuestas_extra = Column(JSON, default=dict, server_default='{}')

    alumno = relationship("Alumno")


class WhatsAppRecordatorioLog(Base):
    __tablename__ = "whatsapp_recordatorios_log"
    id_log = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_entrenador = Column(UUID(as_uuid=True), ForeignKey("entrenadores.id_usuario"), nullable=False, index=True)
    id_alumno = Column(UUID(as_uuid=True), ForeignKey("alumnos.id_usuario"), nullable=False, index=True)
    tipo_regla = Column(String, nullable=False)  # 'antes_vencimiento' | 'dia_vencimiento' | 'despues_vencimiento' | 'pocas_clases' | 'sin_clases' | 'manual'
    origen = Column(String, nullable=False, default="automatico")  # 'automatico' | 'manual'
    ciclo_referencia = Column(String, nullable=True, index=True)  # ej: '2026-05-10' o 'pkg_2026-05-01_8'
    anio_mes = Column(String, nullable=False, index=True)  # ej: '2026-05'
    telefono = Column(String, nullable=True)
    mensaje_enviado = Column(String, nullable=False)
    estado = Column(String, nullable=False)  # 'enviado' | 'fallido' | 'sin_telefono' | 'sesion_desconectada'
    error_detalle = Column(String, nullable=True)
    fecha_envio = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    alumno = relationship("Alumno")
    entrenador = relationship("Entrenador")
