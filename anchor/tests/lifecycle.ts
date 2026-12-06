/**
 * Monvex end-to-end lifecycle on a local validator with the real pm-AMM binary.
 * Run: anchor test --validator legacy   (Anchor.toml points its test script here)
 *
 * Writes evidence/local-lifecycle.json: every step's signature, compute units and key numbers.
 */
import { AnchorProvider, BN, BorshCoder, EventParser, Program } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createMint,
  getAccount,
  getAssociatedTokenAddressSync,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";
import * as fs from "fs";
import * as path from "path";

const PM_AMM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const PROTOCOL_DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
const USDC = (n: number) => new BN(Math.round(n * 1e6));
const fmt = (raw: bigint | number | BN) => (Number(raw.toString()) / 1e6).toFixed(6);
const CU = ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 });

type Step = { id: string; ok: boolean; signature?: string; cu?: number | null; error?: string; numbers?: Record<string, string> };
const steps: Step[] = [];
let failures = 0;

function kp(): Keypair {
  return Keypair.generate();
}
function walletOf(k: Keypair) {
  return {
    publicKey: k.publicKey,
    payer: k,
    signTransaction: async (tx: any) => {
      tx.partialSign ? tx.partialSign(k) : tx.sign([k]);
      return tx;
    },
    signAllTransactions: async (txs: any[]) => {
      for (const tx of txs) tx.partialSign ? tx.partialSign(k) : tx.sign([k]);
      return txs;
    },
  };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const provider = AnchorProvider.env();
  const conn: Connection = provider.connection;
  const admin = (provider.wallet as any).payer as Keypair;
  const idl = JSON.parse(fs.readFileSync(path.join(__dirname, "../target/idl/pm_credit.json"), "utf8"));
  const program = new Program(idl, provider);
  const coder = new BorshCoder(idl);
  const parser = new EventParser(program.programId, coder);
  const pid = program.programId;
  console.log("pm_credit:", pid.toBase58());

  const pda = (...seeds: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(seeds, pid)[0];
  const configPda = pda(Buffer.from("cfg"));
  const poolPda = pda(Buffer.from("pool"));
  const vaultPda = pda(Buffer.from("vault"));
  const sharesPda = pda(Buffer.from("shares"));
  const listingPda = (m: PublicKey) => pda(Buffer.from("list"), m.toBuffer());
  const positionPda = (l: PublicKey, o: PublicKey, side: number) => pda(Buffer.from("pos"), l.toBuffer(), o.toBuffer(), Uint8Array.from([side]));
  const custodyPda = (p: PublicKey) => pda(Buffer.from("cust"), p.toBuffer());
  const ata = (mint: PublicKey, owner: PublicKey) => getAssociatedTokenAddressSync(mint, owner, true);

  async function meta(sig: string) {
    for (let i = 0; i < 10; i++) {
      const tx = await conn.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
      if (tx) return tx;
      await sleep(300);
    }
    return null;
  }
  async function events(sig: string) {
    const tx = await meta(sig);
    const out: any[] = [];
    if (tx?.meta?.logMessages) for (const e of parser.parseLogs(tx.meta.logMessages)) out.push(e);
    return { cu: tx?.meta?.computeUnitsConsumed ?? null, events: out };
  }
  async function step(id: string, fn: () => Promise<string>, pick?: (ev: any[]) => Record<string, string>) {
    try {
      const sig = await fn();
      const { cu, events: ev } = await events(sig);
      const numbers = pick ? pick(ev) : undefined;
      steps.push({ id, ok: true, signature: sig, cu, numbers });
      console.log(`  ok   ${id}  cu=${cu}`, numbers ? JSON.stringify(numbers) : "");
      return ev;
    } catch (e: any) {
      failures++;
      const msg = String(e?.error?.errorCode?.code ?? e?.message ?? e).split("\n")[0];
      steps.push({ id, ok: false, error: msg });
      console.log(`  FAIL ${id}: ${msg}`);
      if (e?.logs) console.log(e.logs.slice(-8).join("\n"));
      return [];
    }
  }
  async function expectErr(id: string, code: string, fn: () => Promise<string>) {
    try {
      await fn();
      failures++;
      steps.push({ id, ok: false, error: `expected ${code}, got success` });
      console.log(`  FAIL ${id}: expected ${code}`);
    } catch (e: any) {
      const got = String(e?.error?.errorCode?.code ?? "") + " " + String(e?.message ?? e) + " " + (e?.logs ?? []).join(" ");
      const ok = got.includes(code);
      if (!ok) failures++;
      steps.push({ id, ok, error: ok ? `refused with ${code}` : `wrong error: ${got.slice(0, 300)}` });
      console.log(`  ${ok ? "ok  " : "FAIL"} ${id}: refused (${ok ? code : got.slice(0, 200)})`);
    }
  }
  // Anchor TS may return event fields in snake_case or camelCase; normalise to camelCase.
  const camel = (k: string) => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
  const ev = (list: any[], name: string) => {
    const hit = list.find((e) => e.name === name || e.name === name.charAt(0).toLowerCase() + name.slice(1));
    if (!hit) return undefined;
    const o: any = {};
    for (const [k, v] of Object.entries(hit.data)) o[camel(k)] = v;
    return o;
  };
  const s = (v: any) => (v === undefined || v === null ? "" : v.toString());

  // ------------------------------------------------------------------ setup
  console.log("setup");
  const usdc = await createMint(conn, admin, admin.publicKey, null, 6);
  const adminUsdc = (await getOrCreateAssociatedTokenAccount(conn, admin, usdc, admin.publicKey)).address;
  await mintTo(conn, admin, usdc, adminUsdc, admin, 10_000_000n * 1_000_000n);
  const daoUsdc = (await getOrCreateAssociatedTokenAccount(conn, admin, usdc, PROTOCOL_DAO, true)).address;

  const guardian = kp();
  const borrower = kp();
  const borrower2 = kp();
  for (const k of [borrower, borrower2, guardian]) {
    const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: k.publicKey, lamports: 5 * LAMPORTS_PER_SOL }));
    await sendAndConfirmTransaction(conn, tx, [admin]);
    const a = (await getOrCreateAssociatedTokenAccount(conn, admin, usdc, k.publicKey)).address;
    await mintTo(conn, admin, usdc, a, admin, 10_000n * 1_000_000n);
  }

  const params = {
    maxLtvBps: 6000, liqLtvBps: 8000, kX100: 400, horizonSecs: 3600, jumpBps: 500, maxDepthBps: 500,
    priceMinBps: 100, maxLiqSlippageBps: 5000, liqBonusBps: 300, maturityTipBps: 50, baseAprBps: 200,
    slope1Bps: 800, slope2Bps: 4000, kinkBps: 8000, reserveFactorBps: 1000, maxUtilBps: 9000,
    emaTauSecs: 600, minDebt: USDC(1), globalDebtCap: USDC(100_000), supplyCap: USDC(1_000_000),
  };
  const shortParams = { ...params, kX100: 100, horizonSecs: 60 };

  await step("E00-init-config", () =>
    program.methods.initConfig(params, guardian.publicKey).accountsPartial({ admin: admin.publicKey, config: configPda, usdcMint: usdc, systemProgram: SystemProgram.programId }).rpc());
  await step("E00-init-pool", () =>
    program.methods.initPool().accountsPartial({ admin: admin.publicKey, config: configPda, pool: poolPda, usdcMint: usdc, vault: vaultPda, shareMint: sharesPda, tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId }).rpc());

  const adminPm = PmAmmClient.fromProvider(provider, PM_AMM, usdc);
  const bProvider = new AnchorProvider(conn, walletOf(borrower) as any, { commitment: "confirmed" });
  const bPm = PmAmmClient.fromProvider(bProvider, PM_AMM, usdc);
  const b2Provider = new AnchorProvider(conn, walletOf(borrower2) as any, { commitment: "confirmed" });
  const b2Pm = PmAmmClient.fromProvider(b2Provider, PM_AMM, usdc);

  // Long market: 7 days, seeded at 60% YES, 20,000 USDC of liquidity.
  const { marketPda: mA } = await adminPm.send.createMarket({ name: "Monvex test: long market", durationSecs: 7 * 86400, initialPriceBps: 6000, depositUsdc: 20_000 });
  const marketA = new PublicKey(mA);
  const mAcc: any = await adminPm.fetchMarket(marketA);
  const listingA = listingPda(marketA);

  const listAccounts = (m: PublicKey) => ({ admin: admin.publicKey, config: configPda, listing: listingPda(m), market: m, pmAmmProgram: PM_AMM, systemProgram: SystemProgram.programId });
  await step("E01-list-market", () => program.methods.listMarket(86400, 21600, USDC(1_000_000), USDC(50_000)).accountsPartial(listAccounts(marketA)).preInstructions([CU]).rpc());

  // ------------------------------------------------------------------ lender
  const adminShares = ata(sharesPda, admin.publicKey);
  const supplyAccounts = (user: PublicKey, userUsdc: PublicKey) => ({
    user, config: configPda, pool: poolPda, vault: vaultPda, shareMint: sharesPda, userUsdc, userShares: ata(sharesPda, user),
    tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
  });
  await step("E02-supply", () => program.methods.supply(USDC(10_000)).accountsPartial(supplyAccounts(admin.publicKey, adminUsdc)).rpc(),
    (e) => ({ amount: fmt(ev(e, "Supplied")?.amount ?? 0), shares: fmt(ev(e, "Supplied")?.shares ?? 0) }));

  // ------------------------------------------------------------------ borrower takes a position
  const bUsdc = ata(usdc, borrower.publicKey);
  const yesA: PublicKey = mAcc.yesMint;
  const noA: PublicKey = mAcc.noMint;
  await step("E03-take-position-pmamm-swap", async () => bPm.send.swap(marketA, "usdcToYes", 1_000_000_000, 1));
  const bYes = ata(yesA, borrower.publicKey);
  const yesBal = (await getAccount(conn, bYes)).amount;
  console.log("  borrower YES:", fmt(yesBal));

  const posA = positionPda(listingA, borrower.publicKey, 0);
  const custA = custodyPda(posA);
  await step("E04-open-position", () =>
    program.methods.openPosition(0).accountsPartial({
      owner: borrower.publicKey, config: configPda, listing: listingA, position: posA, custody: custA, usdcMint: usdc, yesMint: yesA, noMint: noA,
      custodyUsdc: ata(usdc, custA), custodyYes: ata(yesA, custA), custodyNo: ata(noA, custA),
      tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    }).signers([borrower]).rpc());
  await step("E05-deposit-collateral", () =>
    program.methods.depositCollateral(new BN(yesBal.toString())).accountsPartial({
      owner: borrower.publicKey, config: configPda, listing: listingA, position: posA, collateralMint: yesA, ownerToken: bYes, custody: custA,
      custodyCollateral: ata(yesA, custA), tokenProgram: TOKEN_PROGRAM_ID,
    }).signers([borrower]).rpc());

  const borrowAccounts = (owner: PublicKey, listing: PublicKey, position: PublicKey, market: PublicKey) => ({
    owner, config: configPda, pool: poolPda, vault: vaultPda, listing, position, market, usdcMint: usdc, ownerUsdc: ata(usdc, owner),
    tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId, pmAmmProgram: PM_AMM,
  });
  const probe = await step("E06-borrow-probe-1usdc", () =>
    program.methods.borrow(USDC(1)).accountsPartial(borrowAccounts(borrower.publicKey, listingA, posA, marketA)).preInstructions([CU]).signers([borrower]).rpc(),
    (e) => ({ debtAfter: fmt(ev(e, "Borrowed")?.debtAfter ?? 0), borrowLimit: fmt(ev(e, "Borrowed")?.borrowLimit ?? 0), liqValue: fmt(ev(e, "Borrowed")?.liqValue ?? 0) }));
  const limit = Number(ev(probe, "Borrowed")?.borrowLimit?.toString() ?? "0");
  console.log("  borrow limit (raw):", limit);

  await expectErr("E07-refuse-over-limit", "ExceedsBorrowLimit", () =>
    program.methods.borrow(new BN(Math.floor(limit * 1.2))).accountsPartial(borrowAccounts(borrower.publicKey, listingA, posA, marketA)).preInstructions([CU]).signers([borrower]).rpc());
  await step("E08-borrow-90pct", () =>
    program.methods.borrow(new BN(Math.max(1_000_000, Math.floor(limit * 0.9) - 1_000_000))).accountsPartial(borrowAccounts(borrower.publicKey, listingA, posA, marketA)).preInstructions([CU]).signers([borrower]).rpc(),
    (e) => ({ amount: fmt(ev(e, "Borrowed")?.amount ?? 0), debtAfter: fmt(ev(e, "Borrowed")?.debtAfter ?? 0), borrowLimit: fmt(ev(e, "Borrowed")?.borrowLimit ?? 0) }));

  const repayAccounts = (payer: PublicKey, listing: PublicKey, position: PublicKey) => ({
    payer, config: configPda, pool: poolPda, vault: vaultPda, listing, position, payerUsdc: ata(usdc, payer), tokenProgram: TOKEN_PROGRAM_ID,
  });
  await step("E09-repay-partial", () => program.methods.repay(USDC(20)).accountsPartial(repayAccounts(borrower.publicKey, listingA, posA)).signers([borrower]).rpc(),
    (e) => ({ amount: fmt(ev(e, "Repaid")?.amount ?? 0), debtAfter: fmt(ev(e, "Repaid")?.debtAfter ?? 0) }));

  const wcAccounts = (owner: PublicKey, listing: PublicKey, position: PublicKey, market: PublicKey, mint: PublicKey, custody: PublicKey) => ({
    owner, config: configPda, pool: poolPda, vault: vaultPda, listing, position, market, collateralMint: mint, custody,
    custodyCollateral: ata(mint, custody), ownerToken: ata(mint, owner), tokenProgram: TOKEN_PROGRAM_ID,
    associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId, pmAmmProgram: PM_AMM,
  });
  await expectErr("E10-refuse-unsafe-withdraw", "ExceedsBorrowLimit", () =>
    program.methods.withdrawCollateral(new BN((yesBal / 2n).toString())).accountsPartial(wcAccounts(borrower.publicKey, listingA, posA, marketA, yesA, custA)).preInstructions([CU]).signers([borrower]).rpc());
  await step("E11-withdraw-small", () =>
    program.methods.withdrawCollateral(USDC(1)).accountsPartial(wcAccounts(borrower.publicKey, listingA, posA, marketA, yesA, custA)).preInstructions([CU]).signers([borrower]).rpc());

  // ------------------------------------------------------------------ liquidation
  const liqAccounts = (listing: PublicKey, position: PublicKey, owner: PublicKey, market: PublicKey, yes: PublicKey, no: PublicKey, pmVault: PublicKey, custody: PublicKey) => ({
    liquidator: admin.publicKey, config: configPda, pool: poolPda, vault: vaultPda, listing, position, owner, market, usdcMint: usdc, yesMint: yes, noMint: no, pmVault,
    custody, custodyUsdc: ata(usdc, custody), custodyYes: ata(yes, custody), custodyNo: ata(no, custody), ownerUsdc: ata(usdc, owner), liquidatorUsdc: adminUsdc,
    daoUsdc, creatorUsdc: adminUsdc, tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId, pmAmmProgram: PM_AMM,
  });
  const liqA = liqAccounts(listingA, posA, borrower.publicKey, marketA, yesA, noA, mAcc.vault, custA);
  await expectErr("E12-refuse-healthy-liquidation", "PositionHealthy", () =>
    program.methods.liquidate(new BN(yesBal.toString()), new BN(0)).accountsPartial(liqA).preInstructions([CU]).rpc());

  // Price shock: a large NO buy pushes P(YES) down.
  await step("E13-shock-buy-no", async () => adminPm.send.swap(marketA, "usdcToNo", 9_000_000_000, 1));
  const liqEv = await step("E14-liquidate-unhealthy", () =>
    program.methods.liquidate(new BN(yesBal.toString()), new BN(0)).accountsPartial(liqA).preInstructions([CU]).rpc(),
    (e) => {
      const d = ev(e, "Liquidated") ?? {};
      return { amountSold: fmt(d.amountSold ?? 0), proceeds: fmt(d.proceeds ?? 0), incentive: fmt(d.incentive ?? 0), debtPaid: fmt(d.debtPaid ?? 0), returned: fmt(d.returned ?? 0), remainingDebt: fmt(d.remainingDebt ?? 0), reason: s(d.reason) };
    });
  void liqEv;

  // ------------------------------------------------------------------ lender exit with interest
  const sharesBal = (await getAccount(conn, adminShares)).amount;
  await step("E15-lender-withdraw-half", () =>
    program.methods.withdraw(new BN((sharesBal / 2n).toString())).accountsPartial({
      user: admin.publicKey, config: configPda, pool: poolPda, vault: vaultPda, shareMint: sharesPda, userUsdc: adminUsdc, userShares: adminShares, tokenProgram: TOKEN_PROGRAM_ID,
    }).rpc(), (e) => ({ amount: fmt(ev(e, "Withdrawn")?.amount ?? 0), shares: fmt(ev(e, "Withdrawn")?.shares ?? 0) }));

  // ------------------------------------------------------------------ short market: cutoff, maturity close, resolution
  await step("E16-short-params", () => program.methods.setParams(shortParams).accountsPartial({ admin: admin.publicKey, config: configPda }).rpc());
  const life = 450;
  const { marketPda: mB } = await adminPm.send.createMarket({ name: "Monvex test: short market", durationSecs: life, initialPriceBps: 5000, depositUsdc: 20_000 });
  const marketB = new PublicKey(mB);
  const mBAcc: any = await adminPm.fetchMarket(marketB);
  const listingB = listingPda(marketB);
  await step("E17-list-short-market", () => program.methods.listMarket(120, 60, USDC(1_000_000), USDC(50_000)).accountsPartial(listAccounts(marketB)).preInstructions([CU]).rpc());

  async function openAndBorrow(k: Keypair, pm: PmAmmClient, tag: string) {
    await pm.send.swap(marketB, "usdcToYes", 500_000_000, 1);
    const y = ata(mBAcc.yesMint, k.publicKey);
    const bal = (await getAccount(conn, y)).amount;
    const pos = positionPda(listingB, k.publicKey, 0);
    const cust = custodyPda(pos);
    await step(`${tag}-open`, () => program.methods.openPosition(0).accountsPartial({
      owner: k.publicKey, config: configPda, listing: listingB, position: pos, custody: cust, usdcMint: usdc, yesMint: mBAcc.yesMint, noMint: mBAcc.noMint,
      custodyUsdc: ata(usdc, cust), custodyYes: ata(mBAcc.yesMint, cust), custodyNo: ata(mBAcc.noMint, cust),
      tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    }).signers([k]).rpc());
    await step(`${tag}-deposit`, () => program.methods.depositCollateral(new BN(bal.toString())).accountsPartial({
      owner: k.publicKey, config: configPda, listing: listingB, position: pos, collateralMint: mBAcc.yesMint, ownerToken: y, custody: cust, custodyCollateral: ata(mBAcc.yesMint, cust), tokenProgram: TOKEN_PROGRAM_ID,
    }).signers([k]).rpc());
    await step(`${tag}-borrow`, () => program.methods.borrow(USDC(20)).accountsPartial(borrowAccounts(k.publicKey, listingB, pos, marketB)).preInstructions([CU]).signers([k]).rpc(),
      (e) => ({ debtAfter: fmt(ev(e, "Borrowed")?.debtAfter ?? 0), borrowLimit: fmt(ev(e, "Borrowed")?.borrowLimit ?? 0) }));
    return { pos, cust, bal };
  }
  const p1 = await openAndBorrow(borrower, bPm, "E18-short-b1");
  const p2 = await openAndBorrow(borrower2, b2Pm, "E19-short-b2");

  const endB = Number(mBAcc.endTs.toString());
  const waitUntil = async (ts: number, label: string) => {
    for (;;) {
      const slot = await conn.getSlot("confirmed");
      const now = (await conn.getBlockTime(slot)) ?? Math.floor(Date.now() / 1000);
      if (now >= ts) return;
      console.log(`  waiting ${ts - now}s for ${label}`);
      await sleep(Math.min(20_000, (ts - now) * 1000 + 1500));
    }
  };
  await waitUntil(endB - 120 + 2, "borrow cutoff");
  await expectErr("E20-refuse-after-cutoff", "BorrowWindowClosed", () =>
    program.methods.borrow(USDC(1)).accountsPartial(borrowAccounts(borrower.publicKey, listingB, p1.pos, marketB)).preInstructions([CU]).signers([borrower]).rpc());
  await waitUntil(endB - 60 + 2, "force-close window");
  const liqB1 = liqAccounts(listingB, p1.pos, borrower.publicKey, marketB, mBAcc.yesMint, mBAcc.noMint, mBAcc.vault, p1.cust);
  await step("E21-maturity-close", () =>
    program.methods.liquidate(new BN(p1.bal.toString()), new BN(0)).accountsPartial(liqB1).preInstructions([CU]).rpc(),
    (e) => {
      const d = ev(e, "Liquidated") ?? {};
      return { reason: s(d.reason), proceeds: fmt(d.proceeds ?? 0), incentive: fmt(d.incentive ?? 0), debtPaid: fmt(d.debtPaid ?? 0), returned: fmt(d.returned ?? 0) };
    });

  // Position 2 is deliberately left open past expiry; then the market resolves YES and is settled.
  await waitUntil(endB + 2, "market end");
  const liqB2 = liqAccounts(listingB, p2.pos, borrower2.publicKey, marketB, mBAcc.yesMint, mBAcc.noMint, mBAcc.vault, p2.cust);
  await expectErr("E22-refuse-liquidation-after-end", "MarketEnded", () =>
    program.methods.liquidate(new BN(p2.bal.toString()), new BN(0)).accountsPartial(liqB2).preInstructions([CU]).rpc());
  await step("E23-resolve-yes (pm-AMM authority)", async () => adminPm.send.resolveMarket(marketB, "yes" as any));
  await step("E24-settle-resolved", () =>
    program.methods.settleResolved().accountsPartial({
      caller: admin.publicKey, config: configPda, pool: poolPda, vault: vaultPda, listing: listingB, position: p2.pos, owner: borrower2.publicKey,
      market: marketB, usdcMint: usdc, yesMint: mBAcc.yesMint, noMint: mBAcc.noMint, pmVault: mBAcc.vault, ownerUsdc: ata(usdc, borrower2.publicKey),
      custody: p2.cust, custodyUsdc: ata(usdc, p2.cust), custodyYes: ata(mBAcc.yesMint, p2.cust), custodyNo: ata(mBAcc.noMint, p2.cust),
      tokenProgram: TOKEN_PROGRAM_ID, pmAmmProgram: PM_AMM,
    }).preInstructions([CU]).rpc(),
    (e) => {
      const d = ev(e, "SettledResolved") ?? {};
      return { proceeds: fmt(d.proceeds ?? 0), debtPaid: fmt(d.debtPaid ?? 0), returned: fmt(d.returned ?? 0) };
    });

  // ------------------------------------------------------------------ report
  const pool: any = await (program.account as any).pool.fetch(poolPda);
  const out = {
    generatedAt: new Date().toISOString(),
    cluster: "localnet (solana-test-validator + pm-AMM dumped from devnet)",
    programId: pid.toBase58(),
    pmAmmProgramId: PM_AMM.toBase58(),
    pool: { borrowIndex: pool.borrowIndex.toString(), reserve: fmt(pool.reserve), badDebt: fmt(pool.badDebt), totalInterest: fmt(pool.totalInterest) },
    failures,
    steps,
  };
  const dir = path.join(__dirname, "../../evidence");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "local-lifecycle.json"), JSON.stringify(out, null, 2));
  console.log(`\nLIFECYCLE RESULT: ${failures === 0 ? "PASS" : "FAIL"} (${steps.filter((x) => x.ok).length}/${steps.length} steps ok)`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("LIFECYCLE CRASH", e);
  process.exit(1);
});
