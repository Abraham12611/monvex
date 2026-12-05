/**
 * SPIKE S1 + S2 (partial): can a program-derived address sign pm-AMM `swap` by CPI,
 * and what does it cost in compute units?
 *
 * Runs under `anchor test` (local validator with pm-AMM loaded from fixtures/pm_amm.so).
 * Output is a small JSON-ish report printed at the end; paste it into
 * plan/04-delivery/04-progress-tracker.md (Measurements).
 */
import { AnchorProvider, Program, BN } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import {
  ComputeBudgetProgram,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotent,
  getOrCreateAssociatedTokenAccount,
  createMint,
  getAccount,
  getAssociatedTokenAddressSync,
  mintTo,
  transfer,
} from "@solana/spl-token";
import * as fs from "fs";
import * as path from "path";

const PM_AMM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const PROTOCOL_DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
const DIR = { UsdcToYes: 0, UsdcToNo: 1, YesToUsdc: 2, NoToUsdc: 3 } as const;

type Row = {
  seedBps: number;
  priceBefore: string;
  directBuyCu: number | null;
  cpiSellCu: number | null;
  soldTokens: string;
  receivedUsdc: string;
  impliedPrice: string;
};

async function cuOf(provider: AnchorProvider, sig: string): Promise<number | null> {
  const tx = await provider.connection.getTransaction(sig, {
    maxSupportedTransactionVersion: 0,
    commitment: "confirmed",
  });
  return tx?.meta?.computeUnitsConsumed ?? null;
}

async function withRetry<T>(label: string, fn: () => Promise<T>, tries = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      if (i >= tries || !/Blockhash not found|block height exceeded/i.test(msg)) throw e;
      console.log(`${label}: retry ${i} after ${msg.split("\n")[0]}`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

async function main() {
  const provider = AnchorProvider.env();
  const payer = (provider.wallet as any).payer as Keypair;
  const conn = provider.connection;

  const idlPath = path.join(__dirname, "../target/idl/pm_credit.json");
  const idl = JSON.parse(fs.readFileSync(idlPath, "utf8"));
  const program = new Program(idl, provider);
  console.log("pm_credit program:", program.programId.toBase58());

  // Our own USDC for the local chain (pm-AMM is collateral-agnostic).
  const usdc = await createMint(conn, payer, payer.publicKey, null, 6);
  const payerUsdc = await createAssociatedTokenAccountIdempotent(conn, payer, usdc, payer.publicKey);
  await mintTo(conn, payer, usdc, payerUsdc, payer, 1_000_000n * 1_000_000n);
  // pm-AMM requires the DAO fee ATA to exist for this mint.
  // PROTOCOL_DAO is off-curve (a PDA, likely a multisig vault), so allow off-curve owners.
  const daoUsdc = (await getOrCreateAssociatedTokenAccount(conn, payer, usdc, PROTOCOL_DAO, true)).address;

  const client = PmAmmClient.fromProvider(provider, PM_AMM, usdc);

  // Custody PDA + its three token accounts (what a Monvex position will own).
  const [custody] = PublicKey.findProgramAddressSync(
    [Buffer.from("cust"), payer.publicKey.toBuffer()],
    program.programId,
  );
  const custodyUsdc = (await getOrCreateAssociatedTokenAccount(conn, payer, usdc, custody, true)).address;

  const rows: Row[] = [];
  for (const seedBps of [5000, 1000, 9000]) {
    const { marketPda } = await client.send.createMarket({
      name: `S1 seed ${seedBps}`,
      durationSecs: 3600,
      initialPriceBps: seedBps,
      depositUsdc: 5000,
    });
    const market = new PublicKey(marketPda);
    const m: any = await client.fetchMarket(market);

    const yesMint: PublicKey = m.yesMint;
    const noMint: PublicKey = m.noMint;
    const custodyYes = (await getOrCreateAssociatedTokenAccount(conn, payer, yesMint, custody, true)).address;
    const custodyNo = (await getOrCreateAssociatedTokenAccount(conn, payer, noMint, custody, true)).address;

    // 1) buy YES directly with the SDK (baseline compute cost)
    const buyAmount = 300_000_000; // 300 USDC
    const buySig = await client.send.swap(market, "usdcToYes", buyAmount, 1);
    const directBuyCu = await cuOf(provider, buySig);

    // 2) move the YES tokens to the custody PDA's account
    const payerYes = getAssociatedTokenAddressSync(yesMint, payer.publicKey);
    const yesBal = (await getAccount(conn, payerYes)).amount;
    await transfer(conn, payer, payerYes, custodyYes, payer, yesBal);

    // 3) CPI: our program sells them through pm-AMM with the PDA as signer
    const before = (await getAccount(conn, custodyUsdc)).amount;
    const sellSig = await withRetry("cpi sell", () => program.methods
      .spikeSwap(DIR.YesToUsdc, new BN(yesBal.toString()), new BN(1))
      .accounts({
        payer: payer.publicKey,
        custody,
        market,
        collateralMint: usdc,
        yesMint,
        noMint,
        vault: m.vault,
        custodyUsdc,
        custodyYes,
        custodyNo,
        daoUsdc,
        creatorUsdc: payerUsdc, // market.authority == payer in this test
        tokenProgram: TOKEN_PROGRAM_ID,
        pmAmmProgram: PM_AMM,
      } as any)
      .preInstructions([ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 })])
      .rpc({ commitment: "confirmed", skipPreflight: false }));
    const after = (await getAccount(conn, custodyUsdc)).amount;
    const received = after - before;
    const cpiSellCu = await cuOf(provider, sellSig);

    rows.push({
      seedBps,
      priceBefore: (seedBps / 10000).toFixed(2),
      directBuyCu,
      cpiSellCu,
      soldTokens: (Number(yesBal) / 1e6).toFixed(4),
      receivedUsdc: (Number(received) / 1e6).toFixed(4),
      impliedPrice: (Number(received) / Number(yesBal)).toFixed(4),
    });
    if (received <= 0n) throw new Error(`S1 FAILED: PDA sale returned no USDC (seed ${seedBps})`);
  }

  console.log("\n=== S1/S2 REPORT ===");
  console.table(rows);
  console.log(JSON.stringify(rows, null, 2));
  console.log("S1 RESULT: PASS (a PDA signed pm-AMM swap by CPI and received USDC)");
}

main().catch((e) => {
  console.error("S1 RESULT: FAIL", e);
  process.exit(1);
});
