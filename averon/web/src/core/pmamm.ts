// pm-AMM quote math (dynamic pm-AMM, Paradigm/PREDICT). Pure functions.
// Mirrors @pm-amm/sdk estimateSwapOutput, plus the √(T−t) liquidity decay and the 2% fee on the USDC leg.
import type { Quote, Side } from "./quote";

export const PM_AMM_FEE = 0.02;

export function phi(x: number) {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}
/** Normal CDF via erf (Abramowitz–Stegun 7.1.26; |error| < 1.5e-7, same as the SDK). */
export function Phi(x: number) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x / Math.SQRT2));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-(x * x) / 2);
  return 0.5 * (1 + (x >= 0 ? y : -y));
}

export type PmAmmState = {
  reserveYes: number;     // micro units at the last accrual
  reserveNo: number;
  lZero: number;          // L0 (micro units per √s)
  endTs: number;
  lastAccrualTs: number;
  resolved: boolean;
};

/** Effective liquidity now and reserves rescaled to now (accrual keeps the price and scales reserves with L_eff). */
export function stateAt(s: PmAmmState, nowTs: number) {
  const tauAcc = Math.max(0, s.endTs - s.lastAccrualTs);
  const tauNow = Math.max(0, s.endTs - nowTs);
  const lAcc = s.lZero * Math.sqrt(tauAcc);
  const lNow = s.lZero * Math.sqrt(tauNow);
  const k = lAcc > 0 ? lNow / lAcc : 0;
  return { x: s.reserveYes * k, y: s.reserveNo * k, lEff: lNow };
}

export function priceYes(x: number, y: number, lEff: number) {
  return lEff > 0 ? Phi((y - x) / lEff) : NaN;
}

// x(u) = L(uΦ(u) + φ(u) − u), y(u) = L(uΦ(u) + φ(u)) with u = (y − x)/L.
function uFromY(y: number, L: number) {
  let lo = -8, hi = 8;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (L * (m * Phi(m) + phi(m)) < y) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}
function uFromX(x: number, L: number) {
  // x(u) is decreasing in u.
  let lo = -8, hi = 8;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (L * (m * Phi(m) + phi(m) - m) > x) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

/** Swap `usdcIn` (micro, after fee) for one side. USDC mints a YES+NO pair; the pool keeps the other side and pays out the rest. */
export function swapOut(x: number, y: number, L: number, usdcIn: number, side: Side) {
  if (L <= 0 || usdcIn <= 0) return { out: 0, priceAfter: priceYes(x, y, L) };
  if (side === "yes") {
    const yNew = y + usdcIn;
    const u = uFromY(yNew, L);
    const xNew = L * (u * Phi(u) + phi(u) - u);
    return { out: Math.max(0, usdcIn + (x - xNew)), priceAfter: Phi(u) };
  }
  const xNew = x + usdcIn;
  const u = uFromX(xNew, L);
  const yNew = L * (u * Phi(u) + phi(u));
  return { out: Math.max(0, usdcIn + (y - yNew)), priceAfter: Phi(u) };
}

/** Quote spending `budget` USD on pm-AMM. */
export function quotePmAmm(s: PmAmmState, side: Side, budget: number, nowTs: number): Quote & { priceAfter: number; priceBefore: number } {
  const { x, y, lEff } = stateAt(s, nowTs);
  const pYes = priceYes(x, y, lEff);
  const priceBefore = side === "yes" ? pYes : 1 - pYes;
  const fees = budget * PM_AMM_FEE;
  const { out, priceAfter } = swapOut(x, y, lEff, (budget - fees) * 1e6, side);
  const contracts = out / 1e6;
  const avg = contracts > 0 ? budget / contracts : NaN;
  const best = priceBefore / (1 - PM_AMM_FEE);
  return {
    venue: "pmamm", side, budget, spent: budget, contracts, fees, avgPrice: avg, bestPrice: best,
    impact: contracts > 0 ? avg / best - 1 : 0, filledAll: contracts > 0, payout: contracts,
    priceBefore, priceAfter: side === "yes" ? priceAfter : 1 - priceAfter,
  };
}
