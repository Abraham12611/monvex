# Monvex: pitch video script

Target length: about 3 minutes (about 430 spoken words at a relaxed pace).
Format: screen recording of https://monvex-two.vercel.app at 1440x900 with voice-over. Face cam optional (first 15 s and last 10 s).
Style reference: Draw and Roster Finance pitch videos (first-person problem, live product, one clear insight).
Slides: [docs/pitch-slides](../pitch-slides/README.md) (live at https://monvex-two.vercel.app/pitch/index.html). Use them for the hook, problem, insight, liquidation numbers and close, and cut to the screen recording for the live demo.

Before recording:
- Fresh browser profile. Open the app and click **Use demo wallet** → **Get test funds**, and wait until the chip shows 1,000 USDC.
- Use the BTC market (deep enough to borrow). Do one buy before recording so the price is not 50/50.
- Keep a second tab on **Demo tools** for the price shock.
- Keep a third tab open on the Solana explorer.

---

## [00:00 – 00:20] Hook (face cam or landing page)

**On screen:** Landing page hero: "Borrow against your prediction. Keep your position."

**Say:**
> Say you bought YES on a prediction market because you think the crowd has it wrong. A few weeks before it resolves, you need cash.
> Today you have one option: sell. And the moment you sell, you're no longer in the trade you believed in.
> I built Monvex so you don't have to make that choice.

## [00:20 – 00:45] The problem, with numbers

**On screen:** Scroll the landing page to the four "how it works" cards.

**Say:**
> Prediction-market positions are dead capital. Your money sits there until the market resolves.
> On Ethereum, at least five funded teams already lend against Polymarket positions, so the demand is proven. But Polymarket's order book is off-chain, so those lenders have to trust a signed price and run their own liquidation engine.
> On Solana, nobody lends against outcome tokens at all.

## [00:45 – 01:05] The insight

**On screen:** Landing section "Why this needs the pm-AMM", then click **Markets**.

**Say:**
> Monvex is built on pm-AMM, the prediction-market AMM that's live on Solana. Because the pool is on-chain, Monvex knows exactly what selling your collateral would return.
> So the pool that prices your collateral is the same pool that liquidates it. No oracle, and no trusted bot.
> And every loan is closed before its market ends, so a slow or disputed resolution can never leave the lenders holding bad debt.

## [01:05 – 01:45] Live: get a position and borrow

**On screen:** Markets table → click **BTC above $100k on Dec 31?** → point at the "Borrowing power over time" chart → in the right panel type 50 → **Buy YES** → wait for the toast → move the slider to about 50% → **Borrow** → click "View transaction" in the toast.

**Say:**
> Here's a live market. First I buy YES, straight through the pm-AMM pool.
> Now I deposit it and borrow. Monvex values my tokens at what selling them would actually return, then takes a safety buffer that comes from the pm-AMM's own volatility model.
> That's why this chart curves down: the closer the market gets to its end, the less you can borrow. You see it before you borrow, not after.
> One click, one transaction. The pool is refreshed, my position is valued, and the USDC is in my wallet. Here it is on the explorer.

## [01:45 – 02:15] The position page

**On screen:** Click **Positions**. Hover the health bar, then point at the liquidation price, the margin-call date, "Borrowing closes" and "Forced close".

**Say:**
> This is my position. I still own the YES exposure, and if I'm right, I still win.
> Monvex shows me my health, the price where I'd get liquidated, and something nobody else shows: the date when time alone would push me to the line, even if the price never moves.
> Borrowing closes a day before the market ends, and any open loan gets closed six hours before, with no penalty. I can repay any time and take my tokens back.

## [02:15 – 02:40] Something goes wrong

**On screen:** Demo tools tab → pick the market → **Push YES down** with 1,000 → **Trade** → **Liquidations** tab → the row turns "Liquidatable" → click **Liquidate** → open the explorer link.

**Say:**
> Now some bad news hits and the YES price drops. A borrower near their limit becomes unhealthy.
> Anyone can liquidate. Monvex sells the collateral into that same pm-AMM pool inside one transaction, repays the lenders, pays the liquidator three percent, and sends the rest back to the borrower.
> On devnet we ran exactly this: 174 YES sold for 61 USDC, the 47 USDC debt fully repaid, 12.65 returned to the borrower, zero bad debt.

## [02:40 – 03:00] Why it's credible, and close

**On screen:** **Risk** page: the formula block, then the calculator. End on the landing page or face cam.

**Say:**
> The risk math runs identically in the Solana program, in the app, and in a Python reference, matching on 5,000 test cases. We also published a Monte Carlo that shows where it can still lose money: big news jumps.
> It's unaudited and running on devnet with small caps, and we say so.
> Monvex. Borrow against your prediction, and keep your position.

---

## Checklist

- [ ] Every number spoken matches `evidence/devnet-evidence.json` and the README.
- [ ] Toasts and explorer tabs are visible for the buy, the borrow and the liquidation.
- [ ] "Devnet · unaudited" is visible at least once.
- [ ] Credit "pm-AMM by PREDICT" on screen (footer) or in the description.
- [ ] Upload unlisted or public and confirm the link works logged out.
