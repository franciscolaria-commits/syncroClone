from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List, Any
from datetime import datetime, date
from uuid import UUID

# ==========================================
# ESQUEMAS DE USUARIO
# ==========================================

class UsuarioBase(BaseModel):
    email: EmailStr

class UsuarioCreate(UsuarioBase):
    password: str = Field(..., min_length=6, description="Contraseña de al menos 6 caracteres")
    rol: str = Field(..., pattern="^(entrenador|alumno)$", description="El rol debe ser 'entrenador' o 'alumno'")

class UsuarioOut(UsuarioBase):
    id_usuario: UUID
    rol: str
    fecha_creacion: datetime
    telefono: Optional[str] = None

    class Config:
        from_attributes = True


# ==========================================
# ESQUEMAS DE AUTENTICACIÓN / TOKENS
# ==========================================

class Token(BaseModel):
    access_token: str
    token_type: str
    email: str
    rol: str
    id_usuario: UUID
    requiere_autorizacion_tutor: Optional[bool] = False
    autorizacion_tutor_completada: Optional[bool] = True
    email_tutor: Optional[str] = None

class TokenData(BaseModel):
    email: Optional[str] = None


# ==========================================
# ESQUEMAS DE ENTRENADOR
# ==========================================

class EntrenadorBase(BaseModel):
    nombre: Optional[str] = None
    especialidad: Optional[str] = None
    biografia: Optional[str] = None
    anios_experiencia: Optional[int] = None
    url_foto_perfil: Optional[str] = None
    limite_alumnos: Optional[int] = 10
    fecha_vencimiento: Optional[datetime] = None
    estado_financiero: Optional[str] = "activo"
    tipo_cobro_alumnos: Optional[str] = None
    precio_cobro_alumnos: Optional[float] = None
    config_estado_alumno_default: Optional[str] = "activo"
    config_vencimiento_tipo: Optional[str] = "individual"
    config_vencimiento_dia: Optional[int] = None
    config_bloqueo_morosos: Optional[str] = "nunca"
    config_bloqueo_dias: Optional[int] = 0
    tipo_cuenta: Optional[str] = "estandar"
    suscripcion_cancelada: Optional[bool] = False
    fecha_cancelacion: Optional[datetime] = None
    prorroga_dias: Optional[int] = 0
    fecha_fin_prorroga: Optional[datetime] = None
    en_prorroga_activa: Optional[bool] = False
    dias_prorroga_restantes: Optional[int] = None
    gym_tipo_cobro: Optional[str] = None
    gym_frecuencia_tipo: Optional[str] = None
    gym_frecuencia_valor: Optional[int] = None
    gym_monto_pase_libre: Optional[float] = None
    gym_monto_clases: Optional[float] = None
    gym_paquetes_clases: Optional[List[Any]] = None
    onboarding_completado: Optional[bool] = False
    config_entrenamiento: Optional[dict] = None
    config_visibilidad_alumno: Optional[dict] = None

class EntrenadorUpdate(EntrenadorBase):
    pass

class OnboardingStatusUpdate(BaseModel):
    completado: bool = True

class EntrenadorOut(EntrenadorBase):
    id_usuario: UUID
    usuario: UsuarioOut

    class Config:
        from_attributes = True


# ==========================================
# ESQUEMAS DE INVITACIÓN
# ==========================================

class InvitacionCreate(BaseModel):
    email_destinatario: Optional[EmailStr] = None

class InvitacionOut(BaseModel):
    id_invitacion: UUID
    id_entrenador: UUID
    codigo_unico: UUID
    email_destinatario: Optional[str] = None
    is_used: bool
    fecha_creacion: datetime
    fecha_expiracion: datetime

    class Config:
        from_attributes = True


# ==========================================
# ESQUEMAS DE ALUMNO
# ==========================================

class AlumnoBase(BaseModel):
    peso_corporal_actual: Optional[float] = None
    fecha_nacimiento: Optional[date] = None
    objetivo: Optional[str] = None
    id_rutina_activa: Optional[UUID] = None
    clasificacion: Optional[str] = None

class AlumnoCreate(AlumnoBase):
    email: EmailStr
    password: str = Field(..., min_length=6)
    fecha_nacimiento: date
    codigo_invitacion: str = Field(..., description="UUIDv4 de invitación o Email del Entrenador")
    telefono: Optional[str] = Field(None, description="WhatsApp con código de país")
    tipo_membresia: Optional[str] = None
    clases_compradas: Optional[int] = None
    gym_paquete_id: Optional[str] = None
    email_tutor: Optional[EmailStr] = Field(None, description="Email del padre/madre o tutor legal si es menor")
    nombre_tutor: Optional[str] = Field(None, description="Nombre del tutor")
    vinculo_tutor: Optional[str] = Field(None, description="Relación o vínculo (ej: Padre, Madre, Tutor)")

class AlumnoUpdate(BaseModel):
    peso: Optional[float] = None
    altura: Optional[float] = None # Deprecated?
    objetivo: Optional[str] = None
    estado_activo: Optional[bool] = None
    clasificacion: Optional[str] = None

class AlumnoOut(AlumnoBase):    
    id_usuario: UUID
    id_entrenador: UUID
    estado_activo: bool
    fecha_ultimo_peso: Optional[datetime] = None
    fecha_vencimiento_pago: Optional[datetime] = None
    usuario: UsuarioOut
    entrenador: Optional[EntrenadorOut] = None
    rutina_nombre: Optional[str] = None
    requiere_autorizacion_tutor: Optional[bool] = False
    autorizacion_tutor_completada: Optional[bool] = True
    email_tutor: Optional[str] = None
    
    # Gym mode fields
    tipo_membresia: Optional[str] = None
    clases_compradas: Optional[int] = None
    gym_paquete_id: Optional[str] = None
    clases_usadas_total: Optional[int] = None
    # WhatsApp reminder status
    ultimo_recordatorio_wa: Optional[dict] = None
    cantidad_recordatorios_wa: int = 0
    clases_restantes: Optional[int] = None
    vencimiento_estimado_clases: Optional[datetime] = None

    class Config:
        from_attributes = True

class AlumnoListOut(AlumnoBase):
    id_usuario: UUID
    id_entrenador: UUID
    estado_activo: bool
    fecha_ultimo_peso: Optional[datetime] = None
    fecha_vencimiento_pago: Optional[datetime] = None
    usuario: UsuarioOut
    rutina_nombre: Optional[str] = None
    requiere_autorizacion_tutor: Optional[bool] = False
    autorizacion_tutor_completada: Optional[bool] = True
    email_tutor: Optional[str] = None

    # Gym mode fields
    tipo_membresia: Optional[str] = None
    clases_compradas: Optional[int] = None
    gym_paquete_id: Optional[str] = None
    clases_usadas_total: Optional[int] = None
    # WhatsApp reminder status
    ultimo_recordatorio_wa: Optional[dict] = None
    cantidad_recordatorios_wa: int = 0
    clases_restantes: Optional[int] = None
    vencimiento_estimado_clases: Optional[datetime] = None

    class Config:
        from_attributes = True

class UpdatePaymentDate(BaseModel):
    dia_vencimiento_personalizado: Optional[int] = None
    fecha_vencimiento_pago: Optional[str] = None  # YYYY-MM-DD

class StudentProfileUpdate(BaseModel):
    telefono: Optional[str] = None
    fecha_nacimiento: Optional[date] = None
    peso_corporal_actual: Optional[float] = None
    objetivo: Optional[str] = None

class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=6)

class AccountDeleteRequest(BaseModel):
    password: str


# ==========================================
# ESQUEMAS DE EJERCICIO
# ==========================================

class EjercicioBase(BaseModel):
    nombre: str
    descripcion: Optional[str] = None
    categoria: Optional[str] = "General"
    url_media: Optional[str] = None
    url_gif: Optional[str] = None
    es_con_peso: Optional[bool] = True
    tipo_banda: Optional[str] = None
    has_custom_media: Optional[bool] = False

class EjercicioCreate(EjercicioBase):
    pass

class EjercicioUpdate(BaseModel):
    nombre: Optional[str] = None
    descripcion: Optional[str] = None
    categoria: Optional[str] = None
    url_media: Optional[str] = None
    url_gif: Optional[str] = None
    es_con_peso: Optional[bool] = None
    tipo_banda: Optional[str] = None

class EjercicioOut(EjercicioBase):
    id_ejercicio: UUID
    id_entrenador: Optional[UUID] = None

    class Config:
        from_attributes = True

# ==========================================
# ESQUEMAS DE RUTINAS
# ==========================================

class RutinaEjercicioCreate(BaseModel):
    id_ejercicio: UUID
    series_esperadas: int
    reps_esperadas: int
    descanso_segundos: Optional[int] = None
    orden: int
    nota_entrenador: Optional[str] = None
    series_aproximacion: Optional[int] = 0
    detalle_aproximacion: Optional[str] = None
    reps_min: Optional[int] = None
    reps_max: Optional[int] = None
    tipo_intensidad: Optional[str] = None
    valor_intensidad_objetivo: Optional[float] = None

class RutinaDiaCreate(BaseModel):
    nombre_dia: str
    orden: int
    ejercicios: List[RutinaEjercicioCreate]

class RutinaCreate(BaseModel):
    nombre_rutina: str
    frecuencia_semanal: int = 3
    dias: List[RutinaDiaCreate]

class RutinaEjercicioOut(BaseModel):
    id_rutina_ejercicio: UUID
    id_ejercicio: UUID
    series_esperadas: int
    reps_esperadas: int
    descanso_segundos: Optional[int] = None
    orden: int
    nota_entrenador: Optional[str] = None
    series_aproximacion: int = 0
    detalle_aproximacion: Optional[str] = None
    reps_min: Optional[int] = None
    reps_max: Optional[int] = None
    tipo_intensidad: Optional[str] = None
    valor_intensidad_objetivo: Optional[float] = None
    ejercicio: Optional[EjercicioOut] = None

    class Config:
        from_attributes = True

class RutinaDiaOut(BaseModel):
    id_dia: UUID
    nombre_dia: str
    orden: int
    ejercicios: List[RutinaEjercicioOut] = []

    class Config:
        from_attributes = True

class RutinaOut(BaseModel):
    id_rutina: UUID
    nombre_rutina: str
    version_id: int
    is_active: bool
    fecha_creacion: datetime
    frecuencia_semanal: Optional[int] = 3
    dias: List[RutinaDiaOut] = []

    class Config:
        from_attributes = True

# Schemas livianos para el listing del coach (incluyendo resumen del ejercicio para edición directa)
class EjercicioResumenOut(BaseModel):
    id_ejercicio: UUID
    nombre: str
    categoria: Optional[str] = "General"

    class Config:
        from_attributes = True

class RutinaEjercicioListOut(BaseModel):
    id_rutina_ejercicio: UUID
    id_ejercicio: UUID
    series_esperadas: int
    reps_esperadas: int
    descanso_segundos: Optional[int] = None
    orden: int
    nota_entrenador: Optional[str] = None
    series_aproximacion: int = 0
    detalle_aproximacion: Optional[str] = None
    reps_min: Optional[int] = None
    reps_max: Optional[int] = None
    tipo_intensidad: Optional[str] = None
    valor_intensidad_objetivo: Optional[float] = None
    ejercicio: Optional[EjercicioResumenOut] = None

    class Config:
        from_attributes = True

class RutinaDiaListOut(BaseModel):
    id_dia: UUID
    nombre_dia: str
    orden: int
    ejercicios: List[RutinaEjercicioListOut] = []

    class Config:
        from_attributes = True

class RutinaListOut(BaseModel):
    id_rutina: UUID
    nombre_rutina: str
    version_id: int
    is_active: bool
    fecha_creacion: datetime
    frecuencia_semanal: Optional[int] = 3
    dias: List[RutinaDiaListOut] = []

    class Config:
        from_attributes = True

# ==========================================
# ESQUEMAS DE ASIGNACIÓN
# ==========================================

class AsignacionCreate(BaseModel):
    id_alumno: UUID

class AsignacionBulkCreate(BaseModel):
    id_alumnos: List[UUID]

# ==========================================
# ESQUEMAS DE SESIONES Y ENTRENAMIENTO OFFLINE
# ==========================================

class EntrenamientoSetRealCreate(BaseModel):
    id_rutina_ejercicio: UUID
    peso_usado: float
    reps_logradas: int
    rpe: Optional[float] = None
    rir: Optional[float] = None
    tipo_serie: Optional[str] = "efectiva"
    orden_serie: Optional[int] = None
    nota_alumno: Optional[str] = None

class EntrenamientoSesionStart(BaseModel):
    id_rutina: UUID

class EntrenamientoSesionStartOut(BaseModel):
    id_sesion: UUID
    id_rutina: UUID
    estado: str

class EntrenamientoSesionComplete(BaseModel):
    fecha_fin: datetime
    sets: List[EntrenamientoSetRealCreate]
    srpe: Optional[int] = None
    comentario_alumno: Optional[str] = None
    reporto_molestia: Optional[bool] = False
    detalle_molestia: Optional[dict] = None
    notas_ejercicios: Optional[dict] = None

class EntrenamientoSetRealOut(BaseModel):
    id_set: UUID
    id_rutina_ejercicio: UUID
    peso_usado: float
    reps_logradas: int
    rpe: Optional[float] = None
    rir: Optional[float] = None
    tipo_serie: Optional[str] = "efectiva"
    orden_serie: Optional[int] = None
    nota_alumno: Optional[str] = None
    rutina_ejercicio: Optional[RutinaEjercicioOut] = None

    class Config:
        from_attributes = True

class EntrenamientoSesionOut(BaseModel):
    id_sesion: UUID
    id_alumno: UUID
    id_rutina: UUID
    fecha_inicio: datetime
    fecha_fin: Optional[datetime] = None
    estado: str
    nombre_dia: Optional[str] = None
    srpe: Optional[int] = None
    comentario_alumno: Optional[str] = None
    reporto_molestia: bool = False
    detalle_molestia: Optional[dict] = None
    alerta_molestia_resuelta: bool = False
    notas_ejercicios: Optional[dict] = None
    sets: List[EntrenamientoSetRealOut] = []
    nuevos_prs: List[str] = []

    class Config:
        from_attributes = True

class StudentStatsOut(BaseModel):
    total_sessions: int
    total_volume_kg: float
    total_reps: int
    win_rate_percentage: float
    rolling_adherence: float
    rep_maxes: dict

class LogLigaAlumnoOut(BaseModel):
    id_log: UUID
    id_alumno: UUID
    alumno_nombre: str
    ejercicio_nombre: str
    nivel_alcanzado: str
    subnivel_alcanzado: int
    fecha_logro: datetime
    e1rm_logrado: float

    class Config:
        from_attributes = True

class AuditResolveRequest(BaseModel):
    action: str # "aprobar" o "rechazar"

class LeagueStatusOut(BaseModel):
    ejercicio_nombre: str
    e1rm_actual: float
    multiplicador_actual: float
    nivel_actual: str
    subnivel_actual: int
    peso_faltante_proximo_nivel: float
    proximo_nivel: Optional[str] = None
    proximo_subnivel: Optional[int] = None
    is_pending_audit: bool

    class Config:
        from_attributes = True

# ==========================================
# ESQUEMAS SUPERADMIN
# ==========================================

class CoachAdminOut(BaseModel):
    id_usuario: UUID
    nombre: Optional[str] = None
    email: str
    limite_alumnos: int
    estado_financiero: str
    estado_activo: bool
    modelo_pago: str
    monto_fijo: Optional[float] = None
    fecha_vencimiento: Optional[datetime] = None
    en_periodo_prueba: bool = False
    fecha_fin_prueba: Optional[datetime] = None
    total_alumnos: int
    deuda_estimada_mes: float = 0.0
    pago_mes_registrado: bool = False
    suscripcion_cancelada: bool = False
    fecha_cancelacion: Optional[datetime] = None
    prorroga_dias: int = 0
    fecha_fin_prorroga: Optional[datetime] = None
    en_prorroga_activa: bool = False
    dias_prorroga_restantes: Optional[int] = None
    gym_tipo_cobro: Optional[str] = None
    gym_frecuencia_tipo: Optional[str] = None
    gym_frecuencia_valor: Optional[int] = None
    gym_monto_pase_libre: Optional[float] = None
    gym_monto_clases: Optional[float] = None
    gym_paquetes_clases: Optional[List[Any]] = None

class CoachAdminUpdate(BaseModel):
    limite_alumnos: Optional[int] = None
    estado_financiero: Optional[str] = None
    estado_activo: Optional[bool] = None
    modelo_pago: Optional[str] = None
    monto_fijo: Optional[float] = None
    fecha_vencimiento: Optional[datetime] = None
    en_periodo_prueba: Optional[bool] = None
    fecha_fin_prueba: Optional[datetime] = None
    suscripcion_cancelada: Optional[bool] = None
    fecha_cancelacion: Optional[datetime] = None
    prorroga_dias: Optional[int] = None
    fecha_fin_prorroga: Optional[datetime] = None

class GrantGracePeriodRequest(BaseModel):
    dias: int = 15

class PagoEntrenadorCreate(BaseModel):
    monto: float
    metodo_pago: Optional[str] = None
    notas: Optional[str] = None

class PagoEntrenadorOut(BaseModel):
    id_pago: UUID
    id_entrenador: UUID
    anio_mes: str
    fecha_pago: datetime
    monto: float
    metodo_pago: Optional[str] = None
    notas: Optional[str] = None

    class Config:
        from_attributes = True

# ==========================================
# ESQUEMAS ALUMNOS
# ==========================================

class PhoneUpdate(BaseModel):
    telefono: str

# ==========================================
# ESQUEMAS PAGOS Y ESTADO DE ALUMNO
# ==========================================

class PagoAlumnoCreate(BaseModel):
    id_alumno: UUID
    anio_mes: str
    monto: Optional[float] = None
    metodo_pago: Optional[str] = None
    notas: Optional[str] = None

class PagoAlumnoOut(BaseModel):
    id_pago: UUID
    id_alumno: UUID
    id_entrenador: UUID
    anio_mes: str
    fecha_pago: datetime
    monto: Optional[float] = None
    metodo_pago: Optional[str] = None
    notas: Optional[str] = None

    class Config:
        from_attributes = True

class EstadoPagoAlumnoResponse(BaseModel):
    id_alumno: UUID
    nombre_alumno: str
    email_alumno: str
    telefono_alumno: Optional[str] = None
    estado_activo: bool
    pagado: bool
    pago: Optional[PagoAlumnoOut] = None
    fecha_vencimiento_pago: Optional[datetime] = None
    dias_para_vencer: Optional[int] = None
    bloqueado_por_pago: Optional[bool] = False
    # Gym mode fields
    tipo_membresia: Optional[str] = None
    clases_restantes: Optional[int] = None
    clases_compradas: Optional[int] = None
    gym_paquete_id: Optional[str] = None
    clases_usadas_total: Optional[int] = None
    # WhatsApp reminder status
    ultimo_recordatorio_wa: Optional[dict] = None
    cantidad_recordatorios_wa: int = 0

class CoachFinanceSummary(BaseModel):
    ingreso_real_mes: float
    ingreso_esperado_mes: Optional[float] = None
    deuda_pendiente: Optional[float] = None
    alumnos_pagados: int
    alumnos_pendientes: int
    cant_alumnos: int
    historial: list # List of dicts {mes: str, ingresos: float}

class SuspensionUpdate(BaseModel):
    estado_activo: bool
    dia_vencimiento_personalizado: Optional[int] = None






class EvaluacionFisicaBase(BaseModel):
    fecha: Optional[datetime] = None
    cuadriceps_d: Optional[float] = None
    cuadriceps_i: Optional[float] = None
    isquios_d: Optional[float] = None
    isquios_i: Optional[float] = None
    sj_cm: Optional[float] = None
    cmj_cm: Optional[float] = None
    abalakov_cm: Optional[float] = None
    cmj_potencia_w: Optional[float] = None
    flexibilidad_cm: Optional[float] = None
    push_ups_45s: Optional[int] = None
    sit_ups_45s: Optional[int] = None
    rm_sentadilla: Optional[float] = None
    rm_banco: Optional[float] = None
    rm_peso_muerto: Optional[float] = None
    rm3_sentadilla: Optional[float] = None
    rm3_banco: Optional[float] = None
    rm3_peso_muerto: Optional[float] = None
    peso_rir3: Optional[float] = None
    peso_rir5: Optional[float] = None
    cooper_m: Optional[float] = None
    plancha_s: Optional[int] = None
    dominadas_reps: Optional[int] = None
    observaciones: Optional[str] = None
    visible_para_entrenador: Optional[bool] = True

class EvaluacionFisicaCreate(EvaluacionFisicaBase):
    pass

class EvaluacionFisicaOut(EvaluacionFisicaBase):
    id_evaluacion: UUID
    id_alumno: UUID
    fecha: datetime

    class Config:
        from_attributes = True

class ComposicionCorporalBase(BaseModel):
    fecha: Optional[datetime] = None
    peso: Optional[float] = None
    porcentaje_grasa: Optional[float] = None
    porcentaje_musculo: Optional[float] = None
    porcentaje_agua: Optional[float] = None
    masa_osea: Optional[float] = None
    bmi: Optional[float] = None
    perimetro_pecho: Optional[float] = None
    perimetro_cintura: Optional[float] = None
    perimetro_cadera: Optional[float] = None
    perimetro_brazo_d: Optional[float] = None
    perimetro_brazo_i: Optional[float] = None
    perimetro_pierna_d: Optional[float] = None
    perimetro_pierna_i: Optional[float] = None
    observaciones: Optional[str] = None
    visible_para_entrenador: Optional[bool] = True

class ComposicionCorporalCreate(ComposicionCorporalBase):
    pass

class ComposicionCorporalOut(ComposicionCorporalBase):
    id_composicion: UUID
    id_alumno: UUID
    fecha: datetime

    class Config:
        from_attributes = True

class ProgresoVisualBase(BaseModel):
    fecha: Optional[datetime] = None
    url_frente: Optional[str] = None
    url_perfil: Optional[str] = None
    url_espalda: Optional[str] = None
    visible_para_entrenador: Optional[bool] = False
    observaciones: Optional[str] = None

class ProgresoVisualCreate(ProgresoVisualBase):
    pass

class ProgresoVisualOut(ProgresoVisualBase):
    id_progreso: UUID
    id_alumno: UUID
    fecha: datetime

    class Config:
        from_attributes = True

class ConfiguracionEvaluacionUpdate(BaseModel):
    frecuencia_evaluacion_dias: Optional[int] = None

class MembershipUpdate(BaseModel):
    tipo_membresia: str
    clases_compradas: Optional[int] = None
    gym_paquete_id: Optional[str] = None

# ==========================================
# ESQUEMAS DE CONSENTIMIENTO PARENTAL
# ==========================================

class ConsentimientoInfoResponse(BaseModel):
    token: str
    nombre_alumno: str
    nombre_entrenador: Optional[str] = None
    email_tutor: str
    nombre_tutor: Optional[str] = None
    vinculo_tutor: Optional[str] = None
    version_politica: str
    estado: str
    expirado: bool

class AutorizarConsentimientoRequest(BaseModel):
    token: str
    nombre: str
    vinculo: str
    checks_jurados: bool

class ReenviarSolicitudRequest(BaseModel):
    email_tutor: Optional[EmailStr] = None

# ==========================================
# BOOTSTRAP ENTRENADOR
# ==========================================

class CoachBootstrapOut(BaseModel):
    profile: EntrenadorOut
    gym_config: dict
    students: List[AlumnoListOut]
    pending_audits_count: int = 0


# ==========================================
# ESQUEMAS DE ANAMNESIS Y CHECK-IN PRE-ENTRENO
# ==========================================

class AnamnesisCreateUpdate(BaseModel):
    objetivo_principal: Optional[str] = None
    experiencia_previa: Optional[str] = None
    dias_disponibles: Optional[int] = None
    lesiones_o_molestias: Optional[str] = None
    habitos_sueno_estres: Optional[str] = None
    comentario_libre: Optional[str] = None
    respuestas_personalizadas: Optional[dict] = None

class AnamnesisOut(AnamnesisCreateUpdate):
    id_anamnesis: UUID
    id_alumno: UUID
    fecha_creacion: datetime
    fecha_actualizacion: datetime

    class Config:
        from_attributes = True

class CheckinPreEntrenoCreate(BaseModel):
    energia: Optional[int] = Field(None, ge=1, le=5)
    sueno: Optional[int] = Field(None, ge=1, le=5)
    estres: Optional[int] = Field(None, ge=1, le=5)
    dolor_muscular: Optional[int] = Field(None, ge=1, le=5)
    tiene_molestia: bool = False
    zonas_molestia: Optional[List[str]] = []
    comentario_libre: Optional[str] = None
    respuestas_extra: Optional[dict] = None

class CheckinPreEntrenoOut(CheckinPreEntrenoCreate):
    id_checkin: UUID
    id_alumno: UUID
    id_sesion: Optional[UUID] = None
    fecha: datetime
    readiness_score: Optional[float] = None

    class Config:
        from_attributes = True


# ==========================================
# ESQUEMAS DE RECORDATORIOS WHATSAPP
# ==========================================

class WhatsAppReglaDias(BaseModel):
    activo: bool = False
    dias: int = Field(default=2, ge=1, le=30)
    plantilla: str = ""

class WhatsAppReglaSimple(BaseModel):
    activo: bool = False
    plantilla: str = ""

class WhatsAppReglaClases(BaseModel):
    activo: bool = False
    umbral_clases: int = Field(default=2, ge=1, le=20)
    plantilla: str = ""

class WhatsAppConfigUpdate(BaseModel):
    activo: bool = False
    hora_envio: str = Field(default="10:00", pattern=r"^\d{2}:\d{2}$")
    reglas: Optional[dict] = None

class WhatsAppSendManualRequest(BaseModel):
    id_alumno: UUID
    mensaje: Optional[str] = None
    via_wa_me: bool = False
    anio_mes: Optional[str] = None

class WhatsAppTestMessageRequest(BaseModel):
    telefono: Optional[str] = None
    mensaje: Optional[str] = None

class WhatsAppLogOut(BaseModel):
    id_log: UUID
    id_entrenador: UUID
    id_alumno: UUID
    tipo_regla: str
    origen: str
    ciclo_referencia: Optional[str] = None
    anio_mes: str
    telefono: Optional[str] = None
    mensaje_enviado: str
    estado: str
    error_detalle: Optional[str] = None
    fecha_envio: datetime

    class Config:
        from_attributes = True

