# Averon pitch deck

11 slides at 1920×1080, in Averon's graphite and mint theme. They go with [`../video-scripts/pitch-video-script.md`](../video-scripts/pitch-video-script.md); slide 05 (architecture) is also used in the [technical video](../video-scripts/technical-video-script.md).

- Live deck: https://averon-eight.vercel.app/pitch/index.html. Use ← / → or Space to move, N for speaker notes, F for full screen; add `#6` to open slide 6.
- PNG files: `slide-01.png` … `slide-11.png`. PDF: `averon-pitch.pdf`.
- Source: `averon/web/public/pitch/index.html`. Re-export with `DECK_URL=https://averon-eight.vercel.app/pitch/index.html OUT=/tmp/deck node apps/web/e2e/export-deck.mjs` (Playwright, on the Codespace).

| Slide | Script section | Content |
|---|---|---|
| 01 | 00:00 Hook | Title over the hero art |
| 02 | 00:15 Problem | Same market, $100 of YES: Pascal 283 contracts / $1.29 fees vs Jupiter 274 / $5.01 |
| 03 | 00:15 Problem | Fee on $100 at 50¢: Pascal $1.00, Polymarket $2.50, Jupiter $4.50 |
| 04 | 00:40 What it is | Three checks: same contract, walk the book, all-in |
| 05 | Tech 00:00 | Architecture: browser reads Jupiter and Pascal; catalog; pm-AMM mirrors |
| 06 | 01:00 Demo | AI bubble market at $10 / $250 / $1,000 |
| 07 | 01:40 Mirrors | Why pm-AMM vs order book, CPMM, LMSR |
| 08 | 01:40 Mirrors | Quote vs real swap, three devnet swaps |
| 09 | 02:05 Why now | Overlap count and Solana prediction-market data points |
| 10 | 02:05 Status | Live today vs next |
| 11 | 02:30 Close | "Compare before you trade." |

Numbers on slides 02, 04 and 06 are live-book snapshots from Mon 7 Dec 2026 (`averon/evidence/e2e-smoke.log`). Re-check the live app before recording and say what's on screen.