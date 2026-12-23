import sys
from pathlib import Path
import unittest

API_DIR = Path(__file__).resolve().parent.parent
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

from app.routers.coaches import (
    ImportEjercicioItem,
    ImportSetItem,
    _normalize_imported_exercise,
)


class TestImportModoPro(unittest.TestCase):
    def test_full_modo_pro_rir_and_rep_range(self):
        item = ImportEjercicioItem(
            nombre_ejercicio="Sentadilla con Barra",
            series=4,
            reps_objetivo="6-8",
            reps_min=6,
            reps_max=8,
            descanso_segundos=180,
            nota_entrenador="Profundidad completa, pausa 1s abajo",
            series_aproximacion=3,
            detalle_aproximacion="50%x8, 70%x5, 85%x2",
            tipo_intensidad="rir",
            valor_intensidad_objetivo=1.5,
            peso_sugerido=120.0,
        )
        norm = _normalize_imported_exercise(item)
        self.assertTrue(norm["es_modo_pro"])
        self.assertEqual(norm["series_esperadas"], 4)
        self.assertEqual(norm["reps_esperadas"], 6)
        self.assertEqual(norm["reps_min"], 6)
        self.assertEqual(norm["reps_max"], 8)
        self.assertEqual(norm["descanso_segundos"], 180)
        self.assertEqual(norm["nota_entrenador"], "Profundidad completa, pausa 1s abajo")
        self.assertEqual(norm["series_aproximacion"], 3)
        self.assertEqual(norm["detalle_aproximacion"], "50%x8, 70%x5, 85%x2")
        self.assertEqual(norm["tipo_intensidad"], "rir")
        self.assertEqual(norm["valor_intensidad_objetivo"], 1.5)

    def test_rpe_and_inferred_aprox_from_guide_and_reps_string(self):
        item = ImportEjercicioItem(
            nombre_ejercicio="Press Banca",
            series=3,
            reps_objetivo="8 a 10",
            descanso_segundos=120,
            series_aproximacion=0,
            detalle_aproximacion="40kg x 10, 65kg x 5",
            tipo_intensidad="RPE",
            valor_intensidad_objetivo=8.5,
        )
        norm = _normalize_imported_exercise(item)
        self.assertTrue(norm["es_modo_pro"])
        self.assertEqual(norm["reps_min"], 8)
        self.assertEqual(norm["reps_max"], 10)
        self.assertEqual(norm["reps_esperadas"], 8)
        self.assertEqual(norm["series_aproximacion"], 2)
        self.assertEqual(norm["detalle_aproximacion"], "40kg x 10, 65kg x 5")
        self.assertEqual(norm["tipo_intensidad"], "rpe")
        self.assertEqual(norm["valor_intensidad_objetivo"], 8.5)

    def test_legacy_rir_payload_maps_to_modo_pro_without_polluting_notes(self):
        item = ImportEjercicioItem(
            nombre_ejercicio="Remo con Barra",
            series=4,
            reps_objetivo="10",
            rir=2,
            nota_entrenador="Espalda neutra",
        )
        norm = _normalize_imported_exercise(item)
        self.assertTrue(norm["es_modo_pro"])
        self.assertEqual(norm["tipo_intensidad"], "rir")
        self.assertEqual(norm["valor_intensidad_objetivo"], 2.0)
        self.assertEqual(norm["nota_entrenador"], "Espalda neutra")
        self.assertIsNone(norm["reps_min"])
        self.assertIsNone(norm["reps_max"])

    def test_classic_exercise_not_flagged_as_modo_pro_and_zero_rest_preserved(self):
        item = ImportEjercicioItem(
            nombre_ejercicio="Elevaciones Laterales",
            series=3,
            reps_objetivo="15",
            descanso_segundos=0,
            nota_entrenador="Superserie con pájaros",
            historial=[ImportSetItem(peso_usado=10, reps_logradas=15, tipo_serie="efectiva")],
        )
        norm = _normalize_imported_exercise(item)
        self.assertFalse(norm["es_modo_pro"])
        self.assertEqual(norm["descanso_segundos"], 0)
        self.assertEqual(norm["reps_esperadas"], 15)
        self.assertIsNone(norm["tipo_intensidad"])
        self.assertEqual(norm["series_aproximacion"], 0)


if __name__ == "__main__":
    unittest.main()
