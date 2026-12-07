# Monvex pitch deck

12 slides at 1920x1080, styled to match the web app. They go with [`../video-scripts/pitch-video-script.md`](../video-scripts/pitch-video-script.md).

- Live deck: https://monvex-two.vercel.app/pitch/index.html. Use ← / → or Space to move, N for speaker notes (script lines and timestamps), F for full screen. Add `#5` to the URL to open slide 5.
- PNG files: `slide-01.png` … `slide-12.png`, for dropping into a video editor.
- PDF: `monvex-pitch.pdf`.
- Source: `apps/web/public/pitch/index.html`. Re-export with `OUT=/tmp/deck node apps/web/e2e/export-deck.mjs` (Playwright).

| Slide | Script section | Content |
|---|---|---|
| 01 | 00:00 Hook | Title over the hero art |
| 02 | 00:20 Problem | Dead capital: need cash → sell → lose the view |
| 03 | 00:20 Problem, with numbers | Five EVM lenders against Polymarket vs zero on Solana |
| 04 | 00:45 Insight | Diagram: the pool prices the collateral and liquidates it |
| 05 | 01:05 Live demo (intro) | Three steps, one transaction each |
| 06 | 01:05 Live demo (chart) | Exit-value formula and the borrowing-power curve |
| 07 | 01:45 Position page | Lifecycle: borrow → cutoff (1 day) → forced close (6 h) → end |
| 08 | 01:45 Position page | Position card: health, liquidation price, margin-call date |
| 09 | 02:15 Something goes wrong | Devnet liquidation: 61.41 = 1.84 + 46.92 + 12.65, zero bad debt |
| 10 | 02:40 Credible | 5,000 vectors · 30/30 local · 19/19 devnet · Monte Carlo |
| 11 | 02:40 Credible | Known limits: jumps, thin pools, keeper, no audit |
| 12 | 03:00 Close | Tagline, app URL, repo |

Slide 08 uses position numbers from the Dec 7 devnet e2e run; its liquidation price and dates are illustrative and labelled as such.

Illustrations were generated with fal: Nano Banana 2.1 (slides 02, 07 and the market collages), GPT Image 2.6 Sunburst (01, 09, 10), Nano Banana Pro (12) and Recraft V4.1 Pro vector (logo).