export const usd = (x: number, d = 2) => (Number.isFinite(x) ? `$${x.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}` : "—");
export const cents = (p: number) => (Number.isFinite(p) ? `${(p * 100).toFixed(p * 100 < 10 ? 2 : 1)}¢` : "—");
export const pct = (x: number, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : "—");
export const qty = (x: number) => (Number.isFinite(x) ? x.toLocaleString("en-US", { maximumFractionDigits: x < 100 ? 2 : 0 }) : "—");
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
export function closeLabel(ts: number | null) {
  if (!ts) return "—";
  return new Date(ts * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
export function ago(ms: number) {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  return s < 2 ? "just now" : `${s}s ago`;
}
