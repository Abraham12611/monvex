"""Generate golden vectors from int_model.py (the source of truth).

Rust (`pmc-risk` tests) and TypeScript (`@pmcredit/sdk` tests) load
risk-sim/vectors.json and must reproduce every integer exactly.

Run: python risk-sim/gen_vectors.py            (writes vectors.json)
     python risk-sim/gen_vectors.py --check    (regenerates in memory, compares; CI)
"""
from __future__ import annotations

import argparse
import hashlib
import json
import random
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import int_model as m  # noqa: E402

N_VAL = 3000
N_MKT = 500
N_EMA = 500
N_RATE = 500
N_WF = 500


def load() -> None:
    t = json.loads((HERE / "tables.json").read_text(encoding="utf-8"))
    m.load_tables(t["cdfE9"], t["pdfE9"])


def gen() -> dict:
    rng = random.Random(20261206)
    p = m.RiskParams()
    out: dict = {"params": p.__dict__, "valuation": [], "market": [], "ema": [], "rate": [], "waterfall": []}

    # valuation
    while len(out["valuation"]) < N_VAL:
        side = rng.randint(0, 1)
        c = rng.choice([rng.randint(1, 10**6), rng.randint(10**6, 10**10), rng.randint(10**10, 10**13)])
        z = rng.randint(-3 * m.E9, 3 * m.E9)
        z_ema = z + rng.randint(-m.E9 // 2, m.E9 // 2)
        # L_eff between 10 and 1e7 tokens (raw 1e7 .. 1e13) as I80F48 bits
        leff = rng.randint(10**7, 10**13) * m.ONE_BITS + rng.randint(0, m.ONE_BITS - 1)
        tau = rng.choice([rng.randint(60, 3600), rng.randint(3600, 86400 * 30)])
        try:
            v = m.evaluate(side, c, z, z_ema, leff, tau, p)
            res = {k: (int(x) if not isinstance(x, bool) else x) for k, x in v.__dict__.items()}
            err = None
        except m.PriceOutOfRange:
            res, err = None, "PriceOutOfRange"
        out["valuation"].append(
            {"side": side, "c": str(c), "zSpotE9": str(z), "zEmaE9": str(z_ema), "leffBits": str(leff), "tau": tau,
             "err": err, "out": None if res is None else {k: (str(x) if isinstance(x, int) and not isinstance(x, bool) else x) for k, x in res.items()}}
        )

    # market -> z, L_eff
    for _ in range(N_MKT):
        l0 = rng.randint(10**3, 10**9) * m.ONE_BITS + rng.randint(0, m.ONE_BITS - 1)
        tau = rng.randint(1, 86400 * 60)
        leff = m.l_eff_bits(l0, tau)
        x = rng.randint(0, 10**13) * m.ONE_BITS + rng.randint(0, m.ONE_BITS - 1)
        y = rng.randint(0, 10**13) * m.ONE_BITS + rng.randint(0, m.ONE_BITS - 1)
        z = m.z_from_reserves(x, y, leff) if leff > 0 else None
        out["market"].append({"l0Bits": str(l0), "tau": tau, "xBits": str(x), "yBits": str(y), "leffBits": str(leff), "zE9": None if z is None else str(z)})

    # ema
    for _ in range(N_EMA):
        ema = rng.randint(-4 * m.E9, 4 * m.E9)
        spot = rng.randint(-4 * m.E9, 4 * m.E9)
        dt = rng.randint(0, 400)
        tau = rng.choice([300, 600, 900])
        out["ema"].append({"ema": str(ema), "spot": str(spot), "dt": dt, "tauEma": tau, "out": str(m.ema_update(ema, spot, dt, tau))})

    # interest
    r = m.RateParams()
    for _ in range(N_RATE):
        cash = rng.randint(0, 10**13)
        borrows = rng.randint(0, 10**13)
        util = m.utilization_bps(cash, borrows)
        apr = m.apr_bps(util, r)
        idx = rng.randint(m.INDEX_SCALE, 2 * m.INDEX_SCALE)
        dt = rng.randint(0, 86400 * 30)
        scaled = rng.randint(0, 10**16)
        out["rate"].append({"cash": str(cash), "borrows": str(borrows), "util": util, "apr": apr, "index": str(idx), "dt": dt,
                            "indexOut": str(m.accrue_index(idx, apr, dt)), "scaled": str(scaled), "debt": str(m.debt_of(scaled, idx))})

    # waterfall
    for _ in range(N_WF):
        proceeds = rng.randint(0, 10**12)
        debt = rng.randint(0, 10**12)
        maturity = rng.random() < 0.3
        w = m.waterfall(proceeds, debt, maturity, 300, 50)
        out["waterfall"].append({"proceeds": str(proceeds), "debt": str(debt), "maturity": maturity, "out": {k: str(v) for k, v in w.items()}})
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    load()
    data = json.dumps(gen(), separators=(",", ":"))
    path = HERE / "vectors.json"
    if a.check:
        old = path.read_text(encoding="utf-8")
        same = hashlib.sha256(old.encode()).hexdigest() == hashlib.sha256(data.encode()).hexdigest()
        print("vectors reproducible:", same)
        sys.exit(0 if same else 1)
    path.write_text(data, encoding="utf-8", newline="\n")
    print("vectors written:", len(data) // 1024, "KiB")


if __name__ == "__main__":
    main()
