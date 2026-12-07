"use client";

import { bn } from "@pm-amm/sdk";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import { useMemo, useState } from "react";
import { useAveron } from "@/app/providers";
import type { Side } from "@/core/quote";
import type { CatalogMarket } from "@/lib/catalog";
import { DEVNET_USDC, MEMO_PROGRAM_ID } from "@/lib/config";
import { ago, cents, pct, qty, usd } from "@/lib/format";
import { useBalances, useBooks, useMirror, useNow } from "@/lib/hooks";
import { VENUE_META, buildRows, rankRows, type VenueRow } from "@/lib/quotes";

const PRESETS = [10, 50, 250, 1000];

export function QuoteBoard({ m }: { m: CatalogMarket }) {
  const [side, setSide] = useState<Side>("yes");
  const [amt, setAmt] = useState("100");
  const budget = Math.max(0, Number(amt) || 0);
  const now = useNow(5000);
  const { jup, pas } = useBooks(m);
  const { state: mirror } = useMirror(m);
  const rows = useMemo(() => buildRows(m, side, budget, jup, pas, mirror, now), [m, side, budget, jup, pas, mirror, now]);
  const r = useMemo(() => rankRows(rows, budget), [rows, budget]);
  const bestVenue = r.best?.venue;
  const worst = r.ranked[r.ranked.length - 1];
  const loading = !jup || !pas;

  return (
    <div className="card">
      <div className="qpanel">
        <div>
          <label>Buy</label>
          <div className="seg">
            <button className={side === "yes" ? "on yes" : ""} onClick={() => setSide("yes")}>YES</button>
            <button className={side === "no" ? "on no" : ""} onClick={() => setSide("no")}>NO</button>
          </div>
        </div>
        <div className="amt">
          <label htmlFor="amt">Amount (USD, fees included)</label>
          <input id="amt" aria-label="Amount in USD" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ""))} />
        </div>
        <div className="presets">
          {PRESETS.map((p) => (
            <button key={p} onClick={() => setAmt(String(p))}>${p.toLocaleString()}</button>
          ))}
        </div>
        <div className="spacer" />
        <div className="small dim">
          Books {jup ? `Jupiter ${ago(jup.fetchedAt)}` : "loading"} · {pas ? `Pascal ${ago(pas.fetchedAt)}` : "loading"}
        </div>
      </div>

      {r.best && r.ranked.length > 1 && (
        <div className="verdict" data-testid="verdict">
          <div>
            Best on Solana for {usd(budget, 0)} of {side.toUpperCase()}: <b>{VENUE_META[r.best.venue].name}</b>, {qty(r.best.contracts)} contracts at {cents(r.best.avgPrice)} all-in.
          </div>
          <div className="mono">
            {worst && worst.venue !== r.best.venue && r.extraCostVsWorst > 0.005 ? (
              <>Same contracts on {VENUE_META[worst.venue].name} would cost <b>{usd(r.extraCostVsWorst)}</b> more</>
            ) : (
              "Venues are within a cent"
            )}
          </div>
        </div>
      )}
      {loading && <div className="small muted" style={{ margin: "6px 0 12px" }}>Loading live order books…</div>}

      <div style={{ overflowX: "auto" }}>
        <table className="vt">
          <thead>
            <tr>
              <th>Venue</th>
              <th className="n">Contracts</th>
              <th className="n">Avg price (all-in)</th>
              <th className="n">Fees</th>
              <th className="n">Impact</th>
              <th className="n">Pays if right</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Row key={row.venue} row={row} best={row.venue === bestVenue} m={m} side={side} budget={budget} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="small dim" style={{ marginBottom: 0 }}>
        Quotes walk each venue's live order book for exactly {usd(budget, 0)}, fees included. Ranking covers venues that settle on Solana mainnet. Polymarket direct is
        shown for reference; pm-AMM mirrors are devnet test markets.
      </p>
    </div>
  );
}

function Row({ row, best, m, side, budget }: { row: VenueRow; best: boolean; m: CatalogMarket; side: Side; budget: number }) {
  const q = row.quote;
  const belowMin = row.minUsd != null && budget < row.minUsd;
  return (
    <tr className={best ? "best" : row.tradeable === "reference" || row.network === "devnet" ? "ref" : ""}>
      <td>
        <div className="vname">
          <span className="dot" style={{ background: VENUE_META[row.venue].color }} />
          <div>
            <b style={{ color: "var(--text)" }}>{row.name}</b> {best && <span className="pill mint">Best</span>}
            {row.network === "devnet" && <span className="pill violet" style={{ marginLeft: 6 }}>devnet</span>}
            {!row.onSolana && <span className="pill" style={{ marginLeft: 6 }}>off Solana</span>}
            <small>
              Fee: {row.feeText}
              {row.note ? ` · ${row.note}` : ""}
            </small>
          </div>
        </div>
      </td>
      {q && q.contracts > 0 ? (
        <>
          <td className="n">{qty(q.contracts)}</td>
          <td className="n">{cents(q.avgPrice)}</td>
          <td className="n">{usd(q.fees)}</td>
          <td className="n">{pct(q.impact, 2)}</td>
          <td className="n">
            {usd(q.payout)}
            {!q.filledAll && <div className="small" style={{ color: "var(--amber)" }}>only {usd(q.spent)} fills</div>}
            {belowMin && <div className="small" style={{ color: "var(--amber)" }}>min ${row.minUsd}</div>}
          </td>
        </>
      ) : (
        <td colSpan={5} className="n muted small">
          {row.error ? row.error : row.network === "devnet" ? "Loading devnet pool…" : "No depth on this side"}
        </td>
      )}
      <td className="n">
        {row.tradeable === "in-app" ? (
          <MirrorTrade m={m} side={side} budget={budget} contracts={q?.contracts ?? 0} />
        ) : row.url ? (
          <a className="btn ghost tiny" href={row.url} target="_blank" rel="noreferrer">
            {row.tradeable === "reference" ? "View" : "Trade"} ↗
          </a>
        ) : null}
      </td>
    </tr>
  );
}

function MirrorTrade({ m, side, budget, contracts }: { m: CatalogMarket; side: Side; budget: number; contracts: number }) {
  const { pm, signer, send } = useAveron();
  const bal = useBalances();
  const [busy, setBusy] = useState(false);
  if (!m.mirror) return null;
  const mirror = m.mirror;
  const go = async () => {
    if (!signer || contracts <= 0) return;
    setBusy(true);
    try {
      const owner = signer.publicKey;
      const market = new PublicKey(mirror.market);
      const mints = [mirror.yesMint, mirror.noMint, DEVNET_USDC.toBase58()].map((x) => new PublicKey(x));
      const pre = mints.map((mint) => createAssociatedTokenAccountIdempotentInstruction(owner, getAssociatedTokenAddressSync(mint, owner), owner, mint));
      const minOut = Math.floor(contracts * 0.99 * 1e6);
      const ix = await (pm as any).ix.swap({
        signer: owner, market, direction: side === "yes" ? "usdcToYes" : "usdcToNo",
        amountIn: bn(Math.floor(budget * 1e6)), minOutput: bn(minOut), creatorAuthority: new PublicKey(mirror.authority),
      });
      const memo = new TransactionInstruction({ programId: MEMO_PROGRAM_ID, keys: [], data: Buffer.from(`averon:v1:${m.id}:${side}`) });
      await send(`Buy ${qty(contracts)} ${side.toUpperCase()} on pm-AMM`, [...pre, ...(Array.isArray(ix) ? ix : [ix]), memo]);
    } finally {
      setBusy(false);
    }
  };
  const short = !!bal && bal.usdc < budget;
  return (
    <button className="btn tiny" disabled={!signer || busy || contracts <= 0 || budget <= 0 || short} onClick={go} title={!signer ? "Use the demo wallet first" : short ? "Not enough test USDC" : ""}>
      {busy ? "…" : short ? "Need tUSDC" : "Trade (devnet)"}
    </button>
  );
}
