import { NextResponse } from "next/server";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";

const USDC_MINT = new PublicKey(process.env.NEXT_PUBLIC_USDC_MINT || "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
/** Test USDC sent from the operator wallet when the upstream pm-AMM faucet is out (daily cap). */
const FALLBACK_USDC = 100;
const fallbackPaid = new Set<string>();

export const runtime = "nodejs";

const hits = new Map<string, number>();

/** Devnet only: proxy the pm-AMM test-USDC faucet and drip a little SOL from our operator wallet if configured. */
export async function POST(req: Request) {
  if ((process.env.NEXT_PUBLIC_CLUSTER ?? "devnet") !== "devnet") return NextResponse.json({ ok: false, error: "devnet only" }, { status: 403 });
  let wallet: PublicKey;
  try {
    wallet = new PublicKey((await req.json()).wallet);
  } catch {
    return NextResponse.json({ ok: false, error: "bad wallet" }, { status: 400 });
  }
  const key = wallet.toBase58();
  const last = hits.get(key) ?? 0;
  if (Date.now() - last < 60_000) return NextResponse.json({ ok: false, error: "please wait a minute" }, { status: 429 });
  hits.set(key, Date.now());

  let note = "";
  // SOL drip so a fresh browser wallet can pay fees and rent (about 0.05 SOL per position).
  const secret = process.env.FAUCET_OPERATOR_KEYPAIR;
  if (secret) {
    try {
      const conn = new Connection(process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com", "confirmed");
      const bal = await conn.getBalance(wallet);
      if (bal < 0.05 * LAMPORTS_PER_SOL) {
        const op = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret)));
        await sendAndConfirmTransaction(conn, new Transaction().add(SystemProgram.transfer({ fromPubkey: op.publicKey, toPubkey: wallet, lamports: 0.06 * LAMPORTS_PER_SOL })), [op]);
        note = "+0.06 SOL";
      }
    } catch (e: any) {
      note = `SOL drip failed: ${String(e?.message ?? e).slice(0, 80)}`;
    }
  }
  let upstreamError = "";
  try {
    const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: key }) });
    const j = await r.json();
    if (j.ok) return NextResponse.json({ ok: true, amount: j.amount, signature: j.signature, note });
    upstreamError = j.error ?? `pm-AMM faucet: HTTP ${r.status}`;
  } catch (e: any) {
    upstreamError = String(e?.message ?? e);
  }
  // Upstream faucet refused (usually its daily cap). Send a smaller amount from the operator wallet instead.
  if (secret && !fallbackPaid.has(key)) {
    try {
      const conn = new Connection(process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com", "confirmed");
      const op = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret)));
      const from = getAssociatedTokenAddressSync(USDC_MINT, op.publicKey);
      const to = getAssociatedTokenAddressSync(USDC_MINT, wallet);
      const tx = new Transaction().add(
        createAssociatedTokenAccountIdempotentInstruction(op.publicKey, to, wallet, USDC_MINT),
        createTransferCheckedInstruction(from, USDC_MINT, to, op.publicKey, BigInt(FALLBACK_USDC) * 1_000_000n, 6),
      );
      const signature = await sendAndConfirmTransaction(conn, tx, [op]);
      fallbackPaid.add(key);
      return NextResponse.json({ ok: true, amount: FALLBACK_USDC, signature, note: note ? `${note} (backup faucet)` : "(backup faucet)" });
    } catch (e: any) {
      upstreamError += ` · backup faucet failed: ${String(e?.message ?? e).slice(0, 80)}`;
    }
  }
  return NextResponse.json({ ok: false, error: upstreamError, note });
}