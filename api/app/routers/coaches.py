import math
import uuid
from datetime import date, datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, status, File, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload
from typing import List, Optional

from app import models, schemas
from app.database import get_db
from app.models import Usuario, Entrenador, Invitacion
from app.schemas import EntrenadorOut, EntrenadorUpdate, InvitacionOut, InvitacionCreate, CoachBootstrapOut
from app.utils.auth import (
    get_current_user,
    get_current_coach_allow_cancelled,
    verificar_password,
    generar_hash_password,
)
from app.services.r2 import upload_file_to_r2

router = APIRouter(
    prefix="/api/v1/coaches",
    tags=["entrenadores"]
)

@router.get("/bootstrap", response_model=CoachBootstrapOut)
def get_coach_bootstrap(
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Endpoint bootstrap para la carga inicial del panel del entrenador.
    Reúne perfil, configuración de gimnasio, alumnos y conteo de auditorías pendientes en 1 HTTP request.
    """
    if current_user.rol != "entrenador":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso exclusivo para entrenadores."
        )

    perfil = db.query(Entrenador).options(
        joinedload(Entrenador.usuario)
    ).filter(
        Entrenador.id_usuario == current_user.id_usuario
    ).first()
    if not perfil:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Perfil de entrenador no encontrado."
        )

    now = datetime.utcnow()
    perfil.en_prorroga_activa = bool(
        perfil.suscripcion_cancelada and perfil.fecha_fin_prorroga and perfil.fecha_fin_prorroga > now
    )
    perfil.dias_prorroga_restantes = (
        max(0, (perfil.fecha_fin_prorroga - now).days + 1) if perfil.en_prorroga_activa else 0
    )

    gym_config = {
        "tipo_cuenta": perfil.tipo_cuenta or "estandar",
        "gym_tipo_cobro": perfil.gym_tipo_cobro,
        "gym_frecuencia_tipo": perfil.gym_frecuencia_tipo,
        "gym_frecuencia_valor": perfil.gym_frecuencia_valor,
        "gym_monto_pase_libre": float(perfil.gym_monto_pase_libre) if perfil.gym_monto_pase_libre else None,
        "gym_monto_clases": float(perfil.gym_monto_clases) if perfil.gym_monto_clases else None,
        "gym_paquetes_clases": perfil.gym_paquetes_clases or [],
        "qr_url": f"/qr/{str(current_user.id_usuario)}",
    }

    resultados = db.query(
        models.Alumno,
        models.Rutina.nombre_rutina
    ).options(
        joinedload(models.Alumno.usuario)
    ).outerjoin(
        models.Rutina, models.Alumno.id_rutina_activa == models.Rutina.id_rutina
    ).filter(
        models.Alumno.id_entrenador == current_user.id_usuario
    ).all()

    alumnos = []
    for alumno, nombre_rutina in resultados:
        alumno.rutina_nombre = nombre_rutina
        alumnos.append(alumno)

    pending_audits_count = db.query(func.count(models.LogLigaAlumno.id_log)).join(
        models.Alumno, models.Alumno.id_usuario == models.LogLigaAlumno.id_alumno
    ).filter(
        models.Alumno.id_entrenador == current_user.id_usuario,
        models.LogLigaAlumno.estado_validacion == "pendiente_auditoria"
    ).scalar() or 0

    return {
        "profile": perfil,
        "gym_config": gym_config,
        "students": alumnos,
        "pending_audits_count": pending_audits_count,
    }

@router.get("/profile", response_model=EntrenadorOut)
def get_coach_profile(
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Obtiene el perfil profesional del entrenador autenticado.
    """
    if current_user.rol != "entrenador":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso exclusivo para entrenadores."
        )
        
    perfil = db.query(Entrenador).options(joinedload(Entrenador.usuario)).filter(Entrenador.id_usuario == current_user.id_usuario).first()
    if not perfil:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Perfil de entrenador no encontrado."
        )
        
    now = datetime.utcnow()
    perfil.en_prorroga_activa = bool(perfil.suscripcion_cancelada and perfil.fecha_fin_prorroga and perfil.fecha_fin_prorroga > now)
    perfil.dias_prorroga_restantes = max(0, (perfil.fecha_fin_prorroga - now).days + 1) if perfil.en_prorroga_activa else 0
    return perfil

@router.patch("/onboarding", response_model=EntrenadorOut)
def update_coach_onboarding(
    payload: schemas.OnboardingStatusUpdate,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Actualiza el estado del tutorial de primer uso guiado (onboarding) del entrenador.
    """
    if current_user.rol != "entrenador":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso exclusivo para entrenadores."
        )

    perfil = db.query(Entrenador).options(joinedload(Entrenador.usuario)).filter(
        Entrenador.id_usuario == current_user.id_usuario
    ).first()
    if not perfil:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Perfil de entrenador no encontrado."
        )

    perfil.onboarding_completado = payload.completado
    db.commit()
    db.refresh(perfil)

    now = datetime.utcnow()
    perfil.en_prorroga_activa = bool(perfil.suscripcion_cancelada and perfil.fecha_fin_prorroga and perfil.fecha_fin_prorroga > now)
    perfil.dias_prorroga_restantes = max(0, (perfil.fecha_fin_prorroga - now).days + 1) if perfil.en_prorroga_activa else 0
    return perfil

@router.put("/profile", response_model=EntrenadorOut)
def update_coach_profile(
    profile_data: EntrenadorUpdate,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Actualiza el perfil profesional del entrenador autenticado.
    Permite modificar la especialidad, biografía y url de la foto de perfil (alojada en R2).
    """
    if current_user.rol != "entrenador":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso exclusivo para entrenadores."
        )
        
    perfil = db.query(Entrenador).options(joinedload(Entrenador.usuario)).filter(Entrenador.id_usuario == current_user.id_usuario).first()
    if not perfil:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Perfil de entrenador no encontrado."
        )
        
    try:
        update_data = profile_data.dict(exclude_unset=True)
        
        # Prevenir modificación accidental
        if "fecha_vencimiento" in update_data:
            del update_data["fecha_vencimiento"]
        if "estado_financiero" in update_data:
            del update_data["estado_financiero"]

        for field, value in update_data.items():
            setattr(perfil, field, value)
            
        db.commit()
        db.refresh(perfil)
        return perfil
    except Exception as e:
        db.rollback()
        print(f"ERROR INTERNO (Update Entrenador): {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Ocurrió un error interno en el servidor."
        )

@router.post("/profile/image", response_model=EntrenadorOut)
async def upload_coach_profile_image(
    file: UploadFile = File(...),
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Sube una foto de perfil para el entrenador a Cloudflare R2 y actualiza su perfil.
    """
    if current_user.rol != "entrenador":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso exclusivo para entrenadores."
        )
        
    perfil = db.query(Entrenador).options(joinedload(Entrenador.usuario)).filter(Entrenador.id_usuario == current_user.id_usuario).first()
    if not perfil:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Perfil de entrenador no encontrado."
        )
        
    try:
        # Validate file size (e.g., 5MB limit)
        contents = await file.read()
        if len(contents) > 5 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="El archivo es demasiado grande. Máximo 5MB.")
            
        file_ext = file.filename.split(".")[-1].lower() if "." in file.filename else "jpg"
        unique_filename = f"profiles/coach_{current_user.id_usuario}_{uuid.uuid4().hex[:8]}.{file_ext}"
        
        url_foto = upload_file_to_r2(contents, unique_filename, file.content_type or f"image/{file_ext}")
        if not url_foto:
            raise HTTPException(status_code=500, detail="Error al subir la imagen a Cloudflare R2.")
            
        perfil.url_foto_perfil = url_foto
        db.commit()
        db.refresh(perfil)
        return perfil
        
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"ERROR INTERNO (Upload Foto): {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Ocurrió un error interno en el servidor."
        )


@router.put("/profile/password")
def change_coach_password(
    password_data: schemas.PasswordChangeRequest,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Permite al entrenador autenticado cambiar su contraseña verificando su contraseña actual.
    """
    if current_user.rol != "entrenador":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso exclusivo para entrenadores."
        )

    if not verificar_password(password_data.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La contraseña actual no es correcta."
        )

    if password_data.current_password == password_data.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La nueva contraseña debe ser diferente a la contraseña actual."
        )

    current_user.password_hash = generar_hash_password(password_data.new_password)
    db.commit()
    return {"message": "Contraseña actualizada exitosamente"}

@router.post("/invitations", response_model=InvitacionOut, status_code=status.HTTP_201_CREATED)
def create_invitation(
    invitation_data: InvitacionCreate,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Genera un nuevo código de invitación único (UUIDv4 inquebrantable) 
    para vincular un alumno con este entrenador. Expiración de 7 días.
    """
    if current_user.rol != "entrenador":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso exclusivo para entrenadores."
        )
        
    try:
        # Generar código de invitación obligatoriamente como UUIDv4
        codigo_uuid = uuid.uuid4()
        
        nueva_invitacion = Invitacion(
            id_entrenador=current_user.id_usuario,
            codigo_unico=str(codigo_uuid),
            email_destinatario=None,
            is_used=False,
            fecha_expiracion=datetime.utcnow() + timedelta(days=36500)
        )
        
        db.add(nueva_invitacion)
        db.commit()
        db.refresh(nueva_invitacion)
        
        return nueva_invitacion
    except Exception as e:
        db.rollback()
        print(f"ERROR INTERNO (Generar Invitacion): {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Ocurrió un error interno en el servidor."
        )

@router.get("/invitations", response_model=List[InvitacionOut])
def get_invitations(
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Lista todas las invitaciones creadas por este entrenador.
    """
    if current_user.rol != "entrenador":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso exclusivo para entrenadores."
        )
        
    invitaciones = db.query(Invitacion).filter(Invitacion.id_entrenador == current_user.id_usuario).order_by(Invitacion.fecha_creacion.desc()).all()
    return invitaciones

@router.get("/audits/pending", response_model=List[schemas.LogLigaAlumnoOut])
def get_pending_audits(db: Session = Depends(get_db), current_user: models.Usuario = Depends(get_current_user)):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores pueden ver auditorías")
        
    logs = db.query(models.LogLigaAlumno).join(
        models.Alumno, models.Alumno.id_usuario == models.LogLigaAlumno.id_alumno
    ).filter(
        models.Alumno.id_entrenador == current_user.id_usuario,
        models.LogLigaAlumno.estado_validacion == "pendiente_auditoria"
    ).all()
    
    # Mapear para incluir nombre del alumno
    result = []
    for log in logs:
        usuario_alumno = db.query(models.Usuario).filter(models.Usuario.id_usuario == log.id_alumno).first()
        log_dict = {
            "id_log": log.id_log,
            "id_alumno": log.id_alumno,
            "alumno_nombre": usuario_alumno.email.split("@")[0] if usuario_alumno else "Alumno", # fallback
            "ejercicio_nombre": log.ejercicio_nombre,
            "nivel_alcanzado": log.nivel_alcanzado,
            "subnivel_alcanzado": log.subnivel_alcanzado,
            "fecha_logro": log.fecha_logro,
            "e1rm_logrado": log.e1rm_logrado
        }
        result.append(log_dict)
        
    return result

@router.get("/audits/attendance_alerts")
def get_attendance_alerts(db: Session = Depends(get_db), current_user: models.Usuario = Depends(get_current_user)):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores pueden ver alertas")
        
    query = text("""
        WITH TargetWeek AS (
            SELECT DATE_TRUNC('week', CURRENT_DATE - INTERVAL '1 week') AS semana
        ),
        ActiveStudents AS (
            SELECT 
                a.id_usuario AS id_alumno,
                u.email,
                r.frecuencia_semanal,
                tw.semana
            FROM alumnos a
            JOIN usuarios u ON a.id_usuario = u.id_usuario
            LEFT JOIN rutinas r ON a.id_rutina_activa = r.id_rutina
            CROSS JOIN TargetWeek tw
            WHERE a.id_entrenador = :id_entrenador AND a.estado_activo = true
        ),
        SessionDays AS (
            SELECT 
                ses.id_sesion,
                ses.id_alumno,
                DATE_TRUNC('week', ses.fecha_inicio) AS semana,
                re.id_dia,
                COUNT(DISTINCT re.id_ejercicio) AS ejercicios_realizados
            FROM entrenamiento_sesiones ses
            JOIN entrenamiento_sets_reales set_r ON ses.id_sesion = set_r.id_sesion
            JOIN rutinas_ejercicios re ON set_r.id_rutina_ejercicio = re.id_rutina_ejercicio
            WHERE ses.estado = 'completado'
              AND DATE_TRUNC('week', ses.fecha_inicio) = (SELECT semana FROM TargetWeek)
            GROUP BY ses.id_sesion, ses.id_alumno, DATE_TRUNC('week', ses.fecha_inicio), re.id_dia
        ),
        DayTotals AS (
            SELECT id_dia, COUNT(DISTINCT id_ejercicio) AS total_ejercicios
            FROM rutinas_ejercicios
            GROUP BY id_dia
        ),
        SessionStats AS (
            SELECT 
                sd.id_sesion,
                sd.id_alumno,
                sd.semana,
                (sd.ejercicios_realizados::FLOAT / NULLIF(dt.total_ejercicios, 0)) AS completitud,
                ROW_NUMBER() OVER (PARTITION BY sd.id_sesion ORDER BY (sd.ejercicios_realizados::FLOAT / NULLIF(dt.total_ejercicios, 0)) DESC) as rn
            FROM SessionDays sd
            JOIN DayTotals dt ON sd.id_dia = dt.id_dia
        ),
        ValidSessions AS (
            SELECT id_alumno, COUNT(id_sesion) AS asistencias
            FROM SessionStats
            WHERE rn = 1 AND completitud >= 0.6
            GROUP BY id_alumno
        )
        SELECT 
            ast.id_alumno,
            ast.email,
            ast.semana,
            COALESCE(ast.frecuencia_semanal, 3) AS frecuencia_objetivo,
            COALESCE(vs.asistencias, 0) AS asistencias
        FROM ActiveStudents ast
        LEFT JOIN ValidSessions vs ON ast.id_alumno = vs.id_alumno
        WHERE COALESCE(vs.asistencias, 0) < (COALESCE(ast.frecuencia_semanal, 3) * 0.5)
        ORDER BY asistencias ASC
    """)
    result = db.execute(query, {"id_entrenador": current_user.id_usuario}).fetchall()
    
    return [
        {
            "id_alumno": str(row.id_alumno),
            "email": row.email,
            "alumno_nombre": row.email.split("@")[0],
            "semana": row.semana.isoformat() if hasattr(row.semana, 'isoformat') else str(row.semana),
            "frecuencia_objetivo": row.frecuencia_objetivo,
            "asistencias": row.asistencias
        } for row in result
    ]

@router.post("/audits/{id_log}/resolve")
def resolve_audit(
    id_log: str, 
    data: schemas.AuditResolveRequest,
    db: Session = Depends(get_db), 
    current_user: models.Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
        
    log = db.query(models.LogLigaAlumno).filter(models.LogLigaAlumno.id_log == id_log).first()
    if not log:
        raise HTTPException(status_code=404, detail="Log no encontrado")
        
    # Validar que pertenece a un alumno suyo
    alumno = db.query(models.Alumno).filter(models.Alumno.id_usuario == log.id_alumno).first()
    if not alumno or alumno.id_entrenador != current_user.id_usuario:
        raise HTTPException(status_code=403, detail="No tienes permiso sobre este alumno")
        
    if data.action == "aprobar":
        log.estado_validacion = "aprobado_manual"
        db.commit()
        return {"status": "Aprobado", "message": "Récord validado exitosamente."}
    elif data.action == "rechazar":
        log.estado_validacion = "rechazado"
        db.commit()
        return {"status": "Rechazado", "message": "Récord rechazado."}
    else:
        raise HTTPException(status_code=400, detail="Acción inválida")

from sqlalchemy import text

@router.get("/students/{id_alumno}/progress_chart")
def get_student_progress_chart(
    id_alumno: str,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
        
    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado o no autorizado")

    query = text("""
        SELECT ejercicio_nombre, fecha, max_e1rm, max_peso
        FROM mv_student_progress_chart
        WHERE id_alumno = :id_alumno
        ORDER BY fecha ASC
    """)
    result = db.execute(query, {"id_alumno": id_alumno}).fetchall()
    
    chart_list = [
        {
            "ejercicio_nombre": row.ejercicio_nombre,
            "fecha": row.fecha.isoformat() if hasattr(row.fecha, 'isoformat') else str(row.fecha),
            "max_e1rm": round(float(row.max_e1rm), 2),
            "max_peso": round(float(row.max_peso), 2)
        } for row in result
    ]

    # Complementar con datos de evaluaciones físicas si existen
    evals = db.query(models.EvaluacionFisica).filter(
        models.EvaluacionFisica.id_alumno == id_alumno
    ).order_by(models.EvaluacionFisica.fecha.asc()).all()

    existing_points = {(p["ejercicio_nombre"], p["fecha"][:10]) for p in chart_list}
    for ev in evals:
        f_str = ev.fecha.strftime("%Y-%m-%d") if ev.fecha else ""
        if not f_str:
            continue
        if ev.rm_sentadilla and ("Sentadilla", f_str) not in existing_points:
            chart_list.append({
                "ejercicio_nombre": "Sentadilla",
                "fecha": f_str,
                "max_e1rm": round(float(ev.rm_sentadilla), 2),
                "max_peso": round(float(ev.rm_sentadilla), 2)
            })
        if ev.rm_banco and ("Press Banca", f_str) not in existing_points:
            chart_list.append({
                "ejercicio_nombre": "Press Banca",
                "fecha": f_str,
                "max_e1rm": round(float(ev.rm_banco), 2),
                "max_peso": round(float(ev.rm_banco), 2)
            })
        if ev.rm_peso_muerto and ("Peso Muerto", f_str) not in existing_points:
            chart_list.append({
                "ejercicio_nombre": "Peso Muerto",
                "fecha": f_str,
                "max_e1rm": round(float(ev.rm_peso_muerto), 2),
                "max_peso": round(float(ev.rm_peso_muerto), 2)
            })

    chart_list.sort(key=lambda x: x["fecha"])
    return chart_list

@router.get("/students/{id_alumno}/attendance")
def get_student_attendance(
    id_alumno: str,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
        
    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado o no autorizado")
        
    rutina_activa = db.query(models.Rutina).filter(models.Rutina.id_rutina == alumno.id_rutina_activa).first()
    frecuencia_objetivo = rutina_activa.frecuencia_semanal if rutina_activa and rutina_activa.frecuencia_semanal else 3

    query = text("""
        WITH SessionDays AS (
            SELECT 
                ses.id_sesion,
                DATE_TRUNC('week', ses.fecha_inicio) AS semana,
                re.id_dia,
                COUNT(DISTINCT re.id_ejercicio) AS ejercicios_realizados
            FROM entrenamiento_sesiones ses
            JOIN entrenamiento_sets_reales set_r ON ses.id_sesion = set_r.id_sesion
            JOIN rutinas_ejercicios re ON set_r.id_rutina_ejercicio = re.id_rutina_ejercicio
            WHERE ses.id_alumno = :id_alumno 
              AND ses.estado = 'completado'
            GROUP BY ses.id_sesion, DATE_TRUNC('week', ses.fecha_inicio), re.id_dia
        ),
        DayTotals AS (
            SELECT id_dia, COUNT(DISTINCT id_ejercicio) AS total_ejercicios
            FROM rutinas_ejercicios
            GROUP BY id_dia
        ),
        SessionStats AS (
            SELECT 
                sd.id_sesion,
                sd.semana,
                sd.id_dia,
                sd.ejercicios_realizados,
                dt.total_ejercicios,
                (sd.ejercicios_realizados::FLOAT / NULLIF(dt.total_ejercicios, 0)) AS completitud,
                ROW_NUMBER() OVER (PARTITION BY sd.id_sesion ORDER BY (sd.ejercicios_realizados::FLOAT / NULLIF(dt.total_ejercicios, 0)) DESC) as rn
            FROM SessionDays sd
            JOIN DayTotals dt ON sd.id_dia = dt.id_dia
        ),
        ValidSessions AS (
            SELECT id_sesion, semana
            FROM SessionStats
            WHERE rn = 1 AND completitud >= 0.6
        )
        SELECT 
            semana,
            COUNT(id_sesion) AS asistencias
        FROM ValidSessions
        GROUP BY semana
        ORDER BY semana DESC
        LIMIT 10
    """)
    result = db.execute(query, {"id_alumno": id_alumno}).fetchall()
    
    return {
        "frecuencia_objetivo": frecuencia_objetivo,
        "asistencias_por_semana": [
            {
                "semana": row.semana.isoformat() if hasattr(row.semana, 'isoformat') else str(row.semana),
                "asistencias": row.asistencias
            } for row in result
        ]
    }


# ==========================================
# ENDPOINTS DE ESTADÃSTICAS Y PROGRESO (VISTA DEL ENTRENADOR)
# ==========================================

@router.get("/students/{id_alumno}/stats")
def get_student_stats_for_coach(
    id_alumno: str,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    """Devuelve las estadísticas completas del alumno para el entrenador."""
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")

    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado o no autorizado")

    from sqlalchemy import func, text
    from datetime import timedelta

    total_sessions = db.query(models.EntrenamientoSesion).filter(
        models.EntrenamientoSesion.id_alumno == id_alumno,
        models.EntrenamientoSesion.estado == "completado"
    ).count()

    stats_row = db.query(
        func.sum(models.EntrenamientoSetReal.peso_usado * models.EntrenamientoSetReal.reps_logradas).label("volume"),
        func.sum(models.EntrenamientoSetReal.reps_logradas).label("reps")
    ).join(
        models.EntrenamientoSesion,
        models.EntrenamientoSesion.id_sesion == models.EntrenamientoSetReal.id_sesion
    ).filter(
        models.EntrenamientoSesion.id_alumno == id_alumno,
        models.EntrenamientoSesion.estado == "completado",
        models.EntrenamientoSetReal.tipo_serie != "aproximacion"
    ).first()

    volume = stats_row.volume or 0.0
    reps = stats_row.reps or 0
    win_rate_percentage = 80.0 if total_sessions > 0 else 0.0

    # Rolling adherence (últimos 30 días)
    thirty_days_ago = datetime.utcnow() - timedelta(days=30)
    sessions_last_30 = db.query(models.EntrenamientoSesion).filter(
        models.EntrenamientoSesion.id_alumno == id_alumno,
        models.EntrenamientoSesion.estado == "completado",
        models.EntrenamientoSesion.fecha_fin >= thirty_days_ago
    ).count()

    frecuencia = 3
    if alumno.id_rutina_activa:
        rutina = db.query(models.Rutina).filter(models.Rutina.id_rutina == alumno.id_rutina_activa).first()
        if rutina:
            frecuencia = rutina.frecuencia_semanal

    expected_sessions = (frecuencia / 7.0) * 30.0
    rolling_adherence = min(100.0, (sessions_last_30 / expected_sessions) * 100.0) if expected_sessions > 0 else 0.0

    # Rep maxes desde materialized view
    mv_records = db.execute(text(
        "SELECT re.nombre, mv.rep_range, mv.max_peso "
        "FROM mv_rep_maxes mv "
        "JOIN ejercicios re ON mv.id_ejercicio = re.id_ejercicio "
        "WHERE mv.id_alumno = :id_alumno"
    ), {"id_alumno": id_alumno}).fetchall()

    rep_maxes = {}
    for row in mv_records:
        nombre_ej = row[0]
        rango = row[1]
        peso = float(row[2])
        if nombre_ej not in rep_maxes:
            rep_maxes[nombre_ej] = {}
        rep_maxes[nombre_ej][rango] = peso
        # Mapeo a etiquetas exactas esperadas por el frontend ('1RM', '5RM', '8RM', '10RM')
        if rango == "1-5":
            rep_maxes[nombre_ej].setdefault("1RM", peso)
            rep_maxes[nombre_ej].setdefault("5RM", peso)
        elif rango == "6-10":
            rep_maxes[nombre_ej].setdefault("8RM", peso)
            rep_maxes[nombre_ej].setdefault("10RM", peso)

    # Incorporar RMs de evaluaciones físicas si están disponibles
    evals = db.query(models.EvaluacionFisica).filter(
        models.EvaluacionFisica.id_alumno == id_alumno
    ).order_by(models.EvaluacionFisica.fecha.desc()).all()

    for ev in evals:
        eval_mapping = [
            ("Sentadilla", ev.rm_sentadilla, ev.rm3_sentadilla),
            ("Press Banca", ev.rm_banco, ev.rm3_banco),
            ("Peso Muerto", ev.rm_peso_muerto, ev.rm3_peso_muerto),
        ]
        for name, rm1, rm3 in eval_mapping:
            if rm1 or rm3:
                rep_maxes.setdefault(name, {})
                if rm1 and "1RM" not in rep_maxes[name]:
                    rep_maxes[name]["1RM"] = float(rm1)
                    rep_maxes[name].setdefault("1-5", float(rm1))
                if rm3 and "5RM" not in rep_maxes[name]:
                    rep_maxes[name]["5RM"] = float(rm3)

    return {
        "total_sessions": total_sessions,
        "total_volume_kg": float(volume),
        "total_reps": int(reps),
        "win_rate_percentage": float(win_rate_percentage),
        "rolling_adherence": float(rolling_adherence),
        "rep_maxes": rep_maxes
    }


@router.get("/students/{id_alumno}/league")
def get_student_league_for_coach(
    id_alumno: str,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    """Devuelve el estado de ligas/fuerza relativa del alumno para el entrenador."""
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")

    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado o no autorizado")

    peso_corporal = alumno.peso_corporal_actual or 70.0

    MAPEO_PILARES = {
        "Press Banca": "Press Banca",
        "Sentadilla": "Sentadilla",
        "Peso Muerto": "Peso Muerto",
        "Press Militar": "Press Militar",
        "Dominadas": "Dominadas"
    }

    # Cargar evaluaciones físicas como fallback de 1RM si no hay sesiones entrenadas
    evals = db.query(models.EvaluacionFisica).filter(
        models.EvaluacionFisica.id_alumno == id_alumno
    ).order_by(models.EvaluacionFisica.fecha.desc()).all()

    eval_fallbacks = {}
    for ev in evals:
        if "Press Banca" not in eval_fallbacks:
            if ev.rm_banco: eval_fallbacks["Press Banca"] = float(ev.rm_banco)
            elif ev.rm3_banco: eval_fallbacks["Press Banca"] = round(float(ev.rm3_banco) * 1.08, 2)

        if "Sentadilla" not in eval_fallbacks:
            if ev.rm_sentadilla: eval_fallbacks["Sentadilla"] = float(ev.rm_sentadilla)
            elif ev.rm3_sentadilla: eval_fallbacks["Sentadilla"] = round(float(ev.rm3_sentadilla) * 1.08, 2)

        if "Peso Muerto" not in eval_fallbacks:
            if ev.rm_peso_muerto: eval_fallbacks["Peso Muerto"] = float(ev.rm_peso_muerto)
            elif ev.rm3_peso_muerto: eval_fallbacks["Peso Muerto"] = round(float(ev.rm3_peso_muerto) * 1.08, 2)

    result = []
    for pilar, nombre_largo in MAPEO_PILARES.items():
        ejercicio = db.query(models.Ejercicio).filter(
            (models.Ejercicio.nombre == nombre_largo) | (models.Ejercicio.nombre.ilike(nombre_largo))
        ).first()
        if not ejercicio:
            continue

        historial = db.query(models.HistorialEjercicioAlumno).filter(
            models.HistorialEjercicioAlumno.id_alumno == id_alumno,
            models.HistorialEjercicioAlumno.id_ejercicio == ejercicio.id_ejercicio
        ).first()

        e1rm_actual = float(historial.last_e1rm) if historial and historial.last_e1rm else 0.0
        if e1rm_actual == 0.0 and pilar in eval_fallbacks:
            e1rm_actual = eval_fallbacks[pilar]

        multiplicador_actual = e1rm_actual / peso_corporal if peso_corporal > 0 else 0.0

        umbral_alcanzado = db.query(models.GamificacionUmbral).filter(
            models.GamificacionUmbral.ejercicio_nombre == pilar,
            models.GamificacionUmbral.multiplicador_requerido <= multiplicador_actual
        ).order_by(models.GamificacionUmbral.multiplicador_requerido.desc()).first()

        nivel_actual = umbral_alcanzado.nivel_nombre if umbral_alcanzado else "Sin Nivel"
        subnivel_actual = umbral_alcanzado.subnivel if umbral_alcanzado else 0

        proximo_umbral = db.query(models.GamificacionUmbral).filter(
            models.GamificacionUmbral.ejercicio_nombre == pilar,
            models.GamificacionUmbral.multiplicador_requerido > multiplicador_actual
        ).order_by(models.GamificacionUmbral.multiplicador_requerido.asc()).first()

        peso_faltante = 0.0
        proximo_nivel = None
        proximo_subnivel = None

        if proximo_umbral:
            e1rm_necesario = proximo_umbral.multiplicador_requerido * peso_corporal
            peso_faltante = e1rm_necesario - e1rm_actual
            proximo_nivel = proximo_umbral.nivel_nombre
            proximo_subnivel = proximo_umbral.subnivel

        auditoria = db.query(models.LogLigaAlumno).filter(
            models.LogLigaAlumno.id_alumno == id_alumno,
            models.LogLigaAlumno.ejercicio_nombre == pilar,
            models.LogLigaAlumno.estado_validacion == "pendiente_auditoria"
        ).first()

        result.append({
            "ejercicio_nombre": pilar,
            "e1rm_actual": e1rm_actual,
            "multiplicador_actual": multiplicador_actual,
            "nivel_actual": nivel_actual,
            "subnivel_actual": subnivel_actual,
            "peso_faltante_proximo_nivel": max(0.0, peso_faltante),
            "proximo_nivel": proximo_nivel,
            "proximo_subnivel": proximo_subnivel,
            "is_pending_audit": auditoria is not None
        })

    return result


@router.get("/students/{id_alumno}/history")
def get_student_history_for_coach(
    id_alumno: str,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    """Devuelve el historial de sesiones del alumno para el entrenador."""
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")

    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado o no autorizado")

    from sqlalchemy.orm import joinedload

    sesiones = db.query(models.EntrenamientoSesion).options(
        joinedload(models.EntrenamientoSesion.sets).joinedload(models.EntrenamientoSetReal.rutina_ejercicio).joinedload(models.RutinaEjercicio.ejercicio),
        joinedload(models.EntrenamientoSesion.sets).joinedload(models.EntrenamientoSetReal.rutina_ejercicio).joinedload(models.RutinaEjercicio.dia)
    ).filter(
        models.EntrenamientoSesion.id_alumno == id_alumno,
        models.EntrenamientoSesion.estado == "completado"
    ).order_by(models.EntrenamientoSesion.fecha_fin.desc()).all()

    for sesion in sesiones:
        if sesion.sets and sesion.sets[0].rutina_ejercicio and sesion.sets[0].rutina_ejercicio.dia:
            sesion.nombre_dia = sesion.sets[0].rutina_ejercicio.dia.nombre_dia

    return sesiones


# ==========================================
# ENDPOINTS DE FINANZAS Y SUSPENSIÃ“N
# ==========================================

@router.get("/payments", response_model=List[schemas.EstadoPagoAlumnoResponse])
def get_payments_status(
    anio_mes: str,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
        
    alumnos = db.query(models.Alumno).filter(models.Alumno.id_entrenador == current_user.id_usuario).all()
    
    pagos = db.query(models.PagoAlumno).filter(
        models.PagoAlumno.id_entrenador == current_user.id_usuario,
        models.PagoAlumno.anio_mes == anio_mes
    ).all()
    
    pagos_dict = {str(p.id_alumno): p for p in pagos}
    
    wa_logs = db.query(models.WhatsAppRecordatorioLog).filter(
        models.WhatsAppRecordatorioLog.id_entrenador == current_user.id_usuario,
        models.WhatsAppRecordatorioLog.anio_mes == anio_mes
    ).order_by(models.WhatsAppRecordatorioLog.fecha_envio.desc()).all()
    
    wa_latest_dict = {}
    wa_count_dict = {}
    for lg in wa_logs:
        aid = str(lg.id_alumno)
        wa_count_dict[aid] = wa_count_dict.get(aid, 0) + 1
        if aid not in wa_latest_dict:
            wa_latest_dict[aid] = {
                "id_log": str(lg.id_log),
                "tipo_regla": lg.tipo_regla,
                "origen": lg.origen,
                "estado": lg.estado,
                "error_detalle": lg.error_detalle,
                "fecha_envio": lg.fecha_envio.isoformat() if lg.fecha_envio else None,
            }
    
    ahora = datetime.utcnow()
    
    result = []
    for al in alumnos:
        usuario_al = db.query(models.Usuario).filter(models.Usuario.id_usuario == al.id_usuario).first()
        pago = pagos_dict.get(str(al.id_usuario))
        
        dias_para_vencer = None
        if al.fecha_vencimiento_pago:
            # calculo truncando las horas
            vencimiento_solo_dia = al.fecha_vencimiento_pago.replace(hour=0, minute=0, second=0, microsecond=0)
            hoy_solo_dia = ahora.replace(hour=0, minute=0, second=0, microsecond=0)
            dias_para_vencer = (vencimiento_solo_dia - hoy_solo_dia).days
        
        result.append({
            "id_alumno": al.id_usuario,
            "nombre_alumno": usuario_al.email.split("@")[0] if usuario_al else "Alumno",
            "email_alumno": usuario_al.email if usuario_al else "",
            "telefono_alumno": usuario_al.telefono if usuario_al else None,
            "estado_activo": al.estado_activo,
            "pagado": True if pago else False,
            "pago": pago,
            "fecha_vencimiento_pago": al.fecha_vencimiento_pago,
            "dias_para_vencer": dias_para_vencer,
            "bloqueado_por_pago": al.bloqueado_por_pago,
            "tipo_membresia": al.tipo_membresia,
            "clases_restantes": al.clases_restantes,
            "clases_compradas": al.clases_compradas,
            "gym_paquete_id": al.gym_paquete_id,
            "clases_usadas_total": al.clases_usadas_total,
            "ultimo_recordatorio_wa": wa_latest_dict.get(str(al.id_usuario)),
            "cantidad_recordatorios_wa": wa_count_dict.get(str(al.id_usuario), 0),
        })
        
    return result

@router.get("/finances/summary", response_model=schemas.CoachFinanceSummary)
def get_finances_summary(
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
        
    current_anio_mes = datetime.utcnow().strftime("%Y-%m")
    
    entrenador = db.query(models.Entrenador).filter(models.Entrenador.id_usuario == current_user.id_usuario).first()
    alumnos_activos = db.query(models.Alumno).filter(
        models.Alumno.id_entrenador == current_user.id_usuario, 
        models.Alumno.estado_activo == True
    ).all()
    
    cant_alumnos = len(alumnos_activos)
    
    pagos_mes = db.query(models.PagoAlumno).filter(
        models.PagoAlumno.id_entrenador == current_user.id_usuario,
        models.PagoAlumno.anio_mes == current_anio_mes
    ).all()
    
    alumnos_pagados_ids = {p.id_alumno for p in pagos_mes}
    alumnos_pagados = len(alumnos_pagados_ids)
    
    # Pendientes son los activos que NO pagaron
    alumnos_pendientes = 0
    for al in alumnos_activos:
        if al.id_usuario not in alumnos_pagados_ids:
            alumnos_pendientes += 1
            
    ingreso_real = sum([p.monto or 0 for p in pagos_mes])
    
    ingreso_esperado = None
    deuda_pendiente = None
    if entrenador.tipo_cobro_alumnos == "por_alumno" and entrenador.precio_cobro_alumnos is not None:
        ingreso_esperado = cant_alumnos * entrenador.precio_cobro_alumnos
        deuda_pendiente = ingreso_esperado - ingreso_real
        if deuda_pendiente < 0: deuda_pendiente = 0
    elif entrenador.tipo_cobro_alumnos == "fijo" and entrenador.precio_cobro_alumnos is not None:
        ingreso_esperado = entrenador.precio_cobro_alumnos
        deuda_pendiente = ingreso_esperado - ingreso_real
        if deuda_pendiente < 0: deuda_pendiente = 0

    # Historial últimos 12 meses
    historial = []
    from sqlalchemy import func
    meses_anteriores = db.query(
        models.PagoAlumno.anio_mes, 
        func.sum(models.PagoAlumno.monto).label('total')
    ).filter(models.PagoAlumno.id_entrenador == current_user.id_usuario)\
     .group_by(models.PagoAlumno.anio_mes)\
     .order_by(models.PagoAlumno.anio_mes.desc())\
     .limit(12).all()
     
    for anio_mes, total in reversed(meses_anteriores):
        historial.append({
            "mes": anio_mes,
            "ingresos": total or 0
        })
        
    return {
        "ingreso_real_mes": ingreso_real,
        "ingreso_esperado_mes": ingreso_esperado,
        "deuda_pendiente": deuda_pendiente,
        "alumnos_pagados": alumnos_pagados,
        "alumnos_pendientes": alumnos_pendientes,
        "cant_alumnos": cant_alumnos,
        "historial": historial
    }

@router.post("/payments", response_model=schemas.PagoAlumnoOut)
def register_payment(
    pago_data: schemas.PagoAlumnoCreate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
        
    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == pago_data.id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado")
        
    pago_existente = db.query(models.PagoAlumno).filter(
        models.PagoAlumno.id_alumno == pago_data.id_alumno,
        models.PagoAlumno.anio_mes == pago_data.anio_mes
    ).first()
    
    if pago_existente:
        pago_existente.monto = pago_data.monto
        pago_existente.metodo_pago = pago_data.metodo_pago
        pago_existente.notas = pago_data.notas
        pago_existente.fecha_pago = datetime.utcnow()
        db.refresh(pago_existente)
    else:
        nuevo_pago = models.PagoAlumno(
            id_alumno=pago_data.id_alumno,
            id_entrenador=current_user.id_usuario,
            anio_mes=pago_data.anio_mes,
            monto=pago_data.monto,
            metodo_pago=pago_data.metodo_pago,
            notas=pago_data.notas
        )
        db.add(nuevo_pago)
        
    # Obtener configuración del entrenador para saber cómo sumar el tiempo
    entrenador_config = db.query(models.Entrenador).filter(models.Entrenador.id_usuario == current_user.id_usuario).first()
    
    if not alumno.fecha_vencimiento_pago:
        alumno.fecha_vencimiento_pago = datetime.utcnow() + timedelta(days=30)
    else:
        if entrenador_config and entrenador_config.config_vencimiento_tipo == "fijo_por_alumno":
            # Para este modo, la fecha base siempre es la fecha de vencimiento anterior,
            # sin importar si pagó tarde, para mantener intacto su número de día.
            base_date = alumno.fecha_vencimiento_pago
            
            # Sumar exactamente 1 mes manteniendo el mismo día
            import calendar
            mes = base_date.month + 1
            anio = base_date.year
            if mes > 12:
                mes = 1
                anio += 1
            dia_original = alumno.fecha_vencimiento_pago.day
            _, ultimo_dia_mes = calendar.monthrange(anio, mes)
            nuevo_dia = min(dia_original, ultimo_dia_mes)
            alumno.fecha_vencimiento_pago = base_date.replace(year=anio, month=mes, day=nuevo_dia)
        else:
            # Lógica anterior de +30 días: si estaba vencido, cuenta desde hoy
            ahora = datetime.utcnow()
            base_date = alumno.fecha_vencimiento_pago if alumno.fecha_vencimiento_pago >= ahora else ahora
            alumno.fecha_vencimiento_pago = base_date + timedelta(days=30)
            
    alumno.bloqueado_por_pago = False
    alumno.recordatorio_enviado_2_dias = False
    alumno.recordatorio_enviado_hoy = False
    
    db.commit()
    
    if pago_existente:
        return pago_existente
    else:
        db.refresh(nuevo_pago)
        return nuevo_pago

@router.delete("/payments/{id_pago}")
def delete_payment(
    id_pago: str,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
        
    pago = db.query(models.PagoAlumno).filter(
        models.PagoAlumno.id_pago == id_pago,
        models.PagoAlumno.id_entrenador == current_user.id_usuario
    ).first()
    
    if not pago:
        raise HTTPException(status_code=404, detail="Pago no encontrado")
        
    db.delete(pago)
    db.commit()
    return {"status": "ok", "message": "Pago eliminado"}

@router.patch("/students/{id_alumno}/payment_date")
def update_payment_date(
    id_alumno: str,
    data: schemas.UpdatePaymentDate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
        
    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado")
        
    if data.fecha_vencimiento_pago:
        try:
            parsed = datetime.strptime(data.fecha_vencimiento_pago.strip()[:10], "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Formato de fecha inválido. Usá YYYY-MM-DD.")
        alumno.fecha_vencimiento_pago = parsed.replace(hour=0, minute=0, second=0, microsecond=0)
        db.commit()
        return {"status": "ok", "fecha_vencimiento_pago": alumno.fecha_vencimiento_pago}

    if data.dia_vencimiento_personalizado is None:
        raise HTTPException(status_code=400, detail="Debes enviar fecha_vencimiento_pago o dia_vencimiento_personalizado.")

    hoy = datetime.utcnow()
    dia = data.dia_vencimiento_personalizado
    if dia < 1 or dia > 31:
        raise HTTPException(status_code=400, detail="El día debe estar entre 1 y 31.")
    
    mes = hoy.month
    anio = hoy.year
    # Si el día ya pasó este mes, cuenta para el mes siguiente
    if hoy.day >= dia:
        mes += 1
        if mes > 12:
            mes = 1
            anio += 1
                
    # Asegurar que el día sea válido para el mes calculado (ej. febrero 28)
    import calendar
    _, ultimo_dia_mes = calendar.monthrange(anio, mes)
    if dia > ultimo_dia_mes:
        dia = ultimo_dia_mes
        
    alumno.fecha_vencimiento_pago = hoy.replace(year=anio, month=mes, day=dia, hour=0, minute=0, second=0, microsecond=0)
    db.commit()
    
    return {"status": "ok", "fecha_vencimiento_pago": alumno.fecha_vencimiento_pago}


@router.delete("/students/{id_alumno}/hard")
def hard_delete_student(
    id_alumno: str,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
        
    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado")
        
    db.delete(alumno)
    db.commit()
    return {"status": "ok", "message": "Alumno eliminado definitivamente"}

@router.patch("/students/{id_alumno}/suspend")
def suspend_student(
    id_alumno: str,
    data: schemas.SuspensionUpdate,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
        
    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado")
        
    alumno.estado_activo = data.estado_activo
    
    # Si se envía un día de vencimiento personalizado al reactivar
    if data.estado_activo and data.dia_vencimiento_personalizado is not None:
        hoy = datetime.utcnow()
        mes = hoy.month
        anio = hoy.year
        dia = data.dia_vencimiento_personalizado
        
        # Si el día ya pasó este mes, el vencimiento es el mes siguiente
        if hoy.day >= dia:
            mes += 1
            if mes > 12:
                mes = 1
                anio += 1
                
        # Asegurarnos de que el día sea válido para el mes calculado
        import calendar
        _, ultimo_dia_mes = calendar.monthrange(anio, mes)
        if dia > ultimo_dia_mes:
            dia = ultimo_dia_mes
            
        alumno.fecha_vencimiento_pago = hoy.replace(year=anio, month=mes, day=dia, hour=0, minute=0, second=0, microsecond=0)
        
    db.commit()
    return {"status": "ok", "estado_activo": alumno.estado_activo}


# ==========================================
# ENDPOINT DE IMPORTACIÓN DE RUTINAS (CLÁSICO + MODO PRO)
# ==========================================

import re
from pydantic import BaseModel
from app.routers.exercises import invalidate_exercise_cache

class ImportSetItem(BaseModel):
    peso_usado: float = 0.0
    reps_logradas: int = 0
    tipo_serie: Optional[str] = "efectiva"
    rir: Optional[float] = None
    rpe: Optional[float] = None

class ImportEjercicioItem(BaseModel):
    nombre_ejercicio: str
    series: int = 3
    reps_objetivo: str = "10"
    reps_esperadas: Optional[int] = None
    reps_min: Optional[int] = None
    reps_max: Optional[int] = None
    descanso_segundos: Optional[int] = 60
    nota_entrenador: Optional[str] = None
    series_aproximacion: Optional[int] = 0
    detalle_aproximacion: Optional[str] = None
    tipo_intensidad: Optional[str] = None
    valor_intensidad_objetivo: Optional[float] = None
    peso_sugerido: float = 0.0
    rir: Optional[float] = None
    rpe: Optional[float] = None
    historial: list[ImportSetItem] = []

class ImportDiaItem(BaseModel):
    nombre_dia: str
    ejercicios: list[ImportEjercicioItem] = []

class ImportRoutineRequest(BaseModel):
    id_alumno: Optional[str] = None
    nombre_rutina: str
    frecuencia_semanal: int = 3
    asignar_al_alumno: bool = True
    dias: list[ImportDiaItem] = []


def _normalize_imported_exercise(ex_item: ImportEjercicioItem) -> dict:
    """
    Normaliza todos los campos Clásicos y de Modo Pro (WorkoutBuilder) para un ejercicio importado.
    """
    reps_min_val = int(ex_item.reps_min) if ex_item.reps_min and int(ex_item.reps_min) > 0 else None
    reps_max_val = int(ex_item.reps_max) if ex_item.reps_max and int(ex_item.reps_max) > 0 else None

    reps_num = int(ex_item.reps_esperadas) if ex_item.reps_esperadas and int(ex_item.reps_esperadas) > 0 else None
    raw_reps_str = str(ex_item.reps_objetivo or "").strip()

    if raw_reps_str:
        range_match = re.search(r"(\d+)\s*(?:[-–—/]|a|al|to)\s*(\d+)", raw_reps_str, flags=re.IGNORECASE)
        if range_match:
            r_a = int(range_match.group(1))
            r_b = int(range_match.group(2))
            if r_a > 0 and r_b > 0:
                if r_a > r_b:
                    r_a, r_b = r_b, r_a
                if reps_min_val is None and reps_max_val is None and r_a != r_b:
                    reps_min_val = r_a
                    reps_max_val = r_b
                if reps_num is None:
                    reps_num = r_a
        elif reps_num is None:
            single_match = re.search(r"(\d+)", raw_reps_str)
            if single_match:
                reps_num = int(single_match.group(1))

    if reps_min_val and reps_max_val and reps_min_val > reps_max_val:
        reps_min_val, reps_max_val = reps_max_val, reps_min_val

    if reps_num is None:
        reps_num = reps_min_val or reps_max_val or 10

    descanso_val = (
        max(0, int(ex_item.descanso_segundos))
        if ex_item.descanso_segundos is not None
        else 60
    )
    nota_clean = (ex_item.nota_entrenador or "").strip() or None

    detalle_aprox_clean = (ex_item.detalle_aproximacion or "").strip() or None
    series_aprox_val = max(0, int(ex_item.series_aproximacion or 0))
    if series_aprox_val == 0 and detalle_aprox_clean:
        parts = [p.strip() for p in re.split(r"[,;/+]+", detalle_aprox_clean) if p.strip()]
        series_aprox_val = max(1, len(parts))

    raw_tipo = (ex_item.tipo_intensidad or "").strip().lower()
    tipo_int = None
    val_int = None

    if raw_tipo in ("rir", "rpe"):
        tipo_int = raw_tipo
        if ex_item.valor_intensidad_objetivo is not None:
            val_int = float(ex_item.valor_intensidad_objetivo)
        elif tipo_int == "rir" and ex_item.rir is not None:
            val_int = float(ex_item.rir)
        elif tipo_int == "rpe" and ex_item.rpe is not None:
            val_int = float(ex_item.rpe)
    elif ex_item.rir is not None:
        tipo_int = "rir"
        val_int = float(ex_item.rir)
    elif ex_item.rpe is not None:
        tipo_int = "rpe"
        val_int = float(ex_item.rpe)

    es_modo_pro = bool(
        series_aprox_val > 0
        or detalle_aprox_clean
        or tipo_int
        or reps_min_val is not None
        or reps_max_val is not None
    )

    return {
        "series_esperadas": max(1, int(ex_item.series or 1)),
        "reps_esperadas": max(1, int(reps_num)),
        "reps_min": reps_min_val,
        "reps_max": reps_max_val,
        "descanso_segundos": descanso_val,
        "nota_entrenador": nota_clean,
        "series_aproximacion": series_aprox_val,
        "detalle_aproximacion": detalle_aprox_clean,
        "tipo_intensidad": tipo_int,
        "valor_intensidad_objetivo": val_int,
        "es_modo_pro": es_modo_pro,
    }


@router.post("/import_routine")
def import_routine(
    data: ImportRoutineRequest,
    db: Session = Depends(get_db),
    current_user: Usuario = Depends(get_current_user)
):
    """
    Importa una rutina completa (Modo Clásico o Modo Pro) con historial opcional desde el frontend.
    Crea ejercicios si no existen, construye la rutina con todos los campos de WorkoutBuilder y registra el historial.
    """
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Solo entrenadores pueden importar rutinas")

    # 1. Verificar que el alumno pertenece a este entrenador (si se especificó alumno)
    alumno = None
    id_alumno_clean = (data.id_alumno or "").strip()
    if id_alumno_clean:
        try:
            alumno_uuid = uuid.UUID(id_alumno_clean)
        except ValueError:
            raise HTTPException(status_code=400, detail="ID de alumno inválido")
        alumno = db.query(models.Alumno).filter(
            models.Alumno.id_usuario == alumno_uuid,
            models.Alumno.id_entrenador == current_user.id_usuario
        ).first()
        if not alumno:
            raise HTTPException(status_code=404, detail="Alumno no encontrado o no autorizado")

    created_exercises = []
    reused_exercises = []
    exercise_id_map = {}  # nombre_lower -> id_ejercicio

    # 2. Resolver/crear ejercicios
    for dia in data.dias:
        for ex_item in dia.ejercicios:
            nombre_clean = ex_item.nombre_ejercicio.strip()
            if not nombre_clean:
                continue
            nombre_lower = nombre_clean.lower()
            if nombre_lower in exercise_id_map:
                continue

            # Buscar ejercicio global (id_entrenador = null)
            ejercicio_global = db.query(models.Ejercicio).filter(
                models.Ejercicio.id_entrenador == None,
                models.Ejercicio.nombre.ilike(nombre_clean)
            ).first()

            if ejercicio_global:
                exercise_id_map[nombre_lower] = ejercicio_global.id_ejercicio
                reused_exercises.append(ejercicio_global.nombre)
                continue

            # Buscar ejercicio propio del entrenador
            ejercicio_propio = db.query(models.Ejercicio).filter(
                models.Ejercicio.id_entrenador == current_user.id_usuario,
                models.Ejercicio.nombre.ilike(nombre_clean)
            ).first()

            if ejercicio_propio:
                exercise_id_map[nombre_lower] = ejercicio_propio.id_ejercicio
                reused_exercises.append(ejercicio_propio.nombre)
                continue

            # Crear ejercicio nuevo del entrenador
            nuevo = models.Ejercicio(
                id_ejercicio=uuid.uuid4(),
                nombre=nombre_clean,
                descripcion="Importado desde archivo",
                categoria="General",
                id_entrenador=current_user.id_usuario
            )
            db.add(nuevo)
            db.flush()  # Para obtener el id sin commit
            exercise_id_map[nombre_lower] = nuevo.id_ejercicio
            created_exercises.append(nuevo.nombre)

    # 3. Crear la rutina
    frecuencia_clean = min(7, max(1, int(data.frecuencia_semanal or 3)))
    rutina = models.Rutina(
        id_rutina=uuid.uuid4(),
        id_entrenador=current_user.id_usuario,
        nombre_rutina=data.nombre_rutina.strip() or "Rutina Importada",
        frecuencia_semanal=frecuencia_clean,
        version_id=1,
        is_active=True
    )
    db.add(rutina)
    db.flush()

    # 4. Crear los días y ejercicios de la rutina (incluyendo todos los campos Modo Pro)
    rutina_ejercicio_map = {}  # (dia_idx, nombre_lower) -> id_rutina_ejercicio
    ejercicios_modo_pro = 0

    for dia_idx, dia in enumerate(data.dias):
        nombre_dia = dia.nombre_dia.strip() if dia.nombre_dia.strip() else f"Día {dia_idx + 1}"
        rutina_dia = models.RutinaDia(
            id_dia=uuid.uuid4(),
            id_rutina=rutina.id_rutina,
            nombre_dia=nombre_dia,
            orden=dia_idx + 1
        )
        db.add(rutina_dia)
        db.flush()

        for ex_idx, ex_item in enumerate(dia.ejercicios):
            nombre_lower = ex_item.nombre_ejercicio.strip().lower()
            id_ejercicio = exercise_id_map.get(nombre_lower)
            if not id_ejercicio:
                continue

            norm_ex = _normalize_imported_exercise(ex_item)
            if norm_ex["es_modo_pro"]:
                ejercicios_modo_pro += 1

            rutina_ejercicio = models.RutinaEjercicio(
                id_rutina_ejercicio=uuid.uuid4(),
                id_dia=rutina_dia.id_dia,
                id_ejercicio=id_ejercicio,
                series_esperadas=norm_ex["series_esperadas"],
                reps_esperadas=norm_ex["reps_esperadas"],
                descanso_segundos=norm_ex["descanso_segundos"],
                orden=ex_idx + 1,
                nota_entrenador=norm_ex["nota_entrenador"],
                series_aproximacion=norm_ex["series_aproximacion"],
                detalle_aproximacion=norm_ex["detalle_aproximacion"],
                reps_min=norm_ex["reps_min"],
                reps_max=norm_ex["reps_max"],
                tipo_intensidad=norm_ex["tipo_intensidad"],
                valor_intensidad_objetivo=norm_ex["valor_intensidad_objetivo"],
            )
            db.add(rutina_ejercicio)
            db.flush()
            rutina_ejercicio_map[(dia_idx, nombre_lower)] = rutina_ejercicio.id_rutina_ejercicio

    # 5. Crear historial si hay sets con datos y alumno vinculado
    sesiones_creadas = 0
    max_e1rm_by_ejercicio = {}

    if alumno is not None:
        for dia_idx, dia in enumerate(data.dias):
            dia_valid_sets = []
            for ex_item in dia.ejercicios:
                nombre_lower = ex_item.nombre_ejercicio.strip().lower()
                id_re = rutina_ejercicio_map.get((dia_idx, nombre_lower))
                id_ej = exercise_id_map.get(nombre_lower)
                if not id_re or not ex_item.historial:
                    continue

                sets_validos = [s for s in ex_item.historial if s.reps_logradas > 0]
                for orden_idx, s in enumerate(sets_validos, start=1):
                    tipo_serie = "aproximacion" if (s.tipo_serie or "").lower() == "aproximacion" else "efectiva"
                    dia_valid_sets.append((id_re, id_ej, s, tipo_serie, orden_idx))
                    # Solo series efectivas alimentan e1RM / récords
                    if tipo_serie == "efectiva":
                        peso = max(0.0, float(s.peso_usado))
                        reps = max(1, int(s.reps_logradas))
                        e1rm = peso * (1.0 + 0.0333 * reps)
                        if id_ej and peso > 0:
                            if id_ej not in max_e1rm_by_ejercicio or e1rm > max_e1rm_by_ejercicio[id_ej]:
                                max_e1rm_by_ejercicio[id_ej] = e1rm

            if dia_valid_sets:
                sesion = models.EntrenamientoSesion(
                    id_sesion=uuid.uuid4(),
                    id_alumno=alumno.id_usuario,
                    id_rutina=rutina.id_rutina,
                    fecha_inicio=datetime.utcnow(),
                    fecha_fin=datetime.utcnow(),
                    estado="completado"
                )
                db.add(sesion)
                db.flush()
                sesiones_creadas += 1

                for id_re, _, set_item, tipo_serie, orden_idx in dia_valid_sets:
                    set_real = models.EntrenamientoSetReal(
                        id_set=uuid.uuid4(),
                        id_sesion=sesion.id_sesion,
                        id_rutina_ejercicio=id_re,
                        peso_usado=max(0.0, float(set_item.peso_usado)),
                        reps_logradas=max(0, int(set_item.reps_logradas)),
                        tipo_serie=tipo_serie,
                        orden_serie=orden_idx,
                        rir=float(set_item.rir) if set_item.rir is not None else None,
                        rpe=float(set_item.rpe) if set_item.rpe is not None else None,
                    )
                    db.add(set_real)

        # Actualizar o insertar HistorialEjercicioAlumno para que alimente Ligas y Records
        for id_ej, e1rm_val in max_e1rm_by_ejercicio.items():
            hist = db.query(models.HistorialEjercicioAlumno).filter(
                models.HistorialEjercicioAlumno.id_alumno == alumno.id_usuario,
                models.HistorialEjercicioAlumno.id_ejercicio == id_ej
            ).first()
            if not hist:
                hist = models.HistorialEjercicioAlumno(
                    id_alumno=alumno.id_usuario,
                    id_ejercicio=id_ej,
                    last_e1rm=e1rm_val
                )
                db.add(hist)
            elif e1rm_val > (hist.last_e1rm or 0.0):
                hist.last_e1rm = e1rm_val

    # 6. Asignar rutina al alumno si se indicó
    asignada = False
    if data.asignar_al_alumno and alumno is not None:
        alumno.id_rutina_activa = rutina.id_rutina
        asignada = True

    # Capturar campos escalares antes del commit para evitar lazy-load sobre sesión expirada
    id_rutina_str = str(rutina.id_rutina)
    nombre_rutina_str = rutina.nombre_rutina

    db.commit()

    if created_exercises:
        invalidate_exercise_cache(current_user.id_usuario)

    # Refrescar vistas materializadas de forma independiente con rollback seguro si alguna falla
    for mv_name in ("mv_rep_maxes", "mv_student_progress_chart"):
        try:
            db.execute(text(f"REFRESH MATERIALIZED VIEW {mv_name}"))
            db.commit()
        except Exception as mv_err:
            db.rollback()
            print(f"Aviso: no se pudo refrescar la vista materializada {mv_name} tras importar rutina:", mv_err)

    return {
        "success": True,
        "id_rutina": id_rutina_str,
        "nombre_rutina": nombre_rutina_str,
        "ejercicios_creados": created_exercises,
        "ejercicios_reutilizados": reused_exercises,
        "dias_creados": len(data.dias),
        "sesiones_historial_creadas": sesiones_creadas,
        "asignada_al_alumno": asignada,
        "modo_pro_detectado": ejercicios_modo_pro > 0,
        "ejercicios_modo_pro": ejercicios_modo_pro,
    }


from pydantic import BaseModel

class AdjustClassesReq(BaseModel):
    clases_restantes: int

class ReloadClassesReq(BaseModel):
    clases: int
    gym_paquete_id: str = None

@router.patch("/students/{student_id}/adjust_classes")
def adjust_classes(
    student_id: uuid.UUID,
    req: AdjustClassesReq,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user)
):
    """
    Establece las clases restantes de un alumno sin modificar el paquete
    asignado ni las clases compradas.
    """
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")

    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == student_id,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()

    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado")

    if alumno.tipo_membresia != "por_clases":
        raise HTTPException(
            status_code=400,
            detail="Este alumno no tiene membresía por clases"
        )

    if req.clases_restantes < 0:
        raise HTTPException(
            status_code=400,
            detail="Las clases restantes no pueden ser negativas"
        )

    alumno.clases_restantes = req.clases_restantes

    coach = db.query(models.Entrenador).filter(
        models.Entrenador.id_usuario == current_user.id_usuario
    ).first()

    if alumno.fecha_inicio_paquete and coach and coach.gym_frecuencia_valor:
        freq_tipo = coach.gym_frecuencia_tipo or "por_semana"
        freq_val = coach.gym_frecuencia_valor or 3
        clases = alumno.clases_restantes or 0
        if freq_tipo == "por_semana":
            semanas = math.ceil(clases / freq_val) if freq_val else 1
            alumno.vencimiento_estimado_clases = date.today() + timedelta(weeks=semanas)
        else:
            dias_por_clase = 30 / freq_val if freq_val else 30
            alumno.vencimiento_estimado_clases = date.today() + timedelta(days=math.ceil(clases * dias_por_clase))

    db.commit()
    db.refresh(alumno)
    return {
        "ok": True,
        "clases_restantes": alumno.clases_restantes,
        "gym_paquete_id": alumno.gym_paquete_id,
        "vencimiento_estimado": (
            str(alumno.vencimiento_estimado_clases)
            if alumno.vencimiento_estimado_clases else None
        ),
    }

@router.post("/students/{student_id}/reload_classes")
def reload_classes(
    student_id: uuid.UUID,
    req: ReloadClassesReq,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
        
    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == student_id,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado")
        
    if alumno.clases_restantes is None:
        alumno.clases_restantes = req.clases
    else:
        alumno.clases_restantes += req.clases
        
    if alumno.clases_compradas is None:
        alumno.clases_compradas = req.clases
    if hasattr(req, 'gym_paquete_id') and req.gym_paquete_id:
        alumno.gym_paquete_id = req.gym_paquete_id
    else:
        alumno.clases_compradas += req.clases
        
    db.commit()
    return {"message": "Clases recargadas exitosamente", "clases_restantes": alumno.clases_restantes}


@router.post("/subscription/cancel")
def cancel_coach_subscription(
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Cancela la suscripción del entrenador autenticado.
    Bloquea de inmediato las funcionalidades del entrenador y las de sus alumnos.
    """
    if current_user.rol != "entrenador":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso exclusivo para entrenadores."
        )

    entrenador = db.query(Entrenador).filter(Entrenador.id_usuario == current_user.id_usuario).first()
    if not entrenador:
        raise HTTPException(status_code=404, detail="Entrenador no encontrado")

    entrenador.suscripcion_cancelada = True
    entrenador.fecha_cancelacion = datetime.utcnow()
    entrenador.fecha_fin_prorroga = None
    entrenador.prorroga_dias = 0

    db.commit()
    db.refresh(entrenador)

    return {
        "message": "Suscripción cancelada con éxito. Tu cuenta y la de tus alumnos han quedado en pausa.",
        "suscripcion_cancelada": True,
        "fecha_cancelacion": entrenador.fecha_cancelacion
    }


@router.post("/subscription/reactivate")
def reactivate_coach_subscription(
    current_user: Usuario = Depends(get_current_coach_allow_cancelled),
    db: Session = Depends(get_db)
):
    """
    Reactiva la suscripción del entrenador, desbloqueando su cuenta y la de todos sus alumnos.
    Accesible para el entrenador incluso si su suscripción figura cancelada.
    """
    entrenador = db.query(Entrenador).filter(Entrenador.id_usuario == current_user.id_usuario).first()
    if not entrenador:
        raise HTTPException(status_code=404, detail="Entrenador no encontrado")

    entrenador.suscripcion_cancelada = False
    entrenador.fecha_cancelacion = None
    entrenador.fecha_fin_prorroga = None
    entrenador.prorroga_dias = 0

    db.commit()
    db.refresh(entrenador)

    return {
        "message": "¡Tu cuenta ha sido reactivada con éxito! Ya puedes utilizar todas las funcionalidades y tus alumnos vuelven a tener acceso.",
        "suscripcion_cancelada": False
    }


@router.get("/training-config")
def get_training_config(
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Obtiene la configuración de entrenamiento (Aproximaciones, RIR/RPE) y visibilidad del entrenador."""
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
    entrenador = db.query(Entrenador).filter(Entrenador.id_usuario == current_user.id_usuario).first()
    if not entrenador:
        raise HTTPException(status_code=404, detail="Entrenador no encontrado")

    default_training = {
        "usar_aproximaciones": False,
        "escala_intensidad_default": "ninguna",
        "mostrar_notas_ejercicio": True,
    }
    default_vis = {
        "mapa_volumen": False,
        "readiness_vs_carga": False,
        "detalle_rir_rpe": False,
        "graficos_evaluaciones": True,
    }
    return {
        "config_entrenamiento": {**default_training, **(entrenador.config_entrenamiento or {})},
        "config_visibilidad_alumno": {**default_vis, **(entrenador.config_visibilidad_alumno or {})},
    }


@router.put("/training-config")
def update_training_config(
    payload: dict,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Actualiza preferencias de entrenamiento del coach."""
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
    entrenador = db.query(Entrenador).filter(Entrenador.id_usuario == current_user.id_usuario).first()
    if not entrenador:
        raise HTTPException(status_code=404, detail="Entrenador no encontrado")

    if "config_entrenamiento" in payload and isinstance(payload["config_entrenamiento"], dict):
        current = dict(entrenador.config_entrenamiento or {})
        current.update(payload["config_entrenamiento"])
        entrenador.config_entrenamiento = current

    if "config_visibilidad_alumno" in payload and isinstance(payload["config_visibilidad_alumno"], dict):
        current_vis = dict(entrenador.config_visibilidad_alumno or {})
        current_vis.update(payload["config_visibilidad_alumno"])
        entrenador.config_visibilidad_alumno = current_vis

    db.commit()
    db.refresh(entrenador)
    return {
        "config_entrenamiento": entrenador.config_entrenamiento or {},
        "config_visibilidad_alumno": entrenador.config_visibilidad_alumno or {},
    }


@router.get("/discomfort-alerts")
def get_discomfort_alerts(
    id_alumno: Optional[str] = None,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Lista alertas de molestias reportadas por alumnos del entrenador pendientes de atención."""
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")

    query = (
        db.query(models.EntrenamientoSesion, models.Alumno, models.Usuario)
        .join(models.Alumno, models.Alumno.id_usuario == models.EntrenamientoSesion.id_alumno)
        .join(models.Usuario, models.Usuario.id_usuario == models.Alumno.id_usuario)
        .filter(
            models.Alumno.id_entrenador == current_user.id_usuario,
            models.EntrenamientoSesion.estado == "completado",
            models.EntrenamientoSesion.reporto_molestia == True,
            models.EntrenamientoSesion.alerta_molestia_resuelta == False,
        )
    )
    if id_alumno:
        query = query.filter(models.Alumno.id_usuario == id_alumno)

    rows = query.order_by(models.EntrenamientoSesion.fecha_fin.desc()).limit(25).all()

    alerts = []
    for sesion, alumno, usuario in rows:
        alerts.append({
            "id_sesion": str(sesion.id_sesion),
            "id_alumno": str(alumno.id_usuario),
            "alumno_email": usuario.email,
            "alumno_nombre": usuario.email.split("@")[0],
            "id_rutina_activa": str(alumno.id_rutina_activa) if alumno.id_rutina_activa else None,
            "fecha": (sesion.fecha_fin or sesion.fecha_inicio).isoformat(),
            "srpe": sesion.srpe,
            "comentario_alumno": sesion.comentario_alumno,
            "detalle_molestia": sesion.detalle_molestia or {},
        })
    return alerts


@router.put("/sessions/{id_sesion}/resolve-discomfort")
def resolve_discomfort_alert(
    id_sesion: str,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Marca una alerta de molestia como atendida por el entrenador."""
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")

    sesion = (
        db.query(models.EntrenamientoSesion)
        .join(models.Alumno, models.Alumno.id_usuario == models.EntrenamientoSesion.id_alumno)
        .filter(
            models.EntrenamientoSesion.id_sesion == id_sesion,
            models.Alumno.id_entrenador == current_user.id_usuario,
        )
        .first()
    )
    if not sesion:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")

    sesion.alerta_molestia_resuelta = True
    db.commit()
    return {"message": "Alerta marcada como atendida", "id_sesion": id_sesion}

