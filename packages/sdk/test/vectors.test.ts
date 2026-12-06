import { describe, expect, it } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as r from "../src/risk";

const V = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../risk-sim/vectors.json"), "utf8"));
const B = (x: string | number) => BigInt(x);

describe("risk.ts matches int_model.py bit for bit", () => {
  it("valuation", () => {
    let n = 0;
    for (const t of V.valuation) {
      if (t.err) {
        expect(() => r.evaluate(t.side, B(t.c), B(t.zSpotE9), B(t.zEmaE9), B(t.leffBits), B(t.tau))).toThrow(t.err);
        continue;
      }
      const v = r.evaluate(t.side, B(t.c), B(t.zSpotE9), B(t.zEmaE9), B(t.leffBits), B(t.tau));
      const o = t.out;
      expect(v.pSpotE9).toBe(B(o.p_spot_e9));
      expect(v.pRefE9).toBe(B(o.p_ref_e9));
      expect(v.dE9).toBe(B(o.d_e9));
      expect(v.exitValue).toBe(B(o.exit_value));
      expect(v.hE9).toBe(B(o.h_e9));
      expect(v.stressed).toBe(B(o.stressed));
      expect(v.borrowLimit).toBe(B(o.borrow_limit));
      expect(v.liqValue).toBe(B(o.liq_value));
      expect(v.depthOk).toBe(o.depth_ok);
      n++;
    }
    expect(n).toBeGreaterThan(1000);
  });

  it("market -> z, L_eff", () => {
    for (const t of V.market) {
      const leff = r.lEffBits(B(t.l0Bits), B(t.tau));
      expect(leff).toBe(B(t.leffBits));
      if (t.zE9 !== null) expect(r.zFromReserves(B(t.xBits), B(t.yBits), leff)).toBe(B(t.zE9));
    }
  });

  it("ema", () => {
    for (const t of V.ema) expect(r.emaUpdate(B(t.ema), B(t.spot), B(t.dt), t.tauEma)).toBe(B(t.out));
  });

  it("interest", () => {
    for (const t of V.rate) {
      const util = r.utilizationBps(B(t.cash), B(t.borrows));
      expect(util).toBe(B(t.util));
      const apr = r.aprBps(util);
      expect(apr).toBe(B(t.apr));
      expect(r.accrueIndex(B(t.index), apr, B(t.dt))).toBe(B(t.indexOut));
      expect(r.debtOf(B(t.scaled), B(t.index))).toBe(B(t.debt));
    }
  });

  it("waterfall", () => {
    for (const t of V.waterfall) {
      const w = r.waterfall(B(t.proceeds), B(t.debt), t.maturity);
      expect(w.incentive).toBe(B(t.out.incentive));
      expect(w.debtPaid).toBe(B(t.out.debt_paid));
      expect(w.returned).toBe(B(t.out.returned));
      expect(w.remainingDebt).toBe(B(t.out.remaining_debt));
    }
  });

  it("schedule helpers behave", () => {
    const m = { zE9: 253_347_103n, emaE9: 253_347_103n, lZeroBits: (50_000n * 1_000_000n * r.ONE_BITS) / 777n, endTs: 7 * 86400 };
    const c = 1_000_000_000n;
    const rw = r.runway(0, c, m, 0, 20);
    expect(rw[0].borrowLimit).toBeGreaterThan(rw[15].borrowLimit);
    const debt = rw[0].borrowLimit;
    const mc = r.marginCallTs(0, c, debt, m, 0);
    expect(mc).not.toBeNull();
    expect(mc!).toBeLessThan(m.endTs);
    const lp = r.liquidationPrice(0, c, debt, m, 0);
    expect(lp).not.toBeNull();
    expect(lp!).toBeLessThan(0.6);
  });
});
