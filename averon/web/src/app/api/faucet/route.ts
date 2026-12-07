import { NextResponse } from "next/server";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";

export const runtime = "nodejs";

const RPC = process.env.NEXT_PUBLIC_DEVNET_RPC || "https://api.devnet.solana.com";
const USDC = new PublicKey(process.env.NEXT_PUBLIC_DEVNET_USDC || "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const BACKUP_USDC = 100;
const hits = new Map<string, number>();
const backupPaid = new Set<string>();

/** Devnet only: pm-AMM's test-USDC faucet, with a small SOL drip and a backup USDC drip from the Averon faucet wallet. */
export async function POST(req: Request) {
  let wallet: PublicKey;
  try {
    wallet = new PublicKey((await req.json()).wallet);
  } catch {
    return NextResponse.json({ ok: false, error: "bad wallet" }, { status: 400 });
  }
  const key = wallet.toBase58();
  if (Date.now() - (hits.get(key) ?? 0) < 60_000) return NextResponse.json({ ok: false, error: "please wait a minute" }, { status: 429 });
  hits.set(key, Date.now());

  const secret = process.env.AVERON_FAUCET_KEYPAIR;
  const conn = new Connection(RPC, "confirmed");
  const op = secret ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret))) : null;
  let note = "";
  if (op) {
    try {
      if ((await conn.getBalance(wallet)) < 0.02 * LAMPORTS_PER_SOL) {
        await sendAndConfirmTransaction(conn, new Transaction().add(SystemProgram.transfer({ fromPubkey: op.publicKey, toPubkey: wallet, lamports: 0.03 * LAMPORTS_PER_SOL })), [op]);
        note = "+0.03 SOL";
      }
    } catch (e: any) {
      note = `SOL drip failed: ${String(e?.message ?? e).slice(0, 60)}`;
    }
  }
  let upstream = "";
  try {
    const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: key }) });
    const j = await r.json();
    if (j.ok) return NextResponse.json({ ok: true, amount: j.amount ?? 1000, signature: j.signature, note });
    upstream = j.error ?? `pm-AMM faucet HTTP ${r.status}`;
  } catch (e: any) {
    upstream = String(e?.message ?? e);
  }
  if (op && !backupPaid.has(key)) {
    try {
      const from = getAssociatedTokenAddressSync(USDC, op.publicKey);
      const to = getAssociatedTokenAddressSync(USDC, wallet);
      const tx = new Transaction().add(
        createAssociatedTokenAccountIdempotentInstruction(op.publicKey, to, wallet, USDC),
        createTransferCheckedInstruction(from, USDC, to, op.publicKey, BigInt(BACKUP_USDC) * 1_000_000n, 6),
      );
      const signature = await sendAndConfirmTransaction(conn, tx, [op]);
      backupPaid.add(key);
      return NextResponse.json({ ok: true, amount: BACKUP_USDC, signature, note: `${note} (backup faucet)`.trim() });
    } catch (e: any) {
      upstream += ` · backup failed: ${String(e?.message ?? e).slice(0, 60)}`;
    }
  }
  return NextResponse.json({ ok: false, error: upstream, note });
}