from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from uuid import uuid4
from datetime import datetime

from app import models, schemas
from app.database import get_db
from app.utils.auth import get_current_user

router = APIRouter(
    prefix="/api/v1",
    tags=["Assessments"]
)

DEFAULT_ANAMNESIS_CONFIG = {
    "activo": True,
    "obligatorio": False,
    "campos_base": {
        "objetivo_principal": {"activo": True, "label": "¿Cuál es tu objetivo principal?"},
        "experiencia_previa": {"activo": True, "label": "¿Cuál es tu experiencia entrenando?"},
        "dias_disponibles": {"activo": True, "label": "¿Cuántos días por semana podés entrenar?"},
        "lesiones_o_molestias": {"activo": True, "label": "¿Tenés lesiones, dolores o cirugías previas?"},
        "habitos_sueno_estres": {"activo": True, "label": "¿Cómo dormís y qué nivel de estrés manejás?"},
        "comentario_libre": {"activo": True, "label": "Espacio libre para contarle a tu entrenador"}
    },
    "preguntas_extra": []
}

DEFAULT_CHECKIN_PRE_CONFIG = {
    "activo": True,
    "obligatorio": False,
    "metricas_estandar": ["energia", "sueno", "estres", "dolor_muscular"],
    "permitir_molestia": True,
    "permitir_texto_libre": True,
    "preguntas_extra": []
}


def _merge_anamnesis_cfg(raw: Optional[dict]) -> dict:
    raw = raw or {}
    merged_base = {}
    raw_base = raw.get("campos_base") or {}
    for key, default_item in DEFAULT_ANAMNESIS_CONFIG["campos_base"].items():
        merged_base[key] = {**default_item, **(raw_base.get(key) or {})}
    return {
        "activo": raw.get("activo", DEFAULT_ANAMNESIS_CONFIG["activo"]),
        "obligatorio": raw.get("obligatorio", DEFAULT_ANAMNESIS_CONFIG["obligatorio"]),
        "campos_base": merged_base,
        "preguntas_extra": raw.get("preguntas_extra", []),
    }


def _merge_checkin_cfg(raw: Optional[dict]) -> dict:
    raw = raw or {}
    return {
        "activo": raw.get("activo", DEFAULT_CHECKIN_PRE_CONFIG["activo"]),
        "obligatorio": raw.get("obligatorio", DEFAULT_CHECKIN_PRE_CONFIG["obligatorio"]),
        "metricas_estandar": raw.get("metricas_estandar", DEFAULT_CHECKIN_PRE_CONFIG["metricas_estandar"]),
        "permitir_molestia": raw.get("permitir_molestia", True),
        "permitir_texto_libre": raw.get("permitir_texto_libre", True),
        "preguntas_extra": raw.get("preguntas_extra", []),
    }


def _calculate_readiness(data: schemas.CheckinPreEntrenoCreate) -> Optional[float]:
    scores = []
    if data.energia is not None:
        scores.append(float(data.energia))
    if data.sueno is not None:
        scores.append(float(data.sueno))
    if data.estres is not None:
        scores.append(float(6 - data.estres))
    if data.dolor_muscular is not None:
        scores.append(float(6 - data.dolor_muscular))
    if not scores:
        return None
    avg = sum(scores) / len(scores)
    return round(((avg - 1.0) / 4.0) * 100.0, 1)


# ==========================================
# CONFIGURACIÓN DEL ENTRENADOR
# ==========================================

@router.get("/coaches/assessment-config")
def get_coach_assessment_config(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
    entrenador = db.query(models.Entrenador).filter(models.Entrenador.id_usuario == current_user.id_usuario).first()
    if not entrenador:
        raise HTTPException(status_code=404, detail="Entrenador no encontrado")
    return {
        "config_anamnesis": _merge_anamnesis_cfg(entrenador.config_anamnesis),
        "config_checkin_pre": _merge_checkin_cfg(entrenador.config_checkin_pre),
    }


@router.put("/coaches/assessment-config")
def update_coach_assessment_config(
    payload: dict,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
    entrenador = db.query(models.Entrenador).filter(models.Entrenador.id_usuario == current_user.id_usuario).first()
    if not entrenador:
        raise HTTPException(status_code=404, detail="Entrenador no encontrado")

    if "config_anamnesis" in payload and isinstance(payload["config_anamnesis"], dict):
        entrenador.config_anamnesis = _merge_anamnesis_cfg(payload["config_anamnesis"])
    if "config_checkin_pre" in payload and isinstance(payload["config_checkin_pre"], dict):
        entrenador.config_checkin_pre = _merge_checkin_cfg(payload["config_checkin_pre"])

    db.commit()
    db.refresh(entrenador)
    return {
        "config_anamnesis": _merge_anamnesis_cfg(entrenador.config_anamnesis),
        "config_checkin_pre": _merge_checkin_cfg(entrenador.config_checkin_pre),
    }


# ==========================================
# FLUJOS DEL ALUMNO
# ==========================================

@router.get("/students/me/assessment-config")
def get_student_assessment_config(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user)
):
    if current_user.rol != "alumno":
        raise HTTPException(status_code=403, detail="Sólo alumnos")
    alumno = db.query(models.Alumno).filter(models.Alumno.id_usuario == current_user.id_usuario).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado")
    entrenador = db.query(models.Entrenador).filter(models.Entrenador.id_usuario == alumno.id_entrenador).first()
    anamnesis_exists = db.query(models.AnamnesisAlumno.id_anamnesis).filter(
        models.AnamnesisAlumno.id_alumno == current_user.id_usuario
    ).first() is not None

    return {
        "config_anamnesis": _merge_anamnesis_cfg(entrenador.config_anamnesis if entrenador else None),
        "config_checkin_pre": _merge_checkin_cfg(entrenador.config_checkin_pre if entrenador else None),
        "anamnesis_completada": anamnesis_exists,
    }


@router.get("/students/me/anamnesis", response_model=Optional[schemas.AnamnesisOut])
def get_my_anamnesis(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user)
):
    if current_user.rol != "alumno":
        raise HTTPException(status_code=403, detail="Sólo alumnos")
    return db.query(models.AnamnesisAlumno).filter(
        models.AnamnesisAlumno.id_alumno == current_user.id_usuario
    ).first()


@router.put("/students/me/anamnesis", response_model=schemas.AnamnesisOut)
@router.post("/students/me/anamnesis", response_model=schemas.AnamnesisOut)
def upsert_my_anamnesis(
    data: schemas.AnamnesisCreateUpdate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user)
):
    if current_user.rol != "alumno":
        raise HTTPException(status_code=403, detail="Sólo alumnos")

    existing = db.query(models.AnamnesisAlumno).filter(
        models.AnamnesisAlumno.id_alumno == current_user.id_usuario
    ).first()

    if existing:
        existing.objetivo_principal = data.objetivo_principal
        existing.experiencia_previa = data.experiencia_previa
        existing.dias_disponibles = data.dias_disponibles
        existing.lesiones_o_molestias = data.lesiones_o_molestias
        existing.habitos_sueno_estres = data.habitos_sueno_estres
        existing.comentario_libre = data.comentario_libre
        existing.respuestas_personalizadas = data.respuestas_personalizadas or {}
        existing.fecha_actualizacion = datetime.utcnow()
        db.commit()
        db.refresh(existing)
        return existing

    new_rec = models.AnamnesisAlumno(
        id_anamnesis=uuid4(),
        id_alumno=current_user.id_usuario,
        objetivo_principal=data.objetivo_principal,
        experiencia_previa=data.experiencia_previa,
        dias_disponibles=data.dias_disponibles,
        lesiones_o_molestias=data.lesiones_o_molestias,
        habitos_sueno_estres=data.habitos_sueno_estres,
        comentario_libre=data.comentario_libre,
        respuestas_personalizadas=data.respuestas_personalizadas or {},
    )
    db.add(new_rec)
    db.commit()
    db.refresh(new_rec)
    return new_rec


@router.post("/students/me/pre-checkin", response_model=schemas.CheckinPreEntrenoOut)
def create_my_pre_checkin(
    data: schemas.CheckinPreEntrenoCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user)
):
    if current_user.rol != "alumno":
        raise HTTPException(status_code=403, detail="Sólo alumnos")

    readiness = _calculate_readiness(data)
    checkin = models.CheckinPreEntreno(
        id_checkin=uuid4(),
        id_alumno=current_user.id_usuario,
        energia=data.energia,
        sueno=data.sueno,
        estres=data.estres,
        dolor_muscular=data.dolor_muscular,
        readiness_score=readiness,
        tiene_molestia=bool(data.tiene_molestia),
        zonas_molestia=data.zonas_molestia or [],
        comentario_libre=data.comentario_libre,
        respuestas_extra=data.respuestas_extra or {},
    )
    db.add(checkin)
    db.commit()
    db.refresh(checkin)
    return checkin


@router.get("/students/me/pre-checkins", response_model=List[schemas.CheckinPreEntrenoOut])
def list_my_pre_checkins(
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user)
):
    if current_user.rol != "alumno":
        raise HTTPException(status_code=403, detail="Sólo alumnos")
    return (
        db.query(models.CheckinPreEntreno)
        .filter(models.CheckinPreEntreno.id_alumno == current_user.id_usuario)
        .order_by(models.CheckinPreEntreno.fecha.desc())
        .limit(30)
        .all()
    )


# ==========================================
# LECTURA POR PARTE DEL ENTRENADOR
# ==========================================

@router.get("/coaches/students/{id_alumno}/anamnesis", response_model=Optional[schemas.AnamnesisOut])
def get_student_anamnesis_for_coach(
    id_alumno: str,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado")
    return db.query(models.AnamnesisAlumno).filter(
        models.AnamnesisAlumno.id_alumno == id_alumno
    ).first()


@router.get("/coaches/students/{id_alumno}/pre-checkins", response_model=List[schemas.CheckinPreEntrenoOut])
def get_student_pre_checkins_for_coach(
    id_alumno: str,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user)
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario
    ).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado")
    return (
        db.query(models.CheckinPreEntreno)
        .filter(models.CheckinPreEntreno.id_alumno == id_alumno)
        .order_by(models.CheckinPreEntreno.fecha.desc())
        .limit(30)
        .all()
    )
