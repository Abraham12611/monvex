/**
 * Bit-exact BigInt port of risk-sim/int_model.py (and the Rust crate pmc-risk).
 * Checked against risk-sim/vectors.json by test/vectors.test.ts.
 */
import tables from "./tables.json";

export const E9 = 1_000_000_000n;
export const BPS = 10_000n;
export const ONE_BITS = 1n << 48n;
export const PM_AMM_FEE_BPS = 200n;
export const YEAR_SECS = 31_536_000n;
export const INDEX_SCALE = 1_000_000_000_000n;
export const EMA_MAX_DT = 60n;
export const MAX_COLLATERAL = 1_000_000_000_000_000n;

const CDF: bigint[] = (tables as any).cdfE9.map((v: number) => BigInt(v));
const PDF: bigint[] = (tables as any).pdfE9.map((v: number) => BigInt(v));
const Z_MIN = BigInt((tables as any).zMinE9);
const Z_STEP = BigInt((tables as any).zStepE9);
const N = CDF.length;
const Z_MAX = Z_MIN + Z_STEP * BigInt(N - 1);

/** Signed division truncating toward zero (Rust semantics). b > 0. BigInt `/` already truncates. */
const tdiv = (a: bigint, b: bigint) => a / b;
const min = (a: bigint, b: bigint) => (a < b ? a : b);
const max = (a: bigint, b: bigint) => (a > b ? a : b);

export function isqrt(n: bigint): bigint {
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const y = (x + n / x) / 2n;
    if (y >= x) return x;
    x = y;
  }
}

function interp(t: bigint[], z: bigint): bigint {
  if (z <= Z_MIN) return t[0];
  if (z >= Z_MAX) return t[N - 1];
  const off = z - Z_MIN;
  const i = Number(off / Z_STEP);
  const r = off % Z_STEP;
  return (t[i] * (Z_STEP - r) + t[i + 1] * r) / Z_STEP;
}
export const cdfE9 = (z: bigint) => interp(CDF, z);
export const pdfE9 = (z: bigint) => interp(PDF, z);

export function lEffBits(lZeroBits: bigint, tauSecs: bigint): bigint {
  if (tauSecs <= 0n) return 0n;
  return (lZeroBits * isqrt(tauSecs * 1_000_000_000_000n)) / 1_000_000n;
}

export function zFromReserves(xBits: bigint, yBits: bigint, leffBits: bigint): bigint {
  if (leffBits <= 0n) throw new Error("MarketEnded");
  return tdiv((yBits - xBits) * E9, leffBits);
}

export interface RiskParams {
  maxLtvBps: number;
  liqLtvBps: number;
  kX100: number;
  horizonSecs: number;
  jumpBps: number;
  maxDepthBps: number;
  priceMinBps: number;
}
export const DEFAULT_RISK: RiskParams = { maxLtvBps: 6000, liqLtvBps: 8000, kX100: 400, horizonSecs: 3600, jumpBps: 500, maxDepthBps: 500, priceMinBps: 100 };

export interface Valuation {
  pSpotE9: bigint;
  pRefE9: bigint;
  dE9: bigint;
  exitValue: bigint;
  hE9: bigint;
  stressed: bigint;
  borrowLimit: bigint;
  liqValue: bigint;
  depthOk: boolean;
}

export class RiskError extends Error {}

/** side 0 = YES, 1 = NO. c raw tokens (6 dp). Values raw USDC. Throws RiskError("PriceOutOfRange"). */
export function evaluate(side: 0 | 1, c: bigint, zSpotE9: bigint, zEmaE9: bigint, leffBits: bigint, tauSecs: bigint, p: RiskParams = DEFAULT_RISK): Valuation {
  if (c > MAX_COLLATERAL) throw new RiskError("Overflow");
  if (leffBits <= 0n || tauSecs <= 0n) throw new RiskError("MarketEnded");
  const zs = side === 0 ? zSpotE9 : -zSpotE9;
  const ze = side === 0 ? zEmaE9 : -zEmaE9;
  const pSpot = cdfE9(zs);
  const pmin = BigInt(p.priceMinBps) * (E9 / BPS);
  if (pSpot < pmin || pSpot > E9 - pmin) throw new RiskError("PriceOutOfRange");

  const zr = min(zs, ze);
  const d = (c * E9 * ONE_BITS) / leffBits;
  const depthOk = d <= BigInt(p.maxDepthBps) * (E9 / BPS);
  const pEnd = cdfE9(zr - d);
  const exitValue = (c * pEnd * (BPS - PM_AMM_FEE_BPS)) / (E9 * BPS);

  const gRef = max(pdfE9(zs), pdfE9(ze));
  const pRef = cdfE9(zr);
  const ratio = tauSecs <= BigInt(p.horizonSecs) ? E9 : isqrt((BigInt(p.horizonSecs) * E9 * E9) / tauSecs);
  const m = (BigInt(p.kX100) * gRef * ratio) / (100n * E9);
  const h = pRef === 0n ? E9 : min(E9, (m * E9) / pRef);
  const keep = max(0n, E9 - h - BigInt(p.jumpBps) * (E9 / BPS));
  const stressed = (exitValue * keep) / E9;
  return {
    pSpotE9: pSpot,
    pRefE9: pRef,
    dE9: d,
    exitValue,
    hE9: h,
    stressed,
    borrowLimit: (stressed * BigInt(p.maxLtvBps)) / BPS,
    liqValue: (stressed * BigInt(p.liqLtvBps)) / BPS,
    depthOk,
  };
}

export function saleFloor(side: 0 | 1, amount: bigint, zEmaE9: bigint, maxLiqSlippageBps: number): bigint {
  const ze = side === 0 ? zEmaE9 : -zEmaE9;
  const p = cdfE9(ze);
  return (amount * p * (BPS - PM_AMM_FEE_BPS) * (BPS - BigInt(maxLiqSlippageBps))) / (E9 * BPS * BPS);
}

export function emaUpdate(emaE9: bigint, spotE9: bigint, dt: bigint, tauEma: number): bigint {
  if (dt <= 0n) return emaE9;
  const dtc = min(dt, EMA_MAX_DT);
  const alpha = (dtc * E9) / (dtc + BigInt(tauEma));
  return emaE9 + tdiv((spotE9 - emaE9) * alpha, E9);
}

export interface RateParams {
  baseAprBps: number;
  slope1Bps: number;
  slope2Bps: number;
  kinkBps: number;
}
export const DEFAULT_RATE: RateParams = { baseAprBps: 200, slope1Bps: 800, slope2Bps: 4000, kinkBps: 8000 };

export const utilizationBps = (cash: bigint, borrows: bigint) => (cash + borrows === 0n ? 0n : (borrows * BPS) / (cash + borrows));

export function aprBps(util: bigint, r: RateParams = DEFAULT_RATE): bigint {
  const [base, s1, s2, kink] = [r.baseAprBps, r.slope1Bps, r.slope2Bps, r.kinkBps].map(BigInt);
  return util <= kink ? base + (s1 * util) / kink : base + s1 + (s2 * (util - kink)) / (BPS - kink);
}

export const accrueIndex = (index: bigint, apr: bigint, dt: bigint) => (dt <= 0n ? index : index + (index * apr * dt) / (BPS * YEAR_SECS));

export function debtOf(scaled: bigint, index: bigint): bigint {
  const p = scaled * index;
  return p / INDEX_SCALE + (p % INDEX_SCALE !== 0n ? 1n : 0n);
}

export interface Waterfall {
  incentive: bigint;
  debtPaid: bigint;
  returned: bigint;
  remainingDebt: bigint;
}
export function waterfall(proceeds: bigint, debt: bigint, maturity: boolean, liqBonusBps = 300, maturityTipBps = 50): Waterfall {
  const incentive = (proceeds * BigInt(maturity ? maturityTipBps : liqBonusBps)) / BPS;
  const rest = proceeds - incentive;
  const debtPaid = min(rest, debt);
  return { incentive, debtPaid, returned: rest - debtPaid, remainingDebt: debt - debtPaid };
}

// ---------------------------------------------------------------------------
// Product helpers (UI): schedule, hold-to-cutoff, liquidation price
// ---------------------------------------------------------------------------

export interface MarketView {
  zE9: bigint; // fresh spot quantile
  emaE9: bigint;
  lZeroBits: bigint;
  endTs: number;
}

export function valueAt(side: 0 | 1, c: bigint, m: MarketView, nowTs: number, p: RiskParams = DEFAULT_RISK, zOverride?: bigint): Valuation | null {
  const tau = BigInt(m.endTs - nowTs);
  if (tau <= 0n) return null;
  const leff = lEffBits(m.lZeroBits, tau);
  try {
    const z = zOverride ?? m.zE9;
    // With a hypothetical spot, the reference is still min(spot, EMA) in the collateral's own direction.
    let ema = m.emaE9;
    if (zOverride !== undefined) ema = side === 0 ? (zOverride < m.emaE9 ? zOverride : m.emaE9) : zOverride > m.emaE9 ? zOverride : m.emaE9;
    return evaluate(side, c, z, ema, leff, tau, p);
  } catch {
    return null;
  }
}

/** Borrow limit and liquidation value over time at constant price (for the runway chart). */
export function runway(side: 0 | 1, c: bigint, m: MarketView, nowTs: number, steps = 120, p: RiskParams = DEFAULT_RISK) {
  const out: { ts: number; borrowLimit: bigint; liqValue: bigint }[] = [];
  const span = m.endTs - nowTs;
  for (let i = 0; i <= steps; i++) {
    const ts = nowTs + Math.floor((span * i) / steps);
    const v = valueAt(side, c, m, ts, p);
    out.push({ ts, borrowLimit: v?.borrowLimit ?? 0n, liqValue: v?.liqValue ?? 0n });
  }
  return out;
}

/** First time (at constant price) when liquidation value falls below `debt`. */
export function marginCallTs(side: 0 | 1, c: bigint, debt: bigint, m: MarketView, nowTs: number, p: RiskParams = DEFAULT_RISK): number | null {
  if (debt <= 0n) return null;
  let lo = nowTs;
  let hi = m.endTs;
  const ok = (ts: number) => (valueAt(side, c, m, ts, p)?.liqValue ?? 0n) >= debt;
  if (!ok(lo)) return nowTs;
  for (let i = 0; i < 40 && hi - lo > 30; i++) {
    const mid = Math.floor((lo + hi) / 2);
    if (ok(mid)) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** Largest debt that stays healthy until the borrow cutoff at constant price, with an interest buffer. */
export function holdToCutoff(side: 0 | 1, c: bigint, m: MarketView, cutoffTs: number, bufferBps = 1000, p: RiskParams = DEFAULT_RISK): bigint {
  const v = valueAt(side, c, m, cutoffTs, p);
  if (!v) return 0n;
  return (v.liqValue * BPS) / (BPS + BigInt(bufferBps));
}

/** YES price (0..1) at which the position becomes liquidatable now; null if none in range. */
export function liquidationPrice(side: 0 | 1, c: bigint, debt: bigint, m: MarketView, nowTs: number, p: RiskParams = DEFAULT_RISK): number | null {
  if (debt <= 0n) return null;
  // Health falls as the collateral's own price falls. Search in side-space z between the
  // current price (healthy) and the price floor (refused), then map back to a YES price.
  const toZ = (zs: bigint) => (side === 0 ? zs : -zs);
  const healthy = (zs: bigint) => (valueAt(side, c, m, nowTs, p, toZ(zs))?.liqValue ?? 0n) >= debt;
  let good = side === 0 ? m.zE9 : -m.zE9;
  if (!healthy(good)) return priceFromZ(m.zE9);
  let bad = -2_400_000_000n; // below Phi^-1(price_min) for the default 1% floor
  for (let i = 0; i < 50 && good - bad > 1000n; i++) {
    const mid = (good + bad) / 2n;
    if (healthy(mid)) good = mid;
    else bad = mid;
  }
  return priceFromZ(toZ(good));
}

export const priceFromZ = (zE9: bigint) => Number(cdfE9(zE9)) / 1e9;
