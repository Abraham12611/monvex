# Quote engine and routing

All functions here are pure and run in the browser and in tests.

## Book venues (Jupiter, DFlow, Pascal): spend `U` USD buying YES

Walk the ask ladder best-first. At level `(p, s)` the cost of `q` contracts including fee is `q·p + fee(p, q)`.

```
remaining = U; contracts = 0; spent = 0; fees = 0
for (p, s) in yesAsk:
    unit = p + feePerContract(p)          // fee(p,1)
    take = min(s, remaining / unit)
    contracts += take; spent += take·p; fees += take·feePerContract(p); remaining -= take·unit
    if remaining <= 1e-9: break
avgPrice = (spent + fees) / contracts     // all-in price per contract
filled   = U − remaining                  // < U means the book is too thin
impact   = avgPrice / (bestAsk + feePerContract(bestAsk)) − 1
```

Fee models (per contract, verify each in Phase 0):

| Venue | feePerContract(p) |
|---|---|
| Jupiter (Polymarket) | 2 · r · p · (1 − p), r = 0.04–0.07 by category |
| Pascal | 0.02 · p · (1 − p) |
| DFlow (Kalshi) | Kalshi schedule ≈ ceil(0.07 · p · (1 − p) · 100)/100 per contract — **check** |

Minimums: Jupiter $5. Below a venue's minimum the row shows "Below minimum".

## pm-AMM: spend `U` USD buying YES

Use the SDK's pricing math (same closed form Monvex uses for the sale bound). With fee `f = 2%` on the USDC leg:

```
u_net = U · (1 − f)
contracts = yesOut(u_net, state)           // @pm-amm/sdk pricing helper, exact
avgPrice  = U / contracts
marginal(after) = Φ(z_after)               // marginal YES price after the trade
```

Because the pm-AMM's marginal price is a closed-form function of how much you buy, it is cheap to evaluate many times.

## Best single venue (v1)

Among tradeable venues with rules grade `equivalent | minor`, pick the highest `contracts` for the same `U`. Show:
- **Saves $x.xx** = (contracts_best − contracts_2nd) × avgPrice_2nd (what the extra contracts would cost elsewhere)
- **vs worst**: same against the worst tradeable venue (this is the traction stat "average saving").

## Split book + pm-AMM (v1.1)

Goal: maximise total contracts for budget `U` split as `U_b` on one book venue and `U_a = U − U_b` on pm-AMM.

Both marginal costs rise with size, so the optimum equalises marginal all-in price. Algorithm: bisection on `U_a ∈ [0, U]` (30 iterations), evaluating `contracts_book(U − U_a) + contracts_amm(U_a)`; the function is concave, so ternary search works too. Only offer the split if it beats the best single venue by ≥ $0.25 and ≥ 0.5%.

Execution order: pm-AMM leg first (atomic, has `minOut`), then the book leg. If the book leg fails or fills worse than quoted by more than the slippage setting, show the actual result; never auto-retry on another venue.

## Freshness and slippage

- Re-fetch liquidity ≤ 3 s before building a trade; if the new quote is worse than shown by more than the user's slippage (default 1%), show the new numbers and ask again.
- pm-AMM `minOut = contracts · (1 − slippage)`.
- Jupiter: pass the user's limit derived from the quote if the API supports it (check in S2); otherwise rely on the post-fill comparison.

## Tests (see 03-tech/04)

Hand-checked ladders, property tests (more budget never yields fewer contracts; fee ≥ 0; split ≥ max(single venues) − ε), and pm-AMM quotes checked against an on-chain devnet swap result.
