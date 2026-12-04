import unittest

from backend.inference_worker import _predict_with_pickle


class FakeMultiOutputModel:
    def predict(self, frame):
        # Original Streamlit convention: cement bags, steel tonnes.
        return [[200.0, 12.5]]


class OriginalFeatureSchemaCompatibilityTests(unittest.TestCase):
    def test_original_streamlit_features_are_mapped_and_cement_converted(self):
        names = [
            "area_sqft",
            "num_floors",
            "foundation_depth_ft",
            "wall_thickness_in",
            "soil_type_score",
        ]
        canonical = {
            "footprint_area": 100.0,
            "floors": 3.0,
            "foundation_depth": 2.0,
            "wall_thickness": 200.0,
            "soil_stability": 1.0,
            "mesh_volume": 960.0,
            "building_height": 9.6,
            "wall_area": 120.0,
        }

        cement_tonnes, steel_tonnes, used_names = _predict_with_pickle(
            FakeMultiOutputModel(), names, canonical
        )

        self.assertEqual(used_names, names)
        self.assertAlmostEqual(cement_tonnes, 10.0)  # 200 bags × 50 kg
        self.assertAlmostEqual(steel_tonnes, 12.5)


class BundledModelIntegrationTests(unittest.TestCase):
    def test_full_worker_uses_bundled_model(self):
        from backend.inference_worker import run_prediction

        result = run_prediction({
            "footprint_area_m2": 9024 / 10.7639104167,
            "floors": 24,
            "building_height_m": 24 * 10 / 3.280839895,
            "mesh_volume_m3": 401000 / 35.3146667215,
            "exterior_wall_area_m2": 0,
            "foundation_depth_m": 10 / 3.280839895,
            "wall_thickness_mm": 9 * 25.4,
            "soil_stability": "moderate",
            "openings_ratio": 0.20,
            "concrete_grade": "M25",
        })
        self.assertEqual(result["engine_metadata"]["inference_mode"], "trained_pickle_model")
        self.assertAlmostEqual(result["predictions"]["cement"]["tonnes"], 947.23, delta=0.02)
        self.assertEqual(result["predictions"]["cement"]["bags_50kg"], 18944)
        self.assertAlmostEqual(result["predictions"]["steel"]["tonnes"], 99.79, delta=0.02)
        self.assertAlmostEqual(
            result["shap"]["cement"]["sum_check"],
            result["shap"]["cement"]["predicted_value"],
            places=3,
        )

    def test_bundled_model_has_expected_schema_and_reference_prediction(self):
        from pathlib import Path
        from backend.inference_worker import _try_load_pickle_model, _predict_with_pickle

        model, status, names = _try_load_pickle_model()
        self.assertIsNotNone(model, msg=status)
        self.assertEqual(
            names,
            ["area_sqft", "num_floors", "foundation_depth_ft", "wall_thickness_in", "soil_type_score"],
        )
        canonical = {
            "footprint_area": 9024 / 10.7639104167,
            "floors": 24.0,
            "foundation_depth": 10 / 3.280839895,
            "wall_thickness": 9 * 25.4,
            "soil_stability": 1.0,
            "mesh_volume": 401000 / 35.3146667215,
            "building_height": 24 * 10 / 3.280839895,
            "wall_area": 0.0,
        }
        cement_tonnes, steel_tonnes, used_names = _predict_with_pickle(model, names, canonical)
        self.assertEqual(used_names, names)
        self.assertAlmostEqual(cement_tonnes / 0.05, 18944.6582, delta=0.1)
        self.assertAlmostEqual(steel_tonnes, 99.78696, delta=0.01)


if __name__ == "__main__":
    unittest.main()
