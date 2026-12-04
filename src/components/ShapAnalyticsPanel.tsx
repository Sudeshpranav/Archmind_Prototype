import { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PredictionResult } from '../types/archmind';
import {
  REVEAL_EASE,
  ScrollReveal,
  StaggerContainer,
  StaggerItem,
  VIEWPORT_CONFIG,
  useOnceInView,
} from './ScrollReveal';

interface ShapAnalyticsPanelProps {
  prediction: PredictionResult;
}

type AnalyticsTab = 'shap' | 'masonry' | 'floors';
type ShapTarget = 'cement' | 'steel';

export function ShapAnalyticsPanel({ prediction }: ShapAnalyticsPanelProps) {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('shap');
  const [shapTarget, setShapTarget] = useState<ShapTarget>('cement');
  const panelRef = useRef<HTMLElement | null>(null);
  const chartsVisible = useOnceInView(panelRef);
  const prefersReducedMotion = useReducedMotion();
  const chartAnimationEnabled = !prefersReducedMotion;
  const rowObserverAvailable =
    typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function';
  const animateRows = !prefersReducedMotion && rowObserverAvailable;

  const activeShap = prediction.shap[shapTarget];
  const shapChartData = activeShap.contributions.map((item) => ({
    name: item.label.replace(/\s*\([^)]*\)/, ''),
    fullLabel: item.label,
    inputValue: item.input_value,
    shap: item.shap_value,
  }));

  const p = prediction.predictions;
  const masonryComparisonData = [
    {
      metric: 'Wall Dead Load (t)',
      'Fly Ash Bricks': p.fly_ash_bricks.dead_load_tonnes,
      'AAC Blocks': p.aac_blocks.dead_load_tonnes,
    },
    {
      metric: 'Masonry CO₂e (t)',
      'Fly Ash Bricks': p.fly_ash_bricks.embodied_co2_tonnes,
      'AAC Blocks': p.aac_blocks.embodied_co2_tonnes,
    },
  ];

  const carbonBreakdownData = [
    {
      source: 'Cement',
      tonnesCo2: p.cement.embodied_co2_tonnes,
      fill: '#10B981',
    },
    {
      source: 'Steel Rebar',
      tonnesCo2: p.steel.embodied_co2_tonnes,
      fill: '#38BDF8',
    },
    {
      source: 'Fly Ash Masonry',
      tonnesCo2: p.fly_ash_bricks.embodied_co2_tonnes,
      fill: '#F59E0B',
    },
    {
      source: 'AAC Masonry',
      tonnesCo2: p.aac_blocks.embodied_co2_tonnes,
      fill: '#34D399',
    },
  ];

  return (
    <ScrollReveal>
    <section ref={panelRef} className="rounded-lg border border-slate-800 bg-[#0E1525]">
      {/* Section Header & Segmented Tab Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-800 px-6 py-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-50">
            Explainability &amp; Interactive Structural Analytics
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {prediction.engine_metadata.explainer_method}
          </p>
        </div>

        <div className="flex items-center gap-1 self-start rounded-md bg-[#080D18] p-1 sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('shap')}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'shap'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            SHAP Explainability
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('masonry')}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'masonry'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Masonry &amp; Carbon
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('floors')}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'floors'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Per-Level BOQ
          </button>
        </div>
      </div>

      {/* TAB 1: SHAP EXPLAINABILITY */}
      {activeTab === 'shap' && (
        <div className="p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-800/80 pb-5 md:flex-row md:items-center">
            <div className="flex items-center gap-1 rounded-md bg-[#080D18] p-1 self-start">
              <button
                type="button"
                onClick={() => setShapTarget('cement')}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  shapTarget === 'cement'
                    ? 'bg-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Cement Tonnage Attribution
              </button>
              <button
                type="button"
                onClick={() => setShapTarget('steel')}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  shapTarget === 'steel'
                    ? 'bg-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Steel Tonnage Attribution
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-xs tabular-nums">
              <div>
                <span className="text-slate-400">Baseline E[f(x)]: </span>
                <span className="font-semibold text-slate-200">
                  {activeShap.base_value.toFixed(2)} t
                </span>
              </div>
              <div>
                <span className="text-slate-400">Final Output: </span>
                <span className="font-semibold text-emerald-400">
                  {activeShap.predicted_value.toFixed(2)} t
                </span>
              </div>
              <div>
                <span className="text-slate-400">Additive Check: </span>
                <span className="font-semibold text-slate-200">
                  {activeShap.sum_check.toFixed(2)} t
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Horizontal Signed SHAP Impact Bar Chart */}
            <div className="lg:col-span-7">
              <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
                <span>Signed Feature Impact on {shapTarget === 'cement' ? 'Cement' : 'Steel'} (tonnes)</span>
                <span className="font-mono">
                  <span className="text-amber-400">+ Increases demand</span> ·{' '}
                  <span className="text-emerald-400">− Reduces demand</span>
                </span>
              </div>
              <div className="h-[290px] w-full">
                {chartsVisible ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={shapChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={{ stroke: '#334155' }}
                      tickLine={{ stroke: '#334155' }}
                      unit=" t"
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={136}
                      tick={{ fill: '#CBD5E1', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <ReferenceLine x={0} stroke="#475569" />
                    <Tooltip
                      cursor={{ fill: 'rgba(30, 41, 59, 0.45)' }}
                      contentStyle={{
                        backgroundColor: '#0B1221',
                        borderColor: '#334155',
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                      formatter={(value: unknown) => {
                        const num = Number(value);
                        return [`${num >= 0 ? '+' : ''}${num.toFixed(3)} tonnes`, 'SHAP Value'];
                      }}
                    />
                    <Bar dataKey="shap" radius={[3, 3, 3, 3]} barSize={22} isAnimationActive={chartAnimationEnabled}>
                      {shapChartData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.shap >= 0 ? '#F59E0B' : '#10B981'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                ) : (
                  <div className="h-full w-full rounded-md border border-slate-800/60 bg-[#0B1221]/50" />
                )}
              </div>
            </div>

            {/* Tabular SHAP Audit Table */}
            <div className="lg:col-span-5">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2.5 pr-3 font-medium">Input Feature</th>
                      <th className="py-2.5 px-2 text-right font-medium">Value</th>
                      <th className="py-2.5 pl-2 text-right font-medium">SHAP (t)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {activeShap.contributions.map((row, idx) => (
                      <motion.tr
                        key={`${shapTarget}-${row.feature}`}
                        initial={animateRows ? { opacity: 0, y: 30 } : false}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={VIEWPORT_CONFIG}
                        transition={{ duration: 0.9, delay: idx * 0.14, ease: REVEAL_EASE }}
                        className="hover:bg-slate-800/30"
                      >
                        <td className="py-2.5 pr-3 text-slate-200">{row.label}</td>
                        <td className="py-2.5 px-2 text-right font-mono text-slate-300 tabular-nums">
                          {row.input_value}
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right font-mono font-semibold tabular-nums ${
                            row.shap_value >= 0 ? 'text-amber-400' : 'text-emerald-400'
                          }`}
                        >
                          {row.shap_value >= 0 ? '+' : ''}
                          {row.shap_value.toFixed(3)}
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-slate-400">
                Each SHAP value quantifies the exact marginal contribution of that structural input
                relative to the baseline reference structure, guaranteeing exact additive balance.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MASONRY & EMBODIED CARBON ANALYTICS */}
      {activeTab === 'masonry' && (
        <div className="p-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Fly Ash Bricks vs. AAC Blocks — Dead Load &amp; Carbon
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Net masonry volume: {prediction.masonry_summary.net_masonry_volume_m3} m³ across{' '}
                {prediction.masonry_summary.net_wall_area_m2} m² net wall area (after{' '}
                {prediction.masonry_summary.openings_deduction_pct}% openings deduction).
              </p>

              <div className="mt-5 h-[260px] w-full">
                {chartsVisible ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={masonryComparisonData}
                    margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="metric"
                      tick={{ fill: '#CBD5E1', fontSize: 12 }}
                      axisLine={{ stroke: '#334155' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(30, 41, 59, 0.45)' }}
                      contentStyle={{
                        backgroundColor: '#0B1221',
                        borderColor: '#334155',
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Bar dataKey="Fly Ash Bricks" fill="#F59E0B" radius={[4, 4, 0, 0]} barSize={36} isAnimationActive={chartAnimationEnabled} />
                    <Bar dataKey="AAC Blocks" fill="#10B981" radius={[4, 4, 0, 0]} barSize={36} isAnimationActive={chartAnimationEnabled} />
                  </BarChart>
                </ResponsiveContainer>
                ) : (
                  <div className="h-full w-full rounded-md border border-slate-800/60 bg-[#0B1221]/50" />
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Structural Embodied Carbon Breakdown (tCO₂e)
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Total estimated upfront emissions:{' '}
                <span className="font-mono text-emerald-400 tabular-nums">
                  {prediction.masonry_summary.total_structural_co2_with_aac_tonnes} tCO₂e
                </span>{' '}
                with AAC vs.{' '}
                <span className="font-mono text-slate-200 tabular-nums">
                  {prediction.masonry_summary.total_structural_co2_with_bricks_tonnes} tCO₂e
                </span>{' '}
                with Fly Ash Bricks.
              </p>

              <div className="mt-5 h-[260px] w-full">
                {chartsVisible ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={carbonBreakdownData}
                    margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="source"
                      tick={{ fill: '#CBD5E1', fontSize: 12 }}
                      axisLine={{ stroke: '#334155' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                      unit=" t"
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(30, 41, 59, 0.45)' }}
                      contentStyle={{
                        backgroundColor: '#0B1221',
                        borderColor: '#334155',
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                      formatter={(val: unknown) => [`${Number(val).toFixed(2)} tCO₂e`, 'Embodied Carbon']}
                    />
                    <Bar dataKey="tonnesCo2" radius={[4, 4, 0, 0]} barSize={38} isAnimationActive={chartAnimationEnabled}>
                      {carbonBreakdownData.map((item) => (
                        <Cell key={item.source} fill={item.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                ) : (
                  <div className="h-full w-full rounded-md border border-slate-800/60 bg-[#0B1221]/50" />
                )}
              </div>
            </div>
          </div>

          <StaggerContainer className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-5 sm:grid-cols-3">
            <StaggerItem>
              <div className="text-xs text-slate-400">Dead Load Saved (AAC vs Bricks)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
                {p.aac_blocks.dead_load_saved_tonnes} t ({p.aac_blocks.dead_load_saved_pct}%)
              </div>
            </StaggerItem>
            <StaggerItem>
              <div className="text-xs text-slate-400">Industrial Fly Ash Recycled</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                {p.fly_ash_bricks.fly_ash_recycled_tonnes} tonnes
              </div>
            </StaggerItem>
            <StaggerItem>
              <div className="text-xs text-slate-400">Mortar vs. Thin-Bed Adhesive</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                {p.fly_ash_bricks.mortar_wet_m3} m³ vs. {p.aac_blocks.adhesive_kg} kg
              </div>
            </StaggerItem>
          </StaggerContainer>
        </div>
      )}

      {/* TAB 3: PER-LEVEL BILL OF QUANTITIES */}
      {activeTab === 'floors' && (
        <div className="p-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <h3 className="text-sm font-semibold text-slate-100">
                Structural Cement &amp; Steel Distribution by Level
              </h3>
              <div className="mt-4 h-[260px] w-full">
                {chartsVisible ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={prediction.per_floor_breakdown}
                    margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="level"
                      tick={{ fill: '#CBD5E1', fontSize: 11 }}
                      axisLine={{ stroke: '#334155' }}
                      tickLine={false}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                      height={46}
                    />
                    <YAxis
                      tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                      unit=" t"
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(30, 41, 59, 0.45)' }}
                      contentStyle={{
                        backgroundColor: '#0B1221',
                        borderColor: '#334155',
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="cement_tonnes" name="Cement (t)" fill="#10B981" radius={[3, 3, 0, 0]} isAnimationActive={chartAnimationEnabled} />
                    <Bar dataKey="steel_tonnes" name="Steel (t)" fill="#38BDF8" radius={[3, 3, 0, 0]} isAnimationActive={chartAnimationEnabled} />
                  </BarChart>
                </ResponsiveContainer>
                ) : (
                  <div className="h-full w-full rounded-md border border-slate-800/60 bg-[#0B1221]/50" />
                )}
              </div>
            </div>

            <div className="lg:col-span-6 overflow-x-auto">
              <h3 className="text-sm font-semibold text-slate-100">
                Level-by-Level Quantity Schedule
              </h3>
              <table className="mt-3 w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Level</th>
                    <th className="py-2.5 px-2 text-right font-medium">Cement (t)</th>
                    <th className="py-2.5 px-2 text-right font-medium">Steel (t)</th>
                    <th className="py-2.5 px-2 text-right font-medium">Fly Ash Bricks</th>
                    <th className="py-2.5 pl-2 text-right font-medium">AAC Blocks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                  {prediction.per_floor_breakdown.map((row) => (
                    <tr key={row.level} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3 font-sans text-slate-200">{row.level}</td>
                      <td className="py-2.5 px-2 text-right text-emerald-400">
                        {row.cement_tonnes.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-2 text-right text-sky-400">
                        {row.steel_tonnes.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-300">
                        {row.fly_ash_bricks > 0 ? row.fly_ash_bricks.toLocaleString() : '—'}
                      </td>
                      <td className="py-2.5 pl-2 text-right text-slate-300">
                        {row.aac_blocks > 0 ? row.aac_blocks.toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
    </ScrollReveal>
  );
}
