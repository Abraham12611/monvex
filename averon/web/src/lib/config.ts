import { PublicKey } from "@solana/web3.js";

/** In-app trades run on pm-AMM mirror markets on devnet. Mainnet venues are read-only quotes with deep links. */
export const TRADE_CLUSTER = "devnet" as const;
export const DEVNET_RPC = process.env.NEXT_PUBLIC_DEVNET_RPC || "https://api.devnet.solana.com";
export const PM_AMM_PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
export const DEVNET_USDC = new PublicKey(process.env.NEXT_PUBLIC_DEVNET_USDC || "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
export const JUPITER_API = "https://api.jup.ag/prediction/v1";
export const PASCAL_API = "https://data.pascal.trade/api/v1";
export const BRAND = {
  name: "Averon",
  tagline: "The best price for your exact size, on every Solana prediction market.",
  repo: process.env.NEXT_PUBLIC_REPO_URL || "https://github.com/Abraham12611/averon",
};
export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const explorerAddr = (a: string) => `https://explorer.solana.com/address/${a}?cluster=devnet`;