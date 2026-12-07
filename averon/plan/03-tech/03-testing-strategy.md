# Testing strategy

| Level | What | Tool | Gate |
|---|---|---|---|
| Unit: quote | Book walk on hand-made ladders (exact numbers worked out in the test), fee models, minimums, thin book (`filled < U`) | vitest | G1 |
| Property: quote/route | More budget never gives fewer contracts; fees ≥ 0; split ≥ best single venue − 1e-9; YES/NO symmetry for pm-AMM | vitest (fast-check if time) | G1 |
| Unit: matcher | 30+ real titles/rules captured from each venue in `core/test/fixtures/` → expected spec or "skip"; flipped-side legs | vitest | G1 |
| Unit: rules diff | Each grade boundary (1 h, source-only, comparator ≥ vs >) | vitest | G1 |
| pm-AMM truth | Quote X USDC → swap on devnet → contracts received must match the quote within 1 unit | script, evidence JSON | G1 |
| Adapter smoke | Each adapter lists ≥ 1 market and returns liquidity; recorded to `evidence/adapters.json` | script | G1 |
| Jupiter truth | One $5 mainnet buy: quoted contracts vs filled contracts | manual + evidence | G2 |
| E2E judge path | Landing → compare → event → quote → trade on pm-AMM (devnet in CI mode, mainnet manual) | Playwright on the Codespace | G3 |
| Transaction allow-list | Feed a Jupiter tx with an unexpected program id → refused | vitest | G2 |

Quote accuracy is the product. Every real routed trade logs `quotedContracts` and `filledContracts`; the submission reports the median difference.
