export type AppView = 'overview' | 'studio';

export type SoilStability = 'weak' | 'moderate' | 'strong';
export type ConcreteGrade = 'M20' | 'M25' | 'M30';
export type UnitScale = 'auto' | 'm' | 'cm' | 'mm' | 'ft';

export interface SampleModelInfo {
  id: string;
  name: string;
  category: string;
  filename: string;
  description: string;
  recommended_foundation_depth: number;
  recommended_wall_thickness: number;
  recommended_soil_stability: SoilStability;
}

export interface SystemStatus {
  python_version: string;
  trimesh_available: boolean;
  shap_library_available: boolean;
  joblib_available: boolean;
  pkl_loaded: boolean;
  pkl_expected_path: string;
  model_status: string;
  feature_schema: string[];
  sample_models: SampleModelInfo[];
}

export interface GeometryAnalysis {
  geometry_engine: string;
  stl_format: 'binary' | 'ascii';
  unit_detected: string;
  axis_convention: string;
  triangle_count: number;
  vertex_count: number;
  is_watertight: boolean;
  dimensions: {
    length_m: number;
    width_m: number;
    height_m: number;
  };
  footprint_area_m2: number;
  gross_floor_area_m2: number;
  mesh_volume_m3: number;
  surface_area_m2: number;
  exterior_wall_area_m2: number;
  perimeter_m: number;
  estimated_floors: number;
  avg_story_height_m: number;
  compactness_ratio: number;
}

export interface AnalyzeStlResponse {
  ok: boolean;
  filename: string;
  file_size_bytes: number;
  geometry: GeometryAnalysis;
  error?: string;
}

export interface StructuralConfig {
  floors: number;
  foundationDepthM: number;
  wallThicknessMm: number;
  soilStability: SoilStability;
  openingsRatio: number;
  concreteGrade: ConcreteGrade;
}

export interface ShapContribution {
  feature: string;
  label: string;
  input_value: string;
  shap_value: number;
  abs_impact: number;
}

export interface ShapExplanation {
  base_value: number;
  predicted_value: number;
  sum_check: number;
  contributions: ShapContribution[];
}

export interface FloorBreakdownItem {
  level: string;
  cement_tonnes: number;
  steel_tonnes: number;
  fly_ash_bricks: number;
  aac_blocks: number;
}

export interface PredictionResult {
  timestamp: string;
  engine_metadata: {
    inference_mode: 'trained_pickle_model' | 'reference_structural_engine';
    model_file_detected: boolean;
    model_status: string;
    explainer_method: string;
    feature_names: string[];
    concrete_grade: string;
    soil_profile: {
      code: number;
      label: string;
      bearing_capacity_kpa: number;
      foundation_factor: number;
      steel_factor: number;
    };
  };
  predictions: {
    cement: {
      tonnes: number;
      bags_50kg: number;
      kg_per_m2_gfa: number;
      embodied_co2_tonnes: number;
    };
    steel: {
      tonnes: number;
      kg_total: number;
      kg_per_m2_gfa: number;
      embodied_co2_tonnes: number;
    };
    fly_ash_bricks: {
      units: number;
      mortar_wet_m3: number;
      mortar_dry_m3: number;
      dead_load_tonnes: number;
      fly_ash_recycled_tonnes: number;
      embodied_co2_tonnes: number;
      dimensions_mm: string;
    };
    aac_blocks: {
      units: number;
      adhesive_kg: number;
      dead_load_tonnes: number;
      dead_load_saved_tonnes: number;
      dead_load_saved_pct: number;
      embodied_co2_tonnes: number;
      dimensions_mm: string;
    };
  };
  masonry_summary: {
    gross_wall_area_m2: number;
    net_wall_area_m2: number;
    net_masonry_volume_m3: number;
    openings_deduction_pct: number;
    co2_savings_aac_vs_brick_tonnes: number;
    total_structural_co2_with_aac_tonnes: number;
    total_structural_co2_with_bricks_tonnes: number;
  };
  per_floor_breakdown: FloorBreakdownItem[];
  shap: {
    cement: ShapExplanation;
    steel: ShapExplanation;
  };
}
