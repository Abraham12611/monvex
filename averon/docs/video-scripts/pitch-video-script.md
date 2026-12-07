# Averon: pitch video script

Target length: about 2 minutes 45 seconds (about 400 spoken words at a relaxed pace).
Format: slides from https://averon-eight.vercel.app/pitch/index.html (1920×1080) cut with a screen recording of https://averon-eight.vercel.app at 1440×900. Voice-over throughout; face cam optional for the first and last slide.
Slide map: the "Slide" line in each section names the deck slide to show. Use the screen recording where it says **Screen**.

Before recording:
- Open the app once so the browser has cached fonts. Use a fresh profile so the demo wallet starts empty.
- Open the market **"AI bubble burst by...? · December 31, 2026"** in one tab (it has Pascal, Jupiter, Polymarket and a pm-AMM mirror).
- Live numbers change. Before recording, type $10, $250 and $1,000 and note what the verdict bar says. If the numbers differ from the ones below, **say the numbers on screen**, not the ones in this script.

---

## [00:00 – 00:15] Hook

**Slide:** 01 (title)

**Say:**
> You've decided to buy YES on a prediction market. On Solana you can buy the exact same contract on at least two venues. One of them is cheaper for your trade. Which one?
> Nobody checks, because checking means opening every app and doing the fee math by hand. Averon does it for you.

## [00:15 – 00:40] The problem

**Slide:** 02 (same contract, different bill), then 03 (fees are not the same)

**Say:**
> Polymarket markets trade on Solana through Jupiter Predict, and many of the same markets are listed on Pascal, a Solana order book. Same contract, same resolution.
> But the bill is different. Pascal charges two percent of p times one minus p. Jupiter adds a two percent builder fee on top of Polymarket's own fee. And each book has different depth, so the cheapest venue for ten dollars is often not the cheapest for a thousand.

## [00:40 – 01:00] What Averon is

**Slide:** 04 (how it works)

**Say:**
> Averon is a best-price router for Solana prediction markets. You type an amount. Averon reads every venue's live order book, walks it level by level for exactly that amount, applies each venue's own fee formula, and tells you where it buys the most contracts.
> It only compares markets that are provably the same contract. We match on Polymarket's condition id, never on the title.

## [01:00 – 01:40] Live demo

**Screen:** Compare page → search "AI bubble" → open it → quote panel at $100 YES → type 10 → 250 → 1000 → point at the verdict bar and the "only $X fills" warning on Pascal.

**Say:**
> Here are 240 matched markets, picked from almost five thousand overlaps.
> I open one and ask for ten dollars of YES. Pascal is best: the lowest fees.
> Now two hundred and fifty. Pascal's book runs out after about two hundred and thirty dollars, and Jupiter's deeper book wins. Buying the same contracts on Pascal would cost about eighty-five dollars more.
> At a thousand, the gap is over two hundred and fifty dollars. Same contract, same day, just a different venue.

**Slide (optional cut-away):** 06 (size changes the answer) while saying the last two sentences.

## [01:40 – 02:05] pm-AMM mirror markets

**Screen:** scroll to the pm-AMM mirror row → **Use demo wallet** → **Get test funds** → **Trade (devnet)** → toast → View transaction.
**Slide:** 07 (pm-AMM mirrors), then 08 (quote = swap)

**Say:**
> Books can be thin, so Averon also creates pm-AMM mirror markets, seeded at the Polymarket price. A pm-AMM always quotes, and its price comes straight from on-chain reserves.
> I can trade it right here in one transaction. Our quote matched three real swaps to within a hundred-thousandth of a contract.

## [02:05 – 02:30] Why it matters

**Slide:** 09 (why now), then 10 (honest limits)

**Say:**
> Prediction markets on Solana are growing through wallets and apps, and every one of them is choosing a venue for its users. Averon is the layer that makes that choice on price, live, for the exact size.
> Today it's quote-and-link on mainnet and in-app trading on devnet. Next is executing mainnet routes from the user's wallet and splitting large orders between a book and a pm-AMM.

## [02:30 – 02:45] Close

**Slide:** 11 (close)

**Say:**
> Averon. Compare before you trade.

---

## Numbers used (check before recording)

| Claim | Source |
|---|---|
| 240 matched markets, 4,832 open overlaps, 63,674 Jupiter and 5,201 Pascal markets scanned | `averon/web/src/data/catalog.json` (`scanned`) |
| Fee formulas | Pascal docs (`taker_fee_rate × p(1−p)`); Jupiter Predict fee docs (Polymarket fee + 2% builder fee); Polymarket `feeSchedule` |
| AI bubble market: $10 best on Pascal; $250 Pascal fills only $233.44, Jupiter best, $85.08 more on Pascal; $1,000 → $251.64 more | `averon/evidence/e2e-smoke.log` (Mon 7 Dec 18:22 UTC). Live, will move |
| Quote vs swap: 23.021478 vs 23.021480, 31.162279 vs 31.162286, 64.178757 vs 64.178749 | `averon/evidence/pmamm-truth-test.json` |

## Checklist

- [ ] Every number spoken matches the screen at recording time.
- [ ] "Devnet" is visible on the mirror row when trading.
- [ ] Credit "pm-AMM by PREDICT", Jupiter, Pascal and Polymarket (footer or description).
- [ ] Upload unlisted or public and confirm the link works logged out.
