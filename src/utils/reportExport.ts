import type { GeometryAnalysis, PredictionResult, StructuralConfig } from '../types/archmind';

function escapeHtml(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadJsonReport(
  filename: string,
  geometry: GeometryAnalysis,
  config: StructuralConfig,
  prediction: PredictionResult,
) {
  const payload = {
    platform: 'ArchMind AI',
    generated_at: prediction.timestamp,
    source_model: filename,
    geometry_analysis: geometry,
    structural_configuration: config,
    prediction_result: prediction,
  };
  const stem = filename.replace(/\.stl$/i, '');
  triggerDownload(
    `${stem}_archmind_report.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8',
  );
}

export function downloadCsvBoq(
  filename: string,
  geometry: GeometryAnalysis,
  config: StructuralConfig,
  prediction: PredictionResult,
) {
  const p = prediction.predictions;
  const rows: (string | number)[][] = [
    ['ArchMind AI — Structural Material Estimation BOQ'],
    ['Source Model', filename],
    ['Generated At', prediction.timestamp],
    ['Inference Engine', prediction.engine_metadata.inference_mode],
    ['Concrete Grade', config.concreteGrade],
    ['Soil Stability', prediction.engine_metadata.soil_profile.label],
    [],
    ['Category', 'Metric', 'Quantity', 'Unit', 'Notes'],
    ['Geometry', 'Footprint Area', geometry.footprint_area_m2, 'm2', `${geometry.dimensions.length_m}m x ${geometry.dimensions.width_m}m`],
    ['Geometry', 'Building Height', geometry.dimensions.height_m, 'm', `${config.floors} floors`],
    ['Geometry', 'Gross Floor Area', Number((geometry.footprint_area_m2 * config.floors).toFixed(2)), 'm2', 'Footprint x Floors'],
    ['Geometry', 'Enclosed Mesh Volume', geometry.mesh_volume_m3, 'm3', `${geometry.triangle_count} triangles`],
    ['Structural', 'Cement Demand', p.cement.tonnes, 'tonnes', `${p.cement.bags_50kg} bags (50 kg)`],
    ['Structural', 'Cement Intensity', p.cement.kg_per_m2_gfa, 'kg/m2 GFA', `${p.cement.embodied_co2_tonnes} tCO2e`],
    ['Structural', 'Reinforcement Steel', p.steel.tonnes, 'tonnes', `${p.steel.kg_total} kg total`],
    ['Structural', 'Steel Intensity', p.steel.kg_per_m2_gfa, 'kg/m2 GFA', `${p.steel.embodied_co2_tonnes} tCO2e`],
    ['Masonry Option A', 'Fly Ash Bricks', p.fly_ash_bricks.units, 'units', `${p.fly_ash_bricks.dimensions_mm} mm (incl. 5% wastage)`],
    ['Masonry Option A', 'Brick Mortar (Wet)', p.fly_ash_bricks.mortar_wet_m3, 'm3', `Dead load: ${p.fly_ash_bricks.dead_load_tonnes} t`],
    ['Masonry Option B', 'AAC Blocks', p.aac_blocks.units, 'units', `${p.aac_blocks.dimensions_mm} mm (incl. 3% wastage)`],
    ['Masonry Option B', 'AAC Thin-Bed Adhesive', p.aac_blocks.adhesive_kg, 'kg', `Dead load: ${p.aac_blocks.dead_load_tonnes} t (${p.aac_blocks.dead_load_saved_pct}% lighter)`],
    [],
    ['Per-Level Distribution'],
    ['Level', 'Cement (t)', 'Steel (t)', 'Fly Ash Bricks (units)', 'AAC Blocks (units)'],
    ...prediction.per_floor_breakdown.map((row) => [
      row.level,
      row.cement_tonnes,
      row.steel_tonnes,
      row.fly_ash_bricks,
      row.aac_blocks,
    ]),
  ];

  const csv = rows
    .map((line) =>
      line
        .map((cell) => {
          const text = String(cell ?? '');
          return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(','),
    )
    .join('\n');

  const stem = filename.replace(/\.stl$/i, '');
  triggerDownload(`${stem}_archmind_boq.csv`, csv, 'text/csv;charset=utf-8');
}

export function downloadHtmlEngineeringReport(
  filename: string,
  geometry: GeometryAnalysis,
  config: StructuralConfig,
  prediction: PredictionResult,
) {
  const p = prediction.predictions;
  const gfa = (geometry.footprint_area_m2 * config.floors).toFixed(1);

  const cementShapRows = prediction.shap.cement.contributions
    .map(
      (c) => `
      <tr>
        <td>${escapeHtml(c.label)}</td>
        <td class="num">${escapeHtml(c.input_value)}</td>
        <td class="num ${c.shap_value >= 0 ? 'pos' : 'neg'}">${c.shap_value >= 0 ? '+' : ''}${c.shap_value.toFixed(3)} t</td>
      </tr>`,
    )
    .join('');

  const steelShapRows = prediction.shap.steel.contributions
    .map(
      (c) => `
      <tr>
        <td>${escapeHtml(c.label)}</td>
        <td class="num">${escapeHtml(c.input_value)}</td>
        <td class="num ${c.shap_value >= 0 ? 'pos' : 'neg'}">${c.shap_value >= 0 ? '+' : ''}${c.shap_value.toFixed(3)} t</td>
      </tr>`,
    )
    .join('');

  const floorRows = prediction.per_floor_breakdown
    .map(
      (f) => `
      <tr>
        <td>${escapeHtml(f.level)}</td>
        <td class="num">${f.cement_tonnes.toFixed(2)}</td>
        <td class="num">${f.steel_tonnes.toFixed(2)}</td>
        <td class="num">${f.fly_ash_bricks.toLocaleString()}</td>
        <td class="num">${f.aac_blocks.toLocaleString()}</td>
      </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>ArchMind AI Engineering Report — ${escapeHtml(filename)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; margin: 40px auto; max-width: 960px; line-height: 1.5; padding: 0 24px; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 28px; }
    h1 { font-size: 24px; margin: 0 0 4px 0; letter-spacing: -0.02em; }
    h2 { font-size: 16px; margin: 28px 0 12px; padding-bottom: 6px; border-bottom: 1px solid #cbd5e1; color: #0f172a; }
    .meta { font-size: 12px; color: #475569; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 16px 0; }
    .card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 14px; background: #f8fafc; }
    .card-label { font-size: 11px; color: #475569; margin-bottom: 4px; }
    .card-value { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; color: #0f172a; }
    .card-sub { font-size: 11px; color: #059669; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin: 12px 0; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 600; color: #334155; }
    .num { text-align: right; font-family: ui-monospace, SFMono-Regular, monospace; font-variant-numeric: tabular-nums; }
    .pos { color: #b45309; font-weight: 600; }
    .neg { color: #047857; font-weight: 600; }
    .note { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 14px; font-size: 12px; color: #334155; margin-top: 20px; }
    @media print { body { margin: 16px; } }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>ArchMind AI — Structural Material Estimation Report</h1>
      <div class="meta">Source Geometry: ${escapeHtml(filename)} · Generated: ${escapeHtml(new Date(prediction.timestamp).toLocaleString())}</div>
    </div>
    <div class="meta" style="text-align:right">
      Engine: ${escapeHtml(prediction.engine_metadata.inference_mode)}<br/>
      Grade: ${escapeHtml(config.concreteGrade)} · Soil: ${escapeHtml(prediction.engine_metadata.soil_profile.label)}
    </div>
  </header>

  <h2>1. Material Forecast Summary</h2>
  <div class="grid">
    <div class="card">
      <div class="card-label">Cement Required</div>
      <div class="card-value">${p.cement.bags_50kg.toLocaleString()} bags</div>
      <div class="card-sub">50 kg bags · ${p.cement.tonnes.toFixed(2)} t · ${p.cement.kg_per_m2_gfa} kg/m²</div>
    </div>
    <div class="card">
      <div class="card-label">Reinforcement Steel</div>
      <div class="card-value">${p.steel.tonnes.toFixed(2)} t</div>
      <div class="card-sub">${p.steel.kg_total.toLocaleString()} kg · ${p.steel.kg_per_m2_gfa} kg/m²</div>
    </div>
    <div class="card">
      <div class="card-label">Fly Ash Bricks</div>
      <div class="card-value">${p.fly_ash_bricks.units.toLocaleString()}</div>
      <div class="card-sub">Mortar: ${p.fly_ash_bricks.mortar_wet_m3} m³ · Load: ${p.fly_ash_bricks.dead_load_tonnes} t</div>
    </div>
    <div class="card">
      <div class="card-label">AAC Blocks</div>
      <div class="card-value">${p.aac_blocks.units.toLocaleString()}</div>
      <div class="card-sub">Load: ${p.aac_blocks.dead_load_tonnes} t (${p.aac_blocks.dead_load_saved_pct}% lighter)</div>
    </div>
  </div>

  <h2>2. Extracted 3D STL Geometry &amp; Structural Configuration</h2>
  <table>
    <tbody>
      <tr><th>Bounding Dimensions (L × W × H)</th><td class="num">${geometry.dimensions.length_m} × ${geometry.dimensions.width_m} × ${geometry.dimensions.height_m} m</td><th>Foundation Depth</th><td class="num">${config.foundationDepthM.toFixed(2)} m</td></tr>
      <tr><th>Footprint Area / Gross Floor Area</th><td class="num">${geometry.footprint_area_m2} m² / ${gfa} m²</td><th>Wall Thickness</th><td class="num">${config.wallThicknessMm} mm</td></tr>
      <tr><th>Enclosed Mesh Volume</th><td class="num">${geometry.mesh_volume_m3} m³</td><th>Floors Configured</th><td class="num">${config.floors}</td></tr>
      <tr><th>Mesh Integrity &amp; Faces</th><td class="num">${geometry.is_watertight ? 'Watertight' : 'Open Shell'} · ${geometry.triangle_count.toLocaleString()} tris</td><th>Openings Deduction</th><td class="num">${Math.round(config.openingsRatio * 100)}%</td></tr>
    </tbody>
  </table>

  <h2>3. Level-by-Level Bill of Quantities</h2>
  <table>
    <thead>
      <tr><th>Level</th><th class="num">Cement (t)</th><th class="num">Steel (t)</th><th class="num">Fly Ash Bricks</th><th class="num">AAC Blocks</th></tr>
    </thead>
    <tbody>${floorRows}</tbody>
  </table>

  <h2>4. SHAP Explainability — Feature Attributions</h2>
  <p class="meta">Method: ${escapeHtml(prediction.engine_metadata.explainer_method)}. Cement Base Value: ${prediction.shap.cement.base_value.toFixed(2)} t → Final: ${prediction.shap.cement.predicted_value.toFixed(2)} t. Steel Base Value: ${prediction.shap.steel.base_value.toFixed(2)} t → Final: ${prediction.shap.steel.predicted_value.toFixed(2)} t.</p>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;">
    <table>
      <thead><tr><th>Cement Driver</th><th class="num">Input</th><th class="num">SHAP Impact</th></tr></thead>
      <tbody>${cementShapRows}</tbody>
    </table>
    <table>
      <thead><tr><th>Steel Driver</th><th class="num">Input</th><th class="num">SHAP Impact</th></tr></thead>
      <tbody>${steelShapRows}</tbody>
    </table>
  </div>

  <div class="note">
    <strong>Methodology &amp; Sustainability Note:</strong> Switching masonry infill from Fly Ash Bricks (${p.fly_ash_bricks.dead_load_tonnes} t) to AAC Blocks (${p.aac_blocks.dead_load_tonnes} t) reduces wall dead load by ${p.aac_blocks.dead_load_saved_tonnes} tonnes (${p.aac_blocks.dead_load_saved_pct}%). All figures are generated by the ArchMind AI Python backend for pre-construction planning and should be verified by a licensed structural engineer prior to procurement.
  </div>
</body>
</html>`;

  const stem = filename.replace(/\.stl$/i, '');
  triggerDownload(`${stem}_archmind_report.html`, html, 'text/html;charset=utf-8');
}
