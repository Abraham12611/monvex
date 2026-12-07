/**
 * Devnet evidence run: real pm-AMM devnet program, real Monvex deployment.
 *   cd anchor && npx tsx scripts/devnet-evidence.ts
 * Writes ../evidence/devnet-evidence.json (signatures + explorer links + key numbers).
 */
import { AnchorProvider, BN, BorshCoder, EventParser, Program } from "@anchor-lang/core";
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
const CU = ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 });
const PRIO = ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5_000 });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fmt = (v: any) => (Number(v?.toString?.() ?? v ?? 0) / 1e6).toFixed(6);
const xp = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
const ata = (m: PublicKey, o: PublicKey) => getAssociatedTokenAddressSync(m, o, true);

type Step = { id: string; ok: boolean; signature?: string; explorer?: string; numbers?: Record<string, string>; error?: string };
const steps: Step[] = [];

function walletOf(k: Keypair) {
  return { publicKey: k.publicKey, payer: k, signTransaction: async (t: any) => (t.partialSign(k), t), signAllTransactions: async (ts: any[]) => (ts.forEach((t) => t.partialSign(k)), ts) };
}

async function main() {
  const conn = new Connection(RPC, "confirmed");
  const op = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(os.homedir(), ".config/solana/id.json"), "utf8"))));
  const opProvider = new AnchorProvider(conn, walletOf(op) as any, { commitment: "confirmed" });
  const idl = JSON.parse(fs.readFileSync(path.join(__dirname, "../target/idl/pm_credit.json"), "utf8"));
  const program = new Program(idl, opProvider);
  const parser = new EventParser(program.programId, new BorshCoder(idl));
  const state = JSON.parse(fs.readFileSync(path.join(__dirname, "../../evidence/devnet-state.json"), "utf8"));
  const pid = program.programId;
  const pda = (...s: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(s, pid)[0];
  const configPda = pda(Buffer.from("cfg"));
  const poolPda = pda(Buffer.from("pool"));
  const vaultPda = pda(Buffer.from("vault"));
  const opUsdc = ata(USDC, op.publicKey);
  const camel = (k: string) => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

  async function eventsOf(sig: string) {
    for (let i = 0; i < 15; i++) {
      const tx = await conn.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
      if (tx) {
        const out: Record<string, any> = {};
        for (const e of parser.parseLogs(tx.meta?.logMessages ?? [])) {
          const o: any = {};
          for (const [k, v] of Object.entries(e.data)) o[camel(k)] = v;
          out[e.name.charAt(0).toUpperCase() + e.name.slice(1)] = o;
        }
        return { cu: tx.meta?.computeUnitsConsumed, ev: out };
      }
      await sleep(1000);
    }
    return { cu: null, ev: {} as Record<string, any> };
  }
  async function step(id: string, fn: () => Promise<string>, pick?: (ev: Record<string, any>) => Record<string, string>) {
    try {
      const sig = await fn();
      const { cu, ev } = await eventsOf(sig);
      const numbers = { cu: String(cu), ...(pick ? pick(ev) : {}) };
      steps.push({ id, ok: true, signature: sig, explorer: xp(sig), numbers });
      console.log("ok  ", id, JSON.stringify(numbers));
      return ev;
    } catch (e: any) {
      const msg = String(e?.error?.errorCode?.code ?? e?.message ?? e).split("\n")[0];
      steps.push({ id, ok: false, error: msg });
      console.log("FAIL", id, msg, (e?.logs ?? []).slice(-4).join(" | "));
      return {} as Record<string, any>;
    }
  }
  async function refusal(id: string, code: string, build: () => Promise<any>) {
    const tx = new Transaction().add(CU, await build());
    tx.feePayer = op.publicKey;
    const sim = await conn.simulateTransaction(tx);
    const logs = (sim.value.logs ?? []).join("\n");
    const ok = !!sim.value.err && logs.includes(code);
    steps.push({ id, ok, error: ok ? `refused in simulation with ${code}` : `unexpected: ${JSON.stringify(sim.value.err)}` });
    console.log(ok ? "ok  " : "FAIL", id, ok ? code : logs.slice(-300));
  }

  async function newUser(tag: string, usdc: number) {
    const k = Keypair.generate();
    await sendAndConfirmTransaction(conn, new Transaction().add(SystemProgram.transfer({ fromPubkey: op.publicKey, toPubkey: k.publicKey, lamports: 0.08 * LAMPORTS_PER_SOL })), [op]);
    const a = (await getOrCreateAssociatedTokenAccount(conn, op, USDC, k.publicKey)).address;
    await sendAndConfirmTransaction(conn, new Transaction().add(createTransferInstruction(opUsdc, a, op.publicKey, BigInt(usdc * 1e6))), [op]);
    console.log(tag, k.publicKey.toBase58());
    return k;
  }

  const listingAccounts = async (key: string) => {
    const market = new PublicKey(state.markets[key].market);
    const listing = new PublicKey(state.markets[key].listing);
    const l: any = await (program.account as any).listing.fetch(listing);
    return { market, listing, l };
  };

  async function borrowerFlow(tag: string, k: Keypair, key: string, buyUsdc: number, borrowFrac: number) {
    const { market, listing, l } = await listingAccounts(key);
    const provider = new AnchorProvider(conn, walletOf(k) as any, { commitment: "confirmed" });
    const pm = PmAmmClient.fromProvider(provider, PM_AMM, USDC);
    const prog = new Program(idl, provider);
    await step(`${tag}-buy-yes-on-pm-amm`, () => pm.send.swap(market, "usdcToYes", buyUsdc * 1_000_000, 1));
    const yes = (await getAccount(conn, ata(l.yesMint, k.publicKey))).amount;
    const position = pda(Buffer.from("pos"), listing.toBuffer(), k.publicKey.toBuffer(), Uint8Array.from([0]));
    const custody = pda(Buffer.from("cust"), position.toBuffer());
    await step(`${tag}-open-position`, () => prog.methods.openPosition(0).accountsPartial({
      owner: k.publicKey, config: configPda, listing, position, custody, usdcMint: USDC, yesMint: l.yesMint, noMint: l.noMint,
      custodyUsdc: ata(USDC, custody), custodyYes: ata(l.yesMint, custody), custodyNo: ata(l.noMint, custody),
      tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    }).preInstructions([PRIO]).rpc());
    await step(`${tag}-deposit-collateral`, () => prog.methods.depositCollateral(new BN(yes.toString())).accountsPartial({
      owner: k.publicKey, config: configPda, listing, position, collateralMint: l.yesMint, ownerToken: ata(l.yesMint, k.publicKey), custody, custodyCollateral: ata(l.yesMint, custody), tokenProgram: TOKEN_PROGRAM_ID,
    }).preInstructions([PRIO]).rpc(), () => ({ yesDeposited: fmt(yes) }));
    const bAcc = {
      owner: k.publicKey, config: configPda, pool: poolPda, vault: vaultPda, listing, position, market, usdcMint: USDC, ownerUsdc: ata(USDC, k.publicKey),
      tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId, pmAmmProgram: PM_AMM,
    };
    const ev = await step(`${tag}-borrow-1-usdc-probe`, () => prog.methods.borrow(new BN(1_000_000)).accountsPartial(bAcc).preInstructions([CU, PRIO]).rpc(),
      (e) => ({ borrowLimit: fmt(e.Borrowed?.borrowLimit), liqValue: fmt(e.Borrowed?.liqValue) }));
    const limit = Number(ev.Borrowed?.borrowLimit?.toString() ?? 0);
    await refusal(`${tag}-refuse-over-limit`, "ExceedsBorrowLimit", () => prog.methods.borrow(new BN(Math.floor(limit * 1.3))).accountsPartial(bAcc).instruction());
    await step(`${tag}-borrow-${Math.round(borrowFrac * 100)}pct-of-limit`, () => prog.methods.borrow(new BN(Math.max(1, Math.floor(limit * borrowFrac) - 1_000_000))).accountsPartial(bAcc).preInstructions([CU, PRIO]).rpc(),
      (e) => ({ amount: fmt(e.Borrowed?.amount), debtAfter: fmt(e.Borrowed?.debtAfter), borrowLimit: fmt(e.Borrowed?.borrowLimit) }));
    return { prog, position, custody, listing, market, l, yes };
  }

  // ---- A: long market, borrow, repay, withdraw
  const A = await newUser("borrower A", 400);
  const a = await borrowerFlow("A", A, "sol200", 300, 0.5);
  await step("A-repay-10", () => a.prog.methods.repay(new BN(10_000_000)).accountsPartial({
    payer: A.publicKey, config: configPda, pool: poolPda, vault: vaultPda, listing: a.listing, position: a.position, payerUsdc: ata(USDC, A.publicKey), tokenProgram: TOKEN_PROGRAM_ID,
  }).preInstructions([PRIO]).rpc(), (e) => ({ repaid: fmt(e.Repaid?.amount), debtAfter: fmt(e.Repaid?.debtAfter) }));
  await step("A-withdraw-1-yes", () => a.prog.methods.withdrawCollateral(new BN(1_000_000)).accountsPartial({
    owner: A.publicKey, config: configPda, pool: poolPda, vault: vaultPda, listing: a.listing, position: a.position, market: a.market, collateralMint: a.l.yesMint, custody: a.custody,
    custodyCollateral: ata(a.l.yesMint, a.custody), ownerToken: ata(a.l.yesMint, A.publicKey), tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId, pmAmmProgram: PM_AMM,
  }).preInstructions([CU, PRIO]).rpc());

  // ---- B: fast market, near the limit, then a price shock and a liquidation
  const fastKey = Object.keys(state.markets).filter((k) => k.startsWith("fast-")).sort().pop()!;
  const B = await newUser("borrower B", 250);
  const b = await borrowerFlow("B", B, fastKey, 200, 0.95);
  const liqAcc = {
    liquidator: op.publicKey, config: configPda, pool: poolPda, vault: vaultPda, listing: b.listing, position: b.position, owner: B.publicKey, market: b.market,
    usdcMint: USDC, yesMint: b.l.yesMint, noMint: b.l.noMint, pmVault: b.l.pmVault, custody: b.custody, custodyUsdc: ata(USDC, b.custody), custodyYes: ata(b.l.yesMint, b.custody),
    custodyNo: ata(b.l.noMint, b.custody), ownerUsdc: ata(USDC, B.publicKey), liquidatorUsdc: opUsdc, daoUsdc: ata(USDC, DAO), creatorUsdc: ata(USDC, b.l.marketAuthority),
    tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId, pmAmmProgram: PM_AMM,
  };
  await refusal("B-refuse-healthy-liquidation", "PositionHealthy", () => program.methods.liquidate(new BN(b.yes.toString()), new BN(0)).accountsPartial(liqAcc).instruction());
  const opPm = PmAmmClient.fromProvider(opProvider, PM_AMM, USDC);
  let liquidated = false;
  for (let i = 0; i < 4 && !liquidated; i++) {
    await step(`B-price-shock-${i + 1}-buy-no`, () => opPm.send.swap(b.market, "usdcToNo", 250_000_000, 1));
    const tx = new Transaction().add(CU, await program.methods.liquidate(new BN(b.yes.toString()), new BN(0)).accountsPartial(liqAcc).instruction());
    tx.feePayer = op.publicKey;
    const sim = await conn.simulateTransaction(tx);
    if (!sim.value.err) {
      await step("B-liquidate-via-pm-amm", () => program.methods.liquidate(new BN(b.yes.toString()), new BN(0)).accountsPartial(liqAcc).preInstructions([CU, PRIO]).rpc(), (e) => ({
        sold: fmt(e.Liquidated?.amountSold), proceeds: fmt(e.Liquidated?.proceeds), bonus: fmt(e.Liquidated?.incentive), debtPaid: fmt(e.Liquidated?.debtPaid), returned: fmt(e.Liquidated?.returned), remainingDebt: fmt(e.Liquidated?.remainingDebt),
      }));
      liquidated = true;
    } else console.log("  still healthy after shock", i + 1);
  }

  const out = { generatedAt: new Date().toISOString(), cluster: "devnet", programId: pid.toBase58(), pmAmmProgramId: PM_AMM.toBase58(), borrowers: { A: A.publicKey.toBase58(), B: B.publicKey.toBase58() }, steps };
  fs.writeFileSync(path.join(__dirname, "../../evidence/devnet-evidence.json"), JSON.stringify(out, null, 2));
  console.log(`DEVNET EVIDENCE: ${steps.filter((s) => s.ok).length}/${steps.length} ok`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
