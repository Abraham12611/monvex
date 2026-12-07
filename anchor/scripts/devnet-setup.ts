/**
 * Idempotent devnet bootstrap for Monvex. Run on the build box:
 *   cd anchor && npx tsx scripts/devnet-setup.ts [--fast-only]
 * State is kept in ../evidence/devnet-state.json so re-runs skip finished steps.
 *
 * Steps: claim faucet mUSDC (many throwaway wallets, operator pays fees) -> init config + pool
 * -> create pm-AMM demo markets -> list them -> seed the lending pool -> fund the chaos wallet.
 */
import { AnchorProvider, BN, Program } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { ComputeBudgetProgram, Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID, createTransferInstruction, getAccount, getAssociatedTokenAddressSync, getOrCreateAssociatedTokenAccount } from "@solana/spl-token";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

const RPC = process.env.PMC_RPC_URL || "https://api.devnet.solana.com";
const PM_AMM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
const STATE = path.join(__dirname, "../../evidence/devnet-state.json");
const KEYS = path.join(__dirname, "../../keys");
const u = (n: number) => new BN(Math.round(n * 1e6));
const CU = ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Devnet parameters (disclosed): k = 2.0 over a 30-minute horizon so short demo markets still lend;
// depth cap 25% of L_eff because devnet pools are small (exit value already charges the full sale impact).
const PARAMS = {
  maxLtvBps: 6000, liqLtvBps: 8000, kX100: 200, horizonSecs: 1800, jumpBps: 500, maxDepthBps: 2500,
  priceMinBps: 100, maxLiqSlippageBps: 5000, liqBonusBps: 300, maturityTipBps: 50, baseAprBps: 200,
  slope1Bps: 800, slope2Bps: 4000, kinkBps: 8000, reserveFactorBps: 1000, maxUtilBps: 9000,
  emaTauSecs: 600, minDebt: u(1), globalDebtCap: u(20_000), supplyCap: u(50_000),
};

const MARKETS = [
  { key: "sol200", name: "SOL above $200 on Dec 31?", days: 26, seed: 3500, deposit: 1500 },
  { key: "btc100", name: "BTC above $100k on Dec 31?", days: 26, seed: 5500, deposit: 1500 },
  { key: "fedcut", name: "Fed cuts rates in January?", days: 40, seed: 4000, deposit: 1500 },
];
const FAST = { key: "fast", name: "Demo: SOL up in the next 8 hours?", secs: 8 * 3600, seed: 5000, deposit: 800, cutoff: 7200, force: 3600 };

type State = Record<string, any>;
const load = (): State => (fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {});
const save = (s: State) => (fs.mkdirSync(path.dirname(STATE), { recursive: true }), fs.writeFileSync(STATE, JSON.stringify(s, null, 2)));
const readKey = (p: string) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p, "utf8"))));
function keyAt(name: string): Keypair {
  fs.mkdirSync(KEYS, { recursive: true });
  const p = path.join(KEYS, `${name}.json`);
  if (!fs.existsSync(p)) fs.writeFileSync(p, JSON.stringify(Array.from(Keypair.generate().secretKey)));
  return readKey(p);
}

async function main() {
  const fastOnly = process.argv.includes("--fast-only");
  const conn = new Connection(RPC, "confirmed");
  const operator = readKey(path.join(os.homedir(), ".config/solana/id.json"));
  const wallet = { publicKey: operator.publicKey, payer: operator, signTransaction: async (t: any) => (t.partialSign(operator), t), signAllTransactions: async (ts: any[]) => (ts.forEach((t) => t.partialSign(operator)), ts) };
  const provider = new AnchorProvider(conn, wallet as any, { commitment: "confirmed" });
  const idl = JSON.parse(fs.readFileSync(path.join(__dirname, "../target/idl/pm_credit.json"), "utf8"));
  const program = new Program(idl, provider);
  const pid = program.programId;
  const pm = PmAmmClient.fromProvider(provider, PM_AMM, USDC);
  const st = load();
  st.programId = pid.toBase58();
  st.operator = operator.publicKey.toBase58();
  console.log("operator", operator.publicKey.toBase58(), "SOL", (await conn.getBalance(operator.publicKey)) / LAMPORTS_PER_SOL);

  const pda = (...s: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(s, pid)[0];
  const configPda = pda(Buffer.from("cfg"));
  const poolPda = pda(Buffer.from("pool"));
  const vaultPda = pda(Buffer.from("vault"));
  const sharesPda = pda(Buffer.from("shares"));
  const opUsdc = (await getOrCreateAssociatedTokenAccount(conn, operator, USDC, operator.publicKey)).address;
  await getOrCreateAssociatedTokenAccount(conn, operator, USDC, DAO, true);
  const bal = async () => Number((await getAccount(conn, opUsdc)).amount) / 1e6;

  // 1) Faucet: 1,000 mUSDC per wallet per hour. Operator pays the transfer fee.
  const need = Number(process.env.NEED_USDC ?? (fastOnly ? 1500 : 9000));
  let i = Number(st.faucetIndex ?? 0);
  while ((await bal()) < need && i < Number(process.env.MAX_FAUCET ?? 14)) {
    const k = keyAt(`faucet-${i}`);
    i++;
    try {
      const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: k.publicKey.toBase58() }) });
      const j: any = await r.json();
      if (!j.ok) {
        console.log("faucet refused", k.publicKey.toBase58().slice(0, 6), j.error ?? r.status);
        continue;
      }
      await sleep(2500);
      const src = getAssociatedTokenAddressSync(USDC, k.publicKey);
      const amt = (await getAccount(conn, src)).amount;
      const tx = new Transaction().add(createTransferInstruction(src, opUsdc, k.publicKey, amt));
      tx.feePayer = operator.publicKey;
      await sendAndConfirmTransaction(conn, tx, [operator, k]);
      console.log(`faucet ${i}: +${Number(amt) / 1e6} -> operator has ${await bal()}`);
    } catch (e: any) {
      console.log("faucet error", String(e?.message ?? e).slice(0, 120));
    }
    st.faucetIndex = i;
    save(st);
  }
  console.log("operator mUSDC", await bal());

  // 2) Config + pool
  if (!(await conn.getAccountInfo(configPda))) {
    const guardian = keyAt("guardian");
    await program.methods.initConfig(PARAMS, guardian.publicKey).accountsPartial({ admin: operator.publicKey, config: configPda, usdcMint: USDC, systemProgram: SystemProgram.programId }).rpc();
    st.guardian = guardian.publicKey.toBase58();
    console.log("config initialised");
  } else if (process.env.RESET_PARAMS) {
    await program.methods.setParams(PARAMS).accountsPartial({ admin: operator.publicKey, config: configPda }).rpc();
    console.log("params updated");
  }
  if (!(await conn.getAccountInfo(poolPda))) {
    await program.methods.initPool().accountsPartial({ admin: operator.publicKey, config: configPda, pool: poolPda, usdcMint: USDC, vault: vaultPda, shareMint: sharesPda, tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId }).rpc();
    console.log("pool initialised");
  }
  st.config = configPda.toBase58();
  st.pool = poolPda.toBase58();
  save(st);

  // 3) Markets + listings
  st.markets = st.markets ?? {};
  const listMarket = async (key: string, market: PublicKey, cutoff: number, force: number) => {
    const listing = pda(Buffer.from("list"), market.toBuffer());
    if (!(await conn.getAccountInfo(listing))) {
      await program.methods.listMarket(cutoff, force, u(20_000), u(5_000)).accountsPartial({ admin: operator.publicKey, config: configPda, listing, market, pmAmmProgram: PM_AMM, systemProgram: SystemProgram.programId }).preInstructions([CU]).rpc();
      console.log("listed", key, listing.toBase58());
    }
    st.markets[key].listing = listing.toBase58();
    save(st);
  };
  if (!fastOnly) {
    for (const m of MARKETS) {
      if (!st.markets[m.key]?.market) {
        const { marketPda } = await pm.send.createMarket({ name: m.name, durationSecs: m.days * 86400, initialPriceBps: m.seed, depositUsdc: m.deposit });
        st.markets[m.key] = { market: marketPda, name: m.name };
        save(st);
        console.log("created", m.key, marketPda);
      }
      await listMarket(m.key, new PublicKey(st.markets[m.key].market), 86400, 21600);
    }
  }
  // Fast market (re-created whenever the previous one has expired)
  const fastKey = `${FAST.key}-${Math.floor(Date.now() / 1000 / FAST.secs)}`;
  const prevFast = Object.keys(st.markets).filter((k) => k.startsWith("fast-"));
  const liveFast = prevFast.find((k) => (st.markets[k].endTs ?? 0) - Date.now() / 1000 > FAST.cutoff + 600);
  if (!liveFast) {
    const { marketPda } = await pm.send.createMarket({ name: FAST.name, durationSecs: FAST.secs, initialPriceBps: FAST.seed, depositUsdc: FAST.deposit });
    st.markets[fastKey] = { market: marketPda, name: FAST.name, endTs: Math.floor(Date.now() / 1000) + FAST.secs };
    save(st);
    console.log("created fast market", marketPda);
    await listMarket(fastKey, new PublicKey(marketPda), FAST.cutoff, FAST.force);
  }

  // 4) Seed the pool
  if (!fastOnly && !st.seeded) {
    const amount = Math.min(3000, Math.floor((await bal()) - 1500));
    if (amount > 100) {
      const shares = getAssociatedTokenAddressSync(sharesPda, operator.publicKey);
      await program.methods.supply(u(amount)).accountsPartial({
        user: operator.publicKey, config: configPda, pool: poolPda, vault: vaultPda, shareMint: sharesPda, userUsdc: opUsdc, userShares: shares,
        tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
      }).rpc();
      st.seeded = amount;
      save(st);
      console.log("pool seeded", amount);
    }
  }

  // 5) Chaos wallet: some mUSDC and SOL
  const whale = keyAt("chaos-whale");
  st.chaosWhale = whale.publicKey.toBase58();
  const whaleUsdc = (await getOrCreateAssociatedTokenAccount(conn, operator, USDC, whale.publicKey)).address;
  const wb = Number((await getAccount(conn, whaleUsdc)).amount) / 1e6;
  if (wb < 500 && (await bal()) > 1200) {
    await sendAndConfirmTransaction(conn, new Transaction().add(createTransferInstruction(opUsdc, whaleUsdc, operator.publicKey, 1000_000_000n)), [operator]);
    console.log("chaos wallet +1000 mUSDC");
  }
  if ((await conn.getBalance(whale.publicKey)) < 0.05 * LAMPORTS_PER_SOL) {
    await sendAndConfirmTransaction(conn, new Transaction().add(SystemProgram.transfer({ fromPubkey: operator.publicKey, toPubkey: whale.publicKey, lamports: 0.1 * LAMPORTS_PER_SOL })), [operator]);
  }
  save(st);
  console.log("DONE", JSON.stringify({ programId: st.programId, markets: Object.fromEntries(Object.entries(st.markets).map(([k, v]: any) => [k, v.listing])) }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
