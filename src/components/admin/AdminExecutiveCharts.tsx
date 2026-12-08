import { formatINR } from '../../lib/api';

export function DarkAttendanceBarChart({
  series,
}: {
  series: Array<{ date: string; members: number; staff: number }>;
}) {
  const maxVal = Math.max(4, ...series.map((s) => Math.max(s.members, s.staff)));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>14-Day Check-In Volume</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[#FF8A00] rounded-xs inline-block" /> Members
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-sky-400 rounded-xs inline-block" /> Staff
          </span>
        </div>
      </div>
      <div className="grid grid-cols-14 gap-1.5 items-end h-44 pt-4 pb-2 px-3 border border-white/[0.06] rounded-lg bg-[#070B14]">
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
                  className="w-2.5 bg-[#FF8A00] rounded-t-xs transition-all"
                  style={{ height: `${Math.max(s.members > 0 ? 8 : 2, mh)}%` }}
                />
                <div
                  className="w-2 bg-sky-400 rounded-t-xs transition-all"
                  style={{ height: `${Math.max(s.staff > 0 ? 8 : 2, sh)}%` }}
                />
              </div>
              <span className="text-[9px] font-mono text-slate-500 tabular-nums">{s.date.slice(5)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MonthlyRevenueChart({
  series,
}: {
  series: Array<{ month: string; revenue: number; count: number }>;
}) {
  const maxRev = Math.max(1000, ...series.map((s) => s.revenue));
  const totalSixMonths = series.reduce((acc, s) => acc + s.revenue, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>6-Month Verified Collections</span>
        <span className="font-mono text-amber-300 tabular-nums font-semibold">
          {formatINR(totalSixMonths)}
        </span>
      </div>
      <div className="grid grid-cols-6 gap-2.5 items-end h-44 pt-5 pb-2 px-3 border border-white/[0.06] rounded-lg bg-[#070B14]">
        {series.map((s) => {
          const pct = Math.round((s.revenue / maxRev) * 100);
          return (
            <div
              key={s.month}
              className="flex flex-col items-center justify-end h-full gap-1.5"
              title={`${s.month}: ${formatINR(s.revenue)} (${s.count} payments)`}
            >
              <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate max-w-full">
                {s.revenue > 0 ? `₹${Math.round(s.revenue / 1000)}k` : '₹0'}
              </div>
              <div className="w-full flex items-end justify-center flex-1">
                <div
                  className="w-7 sm:w-9 bg-gradient-to-t from-[#FF8A00] to-amber-400 rounded-t-sm transition-all"
                  style={{ height: `${Math.max(s.revenue > 0 ? 8 : 3, pct)}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-slate-500 tabular-nums">{s.month.slice(2)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
