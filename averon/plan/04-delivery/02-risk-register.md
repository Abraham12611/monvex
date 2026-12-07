# Risk register

| ID | Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|---|
| R-01 | **One submission per team**: Averon disqualified or hurts Monvex | High | Critical | Q1: a teammate submits Averon as a separate team, or get written OK from organizers before G6. Do not submit otherwise | User |
| R-02 | Too few events overlap across venues | Medium | High | S5 at G0; pivot to book vs pm-AMM mirror (build plan kill rule) | Agent |
| R-03 | Jupiter rejects buys from our region or needs a key | Medium | High | S2 early; key from Portal (Q3); if blocked, Jupiter becomes quote-only and pm-AMM carries execution | Agent/User |
| R-04 | No mainnet budget | Medium | High | Q2; fallback devnet mirrors + mainnet quotes only (weaker traction) | User |
| R-05 | Fee formulas wrong → "best" is wrong | Medium | High | Verify each with docs + one real fill; show fee in dollars per row so users can check | Agent |
| R-06 | Wrong event match | Low | Critical | Exact parser only; rules diff; manual review of every catalog entry before G3 | Agent |
| R-07 | Venue API changes (Jupiter API is beta) | Medium | Medium | Adapter isolation; cache last good data; per-venue error states | Agent |
| R-08 | Rate limits during the demo | Medium | Medium | Server cache; Helius RPC; Jupiter key | Agent |
| R-09 | Time: competes with Monvex videos and traction | High | High | Strict gates; cut lines; Monvex submission tasks keep priority | User/Agent |
| R-10 | Mirror resolution disputes / operator trust | Low | Medium | Disclose; public source; resolve promptly with evidence | Agent |
| R-11 | Name clash ("Averon" used by another company) | Medium | Low | Distinct domain; tagline; check before marketing | User |
| R-12 | Operator key exposure | Low | High | Git-ignore before creation; never in Vercel; small balance | Agent |
| R-13 | Weak "why pm-AMM" story for the bounty | Medium | Low | Mirror markets + LP-loss argument; skip the bounty if pm-AMM isn't core in the final build | Agent |
