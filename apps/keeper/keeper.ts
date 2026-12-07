/**
 * Monvex keeper: keeps listing EMAs fresh, liquidates unhealthy positions, closes positions in
 * the forced-close window, and settles positions on resolved markets. Correctness never depends
 * on it (every action is permissionless and re-checked on-chain); it provides liveness.
 *
 * Run:  KEEPER_KEYPAIR=~/.config/solana/id.json npx tsx keeper.ts
 * Env:  PMC_RPC_URL, POLL_MS (default 15000), POKE_EVERY_MS (default 60000), KEEPER_DRY_RUN=1,
 *       RUN_FOR_MS (exit after this long; for scheduled CI runs)
 */
import { AnchorProvider } from "@anchor-lang/core";
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, Transaction, TransactionInstruction, sendAndConfirmTransaction } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount } from "@solana/spl-token";
import * as fs from "fs";
import * as os from "os";
import { MonvexClient } from "./sdk/client";
import { USDC_MINT } from "./sdk/constants";

const RPC = process.env.PMC_RPC_URL || "https://api.devnet.solana.com";
const POLL = Number(process.env.POLL_MS ?? 15_000);
const POKE_EVERY = Number(process.env.POKE_EVERY_MS ?? 60_000);
const DRY = process.env.KEEPER_DRY_RUN === "1";
const RUN_FOR = Number(process.env.RUN_FOR_MS ?? 0);
const log = (o: Record<string, unknown>) => console.log(JSON.stringify({ t: new Date().toISOString(), ...o }));

function loadKey(): Keypair {
  const raw = process.env.KEEPER_SECRET;
  if (raw) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
  const p = (process.env.KEEPER_KEYPAIR ?? "~/.config/solana/id.json").replace("~", os.homedir());
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p, "utf8"))));
}

async function main() {
  const conn = new Connection(RPC, "confirmed");
  const kp = loadKey();
  const wallet = { publicKey: kp.publicKey, signTransaction: async (t: any) => (t.partialSign(kp), t), signAllTransactions: async (ts: any[]) => (ts.forEach((t) => t.partialSign(kp)), ts) };
  const provider = new AnchorProvider(conn, wallet as any, { commitment: "confirmed" });
  const client = new MonvexClient(conn, provider, USDC_MINT.devnet);
  await getOrCreateAssociatedTokenAccount(conn, kp, USDC_MINT.devnet, kp.publicKey); // receives incentives
  log({ msg: "keeper up", keeper: kp.publicKey.toBase58(), program: client.programId.toBase58(), dry: DRY });

  const lastPoke = new Map<string, number>();
  const started = Date.now();
  const send = async (label: string, ixs: TransactionInstruction[], meta: Record<string, unknown>) => {
    if (DRY) return log({ msg: "dry-run", label, ...meta });
    try {
      const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5_000 }), ...ixs);
      const sim = await conn.simulateTransaction(tx, [kp]);
      if (sim.value.err) return log({ msg: "skip (simulation failed)", label, err: JSON.stringify(sim.value.err), tail: (sim.value.logs ?? []).slice(-3), ...meta });
      const sig = await sendAndConfirmTransaction(conn, tx, [kp], { commitment: "confirmed", skipPreflight: true });
      log({ msg: "sent", label, sig, ...meta });
    } catch (e: any) {
      log({ msg: "error", label, err: String(e?.message ?? e).slice(0, 200), ...meta });
    }
  };

  for (;;) {
    try {
      const now = Math.floor(Date.now() / 1000);
      const [listings, positions] = await Promise.all([client.fetchListings(), client.fetchPositions()]);
      const byKey = new Map(listings.map((l) => [l.address.toBase58(), l]));

      // 1) refresh EMAs on live listings
      for (const l of listings) {
        const k = l.address.toBase58();
        if (l.resolved || now >= l.endTs - 5) continue;
        if (Date.now() - (lastPoke.get(k) ?? 0) < POKE_EVERY) continue;
        lastPoke.set(k, Date.now());
        await send("poke", [await client.pokeIx(l)], { listing: k });
      }

      // 2) positions: liquidate, maturity-close, settle
      for (const p of positions) {
        if (p.status !== 0) continue;
        const l = byKey.get(p.listing.toBase58());
        if (!l) continue;
        const meta = { position: p.address.toBase58(), market: l.name, debt: p.debt.toString(), collateral: p.collateral.toString() };
        if (l.resolved) {
          if (p.collateral > 0n || p.debt > 0n) await send("settle_resolved", [await client.settleResolvedIx(kp.publicKey, l, p)], meta);
          continue;
        }
        if (p.debt === 0n || p.collateral === 0n || now >= l.endTs - 2) continue;
        const maturity = l.status !== 0 || now >= l.endTs - l.forceCloseSecs;
        const q = client.quote(l, p.side, p.collateral, p.debt, now);
        if (maturity || q.healthFactor < 1) {
          await send(maturity ? "maturity_close" : "liquidate", [await client.liquidateIx(kp.publicKey, l, p, p.collateral, 0n)], { ...meta, hf: q.healthFactor });
        }
      }
      log({ msg: "tick", listings: listings.length, open: positions.filter((p) => p.status === 0).length });
    } catch (e: any) {
      log({ msg: "loop error", err: String(e?.message ?? e).slice(0, 200) });
    }
    if (RUN_FOR && Date.now() - started > RUN_FOR) return log({ msg: "run window over" });
    await new Promise((r) => setTimeout(r, POLL));
  }
}

main();
