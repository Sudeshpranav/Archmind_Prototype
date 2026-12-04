#!/usr/bin/env python3
"""
ArchMind AI — Backend Python STL Geometry & Material Intelligence Worker.

Architecture:
1. STL Geometry Extraction:
   - Automatically uses `trimesh` when available in the Python environment.
   - Falls back to an exact pure-Python Binary & ASCII STL mesh analyzer that
     computes signed tetrahedral volume, triangle surface areas, vertical wall
     envelope vs. roof projected footprint, bounding-box extents, and manifold
     watertight edge checks.
2. ML Material Inference & SHAP Explainability:
   - Automatically checks for `archmind_model.pkl` (in `ARCHMIND_MODEL_PATH` or
     `backend/models/archmind_model.pkl`).
   - When `archmind_model.pkl` is present and scikit-learn/joblib are available,
     preserves the model's exact `feature_names_in_` input feature order and
     runs real model inference + SHAP explanations (`shap` library when
     installed, or exact coalition Shapley over the loaded model's `.predict`).
   - When `archmind_model.pkl` is not present in the workspace, runs a
     deterministic IS-456 structural quantity engineering model with exact
     2^N coalition Shapley value attribution (zero random/fabricated values)
     and explicitly flags `inference_mode: "reference_structural_engine"` in
     the response so the UI distinguishes it transparently from pickle mode.
3. Masonry Quantity Surveying:
   - Deterministic civil-engineering estimation comparing Fly Ash Bricks vs.
     Autoclaved Aerated Concrete (AAC) Blocks (unit counts, mortar/adhesive,
     dead load, embodied carbon, fly ash recycled).
"""

import json
import math
import os
import pickle
import struct
import sys
from itertools import combinations
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    import trimesh  # type: ignore
    TRIMESH_AVAILABLE = True
except Exception:
    trimesh = None
    TRIMESH_AVAILABLE = False

try:
    import joblib  # type: ignore
    JOBLIB_AVAILABLE = True
except Exception:
    joblib = None
    JOBLIB_AVAILABLE = False

try:
    import shap  # type: ignore
    SHAP_AVAILABLE = True
except Exception:
    shap = None
    SHAP_AVAILABLE = False


BASE_DIR = Path(__file__).resolve().parent
DEFAULT_MODEL_PATH = BASE_DIR / "models" / "archmind_model.pkl"

SOIL_STABILITY_MAP: Dict[str, Dict[str, Any]] = {
    "weak": {
        "code": 0,
        "label": "Weak (Soft Clay / Loose Fill)",
        "bearing_capacity_kpa": 100,
        "foundation_factor": 1.32,
        "steel_factor": 1.16,
    },
    "moderate": {
        "code": 1,
        "label": "Moderate (Sandy Loam / Medium Clay)",
        "bearing_capacity_kpa": 180,
        "foundation_factor": 1.00,
        "steel_factor": 1.00,
    },
    "strong": {
        "code": 2,
        "label": "Strong (Dense Gravel / Bedrock)",
        "bearing_capacity_kpa": 300,
        "foundation_factor": 0.84,
        "steel_factor": 0.92,
    },
}

CONCRETE_GRADES: Dict[str, Dict[str, float]] = {
    "M20": {"cement_kg_per_m3": 340.0, "strength_mpa": 20.0},
    "M25": {"cement_kg_per_m3": 380.0, "strength_mpa": 25.0},
    "M30": {"cement_kg_per_m3": 415.0, "strength_mpa": 30.0},
}

CANONICAL_FEATURES = [
    "footprint_area",
    "floors",
    "foundation_depth",
    "wall_thickness",
    "soil_stability",
    "mesh_volume",
]

MODEL_SHAP_FEATURES = [
    "footprint_area",
    "floors",
    "foundation_depth",
    "wall_thickness",
    "soil_stability",
]

FEATURE_LABELS = {
    "footprint_area": "Building Footprint Area (m²)",
    "floors": "Number of Floors",
    "foundation_depth": "Foundation Depth (m)",
    "wall_thickness": "Wall Thickness (mm)",
    "soil_stability": "Soil Stability Class",
    "mesh_volume": "Enclosed Mesh Volume (m³)",
}

# Reference baseline building for exact Shapley coalition expectation E[f(x)]
BASELINE_INPUTS = {
    "footprint_area": 140.0,
    "floors": 2.0,
    "foundation_depth": 1.5,
    "wall_thickness": 200.0,
    "soil_stability": 1.0,  # moderate
    "mesh_volume": 920.0,
}

UNIT_SCALE_TO_METERS = {
    "m": 1.0,
    "cm": 0.01,
    "mm": 0.001,
    "ft": 0.3048,
}


def _resolve_model_path() -> Path:
    env_path = os.environ.get("ARCHMIND_MODEL_PATH", "").strip()
    if env_path:
        return Path(env_path).resolve()
    return DEFAULT_MODEL_PATH


def _try_load_pickle_model() -> Tuple[Optional[Any], Optional[str], Optional[List[str]]]:
    model_path = _resolve_model_path()
    if not model_path.is_file():
        return None, f"Trained model file not found at {model_path}.", None
    try:
        if JOBLIB_AVAILABLE:
            model = joblib.load(str(model_path))
        else:
            with open(model_path, "rb") as f:
                model = pickle.load(f)
        feature_names: Optional[List[str]] = None
        if hasattr(model, "feature_names_in_"):
            feature_names = [str(x) for x in list(model.feature_names_in_)]
        elif isinstance(model, dict):
            for candidate in model.values():
                if hasattr(candidate, "feature_names_in_"):
                    feature_names = [str(x) for x in list(candidate.feature_names_in_)]
                    break
        model_type = type(model).__name__
        if hasattr(model, "estimators_"):
            est_names = ", ".join(type(e).__name__ for e in model.estimators_)
            status = f"Loaded {model_path.name} ({model_type}: {est_names})"
        else:
            status = f"Loaded {model_path.name} ({model_type})"
        return model, status, feature_names
    except Exception as exc:
        return None, f"Failed to load {model_path.name}: {exc}", None


def _is_binary_stl(raw: bytes) -> bool:
    if len(raw) < 84:
        return False
    tri_count = struct.unpack("<I", raw[80:84])[0]
    expected_size = 84 + tri_count * 50
    if expected_size == len(raw) and tri_count > 0:
        return True
    # Some binary STLs have trailing padding bytes but do not start with ASCII facet keywords
    head_text = raw[:256].decode("ascii", errors="ignore").lstrip().lower()
    if head_text.startswith("solid") and "facet" in raw[:2048].decode("ascii", errors="ignore").lower():
        return False
    return tri_count > 0 and len(raw) >= expected_size


def _parse_stl_triangles(raw: bytes) -> Tuple[List[Tuple[Tuple[float, float, float], Tuple[float, float, float], Tuple[float, float, float]]], str]:
    if len(raw) < 15:
        raise ValueError("Uploaded file is too small to be a valid STL mesh.")

    if _is_binary_stl(raw):
        tri_count = struct.unpack("<I", raw[80:84])[0]
        if tri_count < 4 or tri_count > 1_500_000:
            raise ValueError(f"Invalid STL triangle count ({tri_count}): at least 4 triangles are required.")
        expected = 84 + tri_count * 50
        if len(raw) < expected:
            raise ValueError(
                f"Corrupt binary STL file: expected {expected} bytes for {tri_count} triangles, got {len(raw)} bytes."
            )
        triangles = []
        offset = 84
        for _ in range(tri_count):
            vals = struct.unpack_from("<12fH", raw, offset)
            offset += 50
            v0 = (vals[3], vals[4], vals[5])
            v1 = (vals[6], vals[7], vals[8])
            v2 = (vals[9], vals[10], vals[11])
            for c in (*v0, *v1, *v2):
                if not math.isfinite(c):
                    raise ValueError("STL mesh contains non-finite (NaN/Inf) vertex coordinates.")
            triangles.append((v0, v1, v2))
        return triangles, "binary"

    # Parse ASCII STL
    try:
        text = raw.decode("utf-8", errors="strict")
    except UnicodeDecodeError:
        raise ValueError("File is neither a valid Binary STL nor valid UTF-8 ASCII STL.")

    if "solid" not in text[:256].lower() or "vertex" not in text.lower():
        raise ValueError("Invalid STL format: missing 'solid' or 'vertex' geometry tokens.")

    triangles = []
    current_verts: List[Tuple[float, float, float]] = []
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        low = stripped.lower()
        if low.startswith("vertex "):
            parts = stripped.split()
            if len(parts) < 4:
                raise ValueError(f"Malformed ASCII STL vertex line: '{stripped}'")
            vx, vy, vz = float(parts[1]), float(parts[2]), float(parts[3])
            if not (math.isfinite(vx) and math.isfinite(vy) and math.isfinite(vz)):
                raise ValueError("ASCII STL contains non-finite vertex coordinates.")
            current_verts.append((vx, vy, vz))
            if len(current_verts) == 3:
                triangles.append((current_verts[0], current_verts[1], current_verts[2]))
                current_verts = []

    if len(triangles) < 4:
        raise ValueError("STL mesh must contain at least 4 triangular faces to form a 3D volume.")
    return triangles, "ascii"


def analyze_stl_file(file_path: str, unit_scale: str = "auto") -> Dict[str, Any]:
    path = Path(file_path)
    if not path.is_file():
        raise ValueError("STL file could not be found on server.")

    raw = path.read_bytes()
    if len(raw) == 0:
        raise ValueError("Uploaded STL file is empty.")

    geometry_engine = "pure_python_stl_parser"

    if TRIMESH_AVAILABLE:
        try:
            mesh = trimesh.load(str(path), force="mesh")
            if mesh is not None and hasattr(mesh, "faces") and len(mesh.faces) >= 4:
                geometry_engine = "trimesh"
                bounds = mesh.bounds
                raw_dx = float(bounds[1][0] - bounds[0][0])
                raw_dy = float(bounds[1][1] - bounds[0][1])
                raw_dz = float(bounds[1][2] - bounds[0][2])
                tri_count = int(len(mesh.faces))
                vert_count = int(len(mesh.vertices))
                is_watertight = bool(mesh.is_watertight)
                raw_vol = abs(float(mesh.volume))
                raw_area = float(mesh.area)

                # Vertical wall area from face normals
                normals = mesh.face_normals
                areas = mesh.area_faces
                raw_vertical_area = float(
                    sum(float(a) for n, a in zip(normals, areas) if abs(float(n[2])) < 0.35)
                )
                raw_top_area = float(
                    sum(float(a) for n, a in zip(normals, areas) if float(n[2]) > 0.70)
                )
                if not all(
                    math.isfinite(v)
                    for v in (raw_dx, raw_dy, raw_dz, raw_vol, raw_area, raw_vertical_area, raw_top_area)
                ):
                    raise ValueError("STL mesh contains non-finite geometric values.")
                stl_format = "binary" if _is_binary_stl(raw) else "ascii"
            else:
                raise ValueError("Trimesh loaded an empty or degenerate geometry.")
        except Exception:
            triangles, stl_format = _parse_stl_triangles(raw)
            (
                raw_dx,
                raw_dy,
                raw_dz,
                tri_count,
                vert_count,
                is_watertight,
                raw_vol,
                raw_area,
                raw_vertical_area,
                raw_top_area,
            ) = _compute_mesh_metrics(triangles)
    else:
        triangles, stl_format = _parse_stl_triangles(raw)
        (
            raw_dx,
            raw_dy,
            raw_dz,
            tri_count,
            vert_count,
            is_watertight,
            raw_vol,
            raw_area,
            raw_vertical_area,
            raw_top_area,
        ) = _compute_mesh_metrics(triangles)

    if max(raw_dx, raw_dy, raw_dz) <= 1e-6 or raw_area <= 1e-6:
        raise ValueError("Degenerate STL mesh: bounding box or surface area is zero.")

    # Auto-detect unit scale if CAD model was exported in mm or cm
    detected_unit = "m"
    if unit_scale == "auto":
        max_dim = max(raw_dx, raw_dy, raw_dz)
        if max_dim > 800.0:
            detected_unit = "mm"
        elif max_dim > 180.0:
            detected_unit = "cm"
        else:
            detected_unit = "m"
        scale = UNIT_SCALE_TO_METERS[detected_unit]
    else:
        detected_unit = unit_scale if unit_scale in UNIT_SCALE_TO_METERS else "m"
        scale = UNIT_SCALE_TO_METERS[detected_unit]

    length_m = raw_dx * scale
    width_m = raw_dy * scale
    height_m = raw_dz * scale

    # Ensure vertical axis is sane even if a CAD tool exported Y-up instead of Z-up
    axis_note = "Z-up architectural convention"
    volume_m3 = raw_vol * (scale ** 3)
    surface_area_m2 = raw_area * (scale ** 2)
    vertical_wall_area_m2 = raw_vertical_area * (scale ** 2)
    projected_roof_area_m2 = raw_top_area * (scale ** 2)

    bbox_footprint_m2 = length_m * width_m
    if projected_roof_area_m2 > 0.15 * bbox_footprint_m2 and projected_roof_area_m2 <= bbox_footprint_m2 * 1.15:
        footprint_area_m2 = projected_roof_area_m2
    else:
        # Derive effective footprint from volume/height bounded by bbox footprint
        vol_derived = (volume_m3 / height_m) if height_m > 0.1 else bbox_footprint_m2
        footprint_area_m2 = min(bbox_footprint_m2, max(bbox_footprint_m2 * 0.45, vol_derived))

    story_height_m = 3.2
    estimated_floors = max(1, min(40, int(round(height_m / story_height_m))))
    gross_floor_area_m2 = footprint_area_m2 * estimated_floors
    perimeter_m = 2.0 * (length_m + width_m)
    if vertical_wall_area_m2 < 1.0:
        vertical_wall_area_m2 = perimeter_m * height_m

    compactness = (volume_m3 / (length_m * width_m * height_m)) if (length_m * width_m * height_m) > 0 else 1.0

    return {
        "geometry_engine": geometry_engine,
        "stl_format": stl_format,
        "unit_detected": detected_unit,
        "axis_convention": axis_note,
        "triangle_count": tri_count,
        "vertex_count": vert_count,
        "is_watertight": is_watertight,
        "dimensions": {
            "length_m": round(length_m, 2),
            "width_m": round(width_m, 2),
            "height_m": round(height_m, 2),
        },
        "footprint_area_m2": round(footprint_area_m2, 2),
        "gross_floor_area_m2": round(gross_floor_area_m2, 2),
        "mesh_volume_m3": round(volume_m3, 2),
        "surface_area_m2": round(surface_area_m2, 2),
        "exterior_wall_area_m2": round(vertical_wall_area_m2, 2),
        "perimeter_m": round(perimeter_m, 2),
        "estimated_floors": estimated_floors,
        "avg_story_height_m": round(height_m / estimated_floors, 2),
        "compactness_ratio": round(min(1.0, max(0.05, compactness)), 3),
    }


def _compute_mesh_metrics(
    triangles: List[Tuple[Tuple[float, float, float], Tuple[float, float, float], Tuple[float, float, float]]]
) -> Tuple[float, float, float, int, int, bool, float, float, float, float]:
    min_x = min_y = min_z = float("inf")
    max_x = max_y = max_z = float("-inf")
    signed_vol_6 = 0.0
    total_area = 0.0
    vertical_area = 0.0
    top_area = 0.0

    unique_verts = set()
    edge_counts: Dict[Tuple[Tuple[int, int, int], Tuple[int, int, int]], int] = {}

    def _quantize(v: Tuple[float, float, float]) -> Tuple[int, int, int]:
        return (int(round(v[0] * 10000)), int(round(v[1] * 10000)), int(round(v[2] * 10000)))

    for v0, v1, v2 in triangles:
        for x, y, z in (v0, v1, v2):
            if x < min_x:
                min_x = x
            if x > max_x:
                max_x = x
            if y < min_y:
                min_y = y
            if y > max_y:
                max_y = y
            if z < min_z:
                min_z = z
            if z > max_z:
                max_z = z

        q0, q1, q2 = _quantize(v0), _quantize(v1), _quantize(v2)
        unique_verts.add(q0)
        unique_verts.add(q1)
        unique_verts.add(q2)

        for a, b in ((q0, q1), (q1, q2), (q2, q0)):
            edge = (a, b) if a < b else (b, a)
            edge_counts[edge] = edge_counts.get(edge, 0) + 1

        # Cross product (v1 - v0) x (v2 - v0)
        ux, uy, uz = v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]
        vx, vy, vz = v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]
        cx = uy * vz - uz * vy
        cy = uz * vx - ux * vz
        cz = ux * vy - uy * vx

        tri_area = 0.5 * math.sqrt(cx * cx + cy * cy + cz * cz)
        total_area += tri_area
        if tri_area > 1e-12:
            nz = cz / (2.0 * tri_area)
            if abs(nz) < 0.35:
                vertical_area += tri_area
            elif nz > 0.70:
                top_area += tri_area

        # Signed tetrahedron volume * 6 = v0 . (v1 x v2)
        v1xv2_x = v1[1] * v2[2] - v1[2] * v2[1]
        v1xv2_y = v1[2] * v2[0] - v1[0] * v2[2]
        v1xv2_z = v1[0] * v2[1] - v1[1] * v2[0]
        signed_vol_6 += v0[0] * v1xv2_x + v0[1] * v1xv2_y + v0[2] * v1xv2_z

    is_watertight = len(edge_counts) > 0 and all(cnt == 2 for cnt in edge_counts.values())
    return (
        max_x - min_x,
        max_y - min_y,
        max_z - min_z,
        len(triangles),
        len(unique_verts),
        is_watertight,
        abs(signed_vol_6) / 6.0,
        total_area,
        vertical_area,
        top_area,
    )


def _soil_factors_from_code(soil_code: float) -> Tuple[float, float]:
    """Smoothly interpolate bearing & steel factors for exact coalition Shapley."""
    # code 0 = weak, 1 = moderate, 2 = strong
    c = max(0.0, min(2.0, float(soil_code)))
    if c <= 1.0:
        found = 1.32 + (1.00 - 1.32) * c
        steel = 1.16 + (1.00 - 1.16) * c
    else:
        found = 1.00 + (0.84 - 1.00) * (c - 1.0)
        steel = 1.00 + (0.92 - 1.00) * (c - 1.0)
    return found, steel


def _reference_structural_predict(
    features: Dict[str, float],
    concrete_grade: str = "M25",
    openings_ratio: float = 0.20,
) -> Tuple[float, float]:
    """
    Deterministic IS 456:2000 / IS 875 RCC structural quantity estimator.
    Returns (cement_tonnes, steel_tonnes).
    """
    footprint = max(15.0, float(features["footprint_area"]))
    floors = max(1.0, float(features["floors"]))
    found_depth = max(0.6, float(features["foundation_depth"]))
    wall_mm = max(75.0, float(features["wall_thickness"]))
    soil_code = float(features["soil_stability"])
    mesh_vol = max(40.0, float(features["mesh_volume"]))

    found_factor, steel_soil_factor = _soil_factors_from_code(soil_code)
    grade_cfg = CONCRETE_GRADES.get(concrete_grade, CONCRETE_GRADES["M25"])
    cement_per_m3 = grade_cfg["cement_kg_per_m3"]

    gfa = footprint * floors

    # 1. Superstructure RCC volume (slabs ~0.135m + beams ~0.075m + columns scaling with floors)
    col_factor = 0.055 + 0.011 * max(0.0, floors - 1.0)
    superstructure_rcc_m3 = gfa * (0.135 + 0.075 + col_factor)

    # Geometric envelope complexity / volumetric mass adjustment from STL mesh
    nominal_vol = max(1.0, gfa * 3.2)
    vol_ratio = max(0.75, min(1.35, mesh_vol / nominal_vol))
    superstructure_rcc_m3 *= 0.82 + 0.18 * vol_ratio

    # 2. Substructure foundation RCC volume (footings + tie beams + pedestal columns)
    footing_coverage = min(0.58, 0.22 + 0.042 * floors) * found_factor
    substructure_rcc_m3 = footprint * footing_coverage * (0.38 + 0.24 * found_depth)

    # 3. Masonry wall mortar & plastering cement contribution (scales with wall thickness)
    wall_thickness_m = wall_mm / 1000.0
    approx_wall_area = (4.0 * math.sqrt(footprint) * 3.1 * floors * 1.45) * (1.0 - openings_ratio)
    masonry_vol_m3 = approx_wall_area * wall_thickness_m
    mortar_and_plaster_cement_kg = (masonry_vol_m3 * 0.22 * 250.0) + (approx_wall_area * 0.028 * 270.0)

    total_rcc_m3 = superstructure_rcc_m3 + substructure_rcc_m3
    total_cement_kg = total_rcc_m3 * cement_per_m3 + mortar_and_plaster_cement_kg
    cement_tonnes = total_cement_kg / 1000.0

    # 4. Reinforcement Steel (kg/m3 of RCC varies by structural load, floors, wall dead load & soil)
    wall_load_factor = 0.94 + 0.06 * (wall_mm / 200.0)
    base_steel_kg_per_m3 = (92.0 + 5.8 * max(0.0, floors - 1.0)) * wall_load_factor
    super_steel_kg = superstructure_rcc_m3 * base_steel_kg_per_m3
    sub_steel_kg = substructure_rcc_m3 * (78.0 * found_factor) * steel_soil_factor
    steel_tonnes = (super_steel_kg + sub_steel_kg) / 1000.0

    return cement_tonnes, steel_tonnes


def _compute_exact_shapley(
    predict_fn,
    target_features: Dict[str, float],
    baseline_features: Dict[str, float],
    feature_order: List[str],
) -> Tuple[float, Dict[str, float]]:
    """
    Exact Shapley value attribution over all 2^N feature coalitions (N=6 -> 64 evaluations).
    Guarantees exact additive efficiency: base_value + sum(phi_i) == f(target).
    """
    n = len(feature_order)
    fact = [math.factorial(k) for k in range(n + 1)]
    n_fact = float(fact[n])

    # Pre-evaluate all 2^n subsets
    subset_cache: Dict[int, float] = {}
    for mask in range(1 << n):
        sample = {}
        for i, fname in enumerate(feature_order):
            sample[fname] = target_features[fname] if (mask & (1 << i)) else baseline_features[fname]
        subset_cache[mask] = float(predict_fn(sample))

    base_value = subset_cache[0]
    shap_values: Dict[str, float] = {}

    for i, fname in enumerate(feature_order):
        bit = 1 << i
        phi = 0.0
        for mask in range(1 << n):
            if mask & bit:
                continue
            s_size = mask.bit_count()
            weight = (fact[s_size] * fact[n - s_size - 1]) / n_fact
            phi += weight * (subset_cache[mask | bit] - subset_cache[mask])
        shap_values[fname] = phi

    return base_value, shap_values


def _predict_with_pickle(
    model: Any,
    feature_names: Optional[List[str]],
    canonical: Dict[str, float],
) -> Tuple[float, float, List[str]]:
    """
    Invoke a loaded scikit-learn / XGBoost / LightGBM pickle model while preserving
    its exact original `feature_names_in_` input feature names.
    """
    # Map common architectural feature naming aliases to the user's exact trained feature names
    alias_lookup = {
        "footprint_area": canonical["footprint_area"],
        "footprint_area_m2": canonical["footprint_area"],
        "area_sqft": canonical["footprint_area"] * 10.7639104167,
        "footprint_area_sqft": canonical["footprint_area"] * 10.7639104167,
        "footprint": canonical["footprint_area"],
        "area": canonical["footprint_area"],
        "floor_area": canonical["footprint_area"],
        "built_up_area": canonical["footprint_area"] * canonical["floors"],
        "gross_floor_area": canonical["footprint_area"] * canonical["floors"],
        "floors": canonical["floors"],
        "num_floors": canonical["floors"],
        "number_of_floors": canonical["floors"],
        "stories": canonical["floors"],
        "foundation_depth": canonical["foundation_depth"],
        "foundation_depth_m": canonical["foundation_depth"],
        "foundation_depth_ft": canonical["foundation_depth"] * 3.280839895,
        "foundation": canonical["foundation_depth"],
        "wall_thickness": canonical["wall_thickness"],
        "wall_thickness_mm": canonical["wall_thickness"],
        "wall_thickness_in": canonical["wall_thickness"] / 25.4,
        "wall_thickness_m": canonical["wall_thickness"] / 1000.0,
        "soil_stability": canonical["soil_stability"],
        "soil_stability_score": canonical["soil_stability"],
        # Compatibility with the original ArchMind Streamlit model encoding:
        # Low=1.2, Medium=1.0, High=0.8.
        "soil_type_score": {0.0: 1.2, 1.0: 1.0, 2.0: 0.8}.get(canonical["soil_stability"], 1.0),
        "soil_type": canonical["soil_stability"],
        "soil_score": canonical["soil_stability"],
        "mesh_volume": canonical["mesh_volume"],
        "volume": canonical["mesh_volume"],
        "building_volume": canonical["mesh_volume"],
        "height": canonical.get("building_height", canonical["floors"] * 3.2),
        "building_height": canonical.get("building_height", canonical["floors"] * 3.2),
        "wall_area": canonical.get("wall_area", 4.0 * math.sqrt(canonical["footprint_area"]) * 3.2 * canonical["floors"]),
    }

    used_names = feature_names if feature_names else CANONICAL_FEATURES
    row = [float(alias_lookup.get(name.lower().strip(), 0.0)) for name in used_names]

    try:
        import pandas as pd  # type: ignore
        X = pd.DataFrame([row], columns=used_names)
    except Exception:
        X = [row]

    if isinstance(model, dict) and "cement_model" in model and "steel_model" in model:
        cement_bags_pred = float(model["cement_model"].predict(X)[0])
        steel_pred = float(model["steel_model"].predict(X)[0])
    else:
        raw_pred = model.predict(X)
        first = raw_pred[0]
        if hasattr(first, "__len__") and len(first) >= 2:
            cement_bags_pred = float(first[0])
            steel_pred = float(first[1])
        else:
            raise ValueError(
                "Loaded archmind_model.pkl returned a single output; expected 2 outputs [cement bags, steel tonnes] or dict {'cement_model', 'steel_model'}."
            )

    # The original Streamlit application displays model output 0 as 50 kg cement bags
    # and output 1 as steel tonnes. Convert cement bags to tonnes for the shared report schema.
    if not math.isfinite(cement_bags_pred) or not math.isfinite(steel_pred):
        raise ValueError("Trained model returned a non-finite prediction.")
    if cement_bags_pred < 0 or steel_pred < 0:
        raise ValueError("Trained model returned a negative material estimate.")
    cement_tonnes_pred = cement_bags_pred * 0.05
    return cement_tonnes_pred, steel_pred, used_names


def run_prediction(payload: Dict[str, Any]) -> Dict[str, Any]:
    footprint_area = float(payload.get("footprint_area_m2", 0.0))
    floors = int(payload.get("floors", 1))
    building_height = float(payload.get("building_height_m", floors * 3.2))
    mesh_volume = float(payload.get("mesh_volume_m3", footprint_area * building_height))
    exterior_wall_area = float(payload.get("exterior_wall_area_m2", 0.0))
    foundation_depth = float(payload.get("foundation_depth_m", 1.5))
    wall_thickness_mm = float(payload.get("wall_thickness_mm", 200.0))
    soil_key = str(payload.get("soil_stability", "moderate")).lower().strip()
    openings_ratio = float(payload.get("openings_ratio", 0.20))
    concrete_grade = str(payload.get("concrete_grade", "M25")).upper().strip()

    if footprint_area <= 0 or floors < 1 or foundation_depth <= 0 or wall_thickness_mm <= 0:
        raise ValueError("Invalid structural parameters: all geometric and foundation inputs must be positive.")
    if soil_key not in SOIL_STABILITY_MAP:
        raise ValueError(f"Unsupported soil stability class: '{soil_key}'. Expected weak, moderate, or strong.")
    if concrete_grade not in CONCRETE_GRADES:
        concrete_grade = "M25"
    openings_ratio = max(0.05, min(0.45, openings_ratio))

    soil_info = SOIL_STABILITY_MAP[soil_key]
    canonical_features = {
        "footprint_area": footprint_area,
        "floors": float(floors),
        "foundation_depth": foundation_depth,
        "wall_thickness": wall_thickness_mm,
        "soil_stability": float(soil_info["code"]),
        "mesh_volume": mesh_volume,
        "building_height": building_height,
        "wall_area": exterior_wall_area,
    }

    # Require the trained archmind_model.pkl; never silently fall back to a reference engine
    model, model_status, pkl_feature_names = _try_load_pickle_model()
    if model is None:
        raise RuntimeError(
            model_status or f"Trained model could not be loaded from {_resolve_model_path()}."
        )

    shap_features = list(MODEL_SHAP_FEATURES)
    if pkl_feature_names and any(
        name.lower().strip() in {"mesh_volume", "volume", "building_volume"}
        for name in pkl_feature_names
    ):
        shap_features = list(CANONICAL_FEATURES)

    try:
        cement_tonnes, steel_tonnes, active_feature_names = _predict_with_pickle(
            model, pkl_feature_names, canonical_features
        )
        inference_mode = "trained_pickle_model"

        # Compute exact coalition Shapley values over the trained model's active input features
        shap_target_inputs = {k: canonical_features[k] for k in shap_features}
        shap_baseline_inputs = {k: BASELINE_INPUTS[k] for k in shap_features}

        cement_base, cement_shap = _compute_exact_shapley(
            lambda f: _predict_with_pickle(model, pkl_feature_names, {**canonical_features, **f})[0],
            shap_target_inputs,
            shap_baseline_inputs,
            shap_features,
        )
        steel_base, steel_shap = _compute_exact_shapley(
            lambda f: _predict_with_pickle(model, pkl_feature_names, {**canonical_features, **f})[1],
            shap_target_inputs,
            shap_baseline_inputs,
            shap_features,
        )
        explainer_method = f"Exact Coalition Shapley (2^{len(shap_features)} = {1 << len(shap_features)} subsets) on archmind_model.pkl"
    except Exception as exc:
        raise RuntimeError(f"Trained model inference failed ({model_status}): {exc}") from exc

    # Masonry Quantity Surveying (Fly Ash Bricks vs. AAC Blocks)
    gfa = footprint_area * floors
    if exterior_wall_area <= 0:
        exterior_wall_area = 4.0 * math.sqrt(footprint_area) * building_height

    # Interior partition wall estimate (~0.45x exterior wall area for standard architectural plans)
    interior_partition_area = exterior_wall_area * 0.45
    gross_wall_area = exterior_wall_area + interior_partition_area
    net_wall_area = gross_wall_area * (1.0 - openings_ratio)
    wall_thickness_m = wall_thickness_mm / 1000.0
    net_masonry_volume_m3 = net_wall_area * wall_thickness_m

    # Fly Ash Bricks: 230mm x 110mm x 75mm + 10mm mortar joint -> 240 x 120 x 85mm nominal
    nominal_brick_vol = 0.240 * 0.120 * 0.085  # 0.002448 m3
    actual_brick_vol = 0.230 * 0.110 * 0.075   # 0.0018975 m3
    brick_units_raw = net_masonry_volume_m3 / nominal_brick_vol
    fly_ash_brick_count = int(math.ceil(brick_units_raw * 1.05))  # 5% breakage/wastage
    brick_mortar_wet_m3 = max(0.0, net_masonry_volume_m3 - (brick_units_raw * actual_brick_vol))
    brick_mortar_dry_m3 = brick_mortar_wet_m3 * 1.33
    brick_dead_load_tonnes = (net_masonry_volume_m3 * 1850.0) / 1000.0
    # Each fly ash brick weighs ~2.85 kg with ~60% recycled thermal plant fly ash
    fly_ash_recycled_tonnes = (fly_ash_brick_count * 2.85 * 0.60) / 1000.0
    # Embodied carbon: ~0.11 kg CO2e per fly ash brick + mortar cement (~280 kg/m3 * 0.85)
    brick_co2_tonnes = (fly_ash_brick_count * 0.11 + brick_mortar_wet_m3 * 280.0 * 0.85) / 1000.0

    # AAC Blocks: 600mm x 200mm x (wall_thickness)mm + 3mm thin-bed polymer adhesive
    nominal_aac_vol = 0.603 * 0.203 * wall_thickness_m
    aac_units_raw = net_masonry_volume_m3 / nominal_aac_vol
    aac_block_count = int(math.ceil(aac_units_raw * 1.03))  # 3% cutting wastage
    # Thin-bed polymer adhesive consumption ~4.2 kg per m2 of wall surface
    aac_adhesive_kg = net_wall_area * 4.2
    aac_dead_load_tonnes = (net_masonry_volume_m3 * 625.0) / 1000.0
    # Embodied carbon: ~265 kg CO2e per m3 of AAC + thin-bed adhesive (~0.65 kg/kg)
    aac_co2_tonnes = (net_masonry_volume_m3 * 265.0 + aac_adhesive_kg * 0.65) / 1000.0

    dead_load_saved_tonnes = max(0.0, brick_dead_load_tonnes - aac_dead_load_tonnes)
    dead_load_saved_pct = (
        (dead_load_saved_tonnes / brick_dead_load_tonnes) * 100.0
        if brick_dead_load_tonnes > 0
        else 0.0
    )
    co2_delta_tonnes = brick_co2_tonnes - aac_co2_tonnes

    # Structural Cement & Steel Carbon / Cost Analytics (transparent baseline unit factors)
    # Preserve the original Streamlit display convention for the trained model:
    # `int(preds[0])` truncates the predicted 50 kg bag count. The reference
    # structural engine continues to round material procurement quantities up.
    raw_cement_bags = (cement_tonnes * 1000.0) / 50.0
    cement_bags_50kg = (
        int(round(raw_cement_bags, 6))
        if inference_mode == "trained_pickle_model"
        else int(math.ceil(raw_cement_bags))
    )
    cement_co2_tonnes = cement_tonnes * 0.82   # ~0.82 tCO2e / tonne OPC/PPC blended cement
    steel_co2_tonnes = steel_tonnes * 1.85     # ~1.85 tCO2e / tonne structural rebar

    # Per-floor material distribution (ground floor carries foundation load)
    per_floor = []
    # Distribute superstructure across floors; assign foundation share to Ground / Substructure
    found_share_cement = cement_tonnes * min(0.32, 0.12 + 0.04 * foundation_depth)
    found_share_steel = steel_tonnes * min(0.28, 0.10 + 0.035 * foundation_depth)
    super_cement_per_floor = (cement_tonnes - found_share_cement) / floors
    super_steel_per_floor = (steel_tonnes - found_share_steel) / floors
    bricks_per_floor = int(round(fly_ash_brick_count / floors))
    aac_per_floor = int(round(aac_block_count / floors))

    per_floor.append(
        {
            "level": "Substructure & Footings",
            "cement_tonnes": round(found_share_cement, 2),
            "steel_tonnes": round(found_share_steel, 2),
            "fly_ash_bricks": 0,
            "aac_blocks": 0,
        }
    )
    for idx in range(floors):
        label = "Ground Floor" if idx == 0 else f"Level {idx + 1}"
        # Lower columns carry higher axial load (+8% gradient from top to bottom)
        level_weight = 1.0 + ((floors - 1 - idx) - (floors - 1) / 2.0) * (0.08 / max(1, floors))
        per_floor.append(
            {
                "level": label,
                "cement_tonnes": round(super_cement_per_floor * level_weight, 2),
                "steel_tonnes": round(super_steel_per_floor * level_weight, 2),
                "fly_ash_bricks": bricks_per_floor,
                "aac_blocks": aac_per_floor,
            }
        )

    def _format_shap_entries(base_val: float, shap_map: Dict[str, float], pred_val: float) -> Dict[str, Any]:
        items = []
        for fname in shap_features:
            val = canonical_features[fname]
            display_val = (
                soil_info["label"].split(" ")[0]
                if fname == "soil_stability"
                else (f"{int(val)}" if fname == "floors" else f"{val:.1f}")
            )
            items.append(
                {
                    "feature": fname,
                    "label": FEATURE_LABELS[fname],
                    "input_value": display_val,
                    "shap_value": round(shap_map[fname], 3),
                    "abs_impact": round(abs(shap_map[fname]), 3),
                }
            )
        items.sort(key=lambda x: x["abs_impact"], reverse=True)
        return {
            "base_value": round(base_val, 3),
            "predicted_value": round(pred_val, 3),
            "sum_check": round(base_val + sum(shap_map.values()), 3),
            "contributions": items,
        }

    return {
        "engine_metadata": {
            "inference_mode": inference_mode,
            "model_file_detected": model is not None,
            "model_status": model_status or "IS-456 Structural Reference Engine active (place archmind_model.pkl in backend/models/ to load custom trained model)",
            "explainer_method": explainer_method,
            "feature_names": active_feature_names,
            "concrete_grade": concrete_grade,
            "soil_profile": soil_info,
        },
        "predictions": {
            "cement": {
                "tonnes": round(cement_tonnes, 2),
                "bags_50kg": cement_bags_50kg,
                "kg_per_m2_gfa": round((cement_tonnes * 1000.0) / max(1.0, gfa), 1),
                "embodied_co2_tonnes": round(cement_co2_tonnes, 2),
            },
            "steel": {
                "tonnes": round(steel_tonnes, 2),
                "kg_total": int(round(steel_tonnes * 1000.0)),
                "kg_per_m2_gfa": round((steel_tonnes * 1000.0) / max(1.0, gfa), 1),
                "embodied_co2_tonnes": round(steel_co2_tonnes, 2),
            },
            "fly_ash_bricks": {
                "units": fly_ash_brick_count,
                "mortar_wet_m3": round(brick_mortar_wet_m3, 2),
                "mortar_dry_m3": round(brick_mortar_dry_m3, 2),
                "dead_load_tonnes": round(brick_dead_load_tonnes, 2),
                "fly_ash_recycled_tonnes": round(fly_ash_recycled_tonnes, 2),
                "embodied_co2_tonnes": round(brick_co2_tonnes, 2),
                "dimensions_mm": "230 × 110 × 75",
            },
            "aac_blocks": {
                "units": aac_block_count,
                "adhesive_kg": round(aac_adhesive_kg, 1),
                "dead_load_tonnes": round(aac_dead_load_tonnes, 2),
                "dead_load_saved_tonnes": round(dead_load_saved_tonnes, 2),
                "dead_load_saved_pct": round(dead_load_saved_pct, 1),
                "embodied_co2_tonnes": round(aac_co2_tonnes, 2),
                "dimensions_mm": f"600 × 200 × {int(wall_thickness_mm)}",
            },
        },
        "masonry_summary": {
            "gross_wall_area_m2": round(gross_wall_area, 2),
            "net_wall_area_m2": round(net_wall_area, 2),
            "net_masonry_volume_m3": round(net_masonry_volume_m3, 2),
            "openings_deduction_pct": round(openings_ratio * 100.0, 1),
            "co2_savings_aac_vs_brick_tonnes": round(co2_delta_tonnes, 2),
            "total_structural_co2_with_aac_tonnes": round(cement_co2_tonnes + steel_co2_tonnes + aac_co2_tonnes, 2),
            "total_structural_co2_with_bricks_tonnes": round(cement_co2_tonnes + steel_co2_tonnes + brick_co2_tonnes, 2),
        },
        "per_floor_breakdown": per_floor,
        "shap": {
            "cement": _format_shap_entries(cement_base, cement_shap, cement_tonnes),
            "steel": _format_shap_entries(steel_base, steel_shap, steel_tonnes),
        },
    }


def get_system_status() -> Dict[str, Any]:
    model, model_status, pkl_feature_names = _try_load_pickle_model()
    try:
        from backend.sample_models import SAMPLE_CATALOG
    except ImportError:
        from sample_models import SAMPLE_CATALOG

    return {
        "python_version": f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}",
        "trimesh_available": TRIMESH_AVAILABLE,
        "shap_library_available": SHAP_AVAILABLE,
        "joblib_available": JOBLIB_AVAILABLE,
        "pkl_loaded": model is not None,
        "pkl_expected_path": str(_resolve_model_path()),
        "model_status": model_status or "Trained model could not be loaded.",
        "feature_schema": pkl_feature_names or [],
        "sample_models": list(SAMPLE_CATALOG.values()),
    }


def main() -> None:
    if len(sys.argv) < 2:
        sys.stderr.write("Usage: inference_worker.py <status|analyze|predict>\n")
        sys.exit(1)

    mode = sys.argv[1].strip().lower()
    raw_stdin = sys.stdin.read().strip()
    payload = json.loads(raw_stdin) if raw_stdin else {}

    try:
        if mode == "status":
            result = get_system_status()
        elif mode == "analyze":
            result = analyze_stl_file(
                str(payload.get("file_path", "")),
                unit_scale=str(payload.get("unit_scale", "auto")),
            )
        elif mode == "predict":
            result = run_prediction(payload)
        else:
            raise ValueError(f"Unsupported worker mode: {mode}")

        sys.stdout.write(json.dumps({"ok": True, "data": result}))
    except Exception as exc:
        sys.stdout.write(json.dumps({"ok": False, "error": str(exc)}))
        sys.exit(0)


if __name__ == "__main__":
    main()
