from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import text, event
import os
import time
import contextvars
import sentry_sdk

from app.database import get_db, engine
from app import models

# Ejecutar migraciones de Alembic al inicio
try:
    from pathlib import Path
    from alembic.config import Config
    from alembic import command
    
    # Path absoluto a alembic.ini
    base_dir = Path(__file__).resolve().parent.parent
    alembic_ini_path = base_dir / "alembic.ini"
    
    if alembic_ini_path.exists():
        alembic_cfg = Config(str(alembic_ini_path))
        # Ajustar el script_location a la ruta absoluta
        alembic_cfg.set_main_option("script_location", str(base_dir / "alembic"))
        command.upgrade(alembic_cfg, "head")
        print("Alembic migrations executed successfully.")
    else:
        print("alembic.ini not found, skipping migrations.")
except Exception as e:
    print(f"Error running alembic migrations: {e}")

# Parche de emergencia para agregar columnas que Alembic pudo haber ignorado
try:
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS tipo_cuenta VARCHAR DEFAULT 'estandar'"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS gym_tipo_cobro VARCHAR"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS gym_frecuencia_tipo VARCHAR"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS gym_frecuencia_valor INTEGER"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS gym_monto_pase_libre NUMERIC(10, 2)"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS gym_monto_clases NUMERIC(10, 2)"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS gym_paquetes_clases JSON DEFAULT '[]'::json"))
        
        conn.execute(text("ALTER TABLE alumnos ADD COLUMN IF NOT EXISTS tipo_membresia VARCHAR"))
        conn.execute(text("ALTER TABLE alumnos ADD COLUMN IF NOT EXISTS clases_compradas INTEGER"))
        conn.execute(text("ALTER TABLE alumnos ADD COLUMN IF NOT EXISTS clases_usadas_total INTEGER DEFAULT 0"))
        conn.execute(text("ALTER TABLE alumnos ADD COLUMN IF NOT EXISTS clases_restantes INTEGER"))
        conn.execute(text("ALTER TABLE alumnos ADD COLUMN IF NOT EXISTS fecha_inicio_paquete DATE"))
        conn.execute(text("ALTER TABLE alumnos ADD COLUMN IF NOT EXISTS vencimiento_estimado_clases DATE"))
        conn.execute(text("ALTER TABLE alumnos ADD COLUMN IF NOT EXISTS gym_paquete_id VARCHAR"))
        conn.execute(text("ALTER TABLE evaluaciones_fisicas ADD COLUMN IF NOT EXISTS visible_para_entrenador BOOLEAN DEFAULT TRUE"))
        conn.execute(text("ALTER TABLE composicion_corporal ADD COLUMN IF NOT EXISTS visible_para_entrenador BOOLEAN DEFAULT TRUE"))
        conn.execute(text("ALTER TABLE alumnos ADD COLUMN IF NOT EXISTS requiere_autorizacion_tutor BOOLEAN DEFAULT FALSE"))
        conn.execute(text("ALTER TABLE alumnos ADD COLUMN IF NOT EXISTS autorizacion_tutor_completada BOOLEAN DEFAULT TRUE"))
        conn.execute(text("ALTER TABLE alumnos ADD COLUMN IF NOT EXISTS email_tutor VARCHAR"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS suscripcion_cancelada BOOLEAN DEFAULT FALSE"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS fecha_cancelacion TIMESTAMP"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS prorroga_dias INTEGER DEFAULT 0"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS fecha_fin_prorroga TIMESTAMP"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS config_entrenamiento JSON DEFAULT '{}'::json"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS config_visibilidad_alumno JSON DEFAULT '{}'::json"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS config_anamnesis JSON DEFAULT '{}'::json"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS config_checkin_pre JSON DEFAULT '{}'::json"))
        conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS config_whatsapp JSON DEFAULT '{}'::json"))

        # Fase 1: Aproximaciones, RIR/RPE y Feedback
        conn.execute(text("ALTER TABLE rutinas_ejercicios ADD COLUMN IF NOT EXISTS series_aproximacion INTEGER NOT NULL DEFAULT 0"))
        conn.execute(text("ALTER TABLE rutinas_ejercicios ADD COLUMN IF NOT EXISTS detalle_aproximacion VARCHAR"))
        conn.execute(text("ALTER TABLE rutinas_ejercicios ADD COLUMN IF NOT EXISTS reps_min INTEGER"))
        conn.execute(text("ALTER TABLE rutinas_ejercicios ADD COLUMN IF NOT EXISTS reps_max INTEGER"))
        conn.execute(text("ALTER TABLE rutinas_ejercicios ADD COLUMN IF NOT EXISTS tipo_intensidad VARCHAR"))
        conn.execute(text("ALTER TABLE rutinas_ejercicios ADD COLUMN IF NOT EXISTS valor_intensidad_objetivo DOUBLE PRECISION"))

        conn.execute(text("ALTER TABLE entrenamiento_sesiones ADD COLUMN IF NOT EXISTS srpe INTEGER"))
        conn.execute(text("ALTER TABLE entrenamiento_sesiones ADD COLUMN IF NOT EXISTS comentario_alumno VARCHAR"))
        conn.execute(text("ALTER TABLE entrenamiento_sesiones ADD COLUMN IF NOT EXISTS reporto_molestia BOOLEAN NOT NULL DEFAULT FALSE"))
        conn.execute(text("ALTER TABLE entrenamiento_sesiones ADD COLUMN IF NOT EXISTS detalle_molestia JSON"))
        conn.execute(text("ALTER TABLE entrenamiento_sesiones ADD COLUMN IF NOT EXISTS alerta_molestia_resuelta BOOLEAN NOT NULL DEFAULT FALSE"))
        conn.execute(text("ALTER TABLE entrenamiento_sesiones ADD COLUMN IF NOT EXISTS notas_ejercicios JSON DEFAULT '{}'::json"))

        conn.execute(text("ALTER TABLE entrenamiento_sets_reales ADD COLUMN IF NOT EXISTS rir DOUBLE PRECISION"))
        conn.execute(text("ALTER TABLE entrenamiento_sets_reales ADD COLUMN IF NOT EXISTS tipo_serie VARCHAR NOT NULL DEFAULT 'efectiva'"))
        conn.execute(text("ALTER TABLE entrenamiento_sets_reales ADD COLUMN IF NOT EXISTS orden_serie INTEGER"))
        conn.execute(text("ALTER TABLE entrenamiento_sets_reales ADD COLUMN IF NOT EXISTS nota_alumno VARCHAR"))
        try:
            conn.execute(text("ALTER TABLE entrenamiento_sets_reales ALTER COLUMN rpe TYPE DOUBLE PRECISION USING rpe::double precision"))
        except Exception:
            pass
        has_onboarding_col = conn.execute(text(
            "SELECT 1 FROM information_schema.columns WHERE table_name = 'entrenadores' AND column_name = 'onboarding_completado'"
        )).scalar()
        if not has_onboarding_col:
            conn.execute(text("ALTER TABLE entrenadores ADD COLUMN IF NOT EXISTS onboarding_completado BOOLEAN NOT NULL DEFAULT FALSE"))
            conn.execute(text("""
                UPDATE entrenadores
                SET onboarding_completado = TRUE
                WHERE EXISTS (SELECT 1 FROM alumnos WHERE alumnos.id_entrenador = entrenadores.id_usuario)
                   OR EXISTS (SELECT 1 FROM rutinas WHERE rutinas.id_entrenador = entrenadores.id_usuario)
                   OR EXISTS (SELECT 1 FROM invitaciones WHERE invitaciones.id_entrenador = entrenadores.id_usuario)
            """))
        # Índices compuestos de alto rendimiento (Fase 2)
        conn.execute(text("CREATE INDEX IF NOT EXISTS idx_log_ligas_alumno_validacion ON log_ligas_alumnos (id_alumno, estado_validacion)"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS idx_alumnos_entrenador_activo ON alumnos (id_entrenador, estado_activo)"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS idx_pagos_alumnos_alumno_mes ON pagos_alumnos (id_alumno, anio_mes)"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS idx_ejercicios_entrenador ON ejercicios (id_entrenador)"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS idx_rutinas_entrenador ON rutinas (id_entrenador)"))
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS whatsapp_recordatorios_log (
                id_log UUID PRIMARY KEY,
                id_entrenador UUID NOT NULL REFERENCES entrenadores(id_usuario),
                id_alumno UUID NOT NULL REFERENCES alumnos(id_usuario),
                tipo_regla VARCHAR NOT NULL,
                origen VARCHAR NOT NULL DEFAULT 'automatico',
                ciclo_referencia VARCHAR,
                anio_mes VARCHAR NOT NULL,
                telefono VARCHAR,
                mensaje_enviado VARCHAR NOT NULL,
                estado VARCHAR NOT NULL,
                error_detalle VARCHAR,
                fecha_envio TIMESTAMP NOT NULL DEFAULT now()
            )
        """))
        conn.execute(text("CREATE INDEX IF NOT EXISTS idx_wa_log_coach_mes ON whatsapp_recordatorios_log (id_entrenador, anio_mes)"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS idx_wa_log_dedup ON whatsapp_recordatorios_log (id_alumno, tipo_regla, ciclo_referencia)"))
        # Recrear vistas materializadas si aún no excluyen series de aproximación
        mv_rep_def = conn.execute(text("SELECT definition FROM pg_matviews WHERE matviewname = 'mv_rep_maxes'")).scalar()
        if mv_rep_def and "tipo_serie" not in mv_rep_def:
            conn.execute(text("DROP MATERIALIZED VIEW IF EXISTS mv_rep_maxes"))
        mv_chart_def = conn.execute(text("SELECT definition FROM pg_matviews WHERE matviewname = 'mv_student_progress_chart'")).scalar()
        if mv_chart_def and "tipo_serie" not in mv_chart_def:
            conn.execute(text("DROP MATERIALIZED VIEW IF EXISTS mv_student_progress_chart"))

        conn.execute(text("""
            CREATE MATERIALIZED VIEW IF NOT EXISTS mv_rep_maxes AS
            SELECT
                ses.id_alumno,
                re.id_ejercicio,
                CASE
                    WHEN set_r.reps_logradas BETWEEN 1 AND 5 THEN '1-5'
                    WHEN set_r.reps_logradas BETWEEN 6 AND 10 THEN '6-10'
                    ELSE '11+'
                END AS rep_range,
                MAX(set_r.peso_usado) AS max_peso
            FROM entrenamiento_sets_reales set_r
            JOIN entrenamiento_sesiones ses ON set_r.id_sesion = ses.id_sesion
            JOIN rutinas_ejercicios re ON set_r.id_rutina_ejercicio = re.id_rutina_ejercicio
            WHERE ses.estado = 'completado'
              AND COALESCE(set_r.tipo_serie, 'efectiva') != 'aproximacion'
              AND set_r.peso_usado > 0
              AND set_r.reps_logradas > 0
            GROUP BY
                ses.id_alumno,
                re.id_ejercicio,
                CASE
                    WHEN set_r.reps_logradas BETWEEN 1 AND 5 THEN '1-5'
                    WHEN set_r.reps_logradas BETWEEN 6 AND 10 THEN '6-10'
                    ELSE '11+'
                END
        """))
        conn.execute(text("""
            CREATE MATERIALIZED VIEW IF NOT EXISTS mv_student_progress_chart AS
            SELECT
                ses.id_alumno,
                e.id_ejercicio,
                e.nombre AS ejercicio_nombre,
                DATE(ses.fecha_inicio) AS fecha,
                MAX(set_r.peso_usado * (1.0 + (set_r.reps_logradas / 30.0))) AS max_e1rm,
                MAX(set_r.peso_usado) AS max_peso
            FROM entrenamiento_sets_reales set_r
            JOIN entrenamiento_sesiones ses ON set_r.id_sesion = ses.id_sesion
            JOIN rutinas_ejercicios re ON set_r.id_rutina_ejercicio = re.id_rutina_ejercicio
            JOIN ejercicios e ON re.id_ejercicio = e.id_ejercicio
            WHERE ses.estado = 'completado'
              AND COALESCE(set_r.tipo_serie, 'efectiva') != 'aproximacion'
              AND set_r.peso_usado > 0
              AND set_r.reps_logradas > 0
            GROUP BY ses.id_alumno, e.id_ejercicio, e.nombre, DATE(ses.fecha_inicio)
        """))
        print("Manual DDL (columnas, índices y vistas materializadas) aplicadas con éxito.")
except Exception as e:
    print(f"Error aplicando manual DDL: {e}")

# Crear las tablas en la base de datos automáticamente si no existen (creará asistencias_qr y consentimientos_menores)
models.Base.metadata.create_all(bind=engine)
from app.routers.storage import router as storage_router
from app.routers.auth import router as auth_router
from app.routers.coaches import router as coaches_router
from app.routers.tutores import router as tutores_router
from app.routers.legal import router as legal_router
from app.routers.students import router as students_router
from app.routers.student_me import router as student_me_router
from app.routers.exercises import router as exercises_router
from app.routers.routines import router as routines_router
from app.routers.sessions import router as sessions_router
from app.routers.superadmin import router as superadmin_router
from app.routers.cron import router as cron_router
from app.routers.evaluations import router as evaluations_router
from app.routers.qr import router as qr_router
from app.routers.gym_config import router as gym_config_router
from app.routers.assessments import router as assessments_router
from app.routers.analytics import router as analytics_router
from app.routers.whatsapp import router as whatsapp_router
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from app.utils.rate_limit import limiter
from app.utils.auth import verificar_token_acceso
from fastapi.responses import JSONResponse
from fastapi import Request

# Sentry Integration
sentry_dsn = os.getenv("SENTRY_DSN", "")
if sentry_dsn:
    try:
        sentry_major = int(str(getattr(sentry_sdk, "VERSION", "2")).split(".")[0])
    except (ValueError, IndexError):
        sentry_major = 2

    if sentry_major >= 3:
        sentry_sdk.init(
            dsn=sentry_dsn,
            traces_sample_rate=0.2,
            profile_session_sample_rate=0.1,
            profile_lifecycle="trace",
        )
    else:
        sentry_sdk.init(
            dsn=sentry_dsn,
            traces_sample_rate=0.2,
            profiles_sample_rate=0.1,
        )

app = FastAPI(title="Fitness Platform API")

_req_metrics_var: contextvars.ContextVar = contextvars.ContextVar("_req_metrics", default=None)

@event.listens_for(engine, "before_cursor_execute")
def _before_cursor_execute(conn, cursor, statement, parameters, context, executemany):
    conn.info.setdefault("_query_start_time", []).append(time.perf_counter())

@event.listens_for(engine, "after_cursor_execute")
def _after_cursor_execute(conn, cursor, statement, parameters, context, executemany):
    starts = conn.info.get("_query_start_time")
    if starts:
        elapsed_ms = (time.perf_counter() - starts.pop()) * 1000.0
        metrics = _req_metrics_var.get()
        if metrics is not None:
            metrics["db_ms"] += elapsed_ms
            metrics["queries"] += 1

@app.middleware("http")
async def server_timing_middleware(request: Request, call_next):
    metrics = {"db_ms": 0.0, "queries": 0}
    token = _req_metrics_var.set(metrics)
    t0 = time.perf_counter()
    try:
        response = await call_next(request)
    finally:
        _req_metrics_var.reset(token)
    app_ms = (time.perf_counter() - t0) * 1000.0
    response.headers["Server-Timing"] = (
        f'db;dur={metrics["db_ms"]:.1f};desc="queries={metrics["queries"]}", '
        f'app;dur={app_ms:.1f}'
    )
    return response

# Middleware Guardián de Consentimiento Parental
@app.middleware("http")
async def parental_consent_guardian_middleware(request: Request, call_next):
    path = request.url.path
    guarded_prefixes = (
        "/api/v1/routines",
        "/api/v1/sessions",
        "/api/v1/evaluations",
        "/api/v1/students/me/routine",
        "/api/v1/students/me/history",
        "/api/v1/students/me/stats",
        "/api/v1/students/me/weight",
        "/api/v1/students/me/league",
        "/api/v1/students/me/asistencias",
        "/api/v1/students/me/progress_chart",
        "/api/v1/students/me/attendance",
        "/api/v1/students/me/anamnesis",
        "/api/v1/students/me/pre-checkin",
        "/api/v1/students/me/analytics",
    )
    if any(path.startswith(prefix) for prefix in guarded_prefixes):
        auth_header = request.headers.get("authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header.split(" ")[1]
            payload = verificar_token_acceso(token)
            if payload and payload.get("rol") == "alumno":
                email = payload.get("sub")
                if email:
                    db = next(get_db())
                    try:
                        user = db.query(models.Usuario).filter(models.Usuario.email == email).first()
                        if user:
                            alumno = db.query(models.Alumno).filter(models.Alumno.id_usuario == user.id_usuario).first()
                            if alumno and alumno.requiere_autorizacion_tutor and not alumno.autorizacion_tutor_completada:
                                return JSONResponse(
                                    status_code=403,
                                    content={"detail": "Cuenta pendiente de autorización parental"}
                                )
                    finally:
                        db.close()
    return await call_next(request)

# Rate Limiting Global Setup
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

FRONTEND_URL = os.getenv("FRONTEND_URL", "")
# Build allowed origins list - support multiple origins and PWA/mobile installs
allowed_origins = []
if FRONTEND_URL:
    # Support comma-separated list of origins (e.g. "https://app.com,https://www.app.com")
    for origin in FRONTEND_URL.split(","):
        origin = origin.strip()
        if origin:
            allowed_origins.append(origin)

# Always allow localhost for dev
allowed_origins += ["http://localhost:5173", "http://localhost:3000"]

# Deduplicate
allowed_origins = list(dict.fromkeys(allowed_origins))

# Compresión HTTP con GZip para reducir payloads (>1KB) en red transcontinental (ej: Argentina -> Oregon)
app.add_middleware(GZipMiddleware, minimum_size=1000)

# Configurar middleware CORS para comunicación cruzada (Frontend PWA a Backend API)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Server-Timing"],
)

# Registrar routers
app.include_router(auth_router)
app.include_router(coaches_router)
app.include_router(tutores_router)
app.include_router(legal_router)
app.include_router(students_router)
app.include_router(student_me_router)
app.include_router(exercises_router)
app.include_router(routines_router)
app.include_router(sessions_router)
app.include_router(storage_router)
app.include_router(superadmin_router)
app.include_router(cron_router)
app.include_router(evaluations_router)
app.include_router(qr_router)
app.include_router(gym_config_router)
app.include_router(assessments_router)
app.include_router(analytics_router)
app.include_router(whatsapp_router)



@app.get("/ping")
def ping(db: Session = Depends(get_db)):
    try:
        # Ejecuta un query básico para validar que PostgreSQL responde
        db.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception as e:
        return {"status": "error", "database": str(e)}

@app.get("/keep-alive", tags=["Health"])
async def keep_alive():
    """
    Endpoint ultraligero exclusivo para el cron job de Render.
    Evita consultar PostgreSQL para no agotar el pooler de Supabase.
    """
    return {"status": "awake", "service": "Syncro API"}