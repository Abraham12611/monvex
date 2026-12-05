# UX and brand

## Principles

1. **Show the schedule, not just a number.** Borrowing power changes over time; every borrow screen shows the curve and the date it crosses the user's debt.
2. **Refuse loudly and explain.** Refusals are features. Every refusal names the rule ("Borrowing closes 24 hours before the market ends") and the next step.
3. **One transaction, atomic.** Multi-step flows are one signed transaction wherever possible; the UI says so.
4. **Honest scale.** Always show the cap and the "unaudited" label near money-moving buttons.
5. **Numbers with units.** USDC with 2 decimals in the UI, 6 in tooltips; percentages with 1 decimal; times as "3d 4h", with the absolute time on hover.
6. **Keyboard and screen-reader friendly:** buttons are buttons, charts have text equivalents, color is never the only signal (health uses icon + label + color).

## Visual direction

- Dark UI, high-contrast, data-dense but calm. Think "trading terminal for people who do not want to feel rushed".
- Palette: near-black background, off-white text, one accent for primary actions, green/amber/red for health only. Define as CSS variables in `globals.css` so a rebrand is one file.
- Typography: a clean sans for UI, tabular figures for numbers (`font-variant-numeric: tabular-nums`).
- Charts: simple area/line with annotated vertical markers for **cutoff** and **force close**.
- Motion: minimal; a health bar transition and toast animations only.
- Component library: shadcn/ui on Tailwind; icons from lucide.

## Health states

| State | Health factor (HF) | Label | Color/icon |
|---|---|---|---|
| Safe | HF > 1.5 | Safe | green check |
| Watch | 1.2 < HF <= 1.5 | Watch | amber eye |
| At risk | 1.0 < HF <= 1.2 | At risk | orange warning |
| Liquidatable | HF <= 1.0 | Liquidatable | red alert |
| Matured | past force close | Closing | grey clock |
| Closed | | Closed | grey check |

HF is defined in `03-risk-engine.md` (liquidation threshold value divided by debt).

## Microcopy (voice: plain, direct, no hype)

- Primary tagline: **Borrow against your prediction. Keep your position.**
- Sub: "The only lender that knows your collateral has an expiry date."
- Borrow button: "Borrow 120.00 USDC". Disabled reason shown under the button, never silent.
- Refusal examples (use exact strings in `errors.ts`):
  - `ExceedsBorrowLimit`: "That is above your current borrow limit of 118.40 USDC. The limit changes with price and time."
  - `BorrowWindowClosed`: "Borrowing for this market closed 24 hours before it ends. You can still repay or withdraw."
  - `StaleMarketState`: "The market state changed while we were preparing this. We refreshed it; please confirm again."
  - `PositionHealthy`: "This position is healthy, so it cannot be liquidated."
  - `DepthCapExceeded`: "This position is too large for the market's depth. Maximum collateral right now: 1,240 tokens."
  - `PoolLiquidityLow`: "The pool does not have enough USDC right now. Expected to free up by <date>."
- Disclosure line near money buttons: "Unaudited software. Test funds on devnet. Caps apply."

## Empty and error states

- No wallet: a single card "Create a demo wallet (devnet)" or "Connect Phantom".
- No position: "No open positions. Pick a market to borrow against a prediction."
- Network mismatch: blocking banner with a switch button.
- RPC failure: retry with backoff, show last good data greyed.
- Transaction failure: show the decoded program error, the simulation logs behind an expander, and a "copy details" button.

## Accessibility and performance

- WCAG AA contrast; focus rings; ARIA labels on charts and health bar; reduced-motion respect.
- Initial load under 2 seconds on a normal connection; markets list cached for 10 seconds; positions polled every 15 seconds and paused when the tab is hidden (the pm-AMM kit asks for this to avoid public-RPC 429s).

## Brand configuration (single source)

`apps/web/src/brand.ts`:
```ts
export const BRAND = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME ?? "Monvex",
  tagline: "Borrow against your prediction. Keep your position.",
  shareTokenSymbol: "kUSDC", // rename with brand
  repoUrl: "...",
  docsUrl: "...",
};
```
Rename procedure: change env var, `brand.ts`, share-token metadata (name/symbol/uri), OG image, README title. No program or SDK change.

## Demo video style

- Screen recording at 1440x900, cursor visible, no music during the technical part.
- Show the transaction explorer for each money-moving step; zoom into the signature.
- Always show the `/risk` page schedule once; it is the differentiator.
