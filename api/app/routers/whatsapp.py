import asyncio
from datetime import datetime
from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.services.whatsapp_service import (
    AR_TZ,
    connect_session_sync,
    disconnect_session_sync,
    get_session_status_sync,
    merge_whatsapp_config,
    send_whatsapp_message_sync,
    _build_message_context,
    render_template,
)
from app.utils.auth import get_current_user

router = APIRouter(prefix="/api/v1/coaches/whatsapp", tags=["whatsapp"])


def _require_coach(current_user: models.Usuario, db: Session) -> models.Entrenador:
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Solo entrenadores pueden gestionar WhatsApp.")
    coach = db.query(models.Entrenador).filter(models.Entrenador.id_usuario == current_user.id_usuario).first()
    if not coach:
        raise HTTPException(status_code=404, detail="Entrenador no encontrado.")
    return coach


@router.get("/status")
async def get_whatsapp_status(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    coach = _require_coach(current_user, db)
    status_info = await asyncio.to_thread(get_session_status_sync, str(coach.id_usuario))
    return status_info


@router.post("/connect")
async def connect_whatsapp(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    coach = _require_coach(current_user, db)
    try:
        return await asyncio.to_thread(connect_session_sync, str(coach.id_usuario))
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"No se pudo conectar con el servicio de WhatsApp: {exc}")


@router.post("/disconnect")
async def disconnect_whatsapp(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    coach = _require_coach(current_user, db)
    try:
        return await asyncio.to_thread(disconnect_session_sync, str(coach.id_usuario))
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"No se pudo desconectar de WhatsApp: {exc}")


@router.get("/config")
def get_whatsapp_config(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    coach = _require_coach(current_user, db)
    cfg = merge_whatsapp_config(coach.config_whatsapp)
    return {
        **cfg,
        "tipo_cuenta": coach.tipo_cuenta,
        "gym_tipo_cobro": coach.gym_tipo_cobro,
    }


@router.patch("/config")
def update_whatsapp_config(
    payload: schemas.WhatsAppConfigUpdate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    coach = _require_coach(current_user, db)
    merged = merge_whatsapp_config({
        "activo": payload.activo,
        "hora_envio": payload.hora_envio,
        "reglas": payload.reglas or (coach.config_whatsapp or {}).get("reglas", {}),
    })
    coach.config_whatsapp = merged
    db.commit()
    db.refresh(coach)
    return {
        **merged,
        "tipo_cuenta": coach.tipo_cuenta,
        "gym_tipo_cobro": coach.gym_tipo_cobro,
    }


@router.post("/test")
async def send_test_whatsapp(
    payload: schemas.WhatsAppTestMessageRequest,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    coach = _require_coach(current_user, db)
    phone = (payload.telefono or current_user.telefono or "").strip()
    if not phone:
        status_info = await asyncio.to_thread(get_session_status_sync, str(coach.id_usuario))
        phone = (status_info.get("phone_number") or "").strip()
    if not phone:
        raise HTTPException(status_code=400, detail="Ingresá un número de teléfono o configuralo en tu perfil.")

    message = payload.mensaje or (
        f"Mensaje de prueba de Syncro ✅. Tu cuenta de WhatsApp está correctamente vinculada para "
        f"{coach.nombre or 'tu perfil'}."
    )
    ok, err_code, err_msg = await asyncio.to_thread(
        send_whatsapp_message_sync, str(coach.id_usuario), phone, message
    )
    if not ok:
        raise HTTPException(status_code=400, detail=err_msg or err_code or "Error enviando mensaje de prueba.")
    return {"ok": True, "message": "Mensaje de prueba enviado correctamente."}


@router.post("/send-manual", response_model=schemas.WhatsAppLogOut)
async def send_manual_reminder(
    payload: schemas.WhatsAppSendManualRequest,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    coach = _require_coach(current_user, db)
    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == payload.id_alumno,
        models.Alumno.id_entrenador == coach.id_usuario,
    ).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado.")

    user_alumno = db.query(models.Usuario).filter(models.Usuario.id_usuario == alumno.id_usuario).first()
    telefono = (user_alumno.telefono or "").strip() if user_alumno and user_alumno.telefono else None
    now_local = datetime.now(AR_TZ)
    anio_mes = payload.anio_mes or now_local.strftime("%Y-%m")

    if payload.mensaje and payload.mensaje.strip():
        mensaje = payload.mensaje.strip()
    else:
        cfg = merge_whatsapp_config(coach.config_whatsapp)
        ctx = _build_message_context(coach, alumno, user_alumno, now_local)
        plantilla = cfg["reglas"]["antes_vencimiento"]["plantilla"]
        mensaje = render_template(plantilla, ctx)

    if payload.via_wa_me:
        log = models.WhatsAppRecordatorioLog(
            id_entrenador=coach.id_usuario,
            id_alumno=alumno.id_usuario,
            tipo_regla="manual",
            origen="manual",
            ciclo_referencia=f"manual_{now_local.strftime('%Y-%m-%d')}",
            anio_mes=anio_mes,
            telefono=telefono,
            mensaje_enviado=mensaje,
            estado="enviado" if telefono else "sin_telefono",
            error_detalle=None if telefono else "El alumno no tiene teléfono registrado.",
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        return log

    if not telefono:
        log = models.WhatsAppRecordatorioLog(
            id_entrenador=coach.id_usuario,
            id_alumno=alumno.id_usuario,
            tipo_regla="manual",
            origen="manual",
            ciclo_referencia=f"manual_{now_local.strftime('%Y-%m-%d')}",
            anio_mes=anio_mes,
            telefono=None,
            mensaje_enviado=mensaje,
            estado="sin_telefono",
            error_detalle="El alumno no tiene un número de WhatsApp registrado.",
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        raise HTTPException(status_code=400, detail="El alumno no tiene un número de WhatsApp registrado.")

    ok, err_code, err_msg = await asyncio.to_thread(
        send_whatsapp_message_sync, str(coach.id_usuario), telefono, mensaje
    )
    estado = "enviado" if ok else ("sesion_desconectada" if err_code == "SESSION_DISCONNECTED" else "fallido")

    log = models.WhatsAppRecordatorioLog(
        id_entrenador=coach.id_usuario,
        id_alumno=alumno.id_usuario,
        tipo_regla="manual",
        origen="manual",
        ciclo_referencia=f"manual_{now_local.strftime('%Y-%m-%d')}",
        anio_mes=anio_mes,
        telefono=telefono,
        mensaje_enviado=mensaje,
        estado=estado,
        error_detalle=None if ok else (err_msg or err_code),
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    if not ok:
        raise HTTPException(status_code=400, detail=err_msg or err_code or "Error enviando WhatsApp.")
    return log


@router.get("/logs/{student_id}", response_model=List[schemas.WhatsAppLogOut])
def get_student_whatsapp_logs(
    student_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    coach = _require_coach(current_user, db)
    logs = (
        db.query(models.WhatsAppRecordatorioLog)
        .filter(
            models.WhatsAppRecordatorioLog.id_entrenador == coach.id_usuario,
            models.WhatsAppRecordatorioLog.id_alumno == student_id,
        )
        .order_by(models.WhatsAppRecordatorioLog.fecha_envio.desc())
        .limit(50)
        .all()
    )
    return logs


@router.post("/logs/{log_id}/retry", response_model=schemas.WhatsAppLogOut)
async def retry_whatsapp_log(
    log_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    coach = _require_coach(current_user, db)
    log = db.query(models.WhatsAppRecordatorioLog).filter(
        models.WhatsAppRecordatorioLog.id_log == log_id,
        models.WhatsAppRecordatorioLog.id_entrenador == coach.id_usuario,
    ).first()
    if not log:
        raise HTTPException(status_code=404, detail="Registro no encontrado.")

    user_alumno = db.query(models.Usuario).filter(models.Usuario.id_usuario == log.id_alumno).first()
    telefono = (user_alumno.telefono or log.telefono or "").strip() if user_alumno else (log.telefono or "").strip()
    if not telefono:
        raise HTTPException(status_code=400, detail="El alumno no tiene un número de WhatsApp registrado.")

    ok, err_code, err_msg = await asyncio.to_thread(
        send_whatsapp_message_sync, str(coach.id_usuario), telefono, log.mensaje_enviado
    )

    new_log = models.WhatsAppRecordatorioLog(
        id_entrenador=coach.id_usuario,
        id_alumno=log.id_alumno,
        tipo_regla=log.tipo_regla,
        origen="manual",
        ciclo_referencia=log.ciclo_referencia,
        anio_mes=log.anio_mes,
        telefono=telefono,
        mensaje_enviado=log.mensaje_enviado,
        estado="enviado" if ok else ("sesion_desconectada" if err_code == "SESSION_DISCONNECTED" else "fallido"),
        error_detalle=None if ok else (err_msg or err_code),
    )
    db.add(new_log)
    db.commit()
    db.refresh(new_log)

    if not ok:
        raise HTTPException(status_code=400, detail=err_msg or err_code or "Error reintentando envío.")
    return new_log
