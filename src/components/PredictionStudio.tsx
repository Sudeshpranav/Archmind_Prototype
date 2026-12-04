import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  Box,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Play,
  Upload,
} from 'lucide-react';
import type {
  AnalyzeStlResponse,
  ConcreteGrade,
  GeometryAnalysis,
  PredictionResult,
  SampleModelInfo,
  SoilStability,
  StructuralConfig,
  SystemStatus,
  UnitScale,
} from '../types/archmind';
import {
  downloadCsvBoq,
  downloadHtmlEngineeringReport,
  downloadJsonReport,
} from '../utils/reportExport';
import { ShapAnalyticsPanel } from './ShapAnalyticsPanel';
import { ScrollReveal, StaggerContainer, StaggerItem } from './ScrollReveal';
import { StlViewport3D } from './StlViewport3D';

interface PredictionStudioProps {
  systemStatus: SystemStatus | null;
}

const WALL_THICKNESS_OPTIONS = [100, 150, 200, 230, 300];
const CONCRETE_GRADES: ConcreteGrade[] = ['M20', 'M25', 'M30'];
const SOIL_OPTIONS: { id: SoilStability; label: string; detail: string }[] = [
  { id: 'weak', label: 'Weak', detail: 'Soft clay · ~100 kPa' },
  { id: 'moderate', label: 'Moderate', detail: 'Sandy loam · ~180 kPa' },
  { id: 'strong', label: 'Strong', detail: 'Dense gravel · ~300 kPa' },
];

const FALLBACK_SAMPLES: SampleModelInfo[] = [
  {
    id: 'courtyard_villa',
    name: 'Courtyard Residence (G+1)',
    category: 'Residential',
    filename: 'archmind_courtyard_residence.stl',
    description: 'Two-story L-plan concrete residence with upper wing and roof parapet.',
    recommended_foundation_depth: 1.6,
    recommended_wall_thickness: 200,
    recommended_soil_stability: 'moderate',
  },
  {
    id: 'midrise_tower',
    name: 'Commercial Mid-Rise (G+4)',
    category: 'Commercial',
    filename: 'archmind_commercial_midrise.stl',
    description: 'Five-story structural frame with ground podium and rooftop mechanical room.',
    recommended_foundation_depth: 2.8,
    recommended_wall_thickness: 230,
    recommended_soil_stability: 'strong',
  },
  {
    id: 'stepped_pavilion',
    name: 'Civic Research Center (G+2)',
    category: 'Institutional',
    filename: 'archmind_civic_research_center.stl',
    description: 'Three-story tiered institutional complex with dual wings and central bridge.',
    recommended_foundation_depth: 2.2,
    recommended_wall_thickness: 200,
    recommended_soil_stability: 'moderate',
  },
];

export function PredictionStudio({ systemStatus }: PredictionStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [stlBuffer, setStlBuffer] = useState<ArrayBuffer | null>(null);
  const [filename, setFilename] = useState<string>('');
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  const [unitScale, setUnitScale] = useState<UnitScale>('auto');
  const [geometry, setGeometry] = useState<GeometryAnalysis | null>(null);

  const [config, setConfig] = useState<StructuralConfig>({
    floors: 2,
    foundationDepthM: 1.6,
    wallThicknessMm: 200,
    soilStability: 'moderate',
    openingsRatio: 0.2,
    concreteGrade: 'M25',
  });

  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isPredicting, setIsPredicting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hasUnsavedConfig, setHasUnsavedConfig] = useState(false);

  const sampleList = systemStatus?.sample_models?.length
    ? systemStatus.sample_models
    : FALLBACK_SAMPLES;

  const runPredictionApi = useCallback(
    async (geo: GeometryAnalysis, cfg: StructuralConfig) => {
      setIsPredicting(true);
      setErrorMessage(null);
      try {
        const res = await fetch('/api/predict', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            footprint_area_m2: geo.footprint_area_m2,
            floors: cfg.floors,
            building_height_m: geo.dimensions.height_m,
            mesh_volume_m3: geo.mesh_volume_m3,
            exterior_wall_area_m2: geo.exterior_wall_area_m2,
            foundation_depth_m: cfg.foundationDepthM,
            wall_thickness_mm: cfg.wallThicknessMm,
            soil_stability: cfg.soilStability,
            openings_ratio: cfg.openingsRatio,
            concrete_grade: cfg.concreteGrade,
          }),
        });
        const data = (await res.json()) as PredictionResult & { ok?: boolean; error?: string };
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || 'Material prediction failed on Python backend.');
        }
        setPrediction(data);
        setHasUnsavedConfig(false);
      } catch (err) {
        setPrediction(null);
        setErrorMessage(err instanceof Error ? err.message : 'Prediction request failed.');
      } finally {
        setIsPredicting(false);
      }
    },
    [],
  );

  const loadSampleModel = useCallback(
    async (sample: SampleModelInfo) => {
      setIsAnalyzing(true);
      setErrorMessage(null);
      setActiveSampleId(sample.id);
      try {
        // Fetch actual binary STL bytes from Python backend so Three.js parses real STL
        const stlRes = await fetch(`/api/sample-stl/${sample.id}`);
        if (!stlRes.ok) {
          throw new Error(`Unable to fetch sample STL model (${sample.name}).`);
        }
        const buffer = await stlRes.arrayBuffer();

        // Send exact STL bytes to /api/analyze-stl via multipart form upload
        const formData = new FormData();
        const blob = new Blob([buffer], { type: 'application/octet-stream' });
        formData.append('file', blob, sample.filename);
        formData.append('unit_scale', 'm');

        const analyzeRes = await fetch('/api/analyze-stl', {
          method: 'POST',
          body: formData,
        });
        const analyzeJson = (await analyzeRes.json()) as AnalyzeStlResponse;
        if (!analyzeRes.ok || !analyzeJson.ok) {
          throw new Error(analyzeJson.error || 'Failed to analyze sample STL geometry.');
        }

        const nextConfig: StructuralConfig = {
          floors: analyzeJson.geometry.estimated_floors,
          foundationDepthM: sample.recommended_foundation_depth,
          wallThicknessMm: sample.recommended_wall_thickness,
          soilStability: sample.recommended_soil_stability,
          openingsRatio: 0.2,
          concreteGrade: 'M25',
        };

        setStlBuffer(buffer);
        setFilename(sample.filename);
        setGeometry(analyzeJson.geometry);
        setConfig(nextConfig);
        setUnitScale('m');

        await runPredictionApi(analyzeJson.geometry, nextConfig);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load sample STL model.');
      } finally {
        setIsAnalyzing(false);
      }
    },
    [runPredictionApi],
  );

  // Load initial calibrated architectural STL sample on first mount
  useEffect(() => {
    void loadSampleModel(FALLBACK_SAMPLES[0]);
  }, [loadSampleModel]);

  const handleFileUpload = async (file: File) => {
    setErrorMessage(null);

    if (!file.name.toLowerCase().endsWith('.stl')) {
      setErrorMessage(
        `Invalid file "${file.name}". ArchMind AI requires a binary or ASCII .stl 3D mesh file.`,
      );
      return;
    }
    if (file.size === 0) {
      setErrorMessage(`File "${file.name}" is empty (0 bytes). Please select a valid STL mesh.`);
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setErrorMessage(`File "${file.name}" exceeds the 25 MB upload limit.`);
      return;
    }

    setIsAnalyzing(true);
    setActiveSampleId(null);

    try {
      const buffer = await file.arrayBuffer();
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('unit_scale', unitScale);

      const res = await fetch('/api/analyze-stl', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as AnalyzeStlResponse;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'The uploaded STL file could not be parsed.');
      }

      const nextConfig: StructuralConfig = {
        ...config,
        floors: data.geometry.estimated_floors,
      };

      setStlBuffer(buffer);
      setFilename(data.filename);
      setGeometry(data.geometry);
      setConfig(nextConfig);

      await runPredictionApi(data.geometry, nextConfig);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to validate and analyze the uploaded STL file.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileUpload(file);
    }
  };

  const updateConfig = <K extends keyof StructuralConfig>(key: K, value: StructuralConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setHasUnsavedConfig(true);
  };

  const handleUnitReanalyze = async (nextScale: UnitScale) => {
    setUnitScale(nextScale);
    if (!stlBuffer || !filename) return;
    setIsAnalyzing(true);
    setErrorMessage(null);
    try {
      const formData = new FormData();
      formData.append('file', new Blob([stlBuffer], { type: 'application/octet-stream' }), filename);
      formData.append('unit_scale', nextScale);
      const res = await fetch('/api/analyze-stl', { method: 'POST', body: formData });
      const data = (await res.json()) as AnalyzeStlResponse;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Re-analysis failed for selected unit scale.');
      }
      const nextConfig = { ...config, floors: data.geometry.estimated_floors };
      setGeometry(data.geometry);
      setConfig(nextConfig);
      await runPredictionApi(data.geometry, nextConfig);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unit scale update failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const gfaM2 = geometry ? Number((geometry.footprint_area_m2 * config.floors).toFixed(1)) : 0;

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[#080D18] text-slate-100">
      {/* Studio Sub-Header Bar */}
      <div className="border-b border-slate-800/80 bg-[#0A101E]">
        <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-3 px-6 py-4 lg:flex-row lg:items-center lg:px-8">
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-50">
              AI Prediction Studio
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Upload a 3D STL geometry, configure structural and geotechnical parameters, and run
              Python material forecasting with SHAP attribution.
            </p>
          </div>

          {/* Export Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!geometry || !prediction}
              onClick={() =>
                geometry &&
                prediction &&
                downloadHtmlEngineeringReport(filename, geometry, config, prediction)
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-500/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Engineering Report</span>
            </button>
            <button
              type="button"
              disabled={!geometry || !prediction}
              onClick={() =>
                geometry && prediction && downloadCsvBoq(filename, geometry, config, prediction)
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-500/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Export CSV BOQ</span>
            </button>
            <button
              type="button"
              disabled={!geometry || !prediction}
              onClick={() =>
                geometry &&
                prediction &&
                downloadJsonReport(filename, geometry, config, prediction)
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-500/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>JSON</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Studio Grid */}
      <div className="mx-auto max-w-[1440px] px-6 py-6 lg:px-8">
        {systemStatus && !systemStatus.pkl_loaded && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-950/35 px-4 py-3 text-sm text-amber-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <div className="flex-1">
              <span className="font-semibold text-amber-100">Trained Model Unavailable: </span>
              {systemStatus.model_status}
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-lg border border-red-500/40 bg-red-950/35 px-4 py-3 text-sm text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <div className="flex-1">
              <span className="font-semibold text-red-100">Validation / Inference Error: </span>
              {errorMessage}
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs font-medium text-red-300 underline hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* LEFT RAIL: STL Upload & Structural Configuration (4 columns) */}
          <aside className="space-y-6 lg:col-span-4">
            {/* 1. STL File Upload Card */}
            <ScrollReveal>
            <section className="rounded-lg border border-slate-800 bg-[#0E1525] p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-slate-50">
                  1. 3D Building Model (.STL)
                </h2>
                <select
                  aria-label="STL Coordinate Unit"
                  value={unitScale}
                  onChange={(e) => void handleUnitReanalyze(e.target.value as UnitScale)}
                  className="rounded border border-slate-700 bg-[#080D18] px-2 py-1 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="auto">Units: Auto</option>
                  <option value="m">Meters (m)</option>
                  <option value="cm">Centimeters (cm)</option>
                  <option value="mm">Millimeters (mm)</option>
                  <option value="ft">Feet (ft)</option>
                </select>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-6 text-center transition-colors ${
                  isDragging
                    ? 'border-emerald-400 bg-emerald-500/10'
                    : 'border-slate-700 bg-[#090F1D] hover:border-emerald-500/60'
                }`}
              >
                <Upload className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                <p className="mt-2 text-xs font-medium text-slate-200">
                  Drop an ASCII or Binary .STL file here, or click to browse
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Max 25 MB · Parsed server-side via Python geometry worker
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".stl"
                  className="hidden"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    if (selected) void handleFileUpload(selected);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* Calibrated Sample Architectural STLs */}
              <div className="mt-4 border-t border-slate-800/80 pt-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Reference Architectural STL Samples</span>
                  {activeSampleId && (
                    <a
                      href={`/api/sample-stl/${activeSampleId}`}
                      download
                      className="font-mono text-[11px] text-emerald-400 hover:text-emerald-300 underline"
                    >
                      Download .STL
                    </a>
                  )}
                </div>

                <div className="mt-2.5 space-y-2">
                  {sampleList.map((sample) => {
                    const isActive = activeSampleId === sample.id;
                    return (
                      <button
                        key={sample.id}
                        type="button"
                        disabled={isAnalyzing}
                        onClick={() => void loadSampleModel(sample)}
                        className={`flex w-full items-start justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors ${
                          isActive
                            ? 'border-emerald-500/60 bg-emerald-500/10'
                            : 'border-slate-800 bg-[#090F1D] hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Box
                              className={`h-3.5 w-3.5 shrink-0 ${
                                isActive ? 'text-emerald-400' : 'text-slate-500'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="truncate text-xs font-semibold text-slate-100">
                              {sample.name}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
                            {sample.description}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">
                          {sample.category}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
            </ScrollReveal>

            {/* 2. Structural & Geotechnical Parameter Configuration */}
            <ScrollReveal delay={0.18}>
            <section className="rounded-lg border border-slate-800 bg-[#0E1525] p-5">
              <h2 className="font-display text-sm font-semibold text-slate-50">
                2. Structural &amp; Site Configuration
              </h2>

              <div className="mt-4 space-y-5">
                {/* Floors Verification */}
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="floors-input" className="font-medium text-slate-200">
                      Number of Floors
                    </label>
                    <span className="font-mono text-emerald-400 tabular-nums">
                      {config.floors} {config.floors === 1 ? 'floor' : 'floors'}
                      {geometry ? ` (STL est. ${geometry.estimated_floors})` : ''}
                    </span>
                  </div>
                  <input
                    id="floors-input"
                    type="range"
                    min={1}
                    max={25}
                    step={1}
                    value={config.floors}
                    onChange={(e) => updateConfig('floors', Number(e.target.value))}
                    className="mt-2 w-full accent-emerald-500"
                  />
                </div>

                {/* Foundation Depth */}
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="foundation-depth" className="font-medium text-slate-200">
                      Foundation Depth
                    </label>
                    <span className="font-mono text-emerald-400 tabular-nums">
                      {config.foundationDepthM.toFixed(1)} m
                    </span>
                  </div>
                  <input
                    id="foundation-depth"
                    type="range"
                    min={0.8}
                    max={5.0}
                    step={0.1}
                    value={config.foundationDepthM}
                    onChange={(e) => updateConfig('foundationDepthM', Number(e.target.value))}
                    className="mt-2 w-full accent-emerald-500"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500 tabular-nums">
                    <span>0.8 m (Shallow)</span>
                    <span>2.5 m (Medium)</span>
                    <span>5.0 m (Deep)</span>
                  </div>
                </div>

                {/* Wall Thickness */}
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">Wall Thickness</span>
                    <span className="font-mono text-emerald-400 tabular-nums">
                      {config.wallThicknessMm} mm
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-5 gap-1.5">
                    {WALL_THICKNESS_OPTIONS.map((mm) => (
                      <button
                        key={mm}
                        type="button"
                        onClick={() => updateConfig('wallThicknessMm', mm)}
                        className={`rounded border py-1.5 font-mono text-xs tabular-nums transition-colors ${
                          config.wallThicknessMm === mm
                            ? 'border-emerald-500 bg-emerald-500/15 font-semibold text-emerald-300'
                            : 'border-slate-800 bg-[#090F1D] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {mm}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Soil Stability Selection */}
                <div>
                  <span className="block text-xs font-medium text-slate-200">
                    Soil Bearing Stability
                  </span>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {SOIL_OPTIONS.map((soil) => (
                      <button
                        key={soil.id}
                        type="button"
                        onClick={() => updateConfig('soilStability', soil.id)}
                        className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                          config.soilStability === soil.id
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                            : 'border-slate-800 bg-[#090F1D] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-semibold">{soil.label}</div>
                        <div className="mt-0.5 text-[10px] text-slate-400">{soil.detail}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Concrete Grade & Openings Ratio */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <span className="block text-xs font-medium text-slate-200">Concrete Grade</span>
                    <div className="mt-2 flex gap-1">
                      {CONCRETE_GRADES.map((grade) => (
                        <button
                          key={grade}
                          type="button"
                          onClick={() => updateConfig('concreteGrade', grade)}
                          className={`flex-1 rounded border py-1.5 font-mono text-xs transition-colors ${
                            config.concreteGrade === grade
                              ? 'border-emerald-500 bg-emerald-500/15 font-semibold text-emerald-300'
                              : 'border-slate-800 bg-[#090F1D] text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          {grade}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="openings-slider" className="font-medium text-slate-200">
                        Openings
                      </label>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {Math.round(config.openingsRatio * 100)}%
                      </span>
                    </div>
                    <input
                      id="openings-slider"
                      type="range"
                      min={0.1}
                      max={0.35}
                      step={0.05}
                      value={config.openingsRatio}
                      onChange={(e) => updateConfig('openingsRatio', Number(e.target.value))}
                      className="mt-3.5 w-full accent-emerald-500"
                    />
                  </div>
                </div>

                {/* Run Prediction CTA */}
                <button
                  type="button"
                  disabled={!geometry || isPredicting || isAnalyzing}
                  onClick={() => geometry && void runPredictionApi(geometry, config)}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>
                    {isPredicting
                      ? 'Running Python Inference...'
                      : hasUnsavedConfig
                        ? 'Recalculate Material Prediction'
                        : 'Run Material Prediction'}
                  </span>
                </button>
              </div>
            </section>
            </ScrollReveal>

            {/* Backend Engine Transparency Card */}
            {prediction && (
              <ScrollReveal>
              <section className="rounded-lg border border-slate-800/90 bg-[#0B1221] p-4 text-xs">
                <div className="flex items-start gap-2.5">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  <div className="space-y-1.5 text-slate-300">
                    <div className="font-semibold text-slate-100">
                      {prediction.engine_metadata.model_file_detected
                        ? 'Active Backend: Trained archmind_model.pkl'
                        : 'Active Backend: IS-456 Reference Structural Engine'}
                    </div>
                    <p className="leading-relaxed text-slate-400">
                      {prediction.engine_metadata.model_status}
                    </p>
                    <div className="pt-1 font-mono text-[11px] text-slate-400">
                      Features: {prediction.engine_metadata.feature_names.join(' · ')}
                    </div>
                  </div>
                </div>
              </section>
              </ScrollReveal>
            )}
          </aside>

          {/* MAIN WORKSPACE: 3D Viewport, Geometry Strip, Material Predictions & SHAP Analytics (8 columns) */}
          <div className="space-y-6 lg:col-span-8">
            {/* 3D Building Visualization */}
            <StlViewport3D
              stlBuffer={stlBuffer}
              filename={filename}
              geometry={geometry}
              foundationDepthM={config.foundationDepthM}
              loading={isAnalyzing}
            />

            {/* Extracted Geometry Analysis Strip */}
            <ScrollReveal>
            <section className="rounded-lg border border-slate-800 bg-[#0E1525] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                <h2 className="font-display text-sm font-semibold text-slate-50">
                  Extracted STL Geometry Analysis
                </h2>
                {geometry && (
                  <div className="font-mono text-xs text-slate-400 tabular-nums">
                    {geometry.stl_format.toUpperCase()} STL · Engine:{' '}
                    {geometry.geometry_engine === 'trimesh' ? 'Trimesh' : 'Python Mesh Parser'} ·{' '}
                    <span className={geometry.is_watertight ? 'text-emerald-400' : 'text-amber-400'}>
                      {geometry.is_watertight ? 'Watertight Manifold' : 'Open Surface Shell'}
                    </span>
                  </div>
                )}
              </div>

              {geometry ? (
                <StaggerContainer className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6" staggerDelay={0.12}>
                  <StaggerItem>
                    <div className="text-[11px] text-slate-400">Footprint Area</div>
                    <div className="mt-1 font-mono text-base font-semibold text-slate-50 tabular-nums">
                      {geometry.footprint_area_m2} m²
                    </div>
                  </StaggerItem>
                  <StaggerItem>
                    <div className="text-[11px] text-slate-400">Gross Floor Area</div>
                    <div className="mt-1 font-mono text-base font-semibold text-emerald-400 tabular-nums">
                      {gfaM2} m²
                    </div>
                  </StaggerItem>
                  <StaggerItem>
                    <div className="text-[11px] text-slate-400">Enclosed Volume</div>
                    <div className="mt-1 font-mono text-base font-semibold text-slate-50 tabular-nums">
                      {geometry.mesh_volume_m3} m³
                    </div>
                  </StaggerItem>
                  <StaggerItem>
                    <div className="text-[11px] text-slate-400">Exterior Wall Area</div>
                    <div className="mt-1 font-mono text-base font-semibold text-slate-50 tabular-nums">
                      {geometry.exterior_wall_area_m2} m²
                    </div>
                  </StaggerItem>
                  <StaggerItem>
                    <div className="text-[11px] text-slate-400">Building Height</div>
                    <div className="mt-1 font-mono text-base font-semibold text-slate-50 tabular-nums">
                      {geometry.dimensions.height_m} m
                    </div>
                  </StaggerItem>
                  <StaggerItem>
                    <div className="text-[11px] text-slate-400">Configured Floors</div>
                    <div className="mt-1 font-mono text-base font-semibold text-slate-50 tabular-nums">
                      {config.floors} ({geometry.avg_story_height_m}m avg)
                    </div>
                  </StaggerItem>
                </StaggerContainer>
              ) : (
                <div className="py-6 text-center text-xs text-slate-400">
                  Upload an STL model to inspect extracted dimensions and structural geometry.
                </div>
              )}
            </section>
            </ScrollReveal>

            {/* AI Material Prediction Summary Cards */}
            {prediction ? (
              <>
                <section aria-label="AI Material Estimations">
                  <StaggerContainer className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {/* Cement */}
                  <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E1525] p-5">
                    <div className="text-xs font-medium text-slate-400">Cement Demand</div>
                    <div className="mt-2 font-mono text-2xl font-bold text-slate-50 tabular-nums">
                      {prediction.predictions.cement.bags_50kg.toLocaleString()}{' '}
                      <span className="text-sm font-normal text-slate-400">bags (50 kg)</span>
                    </div>
                    <div className="mt-2 font-mono text-xs text-emerald-400 tabular-nums">
                      {prediction.predictions.cement.tonnes.toFixed(2)} tonnes
                    </div>
                    <div className="mt-2 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400 tabular-nums">
                      {prediction.predictions.cement.kg_per_m2_gfa} kg/m² GFA ·{' '}
                      {prediction.predictions.cement.embodied_co2_tonnes} tCO₂e
                    </div>
                  </StaggerItem>

                  {/* Steel */}
                  <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E1525] p-5">
                    <div className="text-xs font-medium text-slate-400">Reinforcement Steel</div>
                    <div className="mt-2 font-mono text-2xl font-bold text-slate-50 tabular-nums">
                      {prediction.predictions.steel.tonnes.toFixed(2)}{' '}
                      <span className="text-sm font-normal text-slate-400">t</span>
                    </div>
                    <div className="mt-2 font-mono text-xs text-sky-400 tabular-nums">
                      {prediction.predictions.steel.kg_total.toLocaleString()} kg total
                    </div>
                    <div className="mt-2 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400 tabular-nums">
                      {prediction.predictions.steel.kg_per_m2_gfa} kg/m² GFA ·{' '}
                      {prediction.predictions.steel.embodied_co2_tonnes} tCO₂e
                    </div>
                  </StaggerItem>

                  {/* Fly Ash Bricks */}
                  <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E1525] p-5">
                    <div className="text-xs font-medium text-slate-400">Fly Ash Bricks</div>
                    <div className="mt-2 font-mono text-2xl font-bold text-slate-50 tabular-nums">
                      {prediction.predictions.fly_ash_bricks.units.toLocaleString()}
                    </div>
                    <div className="mt-2 font-mono text-xs text-amber-400 tabular-nums">
                      Mortar: {prediction.predictions.fly_ash_bricks.mortar_wet_m3} m³
                    </div>
                    <div className="mt-2 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400 tabular-nums">
                      Dead Load: {prediction.predictions.fly_ash_bricks.dead_load_tonnes} t ·{' '}
                      {prediction.predictions.fly_ash_bricks.dimensions_mm} mm
                    </div>
                  </StaggerItem>

                  {/* AAC Blocks */}
                  <StaggerItem className="rounded-lg border border-emerald-500/35 bg-[#0E1525] p-5">
                    <div className="text-xs font-medium text-emerald-400">AAC Blocks</div>
                    <div className="mt-2 font-mono text-2xl font-bold text-slate-50 tabular-nums">
                      {prediction.predictions.aac_blocks.units.toLocaleString()}
                    </div>
                    <div className="mt-2 font-mono text-xs text-emerald-400 tabular-nums">
                      −{prediction.predictions.aac_blocks.dead_load_saved_pct}% load vs. bricks
                    </div>
                    <div className="mt-2 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400 tabular-nums">
                      Dead Load: {prediction.predictions.aac_blocks.dead_load_tonnes} t · Adhesive:{' '}
                      {prediction.predictions.aac_blocks.adhesive_kg} kg
                    </div>
                  </StaggerItem>
                  </StaggerContainer>
                </section>

                {/* Interactive SHAP & Structural Analytics Panel */}
                <ShapAnalyticsPanel prediction={prediction} />
              </>
            ) : (
              <div className="rounded-lg border border-slate-800 bg-[#0E1525] p-10 text-center text-sm text-slate-400">
                {isPredicting || isAnalyzing
                  ? 'Running server-side geometry extraction and material prediction...'
                  : 'Select a sample building or upload an STL mesh to generate material predictions and SHAP explanations.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
