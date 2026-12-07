"use client";

type Series = { label: string; color: string; points: { x: number; y: number }[]; dashed?: boolean };
type Marker = { x: number; label: string };

/** Small dependency-free SVG line chart (x = unix time). */
export function LineChart({
  series,
  markers = [],
  hline,
  height = 220,
  yFmt = (v: number) => v.toFixed(0),
  xFmt = (v: number) => new Date(v * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "2-digit" }),
  ariaLabel,
}: {
  series: Series[];
  markers?: Marker[];
  hline?: { y: number; label: string; color?: string };
  height?: number;
  yFmt?: (v: number) => string;
  xFmt?: (v: number) => string;
  ariaLabel: string;
}) {
  const W = 640;
  const H = height;
  const pad = { l: 56, r: 12, t: 12, b: 28 };
  const xs = series.flatMap((s) => s.points.map((p) => p.x));
  const ys = series.flatMap((s) => s.points.map((p) => p.y)).concat(hline ? [hline.y] : []);
  if (xs.length === 0) return <div className="muted">No data</div>;
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y1 = Math.max(1e-9, ...ys) * 1.08;
  const sx = (x: number) => pad.l + ((x - x0) / Math.max(1, x1 - x0)) * (W - pad.l - pad.r);
  const sy = (y: number) => H - pad.b - (y / y1) * (H - pad.t - pad.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * y1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={ariaLabel}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} className="grid" />
          <text x={pad.l - 6} y={sy(t) + 4} textAnchor="end" className="axis">
            {yFmt(t)}
          </text>
        </g>
      ))}
      <text x={pad.l} y={H - 8} className="axis">{xFmt(x0)}</text>
      <text x={W - pad.r} y={H - 8} textAnchor="end" className="axis">{xFmt(x1)}</text>
      {markers.filter((m) => m.x >= x0 && m.x <= x1).map((m, i) => (
        <g key={m.label}>
          <line x1={sx(m.x)} x2={sx(m.x)} y1={pad.t} y2={H - pad.b} className="marker" />
          <text x={sx(m.x) - 4} y={pad.t + 12 + i * 13} textAnchor="end" className="axis marker-label">{m.label}</text>
        </g>
      ))}
      {hline && (
        <g>
          <line x1={pad.l} x2={W - pad.r} y1={sy(hline.y)} y2={sy(hline.y)} stroke={hline.color ?? "var(--warn)"} strokeDasharray="4 4" />
          <text x={W - pad.r - 4} y={sy(hline.y) - 4} textAnchor="end" className="axis" fill={hline.color ?? "var(--warn)"}>{hline.label}</text>
        </g>
      )}
      {series.map((s) => (
        <polyline
          key={s.label}
          fill="none"
          stroke={s.color}
          strokeWidth={2}
          strokeDasharray={s.dashed ? "5 4" : undefined}
          points={s.points.map((p) => `${sx(p.x)},${sy(p.y)}`).join(" ")}
        />
      ))}
      <g transform={`translate(${pad.l + 8}, ${pad.t + 4})`}>
        {series.map((s, i) => (
          <g key={s.label} transform={`translate(${i * 150}, 0)`}>
            <rect width={10} height={3} y={6} fill={s.color} />
            <text x={14} y={11} className="axis">{s.label}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

export function HealthBar({ hf }: { hf: number }) {
  const v = Number.isFinite(hf) ? Math.min(hf, 2.5) : 2.5;
  const cls = !Number.isFinite(hf) || hf > 1.5 ? "ok" : hf > 1.2 ? "watch" : hf > 1.0 ? "risk" : "bad";
  const label = !Number.isFinite(hf) ? "No debt" : hf > 1.5 ? "Safe" : hf > 1.2 ? "Watch" : hf > 1.0 ? "At risk" : "Liquidatable";
  return (
    <div className="health" aria-label={`Health factor ${Number.isFinite(hf) ? hf.toFixed(2) : "infinite"}: ${label}`}>
      <div className="health-track">
        <div className={`health-fill ${cls}`} style={{ width: `${(v / 2.5) * 100}%` }} />
        <div className="health-tick" style={{ left: `${(1 / 2.5) * 100}%` }} title="Liquidation at 1.0" />
      </div>
      <div className={`health-label ${cls}`}>
        {label} · HF {Number.isFinite(hf) ? hf.toFixed(2) : "∞"}
      </div>
    </div>
  );
}
