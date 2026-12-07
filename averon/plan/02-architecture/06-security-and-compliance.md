# Security and compliance

## Principles

1. **Non-custodial.** Averon never holds user funds or keys. Every trade is signed in the user's wallet.
2. **No geoblock or KYC workarounds.** Order-building calls that a venue geofences (Jupiter `POST /orders`, DFlow `/order`) are made **from the user's browser**, never proxied through our servers. If a venue refuses, we show its message. We do not suggest VPNs.
3. **Show what you sign.** Before signing, show venue, side, amount, expected contracts, fee and min-out. For Jupiter-built transactions, decode and check that the program ids and the user's token accounts are what we expect (Jupiter prediction program, Token/Token-2022, the user as signer). Refuse to pass on anything else.
4. **Secrets server-side only.** API keys (Jupiter, DFlow, Helius) live in Vercel env vars, used only by read proxies. Nothing secret in `NEXT_PUBLIC_*`.
5. **Operator wallet least privilege.** `averon-operator` holds only what mirror markets need (Q2 budget). It never signs user trades.

## Threats

| Threat | Mitigation |
|---|---|
| Wrong event match sends user to a different bet | Exact-parse matcher only; rules diff; curated list reviewed by hand; "different bet" legs never highlighted |
| Stale quote, user fills worse | Re-fetch ≤ 3 s before build; slippage check; pm-AMM `minOut`; show quoted vs filled |
| Malicious/changed venue API returns a harmful transaction | Instruction allow-list check before signing (principle 3) |
| Cache poisoning / API abuse on our proxy | Read-only routes, input validation (ids match `^[A-Za-z0-9_-]{1,128}$`), per-IP rate limit, short cache |
| Operator key leak | Key in git-ignored `averon/keys/`, Vercel never needs it; small balance |
| Mirror market resolved wrongly | Public source + time in the rules; resolution evidence posted; disclosed operator role |
| Front-running pm-AMM leg | `minOut`; small sizes |

## Compliance notes (not legal advice)

- Prediction markets are restricted in some regions. Each venue enforces its own rules (Jupiter region checks, DFlow Proof KYC plus builder geoblocking). Averon adds a terms page and passes the venues' refusals through.
- DFlow requires builders to enforce geoblocking themselves; until we implement it, DFlow stays **quote only** (D-A04).
- Averon is a quote and routing interface, not a venue. It does not set odds or take the other side, except as the LP of its own mirror markets, which is disclosed.
