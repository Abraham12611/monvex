import { AnchorProvider, BN, Program } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID, createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import idl from "./idl/pm_credit.json";
import { COMPUTE_LIMIT, PM_AMM_PROGRAM_ID, PM_AMM_PROTOCOL_DAO, SEEDS } from "./constants";
import * as risk from "./risk";

const te = (s: string) => Buffer.from(s);
export const ata = (mint: PublicKey, owner: PublicKey) => getAssociatedTokenAddressSync(mint, owner, true);
const bn = (v: bigint | number) => new BN(v.toString());
const big = (v: any) => BigInt(v.toString());

export interface Pdas {
  config: PublicKey;
  pool: PublicKey;
  vault: PublicKey;
  shares: PublicKey;
}

export interface ListingView {
  address: PublicKey;
  market: PublicKey;
  name: string;
  yesMint: PublicKey;
  noMint: PublicKey;
  pmVault: PublicKey;
  marketAuthority: PublicKey;
  endTs: number;
  status: number;
  borrowCutoffSecs: number;
  forceCloseSecs: number;
  maxCollateral: bigint;
  maxDebt: bigint;
  collateralYes: bigint;
  collateralNo: bigint;
  debtScaled: bigint;
  emaZE9: bigint;
  emaTs: number;
  // pm-AMM market state
  lZeroBits: bigint;
  zE9: bigint;
  resolved: boolean;
  winningSide: number;
  lastAccrualTs: number;
  priceYes: number;
}

export interface PositionView {
  address: PublicKey;
  owner: PublicKey;
  listing: PublicKey;
  side: 0 | 1;
  collateral: bigint;
  debtScaled: bigint;
  debt: bigint;
  openedTs: number;
  status: number;
  custody: PublicKey;
}

export interface PoolView {
  vault: PublicKey;
  shareMint: PublicKey;
  cash: bigint;
  borrows: bigint;
  reserve: bigint;
  badDebt: bigint;
  totalInterest: bigint;
  borrowIndex: bigint;
  shareSupply: bigint;
  utilizationBps: bigint;
  borrowAprBps: bigint;
  supplyAprBps: bigint;
  sharePrice: number;
}

export class MonvexClient {
  readonly program: Program<any>;
  readonly pm: PmAmmClient;
  readonly pdas: Pdas;
  readonly programId: PublicKey;

  constructor(
    readonly connection: Connection,
    readonly provider: AnchorProvider,
    readonly usdcMint: PublicKey,
    programId?: PublicKey,
  ) {
    const i = { ...(idl as any) };
    if (programId) i.address = programId.toBase58();
    this.program = new Program(i, provider);
    this.programId = this.program.programId;
    this.pm = PmAmmClient.fromProvider(provider, PM_AMM_PROGRAM_ID, usdcMint);
    const p = (s: string) => PublicKey.findProgramAddressSync([te(s)], this.programId)[0];
    this.pdas = { config: p(SEEDS.config), pool: p(SEEDS.pool), vault: p(SEEDS.vault), shares: p(SEEDS.shares) };
  }

  // ------------------------------------------------------------------ PDAs
  listingPda(market: PublicKey) {
    return PublicKey.findProgramAddressSync([te(SEEDS.listing), market.toBuffer()], this.programId)[0];
  }
  positionPda(listing: PublicKey, owner: PublicKey, side: 0 | 1) {
    return PublicKey.findProgramAddressSync([te(SEEDS.position), listing.toBuffer(), owner.toBuffer(), Uint8Array.from([side])], this.programId)[0];
  }
  custodyPda(position: PublicKey) {
    return PublicKey.findProgramAddressSync([te(SEEDS.custody), position.toBuffer()], this.programId)[0];
  }

  // ------------------------------------------------------------------ reads
  async fetchConfig() {
    return (this.program.account as any).config.fetchNullable(this.pdas.config);
  }

  async fetchPool(): Promise<PoolView | null> {
    const p: any = await (this.program.account as any).pool.fetchNullable(this.pdas.pool);
    if (!p) return null;
    const cfg: any = await this.fetchConfig();
    const [vaultBal, supply] = await Promise.all([
      this.connection.getTokenAccountBalance(p.usdcVault).then((r) => BigInt(r.value.amount)),
      this.connection.getTokenSupply(p.shareMint).then((r) => BigInt(r.value.amount)),
    ]);
    const borrows = risk.debtOf(big(p.totalBorrowScaled), big(p.borrowIndex));
    const util = risk.utilizationBps(vaultBal, borrows);
    const rate: risk.RateParams = cfg
      ? { baseAprBps: cfg.params.baseAprBps, slope1Bps: cfg.params.slope1Bps, slope2Bps: cfg.params.slope2Bps, kinkBps: cfg.params.kinkBps }
      : risk.DEFAULT_RATE;
    const apr = risk.aprBps(util, rate);
    const rf = BigInt(cfg?.params?.reserveFactorBps ?? 1000);
    const assets = vaultBal + borrows - big(p.reserve);
    return {
      vault: p.usdcVault,
      shareMint: p.shareMint,
      cash: vaultBal,
      borrows,
      reserve: big(p.reserve),
      badDebt: big(p.badDebt),
      totalInterest: big(p.totalInterest),
      borrowIndex: big(p.borrowIndex),
      shareSupply: supply,
      utilizationBps: util,
      borrowAprBps: apr,
      supplyAprBps: (apr * util * (10_000n - rf)) / 100_000_000n,
      sharePrice: Number(assets + 1_000_000n) / Number(supply + 1_000_000n),
    };
  }

  private decodeName(raw: number[]) {
    return Buffer.from(raw).toString("utf8").replace(/\0+$/, "");
  }

  async fetchListings(): Promise<ListingView[]> {
    const all: any[] = await (this.program.account as any).listing.all();
    if (all.length === 0) return [];
    const markets = await Promise.all(all.map((l) => this.pm.fetchMarket(l.account.market)));
    return all.map((l, i) => this.toListingView(l.publicKey, l.account, markets[i]));
  }

  async fetchListing(address: PublicKey): Promise<ListingView | null> {
    const l: any = await (this.program.account as any).listing.fetchNullable(address);
    if (!l) return null;
    return this.toListingView(address, l, await this.pm.fetchMarket(l.market));
  }

  private toListingView(address: PublicKey, l: any, m: any): ListingView {
    const lZeroBits = big(m.lZero);
    const tauAtAccrual = BigInt(Number(m.endTs) - Number(m.lastAccrualTs));
    // Accrual rescales reserves at constant price, so z from stored reserves and L_eff at the
    // last accrual time is the current price.
    const leff = risk.lEffBits(lZeroBits, tauAtAccrual);
    const zE9 = leff > 0n ? risk.zFromReserves(big(m.reserveYes), big(m.reserveNo), leff) : 0n;
    return {
      address,
      market: l.market,
      name: this.decodeName(m.name),
      yesMint: l.yesMint,
      noMint: l.noMint,
      pmVault: l.pmVault,
      marketAuthority: l.marketAuthority,
      endTs: Number(l.endTs),
      status: l.status,
      borrowCutoffSecs: l.borrowCutoffSecs,
      forceCloseSecs: l.forceCloseSecs,
      maxCollateral: big(l.maxCollateral),
      maxDebt: big(l.maxDebt),
      collateralYes: big(l.collateralYes),
      collateralNo: big(l.collateralNo),
      debtScaled: big(l.debtScaled),
      emaZE9: big(l.emaZE9 ?? l.emaZe9),
      emaTs: Number(l.emaTs),
      lZeroBits,
      zE9,
      resolved: m.resolved,
      winningSide: m.winningSide,
      lastAccrualTs: Number(m.lastAccrualTs),
      priceYes: risk.priceFromZ(zE9),
    };
  }

  async fetchPositions(owner?: PublicKey): Promise<PositionView[]> {
    const filters = owner ? [{ memcmp: { offset: 8, bytes: owner.toBase58() } }] : [];
    const [all, pool] = await Promise.all([(this.program.account as any).position.all(filters), (this.program.account as any).pool.fetchNullable(this.pdas.pool)]);
    const idx = pool ? big(pool.borrowIndex) : risk.INDEX_SCALE;
    return all.map((p: any) => this.toPositionView(p.publicKey, p.account, idx));
  }

  async fetchPosition(address: PublicKey): Promise<PositionView | null> {
    const [p, pool] = await Promise.all([(this.program.account as any).position.fetchNullable(address), (this.program.account as any).pool.fetchNullable(this.pdas.pool)]);
    if (!p) return null;
    return this.toPositionView(address, p, pool ? big(pool.borrowIndex) : risk.INDEX_SCALE);
  }

  private toPositionView(address: PublicKey, p: any, idx: bigint): PositionView {
    const debtScaled = big(p.debtScaled);
    return {
      address,
      owner: p.owner,
      listing: p.listing,
      side: p.side as 0 | 1,
      collateral: big(p.collateral),
      debtScaled,
      debt: risk.debtOf(debtScaled, idx),
      openedTs: Number(p.openedTs),
      status: p.status,
      custody: this.custodyPda(address),
    };
  }

  /** Risk view of a position (or a hypothetical one) against a listing, at `nowTs`. */
  quote(l: ListingView, side: 0 | 1, collateral: bigint, debt: bigint, nowTs: number, params: risk.RiskParams = risk.DEFAULT_RISK) {
    const mv: risk.MarketView = { zE9: l.zE9, emaE9: l.emaZE9, lZeroBits: l.lZeroBits, endTs: l.endTs };
    const v = risk.valueAt(side, collateral, mv, nowTs, params);
    const cutoffTs = l.endTs - l.borrowCutoffSecs;
    return {
      valuation: v,
      borrowLimit: v?.borrowLimit ?? 0n,
      liqValue: v?.liqValue ?? 0n,
      healthFactor: debt > 0n && v ? Number(v.liqValue) / Number(debt) : Infinity,
      holdToCutoff: risk.holdToCutoff(side, collateral, mv, cutoffTs, 1000, params),
      marginCallTs: risk.marginCallTs(side, collateral, debt, mv, nowTs, params),
      liquidationPriceYes: risk.liquidationPrice(side, collateral, debt, mv, nowTs, params),
      runway: risk.runway(side, collateral, mv, nowTs, 80, params),
      cutoffTs,
      forceCloseTs: l.endTs - l.forceCloseSecs,
    };
  }

  // ------------------------------------------------------------------ instruction builders
  computeIx(units = COMPUTE_LIMIT) {
    return ComputeBudgetProgram.setComputeUnitLimit({ units });
  }

  /** Buy YES/NO through pm-AMM (the "get a position" step). */
  async takePositionIx(owner: PublicKey, l: ListingView, side: 0 | 1, usdcAmount: bigint, minOut: bigint): Promise<TransactionInstruction[]> {
    const ix = await this.pm.ix.swap({
      signer: owner,
      market: l.market,
      direction: side === 0 ? "usdcToYes" : "usdcToNo",
      amountIn: bn(usdcAmount),
      minOutput: bn(minOut),
      creatorAuthority: l.marketAuthority,
    } as any);
    // pm-AMM swap needs the user's YES and NO token accounts to exist whatever the direction.
    const pre = [l.yesMint, l.noMint, this.usdcMint].map((m) => createAssociatedTokenAccountIdempotentInstruction(owner, ata(m, owner), owner, m));
    return [...pre, ...(Array.isArray(ix) ? ix : [ix])];
  }

  async openPositionIx(owner: PublicKey, l: ListingView, side: 0 | 1) {
    const position = this.positionPda(l.address, owner, side);
    const custody = this.custodyPda(position);
    return this.program.methods
      .openPosition(side)
      .accountsPartial({
        owner, config: this.pdas.config, listing: l.address, position, custody, usdcMint: this.usdcMint, yesMint: l.yesMint, noMint: l.noMint,
        custodyUsdc: ata(this.usdcMint, custody), custodyYes: ata(l.yesMint, custody), custodyNo: ata(l.noMint, custody),
        tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  async depositIx(owner: PublicKey, l: ListingView, side: 0 | 1, amount: bigint) {
    const position = this.positionPda(l.address, owner, side);
    const custody = this.custodyPda(position);
    const mint = side === 0 ? l.yesMint : l.noMint;
    return this.program.methods
      .depositCollateral(bn(amount))
      .accountsPartial({ owner, config: this.pdas.config, listing: l.address, position, collateralMint: mint, ownerToken: ata(mint, owner), custody, custodyCollateral: ata(mint, custody), tokenProgram: TOKEN_PROGRAM_ID })
      .instruction();
  }

  async borrowIx(owner: PublicKey, l: ListingView, side: 0 | 1, amount: bigint) {
    const position = this.positionPda(l.address, owner, side);
    return this.program.methods
      .borrow(bn(amount))
      .accountsPartial({
        owner, config: this.pdas.config, pool: this.pdas.pool, vault: this.pdas.vault, listing: l.address, position, market: l.market, usdcMint: this.usdcMint,
        ownerUsdc: ata(this.usdcMint, owner), tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId, pmAmmProgram: PM_AMM_PROGRAM_ID,
      })
      .instruction();
  }

  async repayIx(payer: PublicKey, l: ListingView, position: PublicKey, amount: bigint) {
    return this.program.methods
      .repay(bn(amount))
      .accountsPartial({ payer, config: this.pdas.config, pool: this.pdas.pool, vault: this.pdas.vault, listing: l.address, position, payerUsdc: ata(this.usdcMint, payer), tokenProgram: TOKEN_PROGRAM_ID })
      .instruction();
  }

  async withdrawCollateralIx(owner: PublicKey, l: ListingView, side: 0 | 1, amount: bigint) {
    const position = this.positionPda(l.address, owner, side);
    const custody = this.custodyPda(position);
    const mint = side === 0 ? l.yesMint : l.noMint;
    return this.program.methods
      .withdrawCollateral(bn(amount))
      .accountsPartial({
        owner, config: this.pdas.config, pool: this.pdas.pool, vault: this.pdas.vault, listing: l.address, position, market: l.market, collateralMint: mint, custody,
        custodyCollateral: ata(mint, custody), ownerToken: ata(mint, owner), tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId, pmAmmProgram: PM_AMM_PROGRAM_ID,
      })
      .instruction();
  }

  async closePositionIx(owner: PublicKey, l: ListingView, position: PublicKey) {
    const custody = this.custodyPda(position);
    return this.program.methods
      .closePosition()
      .accountsPartial({ owner, listing: l.address, position, custody, custodyUsdc: ata(this.usdcMint, custody), custodyYes: ata(l.yesMint, custody), custodyNo: ata(l.noMint, custody), tokenProgram: TOKEN_PROGRAM_ID })
      .instruction();
  }

  async supplyIx(user: PublicKey, amount: bigint) {
    return this.program.methods
      .supply(bn(amount))
      .accountsPartial({
        user, config: this.pdas.config, pool: this.pdas.pool, vault: this.pdas.vault, shareMint: this.pdas.shares, userUsdc: ata(this.usdcMint, user), userShares: ata(this.pdas.shares, user),
        tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
      })
      .instruction();
  }

  async withdrawSupplyIx(user: PublicKey, shares: bigint) {
    return this.program.methods
      .withdraw(bn(shares))
      .accountsPartial({ user, config: this.pdas.config, pool: this.pdas.pool, vault: this.pdas.vault, shareMint: this.pdas.shares, userUsdc: ata(this.usdcMint, user), userShares: ata(this.pdas.shares, user), tokenProgram: TOKEN_PROGRAM_ID })
      .instruction();
  }

  async liquidateIx(liquidator: PublicKey, l: ListingView, pos: PositionView, amount: bigint, minOutput: bigint) {
    const custody = pos.custody;
    return this.program.methods
      .liquidate(bn(amount), bn(minOutput))
      .accountsPartial({
        liquidator, config: this.pdas.config, pool: this.pdas.pool, vault: this.pdas.vault, listing: l.address, position: pos.address, owner: pos.owner, market: l.market,
        usdcMint: this.usdcMint, yesMint: l.yesMint, noMint: l.noMint, pmVault: l.pmVault, custody, custodyUsdc: ata(this.usdcMint, custody), custodyYes: ata(l.yesMint, custody),
        custodyNo: ata(l.noMint, custody), ownerUsdc: ata(this.usdcMint, pos.owner), liquidatorUsdc: ata(this.usdcMint, liquidator), daoUsdc: ata(this.usdcMint, PM_AMM_PROTOCOL_DAO),
        creatorUsdc: ata(this.usdcMint, l.marketAuthority), tokenProgram: TOKEN_PROGRAM_ID, associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
        pmAmmProgram: PM_AMM_PROGRAM_ID,
      })
      .instruction();
  }

  async settleResolvedIx(caller: PublicKey, l: ListingView, pos: PositionView) {
    const custody = pos.custody;
    return this.program.methods
      .settleResolved()
      .accountsPartial({
        caller, config: this.pdas.config, pool: this.pdas.pool, vault: this.pdas.vault, listing: l.address, position: pos.address, owner: pos.owner, market: l.market,
        usdcMint: this.usdcMint, yesMint: l.yesMint, noMint: l.noMint, pmVault: l.pmVault, ownerUsdc: ata(this.usdcMint, pos.owner), custody,
        custodyUsdc: ata(this.usdcMint, custody), custodyYes: ata(l.yesMint, custody), custodyNo: ata(l.noMint, custody), tokenProgram: TOKEN_PROGRAM_ID, pmAmmProgram: PM_AMM_PROGRAM_ID,
      })
      .instruction();
  }

  async pokeIx(l: ListingView) {
    return this.program.methods.poke().accountsPartial({ config: this.pdas.config, listing: l.address, market: l.market, pmAmmProgram: PM_AMM_PROGRAM_ID }).instruction();
  }
}
