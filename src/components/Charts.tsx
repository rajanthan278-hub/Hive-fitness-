import { useMemo, useState } from 'react';
import { formatWeightSessionLabel } from '../types/gym';

export interface WeightPoint {
  id: number;
  day_number: number;
  entry_date: string;
  session_type?: string;
  weight_kg: number;
  recorded_at: string;
}

const FOUR_SERIES = [
  {
    key: 'MORNING_IN',
    short: 'M-IN',
    label: 'Morning IN (Pre)',
    darkStroke: '#FF8A00',
    lightStroke: '#ea580c',
  },
  {
    key: 'MORNING_OUT',
    short: 'M-OUT',
    label: 'Morning OUT (Post)',
    darkStroke: '#38BDF8',
    lightStroke: '#0284c7',
  },
  {
    key: 'EVENING_IN',
    short: 'E-IN',
    label: 'Evening IN (Pre)',
    darkStroke: '#22C55E',
    lightStroke: '#16a34a',
  },
  {
    key: 'EVENING_OUT',
    short: 'E-OUT',
    label: 'Evening OUT (Post)',
    darkStroke: '#C084FC',
    lightStroke: '#9333ea',
  },
] as const;

type SeriesFilter = 'ALL' | 'MORNING_IN' | 'MORNING_OUT' | 'EVENING_IN' | 'EVENING_OUT';

interface BucketPoint {
  bucketKey: string;
  label: string;
  sub: string;
  values: Record<string, { value: number; count: number; recordedAt?: string }>;
}

export function WeightProgressChart({
  history,
  startingWeight,
  theme = 'light',
}: {
  history: WeightPoint[];
  startingWeight?: number | null;
  theme?: 'light' | 'dark';
}) {
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>('ALL');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const dark = theme === 'dark';

  const activeSeries = useMemo(
    () => (seriesFilter === 'ALL' ? FOUR_SERIES : FOUR_SERIES.filter((s) => s.key === seriesFilter)),
    [seriesFilter]
  );

  const buckets = useMemo<BucketPoint[]>(() => {
    if (history.length === 0) return [];

    if (granularity === 'daily') {
      const map = new Map<string, BucketPoint>();
      for (const h of history) {
        const st = h.session_type || 'LEGACY';
        const key = `${h.entry_date}#D${h.day_number}`;
        let b = map.get(key);
        if (!b) {
          b = {
            bucketKey: key,
            label: `D${h.day_number}`,
            sub: h.entry_date,
            values: {},
          };
          map.set(key, b);
        }
        b.values[st] = { value: h.weight_kg, count: 1, recordedAt: h.recorded_at };
      }
      return Array.from(map.values());
    }

    if (granularity === 'weekly') {
      const map = new Map<
        number,
        { label: string; sub: string; sums: Record<string, { total: number; count: number }> }
      >();
      for (const h of history) {
        const wk = Math.floor((h.day_number - 1) / 7) + 1;
        const st = h.session_type || 'LEGACY';
        let b = map.get(wk);
        if (!b) {
          b = { label: `W${wk}`, sub: `Week ${wk}`, sums: {} };
          map.set(wk, b);
        }
        if (!b.sums[st]) b.sums[st] = { total: 0, count: 0 };
        b.sums[st].total += h.weight_kg;
        b.sums[st].count += 1;
      }
      return Array.from(map.entries()).map(([wk, b]) => {
        const values: BucketPoint['values'] = {};
        for (const [st, s] of Object.entries(b.sums)) {
          values[st] = { value: s.total / s.count, count: s.count };
        }
        return {
          bucketKey: `W${wk}`,
          label: b.label,
          sub: b.sub,
          values,
        };
      });
    }

    const monthMap = new Map<
      string,
      { label: string; sub: string; sums: Record<string, { total: number; count: number }> }
    >();
    for (const h of history) {
      const m = h.entry_date.slice(0, 7);
      const st = h.session_type || 'LEGACY';
      let b = monthMap.get(m);
      if (!b) {
        b = { label: m, sub: m, sums: {} };
        monthMap.set(m, b);
      }
      if (!b.sums[st]) b.sums[st] = { total: 0, count: 0 };
      b.sums[st].total += h.weight_kg;
      b.sums[st].count += 1;
    }
    return Array.from(monthMap.entries()).map(([m, b]) => {
      const values: BucketPoint['values'] = {};
      for (const [st, s] of Object.entries(b.sums)) {
        values[st] = { value: s.total / s.count, count: s.count };
      }
      return {
        bucketKey: m,
        label: b.label,
        sub: b.sub,
        values,
      };
    });
  }, [history, granularity]);

  if (history.length === 0) {
    return (
      <div
        className={`rounded-2xl border p-6 text-center text-sm ${
          dark
            ? 'border-white/[0.08] bg-[#202630] text-[#A1A8B3]'
            : 'border-slate-200 bg-slate-50 text-slate-500'
        }`}
      >
        No weight entries recorded yet. Submit a daily weight entry to view progress charts.
      </div>
    );
  }

  const width = 640;
  const height = 250;
  const padL = 54;
  const padR = 20;
  const padT = 20;
  const padB = 34;

  const visibleSeriesKeys = activeSeries.map((s) => s.key as string);
  const allVals: number[] = [];
  for (const b of buckets) {
    for (const [k, entry] of Object.entries(b.values)) {
      if (seriesFilter === 'ALL' || visibleSeriesKeys.includes(k)) {
        allVals.push(entry.value);
      }
    }
  }
  if (typeof startingWeight === 'number') allVals.push(startingWeight);
  if (allVals.length === 0) {
    for (const h of history) allVals.push(h.weight_kg);
  }

  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = Math.max(2, rawMax - rawMin);
  const minVal = Math.floor((rawMin - span * 0.15) * 10) / 10;
  const maxVal = Math.ceil((rawMax + span * 0.15) * 10) / 10;

  const xFor = (i: number) => {
    if (buckets.length === 1) return padL + (width - padL - padR) / 2;
    return padL + (i / (buckets.length - 1)) * (width - padL - padR);
  };
  const yFor = (v: number) => padT + ((maxVal - v) / (maxVal - minVal || 1)) * (height - padT - padB);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minVal + (maxVal - minVal) * t);

  const selectedBucket = activeIdx !== null ? buckets[activeIdx] : buckets[buckets.length - 1];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'ALL', label: 'All 4 Entries' },
              { key: 'MORNING_IN', label: 'Morning IN' },
              { key: 'MORNING_OUT', label: 'Morning OUT' },
              { key: 'EVENING_IN', label: 'Evening IN' },
              { key: 'EVENING_OUT', label: 'Evening OUT' },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setSeriesFilter(f.key)}
              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                seriesFilter === f.key
                  ? dark
                    ? 'bg-[#FF8A00] border-[#FF8A00] text-[#0B0D10]'
                    : 'bg-slate-900 border-slate-900 text-white'
                  : dark
                  ? 'bg-[#0B0D10] border-white/[0.08] text-[#A1A8B3] hover:text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div
          className={`inline-flex items-center gap-1 p-1 rounded-xl border ${
            dark ? 'bg-[#0B0D10] border-white/[0.08]' : 'bg-slate-100 border-slate-200'
          }`}
        >
          {(['daily', 'weekly', 'monthly'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                setGranularity(g);
                setActiveIdx(null);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 capitalize cursor-pointer ${
                granularity === g
                  ? dark
                    ? 'bg-[#FF8A00] text-[#0B0D10]'
                    : 'bg-white text-slate-900 shadow-sm'
                  : dark
                  ? 'text-[#A1A8B3] hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Distinct Legend for all four daily series */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
        {activeSeries.map((s) => (
          <span key={s.key} className={`inline-flex items-center gap-1.5 ${dark ? 'text-[#A1A8B3]' : 'text-slate-600'}`}>
            <span
              className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
              style={{ backgroundColor: dark ? s.darkStroke : s.lightStroke }}
            />
            {s.label}
          </span>
        ))}
        {typeof startingWeight === 'number' && (
          <span className={`inline-flex items-center gap-1.5 ${dark ? 'text-[#A1A8B3]' : 'text-slate-500'}`}>
            <span className="w-3 border-t border-dashed border-slate-400 inline-block" />
            Baseline ({startingWeight.toFixed(1)} kg)
          </span>
        )}
      </div>

      <div
        className={`relative rounded-2xl border p-3 ${
          dark ? 'border-white/[0.08] bg-[#202630]' : 'border-slate-200 bg-white'
        }`}
      >
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 overflow-visible">
          {yTicks.map((tick, idx) => {
            const y = yFor(tick);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke={dark ? 'rgba(255,255,255,0.08)' : '#e2e8f0'}
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className={`${dark ? 'fill-[#A1A8B3]' : 'fill-slate-400'} text-[10px] font-mono`}
                >
                  {tick.toFixed(1)}
                </text>
              </g>
            );
          })}

          {typeof startingWeight === 'number' && (
            <line
              x1={padL}
              y1={yFor(startingWeight)}
              x2={width - padR}
              y2={yFor(startingWeight)}
              stroke={dark ? '#64748b' : '#94a3b8'}
              strokeDasharray="4 4"
              strokeWidth="1.25"
            />
          )}

          {/* Active vertical highlight guide */}
          {buckets.map((b, i) => {
            const cx = xFor(i);
            const isSelected = (activeIdx !== null ? activeIdx : buckets.length - 1) === i;
            const showXLabel =
              buckets.length <= 8 || i === 0 || i === buckets.length - 1 || i % Math.ceil(buckets.length / 6) === 0;
            return (
              <g key={b.bucketKey}>
                {isSelected && (
                  <line
                    x1={cx}
                    y1={padT}
                    x2={cx}
                    y2={height - padB}
                    stroke={dark ? 'rgba(255,138,0,0.35)' : 'rgba(15,23,42,0.18)'}
                    strokeDasharray="3 3"
                    strokeWidth="1.2"
                  />
                )}
                {showXLabel && (
                  <text
                    x={cx}
                    y={height - 10}
                    textAnchor="middle"
                    className={`${dark ? 'fill-[#A1A8B3]' : 'fill-slate-500'} text-[10px] font-mono`}
                  >
                    {b.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Independent lines & points per session type (never merged) */}
          {activeSeries.map((series) => {
            const stroke = dark ? series.darkStroke : series.lightStroke;
            const seriesPts = buckets
              .map((b, idx) => {
                const entry = b.values[series.key];
                return entry ? { idx, cx: xFor(idx), cy: yFor(entry.value), val: entry.value } : null;
              })
              .filter((pt): pt is { idx: number; cx: number; cy: number; val: number } => pt !== null);

            if (seriesPts.length === 0) return null;
            const pathD = seriesPts
              .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.cx.toFixed(1)} ${pt.cy.toFixed(1)}`)
              .join(' ');

            return (
              <g key={series.key}>
                {seriesPts.length > 1 && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={stroke}
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                {seriesPts.map((pt) => {
                  const selected = (activeIdx !== null ? activeIdx : buckets.length - 1) === pt.idx;
                  return (
                    <circle
                      key={`${series.key}-${pt.idx}`}
                      cx={pt.cx}
                      cy={pt.cy}
                      r={selected ? 5.5 : 3.8}
                      fill={stroke}
                      stroke={dark ? '#171B22' : '#ffffff'}
                      strokeWidth="1.8"
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setActiveIdx(pt.idx)}
                      onClick={() => setActiveIdx(pt.idx)}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* Legacy / Baseline single markers when viewing All 4 */}
          {seriesFilter === 'ALL' &&
            buckets.map((b, idx) =>
              (['INITIAL', 'MORNING', 'EVENING', 'LEGACY'] as const).map((legacyKey) => {
                const entry = b.values[legacyKey];
                if (!entry) return null;
                return (
                  <circle
                    key={`${legacyKey}-${idx}`}
                    cx={xFor(idx)}
                    cy={yFor(entry.value)}
                    r={3.2}
                    fill={dark ? '#94A3B8' : '#64748b'}
                    stroke={dark ? '#171B22' : '#ffffff'}
                    strokeWidth="1.5"
                    className="cursor-pointer"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => setActiveIdx(idx)}
                  />
                );
              })
            )}
        </svg>

        {/* Per-period independent 4-entry breakdown */}
        {selectedBucket && (
          <div
            className={`mt-2 rounded-xl px-3 py-2.5 border text-xs ${
              dark
                ? 'bg-[#171B22] border-white/[0.08] text-white'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-center justify-between font-mono text-[11px] mb-2">
              <span className="font-semibold">
                {selectedBucket.label} · {selectedBucket.sub}
              </span>
              <span className={dark ? 'text-[#A1A8B3]' : 'text-slate-500'}>
                {granularity === 'daily' ? 'Recorded Weights' : 'Period Averages'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {FOUR_SERIES.map((s) => {
                const entry = selectedBucket.values[s.key];
                const color = dark ? s.darkStroke : s.lightStroke;
                return (
                  <div
                    key={s.key}
                    className={`px-2.5 py-1.5 rounded-lg border ${
                      dark ? 'bg-[#0B0D10] border-white/[0.06]' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] font-medium" style={{ color }}>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
                      {s.short}
                    </div>
                    <div className="font-mono font-bold tabular-nums mt-0.5">
                      {entry ? `${entry.value.toFixed(3)} kg` : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
            {Object.entries(selectedBucket.values)
              .filter(([k]) => !FOUR_SERIES.some((s) => s.key === k))
              .map(([k, entry]) => (
                <div key={k} className="mt-1.5 text-[11px] font-mono text-[#A1A8B3] tabular-nums">
                  {formatWeightSessionLabel(k)}: {entry.value.toFixed(3)} kg
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AttendanceBarChart({
  series,
}: {
  series: Array<{ date: string; members: number; staff: number }>;
}) {
  const maxVal = Math.max(4, ...series.map((s) => Math.max(s.members, s.staff)));
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>14-Day Attendance Volume</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-amber-600 rounded-xs inline-block" /> Members
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-slate-800 rounded-xs inline-block" /> Staff
          </span>
        </div>
      </div>
      <div className="grid grid-cols-14 gap-1.5 items-end h-44 pt-4 pb-1 px-2 border border-slate-200 rounded-lg bg-white">
        {series.map((s) => {
          const mh = Math.round((s.members / maxVal) * 100);
          const sh = Math.round((s.staff / maxVal) * 100);
          return (
            <div
              key={s.date}
              className="flex flex-col items-center justify-end h-full gap-1 group"
              title={`${s.date}: ${s.members} members, ${s.staff} staff`}
            >
              <div className="w-full flex items-end justify-center gap-0.5 flex-1">
                <div
                  className="w-2.5 bg-amber-500 rounded-t-xs transition-all"
                  style={{ height: `${Math.max(s.members > 0 ? 6 : 2, mh)}%` }}
                />
                <div
                  className="w-2 bg-slate-800 rounded-t-xs transition-all"
                  style={{ height: `${Math.max(s.staff > 0 ? 6 : 2, sh)}%` }}
                />
              </div>
              <span className="text-[9px] font-mono text-slate-400 tabular-nums">{s.date.slice(5)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
