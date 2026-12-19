import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
import unittest

API_DIR = Path(__file__).resolve().parent.parent
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

from app.services.whatsapp_service import (
    DEFAULT_WHATSAPP_CONFIG,
    _match_rules_for_student,
    merge_whatsapp_config,
    render_template,
)


class TestWhatsAppReminders(unittest.TestCase):
    def test_render_template_complete_and_missing_vars(self):
        tpl = "Hola {nombre}, vence el {vencimiento}. Monto: {monto}. {desconocida}"
        out = render_template(tpl, {"nombre": "Ana", "vencimiento": "10/05/2026", "monto": "$20.000"})
        self.assertEqual(out, "Hola Ana, vence el 10/05/2026. Monto: $20.000.")

    def test_merge_config_preserves_defaults_and_bounds(self):
        cfg = merge_whatsapp_config({
            "activo": True,
            "hora_envio": "09:00",
            "reglas": {
                "antes_vencimiento": {"activo": True, "dias": 99},
                "despues_vencimiento": {"activo": True, "dias": 4, "plantilla": "Custom {nombre}"},
            },
        })
        self.assertTrue(cfg["activo"])
        self.assertEqual(cfg["hora_envio"], "09:00")
        self.assertEqual(cfg["reglas"]["antes_vencimiento"]["dias"], 30)  # clamped
        self.assertTrue(cfg["reglas"]["despues_vencimiento"]["activo"])
        self.assertEqual(cfg["reglas"]["despues_vencimiento"]["plantilla"], "Custom {nombre}")
        # Untouched rule keeps default
        self.assertEqual(
            cfg["reglas"]["dia_vencimiento"]["plantilla"],
            DEFAULT_WHATSAPP_CONFIG["reglas"]["dia_vencimiento"]["plantilla"],
        )

    def test_standard_account_rules_before_due_and_after_overdue(self):
        coach = SimpleNamespace(tipo_cuenta="estandar")
        today = datetime(2026, 5, 10, 10, 0, 0)
        cfg = merge_whatsapp_config({
            "activo": True,
            "reglas": {
                "antes_vencimiento": {"activo": True, "dias": 2},
                "dia_vencimiento": {"activo": True},
                "despues_vencimiento": {"activo": True, "dias": 3},
            },
        })

        # Vence en 2 días
        al_antes = SimpleNamespace(tipo_membresia=None, fecha_vencimiento_pago=today + timedelta(days=2))
        m1 = _match_rules_for_student(coach, al_antes, cfg, False, today)
        self.assertEqual([r[0] for r in m1], ["antes_vencimiento"])

        # Vence hoy
        al_hoy = SimpleNamespace(tipo_membresia=None, fecha_vencimiento_pago=today)
        m2 = _match_rules_for_student(coach, al_hoy, cfg, False, today)
        self.assertEqual([r[0] for r in m2], ["dia_vencimiento"])

        # Vencido hace 3 días y NO pagó -> segundo aviso
        al_despues = SimpleNamespace(tipo_membresia=None, fecha_vencimiento_pago=today - timedelta(days=3))
        m3 = _match_rules_for_student(coach, al_despues, cfg, False, today)
        self.assertEqual([r[0] for r in m3], ["despues_vencimiento"])

        # Ya pagó -> no se envía nada
        m4 = _match_rules_for_student(coach, al_despues, cfg, True, today)
        self.assertEqual(m4, [])

    def test_gym_por_clases_rules(self):
        coach = SimpleNamespace(tipo_cuenta="gimnasio")
        today = datetime(2026, 5, 10, 10, 0, 0)
        cfg = merge_whatsapp_config({
            "activo": True,
            "reglas": {
                "pocas_clases": {"activo": True, "umbral_clases": 2},
                "sin_clases": {"activo": True},
            },
        })

        al_ok = SimpleNamespace(
            tipo_membresia="por_clases",
            clases_restantes=5,
            clases_compradas=8,
            fecha_inicio_paquete=date(2026, 5, 1),
        )
        self.assertEqual(_match_rules_for_student(coach, al_ok, cfg, False, today), [])

        al_pocas = SimpleNamespace(
            tipo_membresia="por_clases",
            clases_restantes=2,
            clases_compradas=8,
            fecha_inicio_paquete=date(2026, 5, 1),
        )
        m_pocas = _match_rules_for_student(coach, al_pocas, cfg, False, today)
        self.assertEqual([r[0] for r in m_pocas], ["pocas_clases"])
        self.assertEqual(m_pocas[0][1], "pkg_2026-05-01_8")

        al_cero = SimpleNamespace(
            tipo_membresia="por_clases",
            clases_restantes=0,
            clases_compradas=8,
            fecha_inicio_paquete=date(2026, 5, 1),
        )
        m_cero = _match_rules_for_student(coach, al_cero, cfg, False, today)
        self.assertEqual([r[0] for r in m_cero], ["sin_clases"])

    def test_gym_pase_libre_uses_date_rules(self):
        coach = SimpleNamespace(tipo_cuenta="gimnasio")
        today = datetime(2026, 5, 10, 10, 0, 0)
        cfg = merge_whatsapp_config({
            "activo": True,
            "reglas": {"antes_vencimiento": {"activo": True, "dias": 2}},
        })
        al_pl = SimpleNamespace(
            tipo_membresia="pase_libre",
            fecha_vencimiento_pago=today + timedelta(days=2),
        )
        m = _match_rules_for_student(coach, al_pl, cfg, False, today)
        self.assertEqual([r[0] for r in m], ["antes_vencimiento"])


if __name__ == "__main__":
    unittest.main()
