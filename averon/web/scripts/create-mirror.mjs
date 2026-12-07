// Create pm-AMM mirror markets on devnet for matched catalog markets, signed by averon-operator.
// Each mirror starts at the live Pascal mid price (Pascal settles to Polymarket's resolution) and ends 1 h before the market closes.
// Usage (from averon/web): node scripts/create-mirror.mjs <catalogId|auto> [more ids] [--seed 100] [--n 3]
// Writes: averon/catalog/mirrors.json (append) and evidence/mirrors-created.json
import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "../..");
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SEED = Number(opt("--seed", "100"));
const N = Number(opt("--n", "3"));
const ids = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));

const RPC = process.env.DEVNET_RPC || "https://api.devnet.solana.com";
const USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(join(ROOT, "keys/averon-operator.json"), "utf8"))));
const conn = new Connection(RPC, "confirmed");
const wallet = {
  publicKey: kp.publicKey,
  signTransaction: async (t) => { t.partialSign?.(kp) ?? t.sign([kp]); return t; },
  signAllTransactions: async (ts) => ts.map((t) => { t.partialSign?.(kp) ?? t.sign([kp]); return t; }),
};
const client = PmAmmClient.fromProvider(new AnchorProvider(conn, wallet, { commitment: "confirmed" }), PROGRAM, USDC);

const catalog = JSON.parse(readFileSync(join(HERE, "../src/data/catalog.json"), "utf8"));
const mirrorsPath = join(ROOT, "catalog/mirrors.json");
const mirrors = existsSync(mirrorsPath) ? JSON.parse(readFileSync(mirrorsPath, "utf8")) : [];
const have = new Set(mirrors.map((m) => m.conditionId.toLowerCase()));
const now = Math.floor(Date.now() / 1000);

let picks;
if (ids.length === 0 || ids[0] === "auto") {
  // Prefer markets with Polymarket fees enabled (the fee comparison matters), a mid price between 15% and 85%, closing in 3–60 days.
  picks = catalog.markets
    .filter((m) => !have.has(m.conditionId.toLowerCase()) && m.polymarket.feesEnabled && m.closeTime && m.closeTime - now > 3 * 86400 && m.closeTime - now < 60 * 86400)
    .filter((m) => m.snapshot.jupBuyYes > 0.15 && m.snapshot.jupBuyYes < 0.85)
    .slice(0, N);
} else picks = ids.map((id) => catalog.markets.find((m) => m.id === id)).filter(Boolean);

const created = [];
for (const m of picks) {
  const r = await fetch(`https://data.pascal.trade/api/v1/books?symbols=${encodeURIComponent(m.pascal.symbol)}`).then((x) => x.json());
  const b = r.data?.books?.[m.pascal.symbol];
  const ask = Number(b?.asks?.[0]?.[0]), bid = Number(b?.bids?.[0]?.[0]);
  const mid = Number.isFinite(ask) && Number.isFinite(bid) ? (ask + bid) / 2 : m.snapshot.jupBuyYes;
  const initialPriceBps = Math.max(100, Math.min(9900, Math.round(mid * 100) * 100));
  const durationSecs = m.closeTime - now - 3600;
  let name = (m.market && !/^yes$/i.test(m.market) ? `${m.event} · ${m.market}` : m.event);
  while (Buffer.byteLength(name, "utf8") > 64) name = name.slice(0, -2).trimEnd() + "…";
  console.log(`creating "${name}" at ${initialPriceBps / 100}% for ${(durationSecs / 86400).toFixed(1)} d, seed ${SEED} tUSDC`);
  const res = await client.send.createMarket({ name, durationSecs, initialPriceBps, depositUsdc: SEED });
  const acct = await client.fetchMarket(new PublicKey(res.marketPda));
  const row = {
    conditionId: m.conditionId, catalogId: m.id, market: res.marketPda, yesMint: acct.yesMint.toBase58(), noMint: acct.noMint.toBase58(),
    authority: acct.authority.toBase58(), createdTs: now, seedUsdc: SEED, initialPriceBps, createSig: res.signature, name,
  };
  mirrors.push(row);
  created.push(row);
  console.log("  ->", res.marketPda, res.signature);
}
mkdirSync(dirname(mirrorsPath), { recursive: true });
writeFileSync(mirrorsPath, JSON.stringify(mirrors, null, 1));
mkdirSync(join(ROOT, "evidence"), { recursive: true });
writeFileSync(join(ROOT, "evidence/mirrors-created.json"), JSON.stringify({ at: new Date().toISOString(), operator: kp.publicKey.toBase58(), created }, null, 1));
console.log(`done: ${created.length} created, ${mirrors.length} total`);
