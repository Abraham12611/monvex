# Averon: technical video script

Target length: about 3 minutes 30 seconds (about 520 spoken words).
Format: screen recording of the repo (`averon/`), the live app and one terminal. Voice-over. Font size 16+ in the editor.
Audience: judges who want to know how the matching, quoting and pm-AMM parts actually work.

Before recording:
- Open these files in tabs: `scripts/build-catalog.mjs`, `web/src/core/quote.ts`, `web/src/core/pmamm.ts`, `web/src/core/quote.test.ts`, `web/scripts/create-mirror.mjs`, `evidence/pmamm-truth-test.json`.
- Have a terminal in `averon/web` with dependencies installed.
- Open https://averon-eight.vercel.app/m/857398c4502b with the browser dev tools Network tab visible.

---

## [00:00 – 00:20] Architecture

**On screen:** `averon/README.md` "How it works", then the deck slide 05 (architecture).

**Say:**
> Averon has three parts: a catalog builder that finds markets that are the same contract on several venues, a pure quote engine that runs in the browser, and pm-AMM mirror markets on devnet. There's no backend for quotes. The browser reads Jupiter's and Pascal's public APIs directly, so every visitor uses their own rate limit.

## [00:20 – 01:00] Matching by condition id

**On screen:** `scripts/build-catalog.mjs`: the Pascal `pasByCond` map, the Jupiter paging loop, the join on `m.conditionId`, the Gamma fee-schedule lookup.

**Say:**
> Matching is where aggregators usually go wrong: two markets with similar titles can resolve differently.
> We don't match on text. Jupiter's market objects carry Polymarket's condition id. Pascal markets carry a reference with the same condition id and settle to Polymarket's resolution. So the join is exact.
> The builder pages through Jupiter at its keyless limit, half a request per second, about sixty-four thousand markets, joins against Pascal's five thousand, and finds four thousand eight hundred open overlaps. It keeps the 240 with depth on both books and pulls each market's fee schedule from Polymarket's Gamma API.

## [01:00 – 01:50] The quote engine

**On screen:** `web/src/core/quote.ts`: the fee functions, `walkBook`, `asksFromBids`, `asksFromPascal`, `rank`.

**Say:**
> The quote engine is pure TypeScript with no network calls.
> Fees are per contract at the fill price: Pascal is the taker rate times p times one minus p; Polymarket is its rate times p one-minus-p to an exponent from the market's schedule; Jupiter is Polymarket's fee plus two percent of trade value, rounded up to the cent.
> `walkBook` spends a dollar budget level by level, so the fee is inside the budget, and reports when the book runs out.
> The two books arrive in different shapes. Jupiter gives YES bids and NO bids, so buying YES fills against NO bids at one minus the price. Pascal gives long asks and bids, so buying NO is selling long into the bids.
> `rank` orders venues by contracts received, and reports what the same contract count would cost elsewhere.

**On screen:** terminal, `npm test` → 16 passed. Show one hand-checked test in `quote.test.ts`.

## [01:50 – 02:40] pm-AMM math

**On screen:** `web/src/core/pmamm.ts`: `stateAt`, `swapOut`, `quotePmAmm`.

**Say:**
> For pm-AMM we compute the swap ourselves instead of simulating a transaction. The price is the normal CDF of y minus x over effective liquidity, and effective liquidity is L-zero times the square root of time remaining. Reserves are stored at the last accrual, so we rescale them to now at constant price.
> A buy mints one YES and one NO per USDC, after the two percent fee. The pool keeps the side you're not buying and pays out enough of the other to stay on the invariant, which we solve by bisection.

**On screen:** `evidence/pmamm-truth-test.json`.

**Say:**
> To check it, `truth-test.mjs` quotes a buy, sends the same swap on devnet, and reads the token balance. Three markets, three sizes: the quote and the swap agree to the sixth decimal.

## [02:40 – 03:10] Mirror markets and in-app trades

**On screen:** `web/scripts/create-mirror.mjs` (picking, Pascal mid price, `createMarket`), then `web/src/components/VenueTable.tsx` `MirrorTrade` (ATAs, `ix.swap` with `minOutput`, SPL memo), then the app: Trade (devnet) → toast → explorer showing the memo.

**Say:**
> The mirror script picks matched markets, reads Pascal's mid price and creates a pm-AMM market at that price, ending an hour before the real market closes. Three are live with a hundred and fifty test USDC each.
> In the app, a mirror trade is one atomic transaction: create token accounts if needed, the pm-AMM swap with a one percent min-out, and a memo tagging it as an Averon route. Swaps use about five hundred sixty thousand compute units, so we request one point four million.

## [03:10 – 03:30] Security and limits

**On screen:** `plan/02-architecture/06-security-and-compliance.md`, then `README.md` "Limits".

**Say:**
> Averon is non-custodial. Order-building calls that venues geofence are never proxied through our servers. The only key on Vercel is a small devnet faucet wallet; the market operator key never leaves our machines.
> Limits: mainnet venues are quote-and-link, since we had no budget to test mainnet fills; DFlow is out because its API needs a key; and mirrors are resolved by our operator following Polymarket. The code, plan and evidence are in the repo.

---

## Checklist

- [ ] `npm test` output visible (16 passed).
- [ ] Truth-test JSON visible with all three rows.
- [ ] One explorer page showing the pm-AMM swap and the `averon:v1:` memo.
- [ ] No keys from `averon/keys/` on screen.
