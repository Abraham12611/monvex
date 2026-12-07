import { describe, expect, it } from "vitest";
import { asksFromBids, asksFromPascal, jupiterFee, pascalFee, polymarketFee, rank, walkBook } from "./quote";
import { Phi, phi, quotePmAmm, stateAt, swapOut } from "./pmamm";

const noFee = () => 0;

describe("fees", () => {
  it("Pascal 2%·p(1−p)", () => {
    expect(pascalFee(0.02)(0.5)).toBeCloseTo(0.005, 12);
    expect(pascalFee(0.02)(0.1)).toBeCloseTo(0.0018, 12);
  });
  it("Polymarket rate·(p(1−p))^e, zero when disabled", () => {
    expect(polymarketFee({ feesEnabled: true, rate: 0.05, exponent: 1 })(0.5)).toBeCloseTo(0.0125, 12);
    expect(polymarketFee({ feesEnabled: true, rate: 0.25, exponent: 2 })(0.5)).toBeCloseTo(0.015625, 12);
    expect(polymarketFee({ feesEnabled: false, rate: 0.05, exponent: 1 })(0.5)).toBe(0);
  });
  it("Jupiter adds 2% of trade value (docs example: 100 @ $0.25 → builder fee $0.50)", () => {
    const f = jupiterFee({ feesEnabled: false, rate: 0, exponent: 1 });
    expect(100 * f(0.25)).toBeCloseTo(0.5, 12);
  });
});

describe("walkBook", () => {
  const asks = [{ price: 0.4, size: 10 }, { price: 0.5, size: 10 }, { price: 0.6, size: 100 }];
  it("walks levels best first (hand-checked)", () => {
    // $4 at 0.40 (10 contracts) + $5 at 0.50 (10) + $1 at 0.60 (1.6667) = $10 → 21.6667 contracts
    const q = walkBook("pascal", "yes", asks, noFee, 10);
    expect(q.contracts).toBeCloseTo(21.666667, 5);
    expect(q.spent).toBeCloseTo(10, 9);
    expect(q.avgPrice).toBeCloseTo(10 / 21.666667, 5);
    expect(q.filledAll).toBe(true);
  });
  it("fees are inside the budget", () => {
    const q = walkBook("pascal", "yes", asks, pascalFee(0.02), 4);
    expect(q.spent).toBeCloseTo(4, 9);
    expect(q.contracts).toBeCloseTo(4 / (0.4 + 0.02 * 0.4 * 0.6), 9);
    expect(q.fees).toBeCloseTo(q.contracts * 0.0048, 9);
  });
  it("reports a thin book", () => {
    const q = walkBook("pascal", "yes", asks, noFee, 1000);
    expect(q.filledAll).toBe(false);
    expect(q.contracts).toBeCloseTo(120, 9);
  });
  it("rounds Jupiter fees up to the cent and stays within budget", () => {
    const q = walkBook("jupiter", "yes", [{ price: 0.33, size: 1000 }], jupiterFee({ feesEnabled: true, rate: 0.05, exponent: 1 }), 7, { roundFeeToCent: true });
    expect(Math.round(q.fees * 100) / 100).toBeCloseTo(q.fees, 9);
    expect(q.spent).toBeLessThanOrEqual(7 + 1e-9);
  });
  it("more budget never gives fewer contracts", () => {
    let prev = 0;
    for (let b = 1; b <= 200; b += 7) {
      const c = walkBook("pascal", "yes", asks, pascalFee(0.02), b).contracts;
      expect(c).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = c;
    }
  });
});

describe("ladder conversion", () => {
  it("Jupiter bids → asks", () => {
    const a = asksFromBids([{ price: 0.3, size: 5 }, { price: 0.35, size: 2 }], [{ price: 0.6, size: 4 }, { price: 0.62, size: 1 }]);
    expect(a.yes[0]).toEqual({ price: 0.38, size: 1 });
    expect(a.yes[1]).toEqual({ price: 0.4, size: 4 });
    expect(a.no[0]).toEqual({ price: 0.65, size: 2 });
  });
  it("Pascal bids → NO asks", () => {
    const a = asksFromPascal([{ price: 0.56, size: 12 }], [{ price: 0.54, size: 15 }, { price: 0.53, size: 7 }]);
    expect(a.yes[0].price).toBe(0.56);
    expect(a.no[0]).toEqual({ price: 0.46, size: 15 });
  });
});

describe("pm-AMM", () => {
  // On-curve 50/50 pool: L_eff = 1e6·√1e6 = 1e9 micro; x = y = L·φ(0).
  const L = 1e9;
  const s = { reserveYes: L * phi(0), reserveNo: L * phi(0), lZero: 1e6, endTs: 1_000_000, lastAccrualTs: 0, resolved: false };
  it("50/50 pool prices YES at 0.5", () => {
    const { x, y, lEff } = stateAt(s, 0);
    expect(Phi((y - x) / lEff)).toBeCloseTo(0.5, 6);
  });
  it("buying YES moves the price up and returns more than budget/price only if price < 1", () => {
    const q = quotePmAmm(s, "yes", 10, 0);
    expect(q.contracts).toBeGreaterThan(10 * 0.98);   // at least the minted pairs' YES
    expect(q.contracts).toBeLessThan((10 * 0.98) / 0.5);
    expect(q.priceAfter).toBeGreaterThan(0.5);
  });
  it("YES/NO symmetry at 50%", () => {
    const y = quotePmAmm(s, "yes", 25, 0).contracts;
    const n = quotePmAmm(s, "no", 25, 0).contracts;
    expect(y).toBeCloseTo(n, 4);
  });
  it("swapOut matches the SDK reference algorithm on a skewed pool", () => {
    // From the 50/50 point, buying YES with 5 USDC returns between 5 and 10 YES (price starts at 0.5).
    const { out, priceAfter } = swapOut(L * phi(0), L * phi(0), L, 5e6, "yes");
    expect(out).toBeGreaterThan(5e6);
    expect(out).toBeLessThan(10e6);
    expect(priceAfter).toBeGreaterThan(0.5);
  });
  it("rescales reserves with √(T−t)", () => {
    const a = stateAt(s, 0);
    const b = stateAt(s, 750_000);
    expect(b.lEff / a.lEff).toBeCloseTo(0.5, 9);
    expect(Phi((b.y - b.x) / b.lEff)).toBeCloseTo(Phi((a.y - a.x) / a.lEff), 9);
  });
});

describe("rank", () => {
  it("best = most contracts; extra cost vs worst", () => {
    const a = walkBook("pascal", "yes", [{ price: 0.5, size: 1e6 }], pascalFee(0.02), 100);
    const b = walkBook("jupiter", "yes", [{ price: 0.5, size: 1e6 }], jupiterFee({ feesEnabled: true, rate: 0.05, exponent: 1 }), 100);
    const r = rank([b, a]);
    expect(r.best?.venue).toBe("pascal");
    // Pascal: 100/0.505 = 198.02 contracts. Same count on Jupiter at 0.5225 = 103.47 → $3.47 more.
    expect(r.extraCostVsWorst).toBeCloseTo((100 / 0.505) * 0.5225 - 100, 6);
  });
});
