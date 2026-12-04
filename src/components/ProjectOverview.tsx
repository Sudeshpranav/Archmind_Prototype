import { useState } from 'react';
import { ArrowRight, Check, ChevronRight, Layers, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import type { SystemStatus } from '../types/archmind';
import { ScrollReveal, StaggerContainer, StaggerItem, REVEAL_EASE } from './ScrollReveal';

interface ProjectOverviewProps {
  onEnterStudio: () => void;
  systemStatus: SystemStatus | null;
}

const HERO_IMG = '/src/assets/images/hero_architectural_structure_1796306504734.jpg';
const BIM_IMG = '/src/assets/images/capabilities_structural_bim_1796306505888.jpg';
const MATERIALS_IMG = '/src/assets/images/sustainability_green_materials_1796306513072.jpg';

const OBJECTIVES = [
  {
    index: '01.',
    title: 'Automate 3D Geometry Takeoff',
    detail:
      'Parse raw binary and ASCII STL meshes directly to compute bounding dimensions, footprint area, enclosed structural volume, vertical wall envelopes, and floor counts without manual CAD tracing.',
  },
  {
    index: '02.',
    title: 'Predict Structural Demand with ML',
    detail:
      'Couple extracted geometric descriptors with foundation depth, wall thickness, and soil stability classes on a Python backend to forecast cement tonnage and reinforcement steel requirements.',
  },
  {
    index: '03.',
    title: 'Quantify Sustainable Masonry Trade-Offs',
    detail:
      'Deliver deterministic side-by-side quantity takeoffs for Fly Ash Bricks and Autoclaved Aerated Concrete (AAC) blocks, exposing mortar consumption, dead-load reductions, and embodied carbon deltas.',
  },
  {
    index: '04.',
    title: 'Guarantee Explainable Engineering Decisions',
    detail:
      'Attach additive SHAP feature attributions to every cement and steel forecast so structural engineers can audit exactly how footprint, soil bearing class, or foundation depth drives material quantities.',
  },
];

const WORKFLOW_STAGES = [
  {
    step: '01',
    name: 'STL Geometry Upload',
    spec: 'Binary or ASCII .stl up to 25 MB, validated server-side for manifold integrity and finite coordinates.',
  },
  {
    step: '02',
    name: 'Mesh Feature Extraction',
    spec: 'Trimesh / signed-tetrahedron parser extracts L×W×H, footprint area, mesh volume, vertical wall area, and story count.',
  },
  {
    step: '03',
    name: 'Structural Parameterization',
    spec: 'Engineers configure foundation depth, wall thickness, soil bearing stability, openings deduction, and concrete grade.',
  },
  {
    step: '04',
    name: 'Python Inference & SHAP',
    spec: 'Server-side Python worker executes archmind_model.pkl (preserving feature_names_in_) or IS-456 reference engine + SHAP.',
  },
  {
    step: '05',
    name: 'Masonry BOQ & Report Export',
    spec: 'Outputs cement, steel, fly ash brick, and AAC block estimates with downloadable HTML print reports, CSV BOQ, and JSON.',
  },
];

const TECH_STACK = [
  {
    domain: '3D Geometry & Visualization',
    items: 'Three.js WebGL Viewport · STLLoader · Trimesh Python Pipeline · Signed-Tetrahedron Mesh Engine',
  },
  {
    domain: 'Machine Learning & Explainability',
    items: 'Python 3.11 Backend · scikit-learn / joblib (archmind_model.pkl) · SHAP & Exact Coalition Shapley',
  },
  {
    domain: 'Application & API Layer',
    items: 'Express TypeScript API · Isolated Python Worker Subprocess · Multer Validated Upload Pipeline',
  },
  {
    domain: 'Analytics & Reporting',
    items: 'React 19 · Tailwind CSS v4 · Recharts Interactive Charts · Print-Ready HTML & CSV BOQ Exporter',
  },
];

const IMPLEMENTED_FEATURES = [
  'Binary & ASCII STL file upload, validation, and error handling',
  'Interactive Three.js 3D building visualization with Solid, Wireframe, and X-Ray views',
  'Automatic footprint, volume, exterior wall area, and floor extraction',
  'Configurable foundation depth, wall thickness, soil stability, openings, and concrete grade',
  'Server-side Python inference supporting drop-in archmind_model.pkl with preserved feature names',
  'Cement (tonnes & 50 kg bags) and reinforcement steel estimation',
  'Fly Ash Brick vs. AAC Block quantity, dead-load, and embodied CO₂e comparison',
  'Additive SHAP explainability waterfalls for both cement and steel predictions',
  'Downloadable HTML print report, CSV Bill of Quantities, and JSON export',
];

const FUTURE_ENHANCEMENTS = [
  'Native IFC / BIM (Revit & ArchiCAD) multi-element structural layer ingestion',
  'Live regional material market pricing API for real-time cost forecasting',
  'Seismic zone & wind-load code compliance checks (IS 1893 / Eurocode 8)',
  'Multi-building portfolio benchmarking and collaborative project workspaces',
  'Automated rebar bar-bending schedule (BBS) generation per structural member',
  'Whole-life embodied carbon (A1–C4) lifecycle assessment certification export',
];

const TEAM_MEMBERS = [
  {
    name: 'Structural AI & ML Architecture',
    role: 'Model Training, Feature Engineering & SHAP Explainability',
    focus: 'Designed the archmind_model.pkl regression pipeline, feature attribution auditability, and IS-456 validation checks.',
  },
  {
    name: '3D Computational Geometry',
    role: 'STL Mesh Processing & WebGL Engineering',
    focus: 'Built Trimesh and pure-Python volumetric geometry extractors alongside the interactive Three.js structural viewport.',
  },
  {
    name: 'Civil Quantity Surveying & Sustainability',
    role: 'Masonry Formulation & Carbon Modeling',
    focus: 'Calibrated Fly Ash Brick vs. AAC Block dead-load physics, mortar ratios, and embodied carbon accounting.',
  },
  {
    name: 'Full-Stack Platform Engineering',
    role: 'Backend API Orchestration & Interface Design',
    focus: 'Engineered the decoupled TypeScript-to-Python inference bridge, validation guardrails, and export reporting suite.',
  },
];

export function ProjectOverview({ onEnterStudio, systemStatus }: ProjectOverviewProps) {
  const [heroLoaded, setHeroLoaded] = useState(true);
  const [bimLoaded, setBimLoaded] = useState(true);
  const [materialsLoaded, setMaterialsLoaded] = useState(true);

  return (
    <main className="bg-[#080D18] text-slate-100">
      {/* 1. HERO SECTION */}
      <section className="relative border-b border-slate-800/80">
        <div className="mx-auto max-w-7xl px-6 py-16 lg:px-8 lg:py-24">
          <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.0, ease: REVEAL_EASE }}
              className="flex flex-col justify-center lg:col-span-6"
            >
              <p className="text-xs font-medium tracking-wide text-emerald-400">
                Structural Intelligence · 3D STL Geometry · Explainable ML
              </p>

              <h1 className="mt-4 font-display text-4xl font-bold tracking-tight text-slate-50 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08]">
                Precision construction material estimation from 3D building geometry.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300">
                ArchMind AI transforms raw STL architectural models into audit-ready cement,
                reinforcement steel, fly ash brick, and AAC block forecasts—backed by Python
                machine learning inference and exact SHAP feature attributions.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onEnterStudio}
                  className="inline-flex items-center gap-2 rounded-md bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 transition-colors duration-150 hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080D18] whitespace-nowrap"
                >
                  <span>Enter Prediction Studio</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a
                  href="#architecture"
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900/70 px-5 py-3 text-sm font-medium text-slate-200 transition-colors duration-150 hover:border-slate-600 hover:bg-slate-800 whitespace-nowrap"
                >
                  <span>System Architecture</span>
                  <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                </a>
              </div>

              <StaggerContainer
                className="mt-10 grid grid-cols-3 gap-6 border-t border-slate-800/80 pt-6"
                delayChildren={0.18}
              >
                <StaggerItem>
                  <div className="font-mono text-xl font-semibold text-slate-50 tabular-nums">
                    STL → BOQ
                  </div>
                  <div className="mt-1 text-xs text-slate-400">Direct 3D mesh takeoff</div>
                </StaggerItem>
                <StaggerItem>
                  <div className="font-mono text-xl font-semibold text-emerald-400 tabular-nums">
                    SHAP
                  </div>
                  <div className="mt-1 text-xs text-slate-400">Additive factor audit</div>
                </StaggerItem>
                <StaggerItem>
                  <div className="font-mono text-xl font-semibold text-slate-50 tabular-nums">
                    ~66%
                  </div>
                  <div className="mt-1 text-xs text-slate-400">AAC wall load reduction</div>
                </StaggerItem>
              </StaggerContainer>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.15, delay: 0.12, ease: REVEAL_EASE }}
              className="lg:col-span-6"
            >
              <div className="relative h-full min-h-[340px] overflow-hidden rounded-lg border border-slate-800 bg-[#101829]">
                {heroLoaded ? (
                  <img
                    src={HERO_IMG}
                    alt="Contemporary concrete and steel architectural building evaluated by ArchMind AI"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroLoaded(false)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[340px] flex-col items-center justify-center bg-gradient-to-br from-[#0F172A] to-[#090E1A] p-8 text-center">
                    <Layers className="h-10 w-10 text-emerald-400" />
                    <p className="mt-3 text-sm font-medium text-slate-300">ArchMind Structural Model Preview</p>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080D18]/85 via-transparent to-transparent" />
                <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 px-5 py-4 text-xs text-slate-200">
                  <span className="font-medium text-slate-100">
                    End-to-End Structural Quantity Intelligence
                  </span>
                  <span className="font-mono text-slate-300 tabular-nums">
                    Cement · Steel · Fly Ash · AAC
                  </span>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. PROJECT INTRODUCTION, PROBLEM STATEMENT & PROPOSED SOLUTION */}
      <section id="overview-intro" className="border-b border-slate-800/80 py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <ScrollReveal className="max-w-3xl">
            <p className="text-xs font-medium text-emerald-400">Project Introduction</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
              Closing the gap between 3D conceptual design and pre-construction procurement.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              Early-stage architectural decisions lock in the majority of a building&apos;s structural
              material demand and embodied carbon. ArchMind AI bridges 3D mesh geometry directly to
              server-side machine learning and civil quantity surveying, giving teams rapid,
              repeatable estimates before detailed shop drawings are finalized.
            </p>
          </ScrollReveal>

          <StaggerContainer className="mt-14 grid grid-cols-1 gap-8 lg:grid-cols-2">
            {/* Problem Statement */}
            <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E1525] p-8">
              <div className="text-xs font-medium text-amber-400">Problem Statement</div>
              <h3 className="mt-2 font-display text-xl font-semibold text-slate-50">
                Manual estimation is slow, opaque, and prone to over-ordering
              </h3>
              <ul className="mt-6 space-y-4 text-sm leading-relaxed text-slate-300">
                <li className="border-t border-slate-800/80 pt-4">
                  <strong className="font-semibold text-slate-100">Fragmented CAD-to-BOQ workflows:</strong>{' '}
                  Quantity surveyors manually measure 2D drawings or re-enter building areas into
                  disconnected spreadsheets, introducing transcription errors and week-long turnaround delays.
                </li>
                <li className="border-t border-slate-800/80 pt-4">
                  <strong className="font-semibold text-slate-100">Geotechnical blind spots:</strong>{' '}
                  Rule-of-thumb per-square-meter multipliers ignore how foundation depth and weak soil
                  bearing conditions non-linearly inflate substructure concrete and steel demand.
                </li>
                <li className="border-t border-slate-800/80 pt-4">
                  <strong className="font-semibold text-slate-100">Opaque black-box predictions:</strong>{' '}
                  Conventional AI tools emit single numbers without explaining which geometric or site
                  variables caused material spikes, preventing engineers from trusting or auditing outputs.
                </li>
              </ul>
            </StaggerItem>

            {/* Proposed Solution */}
            <StaggerItem className="rounded-lg border border-emerald-500/30 bg-[#0E1525] p-8">
              <div className="text-xs font-medium text-emerald-400">Proposed Solution</div>
              <h3 className="mt-2 font-display text-xl font-semibold text-slate-50">
                Geometry-driven structural ML paired with exact explainability
              </h3>
              <ul className="mt-6 space-y-4 text-sm leading-relaxed text-slate-300">
                <li className="border-t border-slate-800/80 pt-4">
                  <strong className="font-semibold text-slate-100">Direct 3D STL geometry parsing:</strong>{' '}
                  Upload any standard binary or ASCII STL model to automatically derive dimensions,
                  footprint area, enclosed volume, exterior wall surface area, and floor estimates.
                </li>
                <li className="border-t border-slate-800/80 pt-4">
                  <strong className="font-semibold text-slate-100">Server-side Python ML inference:</strong>{' '}
                  Run isolated backend inference preserving the original trained{' '}
                  <code className="font-mono text-xs text-emerald-300">archmind_model.pkl</code>{' '}
                  feature contract, complemented by deterministic Fly Ash Brick and AAC Block sizing.
                </li>
                <li className="border-t border-slate-800/80 pt-4">
                  <strong className="font-semibold text-slate-100">Auditable SHAP attribution:</strong>{' '}
                  Every prediction decomposes into exact signed feature contributions from baseline to
                  final tonnage, paired with downloadable engineering reports.
                </li>
              </ul>
            </StaggerItem>
          </StaggerContainer>

          {/* Project Objectives */}
          <div className="mt-16 border-t border-slate-800/80 pt-14">
            <ScrollReveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium text-emerald-400">Project Objectives</p>
                <h3 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-50">
                  Four measurable engineering deliverables
                </h3>
              </div>
            </ScrollReveal>

            <StaggerContainer className="mt-10 grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2">
              {OBJECTIVES.map((obj) => (
                <StaggerItem key={obj.index} className="border-t border-slate-800/80 pt-5">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                      {obj.index}
                    </span>
                    <h4 className="font-display text-lg font-semibold text-slate-50">
                      {obj.title}
                    </h4>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-400">{obj.detail}</p>
                </StaggerItem>
              ))}
            </StaggerContainer>
          </div>
        </div>
      </section>

      {/* 3. SYSTEM ARCHITECTURE & WORKFLOW */}
      <section id="architecture" className="border-b border-slate-800/80 bg-[#0A101E] py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <ScrollReveal className="max-w-3xl">
            <p className="text-xs font-medium text-emerald-400">System Architecture &amp; Workflow</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
              Decoupled frontend visualization backed by isolated Python inference.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              All geometry extraction, pickle model loading, and SHAP computations execute strictly
              on the backend server—keeping trained model artifacts protected while delivering a
              responsive WebGL engineering studio in the browser.
            </p>
          </ScrollReveal>

          {/* Pipeline Diagram */}
          <StaggerContainer className="mt-12 grid grid-cols-1 gap-4 lg:grid-cols-5">
            {WORKFLOW_STAGES.map((stage, idx) => (
              <StaggerItem
                key={stage.step}
                className="relative flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0E1525] p-5"
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                      Stage {stage.step}
                    </span>
                    {idx < WORKFLOW_STAGES.length - 1 && (
                      <ArrowRight
                        className="hidden h-3.5 w-3.5 text-slate-600 lg:block"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <h3 className="mt-3 font-display text-base font-semibold text-slate-50">
                    {stage.name}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{stage.spec}</p>
                </div>
              </StaggerItem>
            ))}
          </StaggerContainer>

          {/* Technologies Used */}
          <div className="mt-16 border-t border-slate-800/80 pt-12">
            <ScrollReveal className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium text-emerald-400">Technologies Used</p>
                <h3 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-50">
                  Production engineering stack
                </h3>
              </div>
              {systemStatus && (
                <p className="font-mono text-xs text-slate-400">
                  Runtime: Python {systemStatus.python_version} ·{' '}
                  {systemStatus.pkl_loaded
                    ? 'archmind_model.pkl loaded'
                    : 'Trained model unavailable'}
                </p>
              )}
            </ScrollReveal>

            <StaggerContainer className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
              {TECH_STACK.map((group) => (
                <StaggerItem
                  key={group.domain}
                  className="rounded-lg border border-slate-800/90 bg-[#0E1525]/70 px-6 py-5"
                >
                  <h4 className="font-display text-sm font-semibold text-slate-100">
                    {group.domain}
                  </h4>
                  <p className="mt-2 text-sm text-slate-400">{group.items}</p>
                </StaggerItem>
              ))}
            </StaggerContainer>
          </div>
        </div>
      </section>

      {/* 4. AI CAPABILITIES */}
      <section id="capabilities" className="border-b border-slate-800/80 py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-12">
            <ScrollReveal className="lg:col-span-5">
              <div className="h-full overflow-hidden rounded-lg border border-slate-800 bg-[#0E1525]">
                {bimLoaded ? (
                  <img
                    src={BIM_IMG}
                    alt="Isometric structural cutaway showing concrete columns, foundation footings, slabs, and masonry walls"
                    referrerPolicy="no-referrer"
                    onError={() => setBimLoaded(false)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] items-center justify-center p-8 text-slate-400">
                    Structural Cutaway Visualization
                  </div>
                )}
              </div>
            </ScrollReveal>

            <div className="flex flex-col justify-center lg:col-span-7">
              <ScrollReveal>
                <p className="text-xs font-medium text-emerald-400">AI Capabilities</p>
                <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
                  From triangulated surfaces to auditable structural quantities.
                </h2>
              </ScrollReveal>

              <StaggerContainer className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
                <StaggerItem className="border-t border-slate-800 pt-4">
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    Volumetric STL Inspection
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    Computes signed tetrahedral volume, vertical facade area, footprint projection,
                    watertight edge checks, and unit auto-detection directly from uploaded meshes.
                  </p>
                </StaggerItem>
                <StaggerItem className="border-t border-slate-800 pt-4">
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    Cement &amp; Steel Forecasting
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    Predicts cement tonnage (plus 50 kg bag counts) and reinforcement steel mass
                    sensitive to floor count, foundation depth, concrete grade, and soil bearing class.
                  </p>
                </StaggerItem>
                <StaggerItem className="border-t border-slate-800 pt-4">
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    Dual Masonry Quantity Engine
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    Evaluates Fly Ash Bricks (230×110×75 mm + 10 mm mortar) against AAC Blocks
                    (600×200 mm + thin-bed adhesive) with configurable openings deductions.
                  </p>
                </StaggerItem>
                <StaggerItem className="border-t border-slate-800 pt-4">
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    SHAP Explainability Engine
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    Decomposes every prediction into signed positive and negative feature impacts
                    that sum exactly from expected baseline to predicted output.
                  </p>
                </StaggerItem>
              </StaggerContainer>
            </div>
          </div>
        </div>
      </section>

      {/* 5. SUSTAINABILITY & RESOURCE OPTIMISATION */}
      <section id="sustainability" className="border-b border-slate-800/80 bg-[#0A101E] py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-7">
              <ScrollReveal>
                <p className="text-xs font-medium text-emerald-400">
                  Sustainability &amp; Resource Optimisation
                </p>
                <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
                  Quantifying embodied carbon and dead-load savings before groundbreak.
                </h2>
                <p className="mt-4 text-base leading-relaxed text-slate-300">
                  Portland cement and structural steel account for the majority of upfront embodied
                  emissions in commercial and residential construction. By surfacing material
                  intensities and masonry alternatives side by side, ArchMind AI helps engineering
                  teams minimize waste and optimize structural weight.
                </p>
              </ScrollReveal>

              <StaggerContainer className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
                <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E1525] p-5">
                  <div className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                    66%
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-100">
                    Lower Masonry Dead Load
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    AAC blocks (~625 kg/m³) drastically cut wall dead weight compared to solid
                    bricks (~1,850 kg/m³), relieving column and footing loads.
                  </p>
                </StaggerItem>
                <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E1525] p-5">
                  <div className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                    60%
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-100">
                    Fly Ash Valorization
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    Fly ash brick estimates report exact tonnage of thermal-plant byproduct diverted
                    away from landfills and kiln-fired clay topsoil extraction.
                  </p>
                </StaggerItem>
                <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E1525] p-5">
                  <div className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                    tCO₂e
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-100">
                    Carbon Visibility
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    Every forecast computes upfront embodied carbon across cement, steel, and
                    selected masonry so teams can evaluate low-carbon alternatives.
                  </p>
                </StaggerItem>
              </StaggerContainer>
            </div>

            <ScrollReveal className="lg:col-span-5" delay={0.18}>
              <div className="h-full overflow-hidden rounded-lg border border-slate-800 bg-[#0E1525]">
                {materialsLoaded ? (
                  <img
                    src={MATERIALS_IMG}
                    alt="Autoclaved aerated concrete blocks, fly ash bricks, and deformed structural steel rebar in a civil engineering testing laboratory"
                    referrerPolicy="no-referrer"
                    onError={() => setMaterialsLoaded(false)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] items-center justify-center p-8 text-slate-400">
                    Sustainable Masonry &amp; Steel Lab Specimens
                  </div>
                )}
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 6. IMPLEMENTED FEATURES VS FUTURE ENHANCEMENTS */}
      <section className="border-b border-slate-800/80 py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <ScrollReveal className="max-w-3xl">
            <p className="text-xs font-medium text-emerald-400">Release Scope &amp; Roadmap</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
              Transparent boundary between current release and planned enhancements.
            </h2>
          </ScrollReveal>

          <StaggerContainer className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-2">
            <StaggerItem className="rounded-lg border border-emerald-500/30 bg-[#0E1525] p-8">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-slate-50">
                  Implemented in Current Platform
                </h3>
                <span className="font-mono text-xs text-emerald-400">Available Now</span>
              </div>
              <ul className="mt-6 space-y-3 text-sm text-slate-300">
                {IMPLEMENTED_FEATURES.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </StaggerItem>

            <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E1525] p-8">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-slate-50">
                  Planned Future Enhancements
                </h3>
                <span className="font-mono text-xs text-slate-400">Roadmap</span>
              </div>
              <ul className="mt-6 space-y-3 text-sm text-slate-400">
                {FUTURE_ENHANCEMENTS.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <ChevronRight
                      className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </StaggerItem>
          </StaggerContainer>
        </div>
      </section>

      {/* 7. TEAM INFORMATION */}
      <section id="team" className="border-b border-slate-800/80 bg-[#0A101E] py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <ScrollReveal className="max-w-3xl">
            <p className="text-xs font-medium text-emerald-400">Project Team &amp; Engineering Disciplines</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
              Built at the intersection of civil engineering and applied machine learning.
            </h2>
          </ScrollReveal>

          <StaggerContainer className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {TEAM_MEMBERS.map((member) => (
              <StaggerItem
                key={member.name}
                className="rounded-lg border border-slate-800 bg-[#0E1525] p-6"
              >
                <div className="text-xs font-medium text-emerald-400">{member.role}</div>
                <h3 className="mt-2 font-display text-base font-semibold text-slate-50">
                  {member.name}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">{member.focus}</p>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </div>
      </section>

      {/* 8. FINAL CTA BAND */}
      <section className="py-20">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <ScrollReveal className="flex flex-col items-start justify-between gap-8 rounded-lg border border-slate-800 bg-[#0E1525] p-8 sm:p-12 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Ready for 3D Geometry Evaluation</span>
              </div>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
                Upload an STL building mesh or inspect a calibrated architectural sample.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Launch the Prediction Studio to inspect your structure in interactive 3D, adjust
                foundation and soil parameters, audit SHAP attributions, and export your Bill of
                Quantities.
              </p>
            </div>
            <button
              type="button"
              onClick={onEnterStudio}
              className="inline-flex shrink-0 items-center gap-2 rounded-md bg-emerald-500 px-6 py-3.5 text-sm font-semibold text-slate-950 transition-colors duration-150 hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 whitespace-nowrap"
            >
              <span>Launch Prediction Studio</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </ScrollReveal>
        </div>
      </section>

      {/* QUIET FOOTER */}
      <footer className="border-t border-slate-800/80 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 text-xs text-slate-500 sm:flex-row sm:items-center lg:px-8">
          <div className="font-display font-semibold text-slate-300">ArchMind AI</div>
          <div>
            Construction Material Estimation &amp; Structural Intelligence Platform · Python ML &amp;
            3D STL Analysis
          </div>
        </div>
      </footer>
    </main>
  );
}
