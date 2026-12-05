# Third-party software

| Component | Use | Licence | Source |
|---|---|---|---|
| pm-AMM program, SDK (`@pm-amm/sdk`), IDL (`anchor/idls/pm_amm.json`) | The AMM Monvex prices and liquidates against. IDL taken unmodified from `@pm-amm/sdk@0.2.0` | MIT | https://github.com/sparkfun-labs/pm-amm |
| Anchor, anchor-spl | On-chain framework | Apache-2.0 | https://github.com/solana-foundation/anchor |
| Solana / Agave tooling | Build and deploy | Apache-2.0 | https://github.com/anza-xyz/agave |
| LiteSVM (optional) | Fast program tests | MIT/Apache-2.0 | https://github.com/LiteSVM/litesvm |

If any pm-AMM source file is vendored (plan "Plan A" exact quote), keep its header and add it to this table with the file path.
