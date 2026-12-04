import os
import struct
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend import inference_worker, sample_models


def _make_ascii_box_stl(dx: float, dy: float, dz: float) -> bytes:
    tris = sample_models._box_triangles(0.0, 0.0, 0.0, dx, dy, dz)
    lines = ["solid archmind_test_box"]
    for v0, v1, v2 in tris:
        n = sample_models._compute_normal(v0, v1, v2)
        lines.append(f"  facet normal {n[0]:.6f} {n[1]:.6f} {n[2]:.6f}")
        lines.append("    outer loop")
        for v in (v0, v1, v2):
            lines.append(f"      vertex {v[0]:.6f} {v[1]:.6f} {v[2]:.6f}")
        lines.append("    endloop")
        lines.append("  endfacet")
    lines.append("endsolid archmind_test_box\n")
    return "\n".join(lines).encode("utf-8")


class StrictModelFailureTests(unittest.TestCase):
    def test_missing_model_fails_explicitly_without_fallback(self):
        with patch.dict(os.environ, {"ARCHMIND_MODEL_PATH": "backend/models/nonexistent_model.pkl"}):
            status = inference_worker.get_system_status()
            self.assertFalse(status["pkl_loaded"])
            self.assertIn("not found", status["model_status"].lower())

            with self.assertRaises(RuntimeError) as ctx:
                inference_worker.run_prediction({
                    "footprint_area_m2": 150.0,
                    "floors": 2,
                    "building_height_m": 6.4,
                    "mesh_volume_m3": 960.0,
                    "foundation_depth_m": 1.6,
                    "wall_thickness_mm": 200.0,
                    "soil_stability": "moderate",
                })
            self.assertIn("not found", str(ctx.exception).lower())

    def test_corrupt_model_fails_explicitly_without_fallback(self):
        with tempfile.NamedTemporaryFile(suffix=".pkl", delete=False) as tmp:
            tmp.write(b"not a valid pickle file")
            bad_path = tmp.name
        try:
            with patch.dict(os.environ, {"ARCHMIND_MODEL_PATH": bad_path}):
                status = inference_worker.get_system_status()
                self.assertFalse(status["pkl_loaded"])
                self.assertIn("failed to load", status["model_status"].lower())

                with self.assertRaises(RuntimeError) as ctx:
                    inference_worker.run_prediction({
                        "footprint_area_m2": 150.0,
                        "floors": 2,
                        "building_height_m": 6.4,
                        "mesh_volume_m3": 960.0,
                        "foundation_depth_m": 1.6,
                        "wall_thickness_mm": 200.0,
                        "soil_stability": "moderate",
                    })
                self.assertIn("failed to load", str(ctx.exception).lower())
        finally:
            Path(bad_path).unlink(missing_ok=True)


class ShapAndPredictionTests(unittest.TestCase):
    def test_shap_uses_five_model_features_and_is_additive(self):
        result = inference_worker.run_prediction({
            "footprint_area_m2": 156.53,
            "floors": 2,
            "building_height_m": 7.6,
            "mesh_volume_m3": 943.7,
            "exterior_wall_area_m2": 450.0,
            "foundation_depth_m": 1.6,
            "wall_thickness_mm": 200.0,
            "soil_stability": "moderate",
            "openings_ratio": 0.2,
            "concrete_grade": "M25",
        })
        self.assertEqual(result["engine_metadata"]["inference_mode"], "trained_pickle_model")
        self.assertEqual(
            result["engine_metadata"]["feature_names"],
            ["area_sqft", "num_floors", "foundation_depth_ft", "wall_thickness_in", "soil_type_score"],
        )
        for target in ("cement", "steel"):
            shap_block = result["shap"][target]
            self.assertEqual(len(shap_block["contributions"]), 5)
            self.assertAlmostEqual(shap_block["sum_check"], shap_block["predicted_value"], places=2)
            # Ensure all four material sections exist and are positive
        preds = result["predictions"]
        self.assertGreater(preds["cement"]["bags_50kg"], 0)
        self.assertGreater(preds["steel"]["tonnes"], 0)
        self.assertGreater(preds["fly_ash_bricks"]["units"], 0)
        self.assertGreater(preds["aac_blocks"]["units"], 0)


class StlValidationAndGeometryTests(unittest.TestCase):
    def test_valid_binary_sample_stls_and_units(self):
        for sample_id in ("courtyard_villa", "midrise_tower", "stepped_pavilion"):
            raw = sample_models.build_sample_stl(sample_id)
            with tempfile.NamedTemporaryFile(suffix=".stl", delete=False) as tmp:
                tmp.write(raw)
                stl_path = tmp.name
            try:
                geo = inference_worker.analyze_stl_file(stl_path, "m")
                self.assertEqual(geo["stl_format"], "binary")
                self.assertEqual(geo["unit_detected"], "m")
                self.assertGreaterEqual(geo["triangle_count"], 12)
                self.assertGreater(geo["footprint_area_m2"], 50.0)
                self.assertGreater(geo["mesh_volume_m3"], 100.0)
                self.assertGreaterEqual(geo["estimated_floors"], 1)
            finally:
                Path(stl_path).unlink(missing_ok=True)

    def test_ascii_stl_and_mm_autodetection(self):
        # 12000mm x 10000mm x 6400mm => 12m x 10m x 6.4m => 120 m2 footprint, 768 m3 volume, 2 floors
        raw = _make_ascii_box_stl(12000.0, 10000.0, 6400.0)
        with tempfile.NamedTemporaryFile(suffix=".stl", delete=False) as tmp:
            tmp.write(raw)
            stl_path = tmp.name
        try:
            geo = inference_worker.analyze_stl_file(stl_path, "auto")
            self.assertEqual(geo["stl_format"], "ascii")
            self.assertEqual(geo["unit_detected"], "mm")
            self.assertTrue(geo["is_watertight"])
            self.assertAlmostEqual(geo["dimensions"]["length_m"], 12.0, places=2)
            self.assertAlmostEqual(geo["dimensions"]["width_m"], 10.0, places=2)
            self.assertAlmostEqual(geo["dimensions"]["height_m"], 6.4, places=2)
            self.assertAlmostEqual(geo["footprint_area_m2"], 120.0, places=1)
            self.assertAlmostEqual(geo["mesh_volume_m3"], 768.0, places=1)
            self.assertEqual(geo["estimated_floors"], 2)
        finally:
            Path(stl_path).unlink(missing_ok=True)

    def test_invalid_empty_and_truncated_stls_fail(self):
        # 1. Empty file
        with tempfile.NamedTemporaryFile(suffix=".stl", delete=False) as tmp:
            empty_path = tmp.name
        # 2. Invalid text file
        with tempfile.NamedTemporaryFile(suffix=".stl", delete=False) as tmp:
            tmp.write(b"this is definitely not an STL mesh")
            garbage_path = tmp.name
        # 3. Truncated binary STL (claims 10 triangles, only has 150 bytes)
        with tempfile.NamedTemporaryFile(suffix=".stl", delete=False) as tmp:
            tmp.write(b"header".ljust(80, b"\x00") + struct.pack("<I", 10) + b"\x00" * 66)
            trunc_path = tmp.name
        # 4. Binary STL with only 2 triangles (< 4)
        with tempfile.NamedTemporaryFile(suffix=".stl", delete=False) as tmp:
            tmp.write(b"header".ljust(80, b"\x00") + struct.pack("<I", 2) + b"\x00" * 100)
            two_tri_path = tmp.name

        try:
            for bad_path in (empty_path, garbage_path, trunc_path, two_tri_path):
                with self.subTest(bad_path=bad_path):
                    with self.assertRaises(ValueError):
                        inference_worker.analyze_stl_file(bad_path, "auto")
        finally:
            for p in (empty_path, garbage_path, trunc_path, two_tri_path):
                Path(p).unlink(missing_ok=True)


if __name__ == "__main__":
    unittest.main()
