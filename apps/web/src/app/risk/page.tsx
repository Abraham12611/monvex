"use client";

import { useMemo, useState } from "react";
import { LineChart } from "@/components/Chart";
import { useConfig } from "@/lib/hooks";
import * as risk from "@/sdk/risk";

const E9 = 1_000_000_000;

function normInv(p: number) {
  // Acklam's approximation; only used to turn the calculator's price input into a z-score.
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const q = p < 0.5 ? p : 1 - p;
  let x: number;
  if (q < 0.02425) {
    const t = Math.sqrt(-2 * Math.log(q));
    x = (((((c[0] * t + c[1]) * t + c[2]) * t + c[3]) * t + c[4]) * t + c[5]) / ((((d[0] * t + d[1]) * t + d[2]) * t + d[3]) * t + 1);
  } else {
    const t = q - 0.5;
    const r = t * t;
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * t) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    return p < 0.5 ? x : -x;
  }
  return p < 0.5 ? -x : x;
}

export default function RiskPage() {
  const cfg = useConfig();
  const prm: risk.RiskParams = cfg.data?.params
    ? { maxLtvBps: cfg.data.params.maxLtvBps, liqLtvBps: cfg.data.params.liqLtvBps, kX100: cfg.data.params.kX100, horizonSecs: cfg.data.params.horizonSecs, jumpBps: cfg.data.params.jumpBps, maxDepthBps: cfg.data.params.maxDepthBps, priceMinBps: cfg.data.params.priceMinBps }
    : risk.DEFAULT_RISK;
  const [price, setPrice] = useState(0.6);
  const [days, setDays] = useState(7);
  const [size, setSize] = useState(1000);
  const [depth, setDepth] = useState(50000);
  const [side, setSide] = useState<0 | 1>(0);

  const calc = useMemo(() => {
    const z = BigInt(Math.round(normInv(price) * E9));
    const leff = BigInt(Math.round(depth)) * 1_000_000n * risk.ONE_BITS;
    const c = BigInt(Math.round(size * 1e6));
    const run = (d: number) => {
      try {
        return risk.evaluate(side, c, z, z, leff, BigInt(Math.max(1, Math.round(d * 86400))), prm);
      } catch {
        return null;
      }
    };
    const v = run(days);
    const pts = Array.from({ length: 60 }, (_, i) => {
      const d = days * (1 - i / 60);
      const x = run(d);
      return { x: Math.round((days - d) * 86400), y: x ? Number(x.borrowLimit) / 1e6 : 0 };
    });
    return { v, pts, mark: size * (side === 0 ? price : 1 - price) };
  }, [price, days, size, depth, side, prm]);

  const v = calc.v;
  return (
    <div>
      <h1>The risk engine</h1>
      <p className="muted">Everything here runs the same integer math as the on-chain program, checked bit for bit against a Python reference on 5,000 test vectors.</p>
      <div className="grid2">
        <div className="card stack">
          <h2>How Monvex values your position</h2>
          <div className="formula">{`z      = Φ⁻¹(P)                       pm-AMM quantile of the YES price
zr     = min(z_spot, z_ema)              a pump cannot raise your limit
d      = c / L_eff                       how far selling c moves the pool
exit   = c · Φ(zr − d) · (1 − 2%)        lower bound of what the sale returns
H      = k · φ(z) · √(horizon / τ) / P   pm-AMM price volatility over 1 hour
stress = exit · (1 − H − J)
limit  = ${prm.maxLtvBps / 100}% · stress     liquidation at ${prm.liqLtvBps / 100}% · stress`}</div>
          <p>
            Under the pm-AMM&apos;s Gaussian score model the outcome price moves as <code>dP = φ(Φ⁻¹(P)) / √(T−t) · dW</code>. Over a one-hour horizon that is a
            closed-form, price- and time-aware stress buffer, so the limit falls as the market approaches its end and is smaller for long shots.
          </p>
          <h3>Lifecycle of every loan</h3>
          <ul>
            <li><b>Borrow window:</b> new debt only until the cutoff (24 h before the end on normal markets).</li>
            <li><b>Forced close:</b> from 6 h before the end anyone can close a position by selling into the pool. No penalty, 0.5% tip to the caller.</li>
            <li><b>No dependence on resolution:</b> loans are closed while the pool still trades, so a late or disputed resolution cannot create bad debt.</li>
            <li><b>Liquidation:</b> when debt exceeds the liquidation value, anyone may sell the collateral into the same pool in one transaction. 3% bonus.</li>
            <li><b>Bad debt:</b> covered by the insurance reserve (10% of interest), then by lenders pro rata. There is no auto-deleveraging of other borrowers.</li>
          </ul>
          <h3>Parameters now</h3>
          <div className="row"><span>Stress multiplier k · horizon · jump buffer</span><b>{prm.kX100 / 100} · {prm.horizonSecs / 3600} h · {prm.jumpBps / 100}%</b></div>
          <div className="row"><span>Max position vs pool depth</span><b>{prm.maxDepthBps / 100}% of L_eff</b></div>
          <div className="row"><span>Price range accepted</span><b>{prm.priceMinBps / 100}% to {100 - prm.priceMinBps / 100}%</b></div>
        </div>
        <div className="card stack">
          <h2>Calculator</h2>
          <div className="tabs">
            <button className={side === 0 ? "on" : ""} onClick={() => setSide(0)}>YES collateral</button>
            <button className={side === 1 ? "on" : ""} onClick={() => setSide(1)}>NO collateral</button>
          </div>
          <div className="field"><label>YES price: {(price * 100).toFixed(1)}%</label><input type="range" min={0.02} max={0.98} step={0.005} value={price} onChange={(e) => setPrice(Number(e.target.value))} /></div>
          <div className="field"><label>Days to expiry: {days}</label><input type="range" min={0.25} max={30} step={0.25} value={days} onChange={(e) => setDays(Number(e.target.value))} /></div>
          <div className="field"><label>Tokens held</label><input inputMode="decimal" value={size} onChange={(e) => setSize(Number(e.target.value) || 0)} /></div>
          <div className="field"><label>Pool depth L_eff (tokens)</label><input inputMode="decimal" value={depth} onChange={(e) => setDepth(Number(e.target.value) || 1)} /></div>
          {v ? (
            <>
              <div className="row"><span>Mark value</span><b className="num">${calc.mark.toFixed(2)}</b></div>
              <div className="row"><span>Exit value (sell into pool, after fee)</span><b className="num">${(Number(v.exitValue) / 1e6).toFixed(2)}</b></div>
              <div className="row"><span>Stress buffer H + jump</span><b className="num">{(Number(v.hE9) / 1e7).toFixed(1)}% + {prm.jumpBps / 100}%</b></div>
              <div className="row"><span>Borrow limit</span><b className="num">${(Number(v.borrowLimit) / 1e6).toFixed(2)} ({calc.mark > 0 ? ((100 * Number(v.borrowLimit)) / 1e6 / calc.mark).toFixed(1) : 0}% of mark)</b></div>
              <div className="row"><span>Liquidation value</span><b className="num">${(Number(v.liqValue) / 1e6).toFixed(2)}</b></div>
              {!v.depthOk && <div className="refusal">Position is larger than {prm.maxDepthBps / 100}% of pool depth: borrowing would be refused.</div>}
            </>
          ) : (
            <div className="refusal">Price outside the accepted range: no borrowing.</div>
          )}
          <LineChart ariaLabel="Borrow limit as expiry approaches" series={[{ label: "Borrow limit ($)", color: "var(--accent)", points: calc.pts }]} xFmt={(x) => `${(x / 86400).toFixed(1)}d in`} yFmt={(y) => `$${y.toFixed(0)}`} />
        </div>
      </div>
      <div className="card">
        <h2>Known limits (read before using)</h2>
        <ul>
          <li>Unaudited. Devnet demo with small caps. Parameters change without a timelock in this build.</li>
          <li>Inherits pm-AMM risks: unaudited, single upgrade key, markets resolved by their creator.</li>
          <li>The stress buffer assumes diffusion plus a fixed jump term. A sudden jump larger than the buffer can cause bad debt.</li>
          <li>Time alone can make a position liquidatable at a constant price. The app shows that date for every position.</li>
          <li>The table-based normal functions are accurate to about 1e-5 in price.</li>
        </ul>
      </div>
    </div>
  );
}
