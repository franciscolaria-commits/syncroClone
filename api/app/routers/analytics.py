from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload
from typing import Optional
from datetime import datetime, timedelta
from collections import defaultdict

from app import models
from app.database import get_db
from app.utils.auth import get_current_user

router = APIRouter(
    prefix="/api/v1",
    tags=["Analytics"]
)

RANGE_DAYS = {
    "30d": 30,
    "90d": 90,
    "180d": 180,
    "all": None,
}


def _pct_delta(current: Optional[float], previous: Optional[float]) -> Optional[float]:
    if current is None or previous is None or previous == 0:
        return None
    return round(((current - previous) / abs(previous)) * 100.0, 1)


def _compute_streak_weeks(sessions: list) -> int:
    if not sessions:
        return 0
    weeks_set = set()
    for s in sessions:
        dt = s.fecha_fin or s.fecha_inicio
        iso = dt.isocalendar()
        weeks_set.add((iso[0], iso[1]))
    now_iso = datetime.utcnow().isocalendar()
    curr_year, curr_week = now_iso[0], now_iso[1]
    streak = 0
    # Permitir semana actual o inmediatamente anterior para no romper racha a mitad de semana
    check_dt = datetime.utcnow()
    if (curr_year, curr_week) not in weeks_set:
        check_dt = check_dt - timedelta(days=7)
    while True:
        iso = check_dt.isocalendar()
        if (iso[0], iso[1]) in weeks_set:
            streak += 1
            check_dt = check_dt - timedelta(days=7)
        else:
            break
    return streak


def _compute_student_analytics(db: Session, alumno: models.Alumno, range_key: str) -> dict:
    days = RANGE_DAYS.get(range_key, 30)
    now = datetime.utcnow()
    start_dt = (now - timedelta(days=days)) if days else None
    prev_start_dt = (start_dt - timedelta(days=days)) if days else None

    entrenador = db.query(models.Entrenador).filter(
        models.Entrenador.id_usuario == alumno.id_entrenador
    ).first()
    default_vis = {
        "mapa_volumen": False,
        "readiness_vs_carga": False,
        "detalle_rir_rpe": False,
        "graficos_evaluaciones": True,
    }
    visibilidad = {**default_vis, **((entrenador.config_visibilidad_alumno or {}) if entrenador else {})}

    frecuencia_objetivo = 3
    if alumno.id_rutina_activa:
        rut = db.query(models.Rutina).filter(models.Rutina.id_rutina == alumno.id_rutina_activa).first()
        if rut and rut.frecuencia_semanal:
            frecuencia_objetivo = rut.frecuencia_semanal

    # Cargar sesiones completadas con sets y ejercicios
    all_sessions = (
        db.query(models.EntrenamientoSesion)
        .options(
            joinedload(models.EntrenamientoSesion.sets)
            .joinedload(models.EntrenamientoSetReal.rutina_ejercicio)
            .joinedload(models.RutinaEjercicio.ejercicio)
        )
        .filter(
            models.EntrenamientoSesion.id_alumno == alumno.id_usuario,
            models.EntrenamientoSesion.estado == "completado",
        )
        .order_by(models.EntrenamientoSesion.fecha_inicio.asc())
        .all()
    )

    def _in_window(dt: datetime, s_dt: Optional[datetime], e_dt: Optional[datetime]) -> bool:
        if s_dt and dt < s_dt:
            return False
        if e_dt and dt >= e_dt:
            return False
        return True

    curr_sessions = [s for s in all_sessions if _in_window(s.fecha_fin or s.fecha_inicio, start_dt, None)]
    prev_sessions = [s for s in all_sessions if prev_start_dt and _in_window(s.fecha_fin or s.fecha_inicio, prev_start_dt, start_dt)]

    def _summarize_sessions(sess_list: list, period_days: Optional[int]) -> dict:
        vol = 0.0
        eff_sets = 0
        rirs = []
        rpes = []
        for s in sess_list:
            for st in s.sets:
                if (st.tipo_serie or "efectiva") == "aproximacion":
                    continue
                eff_sets += 1
                vol += float(st.peso_usado or 0) * float(st.reps_logradas or 0)
                if st.rir is not None:
                    rirs.append(float(st.rir))
                if st.rpe is not None:
                    rpes.append(float(st.rpe))
        if period_days:
            expected = max(1.0, (frecuencia_objetivo / 7.0) * period_days)
        else:
            if sess_list:
                span_days = max(7, (now - (sess_list[0].fecha_fin or sess_list[0].fecha_inicio)).days)
                expected = max(1.0, (frecuencia_objetivo / 7.0) * span_days)
            else:
                expected = 1.0
        adh = min(100.0, round((len(sess_list) / expected) * 100.0, 1)) if sess_list else 0.0
        return {
            "volumen_efectivo_kg": round(vol, 1),
            "series_efectivas": eff_sets,
            "sesiones_completadas": len(sess_list),
            "adherencia_pct": adh,
            "rir_promedio": round(sum(rirs) / len(rirs), 2) if rirs else None,
            "rpe_promedio": round(sum(rpes) / len(rpes), 2) if rpes else None,
        }

    curr_sum = _summarize_sessions(curr_sessions, days)
    prev_sum = _summarize_sessions(prev_sessions, days) if days else None

    # Check-ins pre-entreno
    all_checkins = (
        db.query(models.CheckinPreEntreno)
        .filter(models.CheckinPreEntreno.id_alumno == alumno.id_usuario)
        .order_by(models.CheckinPreEntreno.fecha.asc())
        .all()
    )
    curr_checkins = [c for c in all_checkins if _in_window(c.fecha, start_dt, None)]
    prev_checkins = [c for c in all_checkins if prev_start_dt and _in_window(c.fecha, prev_start_dt, start_dt)]

    curr_readiness_vals = [c.readiness_score for c in curr_checkins if c.readiness_score is not None]
    prev_readiness_vals = [c.readiness_score for c in prev_checkins if c.readiness_score is not None]
    curr_readiness_avg = round(sum(curr_readiness_vals) / len(curr_readiness_vals), 1) if curr_readiness_vals else None
    prev_readiness_avg = round(sum(prev_readiness_vals) / len(prev_readiness_vals), 1) if prev_readiness_vals else None

    # PRs en el período (LogLigaAlumno o conteo de sesiones donde subió e1RM máximo histórico por ejercicio)
    best_e1rm_before = {}
    prs_periodo = 0
    for s in all_sessions:
        dt = s.fecha_fin or s.fecha_inicio
        in_curr = _in_window(dt, start_dt, None)
        for st in s.sets:
            if (st.tipo_serie or "efectiva") == "aproximacion" or not st.rutina_ejercicio or not st.rutina_ejercicio.ejercicio:
                continue
            ex_id = str(st.rutina_ejercicio.id_ejercicio)
            e1rm = float(st.peso_usado or 0) * (1.0 + 0.0333 * float(st.reps_logradas or 0))
            if e1rm > best_e1rm_before.get(ex_id, 0.0):
                if ex_id in best_e1rm_before and in_curr:
                    prs_periodo += 1
                best_e1rm_before[ex_id] = e1rm

    kpis = {
        "volumen_efectivo_kg": {
            "valor": curr_sum["volumen_efectivo_kg"],
            "delta_pct": _pct_delta(curr_sum["volumen_efectivo_kg"], prev_sum["volumen_efectivo_kg"]) if prev_sum else None,
        },
        "series_efectivas": {
            "valor": curr_sum["series_efectivas"],
            "delta_pct": _pct_delta(curr_sum["series_efectivas"], prev_sum["series_efectivas"]) if prev_sum else None,
        },
        "sesiones_completadas": {
            "valor": curr_sum["sesiones_completadas"],
            "delta_pct": _pct_delta(curr_sum["sesiones_completadas"], prev_sum["sesiones_completadas"]) if prev_sum else None,
        },
        "adherencia_pct": {
            "valor": curr_sum["adherencia_pct"],
            "delta_pct": round(curr_sum["adherencia_pct"] - prev_sum["adherencia_pct"], 1) if prev_sum else None,
        },
        "racha_semanas": {
            "valor": _compute_streak_weeks(all_sessions),
            "delta_pct": None,
        },
        "prs_periodo": {
            "valor": prs_periodo,
            "delta_pct": None,
        },
        "rir_promedio": {
            "valor": curr_sum["rir_promedio"],
            "delta_pct": _pct_delta(curr_sum["rir_promedio"], prev_sum["rir_promedio"]) if prev_sum else None,
        },
        "rpe_promedio": {
            "valor": curr_sum["rpe_promedio"],
            "delta_pct": _pct_delta(curr_sum["rpe_promedio"], prev_sum["rpe_promedio"]) if prev_sum else None,
        },
        "readiness_promedio": {
            "valor": curr_readiness_avg,
            "delta_pct": _pct_delta(curr_readiness_avg, prev_readiness_avg) if prev_sum else None,
        },
    }

    # Detalle por ejercicio y Mapa de volumen por grupo muscular
    ejercicios_map = defaultdict(list)
    muscles_sets = defaultdict(int)
    muscles_vol = defaultdict(float)

    for s in curr_sessions:
        fecha_str = (s.fecha_fin or s.fecha_inicio).strftime("%Y-%m-%d")
        per_ex_day = defaultdict(lambda: {
            "max_e1rm": 0.0,
            "max_e1rm_adj": 0.0,
            "max_peso": 0.0,
            "volumen": 0.0,
            "rirs": [],
            "rpes": [],
            "rir_obj": None,
            "rpe_obj": None,
        })
        for st in s.sets:
            if (st.tipo_serie or "efectiva") == "aproximacion":
                continue
            rut_ej = st.rutina_ejercicio
            ej = rut_ej.ejercicio if rut_ej else None
            if not ej:
                continue
            cat = ej.categoria or "General"
            muscles_sets[cat] += 1
            muscles_vol[cat] += float(st.peso_usado or 0) * float(st.reps_logradas or 0)

            d = per_ex_day[ej.nombre]
            peso = float(st.peso_usado or 0)
            reps = float(st.reps_logradas or 0)
            e1rm = peso * (1.0 + 0.0333 * reps)
            eff_rir = float(st.rir) if st.rir is not None else (max(0.0, 10.0 - float(st.rpe)) if st.rpe is not None else 0.0)
            e1rm_adj = peso * (1.0 + 0.0333 * (reps + eff_rir))

            d["max_e1rm"] = max(d["max_e1rm"], e1rm)
            d["max_e1rm_adj"] = max(d["max_e1rm_adj"], e1rm_adj)
            d["max_peso"] = max(d["max_peso"], peso)
            d["volumen"] += peso * reps
            if st.rir is not None:
                d["rirs"].append(float(st.rir))
            if st.rpe is not None:
                d["rpes"].append(float(st.rpe))
            if rut_ej.tipo_intensidad == "rir" and rut_ej.valor_intensidad_objetivo is not None:
                d["rir_obj"] = float(rut_ej.valor_intensidad_objetivo)
            elif rut_ej.tipo_intensidad == "rpe" and rut_ej.valor_intensidad_objetivo is not None:
                d["rpe_obj"] = float(rut_ej.valor_intensidad_objetivo)

        for ex_name, vals in per_ex_day.items():
            ejercicios_map[ex_name].append({
                "fecha": fecha_str,
                "max_e1rm": round(vals["max_e1rm"], 1),
                "max_e1rm_ajustado": round(vals["max_e1rm_adj"], 1),
                "max_peso": round(vals["max_peso"], 1),
                "volumen_efectivo": round(vals["volumen"], 1),
                "rir_real": round(sum(vals["rirs"]) / len(vals["rirs"]), 1) if vals["rirs"] else None,
                "rir_objetivo": vals["rir_obj"],
                "rpe_real": round(sum(vals["rpes"]) / len(vals["rpes"]), 1) if vals["rpes"] else None,
                "rpe_objetivo": vals["rpe_obj"],
            })

    weeks_in_period = max(1.0, (days / 7.0) if days else (
        max(7, (now - (curr_sessions[0].fecha_fin or curr_sessions[0].fecha_inicio)).days) / 7.0 if curr_sessions else 1.0
    ))
    volumen_por_musculo = [
        {
            "grupo": grp,
            "series_totales": cnt,
            "series_semanales": round(cnt / weeks_in_period, 1),
            "volumen_kg": round(muscles_vol[grp], 1),
        }
        for grp, cnt in sorted(muscles_sets.items(), key=lambda x: x[1], reverse=True)
    ]

    # Bienestar vs Carga + Timeline de Expresión del Alumno
    by_day = defaultdict(lambda: {"fecha": None, "readiness": None, "energia": None, "sueno": None, "estres": None, "dolor_muscular": None, "volumen_kg": 0.0, "srpe": None})
    timeline_feedback = []

    for c in curr_checkins:
        f = c.fecha.strftime("%Y-%m-%d")
        by_day[f]["fecha"] = f
        if c.readiness_score is not None:
            by_day[f]["readiness"] = c.readiness_score
        by_day[f]["energia"] = c.energia
        by_day[f]["sueno"] = c.sueno
        by_day[f]["estres"] = c.estres
        by_day[f]["dolor_muscular"] = c.dolor_muscular
        if c.comentario_libre or c.tiene_molestia:
            timeline_feedback.append({
                "fecha": c.fecha.isoformat(),
                "tipo": "pre_checkin",
                "readiness": c.readiness_score,
                "tiene_molestia": c.tiene_molestia,
                "zonas": c.zonas_molestia or [],
                "texto": c.comentario_libre,
            })

    for s in curr_sessions:
        dt = s.fecha_fin or s.fecha_inicio
        f = dt.strftime("%Y-%m-%d")
        by_day[f]["fecha"] = f
        ses_vol = sum(float(st.peso_usado or 0) * float(st.reps_logradas or 0) for st in s.sets if (st.tipo_serie or "efectiva") != "aproximacion")
        by_day[f]["volumen_kg"] = round(by_day[f]["volumen_kg"] + ses_vol, 1)
        if s.srpe is not None:
            by_day[f]["srpe"] = s.srpe
        if s.comentario_alumno or s.reporto_molestia:
            timeline_feedback.append({
                "fecha": dt.isoformat(),
                "tipo": "post_entreno",
                "srpe": s.srpe,
                "tiene_molestia": s.reporto_molestia,
                "detalle_molestia": s.detalle_molestia,
                "texto": s.comentario_alumno,
            })

    bienestar_vs_carga = [by_day[k] for k in sorted(by_day.keys())]
    timeline_feedback.sort(key=lambda x: x["fecha"], reverse=True)

    # Evaluaciones Corporales y Físicas
    body_rows = (
        db.query(models.ComposicionCorporal)
        .filter(models.ComposicionCorporal.id_alumno == alumno.id_usuario)
        .order_by(models.ComposicionCorporal.fecha.asc())
        .all()
    )
    phys_rows = (
        db.query(models.EvaluacionFisica)
        .filter(models.EvaluacionFisica.id_alumno == alumno.id_usuario)
        .order_by(models.EvaluacionFisica.fecha.asc())
        .all()
    )

    body_series = [
        {
            "fecha": r.fecha.strftime("%Y-%m-%d"),
            "peso": r.peso,
            "porcentaje_grasa": r.porcentaje_grasa,
            "porcentaje_musculo": r.porcentaje_musculo,
            "perimetro_cintura": r.perimetro_cintura,
            "perimetro_pecho": r.perimetro_pecho,
            "perimetro_brazo_d": r.perimetro_brazo_d,
            "perimetro_pierna_d": r.perimetro_pierna_d,
        }
        for r in body_rows
    ]
    phys_series = [
        {
            "fecha": r.fecha.strftime("%Y-%m-%d"),
            "rm_sentadilla": r.rm_sentadilla,
            "rm_banco": r.rm_banco,
            "rm_peso_muerto": r.rm_peso_muerto,
            "cmj_cm": r.cmj_cm,
            "sj_cm": r.sj_cm,
            "cooper_m": r.cooper_m,
            "flexibilidad_cm": r.flexibilidad_cm,
            "dominadas_reps": r.dominadas_reps,
        }
        for r in phys_rows
    ]

    return {
        "range": range_key,
        "visibilidad_alumno": visibilidad,
        "kpis": kpis,
        "ejercicios_detalle": dict(ejercicios_map),
        "volumen_por_musculo": volumen_por_musculo,
        "bienestar_vs_carga": bienestar_vs_carga,
        "timeline_feedback": timeline_feedback[:30],
        "evaluaciones_tendencias": {
            "corporal": body_series,
            "fisica": phys_series,
        },
    }


@router.get("/students/me/analytics")
def get_my_analytics(
    range: str = Query("30d", pattern="^(30d|90d|180d|all)$"),
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    if current_user.rol != "alumno":
        raise HTTPException(status_code=403, detail="Sólo alumnos")
    alumno = db.query(models.Alumno).filter(models.Alumno.id_usuario == current_user.id_usuario).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado")
    return _compute_student_analytics(db, alumno, range)


@router.get("/coaches/students/{id_alumno}/analytics")
def get_student_analytics_for_coach(
    id_alumno: str,
    range: str = Query("30d", pattern="^(30d|90d|180d|all)$"),
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    if current_user.rol != "entrenador":
        raise HTTPException(status_code=403, detail="Sólo entrenadores")
    alumno = db.query(models.Alumno).filter(
        models.Alumno.id_usuario == id_alumno,
        models.Alumno.id_entrenador == current_user.id_usuario,
    ).first()
    if not alumno:
        raise HTTPException(status_code=404, detail="Alumno no encontrado")
    return _compute_student_analytics(db, alumno, range)
