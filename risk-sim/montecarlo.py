"""Monte Carlo of Monvex bad-debt risk under the pm-AMM's own price model plus news jumps.

Model
  * Gaussian score dynamics (Paradigm pm-AMM): P_t = Phi(Z_t / sqrt(T - t)), Z a Brownian motion.
    In quantile space z_t = Z_t / sqrt(T - t).
  * News jumps: Poisson arrivals (rate per day), each shifts z by N(0, jump_sd).
  * Pool depth: L_eff = L_0 * sqrt(T - t); the position starts at `depth_frac` of L_eff.
  * Borrower opens at t=0 and borrows a uniform 50-100% of the borrow limit, then does nothing.
  * Keeper checks every `check_secs`; a liquidation executes `latency_secs` later at the then price.
  * Sale proceeds use pm-AMM's exact YES->USDC formula: L * (F(z) - F(z - c/L)) * (1 - fee),
    F(u) = u*Phi(u) + phi(u)  (from pm-AMM swap.rs / pm_math.rs).
  * Positions still open at the forced-close time are closed then (sold into the pool).
  * Valuation mirrors int_model.py (float form) with an EMA in z-space (tau 600 s, dt capped 60 s).

Run: python risk-sim/montecarlo.py   -> writes risk-sim/results/montecarlo.md
"""
from __future__ import annotations

import math
import time
from pathlib import Path

import numpy as np
from scipy.stats import norm

FEE = 0.02
OUT = Path(__file__).resolve().parent / "results"


def F(u):
    return u * norm.cdf(u) + norm.pdf(u)


def valuation(c, z, ze, L, tau, k, horizon, jump, max_ltv, liq_ltv):
    zr = np.minimum(z, ze)
    d = c / L
    exit_v = c * norm.cdf(zr - d) * (1 - FEE)
    g = np.maximum(norm.pdf(z), norm.pdf(ze))
    ratio = np.sqrt(np.minimum(1.0, horizon / np.maximum(tau, 1.0)))
    pref = np.maximum(norm.cdf(zr), 1e-12)
    h = np.minimum(1.0, k * g * ratio / pref)
    stressed = exit_v * np.maximum(0.0, 1 - h - jump)
    return stressed * max_ltv, stressed * liq_ltv


def simulate(n=4000, days=7.0, p0=0.5, jumps_per_day=1.0, jump_sd=0.5, k=4.0, horizon=3600, jump=0.05,
             max_ltv=0.6, liq_ltv=0.8, depth_frac=0.02, check_secs=60, latency_secs=30, force_close_h=6.0,
             borrow_cutoff_h=24.0, seed=7):
    rng = np.random.default_rng(seed)
    T = days * 86400.0
    dt = float(check_secs)
    steps = int((T - force_close_h * 3600) // dt)
    c = 1000.0
    z = np.full(n, norm.ppf(p0))
    ze = z.copy()
    L0 = c / depth_frac / math.sqrt(T)
    tau0 = T
    lim0, _ = valuation(c, z, ze, L0 * math.sqrt(tau0), tau0, k, horizon, jump, max_ltv, liq_ltv)
    debt = lim0 * rng.uniform(0.5, 1.0, n)
    open_ = debt > 0
    proceeds = np.zeros(n)
    liq_time = np.full(n, np.nan)
    reason = np.zeros(n, dtype=int)  # 1 unhealthy, 2 maturity
    pending = np.full(n, -1.0)  # time at which a scheduled liquidation executes
    alpha = min(dt, 60.0) / (min(dt, 60.0) + 600.0)
    t = 0.0
    for _ in range(steps):
        t_next = t + dt
        tau = T - t
        tau_n = T - t_next
        # diffusion in Z: dZ = dW -> z_{t+dt} = (z*sqrt(tau) + sqrt(dt)*N) / sqrt(tau_n)
        Z = z * math.sqrt(tau) + math.sqrt(dt) * rng.standard_normal(n)
        z = Z / math.sqrt(tau_n)
        nj = rng.poisson(jumps_per_day * dt / 86400.0, n)
        if nj.any():
            z = z + np.where(nj > 0, rng.normal(0, jump_sd, n) * np.sqrt(np.maximum(nj, 1)), 0.0)
        t = t_next
        ze = ze + (z - ze) * alpha
        L = L0 * math.sqrt(tau_n)
        # execute scheduled liquidations
        due = open_ & (pending >= 0) & (pending <= t)
        if due.any():
            d = c / L
            proceeds[due] = L * (F(z[due]) - F(z[due] - d)) * (1 - FEE)
            open_[due] = False
            liq_time[due] = t
            reason[due] = 1
        # health check
        _, liq = valuation(c, z, ze, L, tau_n, k, horizon, jump, max_ltv, liq_ltv)
        trig = open_ & (pending < 0) & (debt > liq)
        pending[trig] = t + latency_secs
    # forced close for the rest
    rest = open_
    if rest.any():
        L = L0 * math.sqrt(force_close_h * 3600)
        d = c / L
        proceeds[rest] = L * (F(z[rest]) - F(z[rest] - d)) * (1 - FEE)
        reason[rest] = 2
    incentive = np.where(reason == 1, 0.03, 0.005) * proceeds
    shortfall = np.maximum(0.0, debt - (proceeds - incentive))
    bad = shortfall > 1e-9
    return {
        "liquidated_pct": 100 * float(np.mean(reason == 1)),
        "bad_debt_pct": 100 * float(np.mean(bad)),
        "lgd_mean_pct": 100 * float(np.mean(shortfall[bad] / debt[bad])) if bad.any() else 0.0,
        "loss_p99_pct": 100 * float(np.percentile(shortfall / debt, 99)),
        "loss_total_pct": 100 * float(shortfall.sum() / debt.sum()),
        "avg_ltv_open_pct": 100 * float(np.mean(debt / (c * norm.cdf(norm.ppf(p0))))),
    }


def main():
    OUT.mkdir(exist_ok=True)
    t0 = time.time()
    sets = {
        "mainnet proposal (k=5, 2h horizon, J=10%, LTV 50/75)": dict(k=5.0, horizon=7200, jump=0.10, max_ltv=0.5, liq_ltv=0.75),
        "default (k=4, 1h horizon, J=5%, LTV 60/80)": dict(k=4.0, horizon=3600, jump=0.05, max_ltv=0.6, liq_ltv=0.8),
        "devnet demo (k=2, 30m horizon, J=5%, LTV 60/80)": dict(k=2.0, horizon=1800, jump=0.05, max_ltv=0.6, liq_ltv=0.8),
    }
    regimes = [("no jumps", 0.0, 0.5), ("1 jump/day, sd 0.5", 1.0, 0.5), ("3 jumps/day, sd 0.5", 3.0, 0.5), ("1 jump/day, sd 1.0", 1.0, 1.0)]
    lines = ["# Monvex Monte Carlo (bad-debt risk)", "", f"Generated by `risk-sim/montecarlo.py`. 4,000 paths per cell, 7-day markets, keeper checks every 60 s with 30 s latency, position = 2% of pool depth, borrower takes 50-100% of the limit at open and never adds collateral.", ""]
    for name, prm in sets.items():
        lines += [f"## {name}", "", "| P0 | jump regime | liquidated | bad-debt freq | mean loss given default | p99 loss / debt | total loss / total debt |", "|---|---|---|---|---|---|---|"]
        for p0 in (0.3, 0.5, 0.7):
            for rname, lam, sd in regimes:
                r = simulate(p0=p0, jumps_per_day=lam, jump_sd=sd, **prm)
                lines.append(f"| {p0:.1f} | {rname} | {r['liquidated_pct']:.1f}% | {r['bad_debt_pct']:.2f}% | {r['lgd_mean_pct']:.1f}% | {r['loss_p99_pct']:.2f}% | {r['loss_total_pct']:.3f}% |")
        lines.append("")
    lines += ["## Reading this", "", "* `bad-debt freq` is the share of positions whose liquidation or forced-close proceeds (after the caller incentive) did not cover the debt.",
              "* Jumps are modelled as instant shifts of the pm-AMM quantile z; sd 0.5 moves a 50% market to about 31% or 69% in one step.",
              "* The model has no market-maker withdrawal, no keeper outage, and no oracle-free manipulation; those are covered by caps, the depth limit and the guardian.",
              f"* Runtime: {time.time() - t0:.0f} s."]
    (OUT / "montecarlo.md").write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
