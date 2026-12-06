export const usdc = (raw: bigint | number, dp = 2) => {
  const n = Number(raw) / 1e6;
  return n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
};
export const tokens = (raw: bigint | number, dp = 2) => usdc(raw, dp);
export const pct = (x: number, dp = 1) => `${(x * 100).toFixed(dp)}%`;
export const bpsPct = (bps: bigint | number, dp = 1) => `${(Number(bps) / 100).toFixed(dp)}%`;
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
export function dur(secs: number) {
  if (secs <= 0) return "ended";
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${secs % 60}s`;
}
export const dateTime = (ts: number) => new Date(ts * 1000).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
export const toRaw = (s: string) => {
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return 0n;
  return BigInt(Math.round(n * 1e6));
};
export function healthState(hf: number): { label: string; cls: string } {
  if (!Number.isFinite(hf)) return { label: "No debt", cls: "ok" };
  if (hf > 1.5) return { label: "Safe", cls: "ok" };
  if (hf > 1.2) return { label: "Watch", cls: "watch" };
  if (hf > 1.0) return { label: "At risk", cls: "risk" };
  return { label: "Liquidatable", cls: "bad" };
}
