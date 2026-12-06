import { PublicKey } from "@solana/web3.js";

export const PM_AMM_PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
export const PMC_PROGRAM_ID = new PublicKey("4LFeZaPt9HTiMHTCmbwE9D1K6RmuTP32Bsr4Cx6um44f");
export const PM_AMM_PROTOCOL_DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
export const METAPLEX_TOKEN_METADATA = new PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");

export const USDC_MINT = {
  devnet: new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"), // pm-AMM mock USDC (6 dp)
  "mainnet-beta": new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"),
} as const;

export const SEEDS = {
  config: "cfg",
  pool: "pool",
  vault: "vault",
  shares: "shares",
  listing: "list",
  position: "pos",
  custody: "cust",
} as const;

export const POSITION_STATUS = ["Open", "Liquidated", "Closed at maturity", "Settled"] as const;
export const LISTING_STATUS = ["Active", "Wind down", "Closed"] as const;

export const USDC_DECIMALS = 6;
export const COMPUTE_LIMIT = 1_400_000;
