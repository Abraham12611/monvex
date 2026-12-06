import { NextResponse } from "next/server";
import { AnchorProvider, BN } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";

export const runtime = "nodejs";

const PM_AMM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const MEMO = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
let lastCall = 0;

/** Devnet only: a server-held test wallet trades a pm-AMM pool to move the price. Tagged `pmc:v1:chaos`. */
export async function POST(req: Request) {
  if ((process.env.NEXT_PUBLIC_CLUSTER ?? "devnet") !== "devnet") return NextResponse.json({ ok: false, error: "devnet only" }, { status: 403 });
  const secret = process.env.CHAOS_WHALE_KEYPAIR;
  if (!secret) return NextResponse.json({ ok: false, error: "chaos wallet not configured" }, { status: 503 });
  if (Date.now() - lastCall < 5_000) return NextResponse.json({ ok: false, error: "slow down" }, { status: 429 });
  lastCall = Date.now();
  try {
    const body = await req.json();
    const market = new PublicKey(body.market);
    const size = Math.min(1000, Math.max(1, Number(body.sizeUsdc) || 0));
    const dir = body.direction === "up" ? "usdcToYes" : "usdcToNo";
    const whale = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret)));
    const conn = new Connection(process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com", "confirmed");
    const wallet = {
      publicKey: whale.publicKey,
      signTransaction: async (tx: any) => (tx.partialSign(whale), tx),
      signAllTransactions: async (txs: any[]) => (txs.forEach((t) => t.partialSign(whale)), txs),
    };
    const provider = new AnchorProvider(conn, wallet as any, { commitment: "confirmed" });
    const usdc = new PublicKey(process.env.NEXT_PUBLIC_USDC_MINT || "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
    const pm = PmAmmClient.fromProvider(provider, PM_AMM, usdc);
    const ix = await pm.ix.swap({ signer: whale.publicKey, market, direction: dir, amountIn: new BN(Math.round(size * 1e6)), minOutput: new BN(1) } as any);
    const tx = new Transaction().add(...(Array.isArray(ix) ? ix : [ix]), new TransactionInstruction({ keys: [], programId: MEMO, data: Buffer.from("pmc:v1:chaos") }));
    const sig = await provider.sendAndConfirm(tx, []);
    return NextResponse.json({ ok: true, signature: sig });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: String(e?.message ?? e).slice(0, 200) }, { status: 500 });
  }
}
