import { NextResponse } from "next/server";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";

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
  try {
    const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: key }) });
    const j = await r.json();
    if (!j.ok) return NextResponse.json({ ok: !!note, error: j.error ?? `pm-AMM faucet: HTTP ${r.status}`, note });
    return NextResponse.json({ ok: true, amount: j.amount, signature: j.signature, note });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: String(e?.message ?? e), note });
  }
}
