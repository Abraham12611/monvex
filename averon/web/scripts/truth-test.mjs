// pm-AMM quote truth test: quote a buy with Averon's math, execute the same swap on devnet, compare contracts received.
// Usage (from averon/web, Node ≥ 23 for type stripping): node scripts/truth-test.mjs
import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient, i80f48ToNumber } from "@pm-amm/sdk";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { quotePmAmm } from "../src/core/pmamm.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(join(ROOT, "keys/averon-operator.json"), "utf8"))));
const conn = new Connection(process.env.DEVNET_RPC || "https://api.devnet.solana.com", "confirmed");
const signOne = (t) => { if ("version" in t) t.sign([kp]); else t.partialSign(kp); return t; };
const client = PmAmmClient.fromProvider(new AnchorProvider(conn, { publicKey: kp.publicKey, signTransaction: async (t) => signOne(t), signAllTransactions: async (ts) => ts.map(signOne) }, { commitment: "confirmed" }), new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"), new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"));
const n = (x) => i80f48ToNumber(BigInt(x.toString()));
const mirrors = JSON.parse(readFileSync(join(ROOT, "catalog/mirrors.json"), "utf8"));
const results = [];
const cases = [[0, "yes", 10], [1, "no", 25], [2, "yes", 40]];
for (const [i, side, usd] of cases) {
  const mi = mirrors[i];
  const market = new PublicKey(mi.market);
  const a = await client.fetchMarket(market);
  const now = Math.floor(Date.now() / 1000) + 2; // tx lands a couple of seconds later
  const st = { reserveYes: n(a.reserveYes), reserveNo: n(a.reserveNo), lZero: n(a.lZero), endTs: Number(a.endTs), lastAccrualTs: Number(a.lastAccrualTs), resolved: a.resolved };
  const q = quotePmAmm(st, side, usd, now);
  const mint = new PublicKey(side === "yes" ? mi.yesMint : mi.noMint);
  const ata = getAssociatedTokenAddressSync(mint, kp.publicKey);
  const before = Number((await conn.getTokenAccountBalance(ata).catch(() => ({ value: { amount: "0" } }))).value.amount);
  const sig = await client.send.swap(market, side === "yes" ? "usdcToYes" : "usdcToNo", Math.floor(usd * 1e6), Math.floor(q.contracts * 0.97 * 1e6));
  await new Promise((r) => setTimeout(r, 1500));
  const after = Number((await conn.getTokenAccountBalance(ata)).value.amount);
  const got = (after - before) / 1e6;
  const r = { market: mi.name, side, usd, quoted: +q.contracts.toFixed(6), received: +got.toFixed(6), diffPct: +(((got - q.contracts) / q.contracts) * 100).toFixed(4), priceBefore: +q.priceBefore.toFixed(4), sig };
  console.log(r);
  results.push(r);
}
writeFileSync(join(ROOT, "evidence/pmamm-truth-test.json"), JSON.stringify({ at: new Date().toISOString(), results }, null, 1));
