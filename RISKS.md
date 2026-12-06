# Monvex risk disclosure

Read this before using Monvex. It is hackathon software.

1. **Unaudited.** No third-party audit. Use test funds on devnet only. Any mainnet use would be a capped pilot.
2. **Inherited pm-AMM risks.** Monvex prices and liquidates through the pm-AMM program (https://github.com/sparkfun-labs/pm-amm). pm-AMM is unaudited, has a single upgrade key, and its markets are resolved by their creator (no oracle, no dispute window). Monvex does not rely on resolution for solvency (loans close before expiry), but a bug or malicious upgrade in pm-AMM could still harm collateral held in Monvex custody.
3. **Model risk.** Borrow limits use the pm-AMM's own price model (Gaussian score dynamics) plus a fixed jump buffer. A sudden jump bigger than the buffer, before a liquidation lands, causes bad debt. Bad debt is paid first by the insurance reserve (10% of interest), then by lenders pro rata. See `risk-sim/results/montecarlo.md`.
4. **Time decay.** Borrowing power falls as the market approaches its end, even at a constant price. A position can become liquidatable from time alone. The app shows the date for each position.
5. **Forced close.** From the forced-close window (6 hours before the end on normal markets) anyone can close a position with debt by selling its collateral into the pool. No penalty; the caller receives 0.5% of proceeds.
6. **Liquidations** sell into the pool and pay the caller 3% of proceeds. In thin pools the sale price can be well below the quoted price; positions are capped at 5% of pool depth to limit this.
7. **Admin powers (this build).** The admin can change risk parameters immediately (no timelock queue in this build) and list markets. The guardian can only pause, wind down, and lower caps. The program upgrade authority is a single key. All of these would move to a multisig with a timelock before any mainnet use.
8. **Demo markets** on devnet were created by the Monvex operator, who is their resolver. They are for demonstration.
9. **Demo tooling.** A devnet-only "chaos" wallet can trade pools to move prices for testing. Its trades are tagged `pmc:v1:chaos` and excluded from traction numbers.
10. **Normal tables.** On-chain normal CDF/PDF use 1,025-point tables; maximum price error is about 7.4e-6.
