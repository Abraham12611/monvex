"""Reference (float) model of the Monvex risk engine.

Implements plan/02-architecture/03-risk-engine.md sections 3, 7, 8 in plain floats
using scipy. It is the oracle for:
  * sanity-checking the worked examples in the plan,
  * the Monte Carlo (montecarlo.py),
  * later, integer golden vectors (gen_vectors.py) that Rust and TypeScript must match.

Run:  python risk-sim/ref_model.py            -> prints the worked-example table
      python risk-sim/ref_model.py --check    -> asserts the plan's numbers (CI)
"""
from __future__ import annotations

import argparse
import math
from dataclasses import dataclass, replace

from scipy.stats import norm

PM_AMM_FEE = 0.02


@dataclass(frozen=True)
class Params:
    max_ltv: float = 0.60
    liq_ltv: float = 0.80
    k: float = 4.0
    horizon_secs: float = 3600.0
    jump: float = 0.05
    max_depth: float = 0.05  # fraction of L_eff
    price_min: float = 0.01
    liq_bonus: float = 0.03
    maturity_tip: float = 0.005
    max_liq_slippage: float = 0.15


def g(p: float) -> float:
    """phi(Phi^-1(p)): standard normal density at the p-quantile. Symmetric in p <-> 1-p."""
    return float(norm.pdf(norm.ppf(p)))


@dataclass(frozen=True)
class Valuation:
    p_ref: float
    exit_value: float
    h_gap: float
    stressed: float
    borrow_limit: float
    liq_value: float
    impact: float


def evaluate(
    c: float,
    p_side_spot: float,
    p_side_ema: float,
    tau_secs: float,
    l_eff: float,
    prm: Params = Params(),
) -> Valuation:
    """Plan B valuation (conservative closed-form impact bound). c in tokens, values in USDC."""
    if not (prm.price_min <= p_side_spot <= 1 - prm.price_min):
        raise ValueError("PriceOutOfRange")
    p_ref = min(p_side_spot, p_side_ema)
    g_ref = max(g(p_side_spot), g(p_side_ema))
    impact = min(1.0, 2.0 * g(p_side_spot) * c / (l_eff * p_ref))
    exit_value = c * p_ref * (1 - PM_AMM_FEE) * (1 - impact)
    ratio = math.sqrt(min(1.0, prm.horizon_secs / tau_secs))
    m = prm.k * g_ref * ratio
    h_gap = min(1.0, m / p_ref)
    stressed = max(0.0, exit_value * (1 - h_gap - prm.jump))
    return Valuation(
        p_ref=p_ref,
        exit_value=exit_value,
        h_gap=h_gap,
        stressed=stressed,
        borrow_limit=prm.max_ltv * stressed,
        liq_value=prm.liq_ltv * stressed,
        impact=impact,
    )


def hold_to_cutoff(
    c: float, p: float, ema: float, tau_now: float, cutoff_secs: float, l_eff: float, prm: Params = Params(), buffer: float = 0.10
) -> float:
    """Largest debt that stays healthy until the borrow cutoff at constant price (plus interest buffer)."""
    v_cut = evaluate(c, p, ema, cutoff_secs, l_eff, prm)
    return v_cut.liq_value / (1 + buffer)


def waterfall_unhealthy(proceeds: float, debt: float, prm: Params = Params()) -> dict:
    debt_paid = min(proceeds, debt)
    bonus = min(prm.liq_bonus * proceeds, proceeds - debt_paid)
    returned = proceeds - debt_paid - bonus
    return dict(debt_paid=debt_paid, bonus=bonus, returned=returned, shortfall=max(0.0, debt - debt_paid))


def waterfall_maturity(proceeds: float, debt: float, prm: Params = Params()) -> dict:
    tip = prm.maturity_tip * proceeds
    debt_paid = min(proceeds - tip, debt)
    returned = proceeds - tip - debt_paid
    return dict(debt_paid=debt_paid, tip=tip, returned=returned, shortfall=max(0.0, debt - debt_paid))


def apr(util: float, base=0.02, slope1=0.08, slope2=0.40, kink=0.80) -> float:
    if util <= kink:
        return base + slope1 * util / kink
    return base + slope1 + slope2 * (util - kink) / (1 - kink)


DAY = 86400.0


def worked_examples() -> list[dict]:
    rows = []
    c, p, l_eff = 1000.0, 0.60, 50_000.0
    for label, tau in [("7 days", 7 * DAY), ("2 days", 2 * DAY), ("1 day", 1 * DAY), ("6 hours", 6 * 3600.0)]:
        v = evaluate(c, p, p, tau, l_eff)
        rows.append(dict(label=label, tau=tau, **v.__dict__, pct_of_mark=100 * v.borrow_limit / (c * p)))
    return rows


def check() -> None:
    """Assert the numbers printed in the plan (03-risk-engine.md section 4)."""
    ex = {r["label"]: r for r in worked_examples()}
    assert abs(ex["7 days"]["borrow_limit"] - 258.2) < 0.2, ex["7 days"]
    assert abs(ex["2 days"]["borrow_limit"] - 198.8) < 0.2, ex["2 days"]
    assert abs(ex["1 day"]["borrow_limit"] - 145.9) < 0.2, ex["1 day"]
    assert ex["6 hours"]["borrow_limit"] == 0.0, ex["6 hours"]
    long_shot = evaluate(1000.0, 0.10, 0.10, 7 * DAY, 50_000.0)
    assert abs(long_shot.borrow_limit - 22.3) < 0.3, long_shot
    assert abs(g(0.60) - 0.3863) < 1e-3
    assert abs(apr(0.5) - 0.07) < 1e-9 and abs(apr(0.9) - 0.30) < 1e-9
    w = waterfall_unhealthy(332.7, 300.0)
    assert abs(w["bonus"] - 9.981) < 1e-3 and abs(w["returned"] - 22.719) < 1e-3, w
    print("ref_model check: OK")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    if args.check:
        check()
        return
    print(f"{'time':<9}{'H':>7}{'E_stress':>10}{'limit':>9}{'%mark':>8}{'liq':>9}")
    for r in worked_examples():
        print(f"{r['label']:<9}{100*r['h_gap']:>6.1f}%{r['stressed']:>10.1f}{r['borrow_limit']:>9.1f}{r['pct_of_mark']:>7.1f}%{r['liq_value']:>9.1f}")
    print("hold-to-cutoff (7d open, 1d cutoff):", round(hold_to_cutoff(1000, 0.6, 0.6, 7 * DAY, DAY, 50_000), 1))


if __name__ == "__main__":
    main()
