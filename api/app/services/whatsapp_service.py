"""
Servicio de integración con whatsapp-service (Node.js + Baileys) y
motor de evaluación/envío automático de recordatorios de pago.
"""
import asyncio
import copy
import json
import os
import random
import re
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from sqlalchemy.orm import Session

from app.models import Alumno, Entrenador, PagoAlumno, Usuario, WhatsAppRecordatorioLog

try:
    from zoneinfo import ZoneInfo
    AR_TZ = ZoneInfo("America/Argentina/Buenos_Aires")
except Exception:
    AR_TZ = timezone(timedelta(hours=-3))

WHATSAPP_SERVICE_URL = os.getenv("WHATSAPP_SERVICE_URL", "http://localhost:3001").rstrip("/")
WHATSAPP_SERVICE_SECRET = os.getenv("WHATSAPP_SERVICE_SECRET", "dev-whatsapp-secret")
HTTP_TIMEOUT = 15

MESES_ES = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]

DEFAULT_WHATSAPP_CONFIG: Dict[str, Any] = {
    "activo": False,
    "hora_envio": "10:00",
    "reglas": {
        "antes_vencimiento": {
            "activo": True,
            "dias": 2,
            "plantilla": (
                "Hola {nombre}, te recordamos que tu cuota de {mes} vence el {vencimiento}. "
                "Monto: {monto}. ¡Cualquier duda avisame!"
            ),
        },
        "dia_vencimiento": {
            "activo": True,
            "plantilla": (
                "Hola {nombre}, hoy ({vencimiento}) vence tu cuota de {mes}. "
                "Cuando puedas enviame el comprobante. ¡Gracias!"
            ),
        },
        "despues_vencimiento": {
            "activo": False,
            "dias": 3,
            "plantilla": (
                "Hola {nombre}, notamos que tu cuota de {mes} venció el {vencimiento} y todavía "
                "figura pendiente. Avisame si ya realizaste el pago o si necesitás ayuda. ¡Saludos!"
            ),
        },
        "pocas_clases": {
            "activo": True,
            "umbral_clases": 2,
            "plantilla": (
                "Hola {nombre}, te quedan {clases_restantes} clase(s) en tu paquete actual. "
                "Avisame cuando quieras renovar para no perder tu lugar. ¡Saludos!"
            ),
        },
        "sin_clases": {
            "activo": False,
            "plantilla": (
                "Hola {nombre}, ya usaste todas las clases de tu paquete. "
                "Cuando quieras recargar avisame y lo activamos. ¡Gracias!"
            ),
        },
    },
}


def merge_whatsapp_config(raw_config: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Fusiona la configuración guardada del entrenador con los valores por defecto."""
    cfg = copy.deepcopy(DEFAULT_WHATSAPP_CONFIG)
    if not isinstance(raw_config, dict):
        return cfg

    if "activo" in raw_config:
        cfg["activo"] = bool(raw_config["activo"])
    if isinstance(raw_config.get("hora_envio"), str) and re.match(r"^\d{2}:\d{2}$", raw_config["hora_envio"]):
        cfg["hora_envio"] = raw_config["hora_envio"]

    raw_reglas = raw_config.get("reglas")
    if isinstance(raw_reglas, dict):
        for key, default_rule in cfg["reglas"].items():
            incoming = raw_reglas.get(key)
            if isinstance(incoming, dict):
                if "activo" in incoming:
                    default_rule["activo"] = bool(incoming["activo"])
                if "dias" in incoming and incoming["dias"] is not None:
                    try:
                        default_rule["dias"] = max(1, min(30, int(incoming["dias"])))
                    except (TypeError, ValueError):
                        pass
                if "umbral_clases" in incoming and incoming["umbral_clases"] is not None:
                    try:
                        default_rule["umbral_clases"] = max(1, min(20, int(incoming["umbral_clases"])))
                    except (TypeError, ValueError):
                        pass
                if isinstance(incoming.get("plantilla"), str) and incoming["plantilla"].strip():
                    default_rule["plantilla"] = incoming["plantilla"]
    return cfg


def render_template(template: str, context: Dict[str, Any]) -> str:
    """Reemplaza variables {clave} de forma segura sin fallar si falta alguna."""
    if not template:
        return ""

    def _repl(match: re.Match) -> str:
        key = match.group(1)
        val = context.get(key)
        if val is None or val == "":
            return ""
        return str(val)

    rendered = re.sub(r"\{([a-zA-Z0-9_]+)\}", _repl, template)
    # Limpiar espacios dobles residuales si una variable estaba vacía
    rendered = re.sub(r"[ \t]{2,}", " ", rendered).strip()
    return rendered


def format_mes_es(dt: datetime) -> str:
    return f"{MESES_ES[dt.month - 1]} {dt.year}"


def _get_expected_amount(coach: Entrenador, alumno: Alumno) -> Optional[float]:
    if coach.tipo_cuenta == "gimnasio":
        if alumno.tipo_membresia == "pase_libre" and coach.gym_monto_pase_libre is not None:
            return float(coach.gym_monto_pase_libre)
        if alumno.tipo_membresia == "por_clases":
            paquetes = coach.gym_paquetes_clases or []
            for pkg in paquetes:
                if pkg.get("id") == alumno.gym_paquete_id and pkg.get("precio") is not None:
                    return float(pkg["precio"])
            if coach.gym_monto_clases is not None:
                return float(coach.gym_monto_clases)
    if coach.precio_cobro_alumnos is not None:
        return float(coach.precio_cobro_alumnos)
    return None


def _build_message_context(
    coach: Entrenador,
    alumno: Alumno,
    user_alumno: Usuario,
    now_local: datetime,
) -> Dict[str, Any]:
    nombre = user_alumno.email.split("@")[0] if user_alumno and user_alumno.email else "alumno"
    vencimiento_str = (
        alumno.fecha_vencimiento_pago.strftime("%d/%m/%Y")
        if alumno.fecha_vencimiento_pago
        else ""
    )
    monto_val = _get_expected_amount(coach, alumno)
    monto_str = f"${monto_val:,.0f}".replace(",", ".") if monto_val is not None else "a confirmar"
    return {
        "nombre": nombre,
        "vencimiento": vencimiento_str,
        "monto": monto_str,
        "clases_restantes": alumno.clases_restantes if alumno.clases_restantes is not None else 0,
        "mes": format_mes_es(now_local),
        "entrenador": coach.nombre or "tu entrenador",
    }


def _headers() -> Dict[str, str]:
    return {
        "X-API-Key": WHATSAPP_SERVICE_SECRET,
        "Content-Type": "application/json",
    }


def _http_json(method: str, url: str, body: Optional[Dict[str, Any]] = None) -> Tuple[int, Dict[str, Any], str]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers=_headers(), method=method)
    try:
        with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            try:
                return resp.status, json.loads(raw), raw
            except Exception:
                return resp.status, {}, raw
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8", errors="replace") if err.fp else str(err)
        try:
            return err.code, json.loads(raw), raw
        except Exception:
            return err.code, {}, raw


def get_session_status_sync(coach_id: str) -> Dict[str, Any]:
    try:
        status_code, data, _ = _http_json("GET", f"{WHATSAPP_SERVICE_URL}/sessions/{coach_id}/status")
        if status_code == 200:
            return data
        return {
            "status": "disconnected",
            "qr_base64": None,
            "phone_number": None,
            "last_error": f"Servicio WhatsApp respondió {status_code}",
            "service_available": True,
        }
    except Exception as exc:
        return {
            "status": "disconnected",
            "qr_base64": None,
            "phone_number": None,
            "last_error": f"Servicio WhatsApp no disponible: {exc}",
            "service_available": False,
        }


def connect_session_sync(coach_id: str) -> Dict[str, Any]:
    status_code, data, raw = _http_json("POST", f"{WHATSAPP_SERVICE_URL}/sessions/{coach_id}/connect", {})
    if status_code >= 400:
        raise RuntimeError(data.get("error") or raw or f"HTTP {status_code}")
    return data


def disconnect_session_sync(coach_id: str) -> Dict[str, Any]:
    status_code, data, raw = _http_json("POST", f"{WHATSAPP_SERVICE_URL}/sessions/{coach_id}/disconnect", {})
    if status_code >= 400:
        raise RuntimeError(data.get("error") or raw or f"HTTP {status_code}")
    return data


def send_whatsapp_message_sync(coach_id: str, phone: str, message: str) -> Tuple[bool, Optional[str], Optional[str]]:
    """
    Envía un mensaje vía whatsapp-service.
    Retorna (ok, error_code, error_message).
    """
    try:
        status_code, data, raw = _http_json(
            "POST",
            f"{WHATSAPP_SERVICE_URL}/sessions/{coach_id}/send",
            {"phone": phone, "message": message},
        )
        if status_code == 200 and data.get("ok"):
            return True, None, None
        return False, data.get("code") or f"HTTP_{status_code}", data.get("error") or raw
    except Exception as exc:
        return False, "SERVICE_UNAVAILABLE", str(exc)


def _match_rules_for_student(
    coach: Entrenador,
    alumno: Alumno,
    cfg: Dict[str, Any],
    has_paid_current_month: bool,
    today_date: datetime,
) -> List[Tuple[str, str, str]]:
    """
    Retorna lista de (tipo_regla, ciclo_referencia, plantilla) que aplican hoy al alumno.
    """
    matched: List[Tuple[str, str, str]] = []
    reglas = cfg.get("reglas", {})

    is_gym_classes = coach.tipo_cuenta == "gimnasio" and alumno.tipo_membresia == "por_clases"

    if is_gym_classes:
        clases_rest = alumno.clases_restantes
        if clases_rest is None:
            return matched

        pkg_start = alumno.fecha_inicio_paquete.isoformat() if alumno.fecha_inicio_paquete else today_date.strftime("%Y-%m")
        ciclo = f"pkg_{pkg_start}_{alumno.clases_compradas or 0}"

        regla_sin = reglas.get("sin_clases", {})
        regla_pocas = reglas.get("pocas_clases", {})

        if clases_rest <= 0:
            if regla_sin.get("activo"):
                matched.append(("sin_clases", ciclo, regla_sin.get("plantilla", "")))
        elif clases_rest <= int(regla_pocas.get("umbral_clases", 2)):
            if regla_pocas.get("activo"):
                matched.append(("pocas_clases", ciclo, regla_pocas.get("plantilla", "")))
        return matched

    # Estándar o Gimnasio Pase Libre: se evalúa por fecha_vencimiento_pago
    if has_paid_current_month or not alumno.fecha_vencimiento_pago:
        return matched

    venc_day = alumno.fecha_vencimiento_pago.replace(hour=0, minute=0, second=0, microsecond=0)
    today_only = today_date.replace(hour=0, minute=0, second=0, microsecond=0)
    days_diff = (venc_day - today_only).days
    ciclo = venc_day.strftime("%Y-%m-%d")

    regla_antes = reglas.get("antes_vencimiento", {})
    if regla_antes.get("activo") and days_diff == int(regla_antes.get("dias", 2)):
        matched.append(("antes_vencimiento", ciclo, regla_antes.get("plantilla", "")))

    regla_hoy = reglas.get("dia_vencimiento", {})
    if regla_hoy.get("activo") and days_diff == 0:
        matched.append(("dia_vencimiento", ciclo, regla_hoy.get("plantilla", "")))

    regla_despues = reglas.get("despues_vencimiento", {})
    if regla_despues.get("activo") and days_diff == -int(regla_despues.get("dias", 3)):
        matched.append(("despues_vencimiento", ciclo, regla_despues.get("plantilla", "")))

    return matched


async def evaluate_and_send_for_coach(
    db: Session,
    coach: Entrenador,
    now_local: Optional[datetime] = None,
    sleep_between_messages: bool = True,
) -> Dict[str, int]:
    """
    Evalúa todos los alumnos activos del entrenador contra sus reglas de WhatsApp
    y envía los mensajes pendientes evitando duplicados.
    """
    if now_local is None:
        now_local = datetime.now(AR_TZ)

    cfg = merge_whatsapp_config(coach.config_whatsapp)
    if not cfg.get("activo"):
        return {"sent": 0, "failed": 0, "skipped_no_phone": 0, "skipped_disconnected": 0, "deduplicated": 0}

    anio_mes = now_local.strftime("%Y-%m")
    today_naive = now_local.replace(tzinfo=None)

    alumnos = db.query(Alumno).filter(
        Alumno.id_entrenador == coach.id_usuario,
        Alumno.estado_activo == True,  # noqa: E712
    ).all()

    if not alumnos:
        return {"sent": 0, "failed": 0, "skipped_no_phone": 0, "skipped_disconnected": 0, "deduplicated": 0}

    # Pagos registrados en el mes actual
    pagos_mes = db.query(PagoAlumno.id_alumno).filter(
        PagoAlumno.id_entrenador == coach.id_usuario,
        PagoAlumno.anio_mes == anio_mes,
    ).all()
    pagos_ids = {str(row[0]) for row in pagos_mes}

    # Logs previos exitosos para deduplicación
    existing_logs = db.query(
        WhatsAppRecordatorioLog.id_alumno,
        WhatsAppRecordatorioLog.tipo_regla,
        WhatsAppRecordatorioLog.ciclo_referencia,
    ).filter(
        WhatsAppRecordatorioLog.id_entrenador == coach.id_usuario,
        WhatsAppRecordatorioLog.estado == "enviado",
    ).all()
    sent_keys = {(str(r[0]), r[1], r[2]) for r in existing_logs}

    # Preparar lote de envíos pendientes
    pending_sends: List[Tuple[Alumno, Usuario, str, str, str]] = []
    stats = {"sent": 0, "failed": 0, "skipped_no_phone": 0, "skipped_disconnected": 0, "deduplicated": 0}

    user_ids = [a.id_usuario for a in alumnos]
    users = db.query(Usuario).filter(Usuario.id_usuario.in_(user_ids)).all()
    users_map = {str(u.id_usuario): u for u in users}

    for alumno in alumnos:
        user_al = users_map.get(str(alumno.id_usuario))
        if not user_al:
            continue
        has_paid = str(alumno.id_usuario) in pagos_ids
        matches = _match_rules_for_student(coach, alumno, cfg, has_paid, today_naive)
        if not matches:
            continue

        ctx = _build_message_context(coach, alumno, user_al, now_local)
        for tipo_regla, ciclo_ref, plantilla in matches:
            if (str(alumno.id_usuario), tipo_regla, ciclo_ref) in sent_keys:
                stats["deduplicated"] += 1
                continue
            mensaje = render_template(plantilla, ctx)
            if not mensaje:
                continue
            pending_sends.append((alumno, user_al, tipo_regla, ciclo_ref, mensaje))

    if not pending_sends:
        return stats

    # Verificar estado de la sesión QR una sola vez antes del lote
    status_info = await asyncio.to_thread(get_session_status_sync, str(coach.id_usuario))
    is_connected = status_info.get("status") == "connected"

    for idx, (alumno, user_al, tipo_regla, ciclo_ref, mensaje) in enumerate(pending_sends):
        telefono = (user_al.telefono or "").strip() if user_al.telefono else None

        if not telefono:
            db.add(WhatsAppRecordatorioLog(
                id_entrenador=coach.id_usuario,
                id_alumno=alumno.id_usuario,
                tipo_regla=tipo_regla,
                origen="automatico",
                ciclo_referencia=ciclo_ref,
                anio_mes=anio_mes,
                telefono=None,
                mensaje_enviado=mensaje,
                estado="sin_telefono",
                error_detalle="El alumno no tiene un número de WhatsApp registrado.",
            ))
            stats["skipped_no_phone"] += 1
            continue

        if not is_connected:
            db.add(WhatsAppRecordatorioLog(
                id_entrenador=coach.id_usuario,
                id_alumno=alumno.id_usuario,
                tipo_regla=tipo_regla,
                origen="automatico",
                ciclo_referencia=ciclo_ref,
                anio_mes=anio_mes,
                telefono=telefono,
                mensaje_enviado=mensaje,
                estado="sesion_desconectada",
                error_detalle="La sesión QR de WhatsApp no está conectada.",
            ))
            stats["skipped_disconnected"] += 1
            continue

        ok, err_code, err_msg = await asyncio.to_thread(
            send_whatsapp_message_sync, str(coach.id_usuario), telefono, mensaje
        )

        if ok:
            db.add(WhatsAppRecordatorioLog(
                id_entrenador=coach.id_usuario,
                id_alumno=alumno.id_usuario,
                tipo_regla=tipo_regla,
                origen="automatico",
                ciclo_referencia=ciclo_ref,
                anio_mes=anio_mes,
                telefono=telefono,
                mensaje_enviado=mensaje,
                estado="enviado",
            ))
            sent_keys.add((str(alumno.id_usuario), tipo_regla, ciclo_ref))
            stats["sent"] += 1
        else:
            estado = "sesion_desconectada" if err_code == "SESSION_DISCONNECTED" else "fallido"
            if err_code == "SESSION_DISCONNECTED":
                is_connected = False
            db.add(WhatsAppRecordatorioLog(
                id_entrenador=coach.id_usuario,
                id_alumno=alumno.id_usuario,
                tipo_regla=tipo_regla,
                origen="automatico",
                ciclo_referencia=ciclo_ref,
                anio_mes=anio_mes,
                telefono=telefono,
                mensaje_enviado=mensaje,
                estado=estado,
                error_detalle=err_msg or err_code,
            ))
            stats["failed"] += 1

        # Pausa anti-ban entre mensajes reales
        if sleep_between_messages and idx < len(pending_sends) - 1 and is_connected:
            await asyncio.sleep(random.uniform(5.0, 12.0))

    db.commit()
    return stats
