import { PublicKey } from "@solana/web3.js";

export const CLUSTER = (process.env.NEXT_PUBLIC_CLUSTER ?? "devnet") as "devnet" | "mainnet-beta";
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || (CLUSTER === "devnet" ? "https://api.devnet.solana.com" : "https://api.mainnet-beta.solana.com");
export const PROGRAM_ID = new PublicKey(process.env.NEXT_PUBLIC_PROGRAM_ID || "4LFeZaPt9HTiMHTCmbwE9D1K6RmuTP32Bsr4Cx6um44f");
export const USDC_MINT = new PublicKey(process.env.NEXT_PUBLIC_USDC_MINT || "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
export const DEMO_MODE = (process.env.NEXT_PUBLIC_DEMO_MODE ?? "1") === "1" && CLUSTER === "devnet";
export const BRAND = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || "Monvex",
  tagline: "Borrow against your prediction. Keep your position.",
  repo: "https://github.com/Abraham12611/monvex",
};
export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}${CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;
export const explorerAddr = (a: string) => `https://explorer.solana.com/address/${a}${CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;
