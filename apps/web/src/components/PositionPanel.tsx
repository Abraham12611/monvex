"use client";

import { useState } from "react";
import Link from "next/link";
import { useMonvex } from "@/app/providers";
import type { ListingView, PositionView } from "@/sdk/client";
import { POSITION_STATUS } from "@/sdk/constants";
import { LineChart, HealthBar } from "@/components/Chart";
import { useBalances, useNow } from "@/lib/hooks";
import { dateTime, dur, pct, toRaw, tokens, usdc } from "@/lib/format";
import { explorerAddr } from "@/lib/config";

export function RunwayChart({ l, side, collateral, debt, now }: { l: ListingView; side: 0 | 1; collateral: bigint; debt: bigint; now: number }) {
  const { client } = useMonvex();
  const q = client.quote(l, side, collateral, debt, now);
  const markers = [
    { x: q.cutoffTs, label: "borrow cutoff" },
    { x: q.forceCloseTs, label: "force close" },
  ];
  if (q.marginCallTs && debt > 0n && q.marginCallTs < l.endTs) markers.push({ x: q.marginCallTs, label: "margin call" });
  return (
    <LineChart
      ariaLabel="Borrow limit and liquidation value over time at the current price"
      series={[
        { label: "Borrow limit", color: "var(--accent)", points: q.runway.map((p) => ({ x: p.ts, y: Number(p.borrowLimit) / 1e6 })) },
        { label: "Liquidation value", color: "var(--warn)", dashed: true, points: q.runway.map((p) => ({ x: p.ts, y: Number(p.liqValue) / 1e6 })) },
      ]}
      hline={debt > 0n ? { y: Number(debt) / 1e6, label: `debt ${usdc(debt)}`, color: "var(--bad)" } : undefined}
      markers={markers}
      yFmt={(v) => `$${v.toFixed(0)}`}
    />
  );
}

export function PositionPanel({ l, p, compact = false }: { l: ListingView; p: PositionView; compact?: boolean }) {
  const { client, signer, send } = useMonvex();
  const now = useNow();
  const mint = p.side === 0 ? l.yesMint : l.noMint;
  const bal = useBalances(signer?.publicKey, [mint]);
  const [amt, setAmt] = useState("");
  const [tab, setTab] = useState<"repay" | "add" | "withdraw">("repay");
  const q = client.quote(l, p.side, p.collateral, p.debt, now);
  const mine = signer?.publicKey.equals(p.owner);
  const open = p.status === 0;
  const sideName = p.side === 0 ? "YES" : "NO";
  const mark = (Number(p.collateral) / 1e6) * (p.side === 0 ? l.priceYes : 1 - l.priceYes);

  const act = async () => {
    const raw = toRaw(amt);
    if (raw === 0n) return;
    if (tab === "repay") await send("Repay", [await client.repayIx(signer!.publicKey, l, p.address, raw > p.debt ? p.debt + 10n : raw)]);
    if (tab === "add") await send("Add collateral", [await client.depositIx(signer!.publicKey, l, p.side, raw)]);
    if (tab === "withdraw") await send("Withdraw collateral", [await client.withdrawCollateralIx(signer!.publicKey, l, p.side, raw)]);
    setAmt("");
  };
  const closeAll = async () => {
    const ixs = [];
    if (p.debt > 0n) ixs.push(await client.repayIx(signer!.publicKey, l, p.address, p.debt + 1_000n));
    if (p.collateral > 0n) ixs.push(await client.withdrawCollateralIx(signer!.publicKey, l, p.side, p.collateral));
    if (ixs.length) {
      const sig = await send("Repay all and withdraw", ixs);
      if (!sig) return;
    }
    await send("Close position", [await client.closePositionIx(signer!.publicKey, l, p.address)]);
  };

  return (
    <div className="card">
      <div className="row" style={{ borderBottom: 0 }}>
        <h3 style={{ margin: 0 }}>
          {sideName} position {compact && <Link href={`/markets/${l.address.toBase58()}`}>· {l.name}</Link>}
        </h3>
        <span className={`pill ${open ? "ok" : ""}`}>{POSITION_STATUS[p.status] ?? p.status}</span>
      </div>
      {open && <HealthBar hf={q.healthFactor} />}
      <div className="grid4" style={{ marginTop: 12 }}>
        <div className="stat"><span>Collateral</span><b>{tokens(p.collateral)}</b> {sideName}</div>
        <div className="stat"><span>Mark value</span><b>${mark.toFixed(2)}</b></div>
        <div className="stat"><span>Debt</span><b>${usdc(p.debt)}</b></div>
        <div className="stat"><span>Borrow limit now</span><b>${usdc(q.borrowLimit)}</b></div>
      </div>
      {open && (
        <div className="stack" style={{ marginTop: 12 }}>
          <div className="row"><span>Liquidation value</span><b className="num">${usdc(q.liqValue)}</b></div>
          <div className="row"><span>Liquidation price (YES)</span><b className="num">{q.liquidationPriceYes != null ? pct(q.liquidationPriceYes) : "—"}</b></div>
          <div className="row"><span>Margin call at constant price</span><b className="num">{p.debt > 0n && q.marginCallTs ? `${dateTime(q.marginCallTs)} (in ${dur(q.marginCallTs - now)})` : "—"}</b></div>
          <div className="row"><span>Borrowing closes</span><b className="num">{dateTime(q.cutoffTs)}</b></div>
          <div className="row"><span>Forced close</span><b className="num">{dateTime(q.forceCloseTs)} (no penalty, 0.5% keeper tip)</b></div>
          {!compact && <RunwayChart l={l} side={p.side} collateral={p.collateral} debt={p.debt} now={now} />}
        </div>
      )}
      {open && mine && (
        <div style={{ marginTop: 12 }}>
          <div className="tabs">
            {(["repay", "add", "withdraw"] as const).map((t) => (
              <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
                {t === "repay" ? "Repay" : t === "add" ? "Add collateral" : "Withdraw collateral"}
              </button>
            ))}
          </div>
          <div className="input-row">
            <input inputMode="decimal" placeholder={tab === "repay" ? "USDC" : sideName} value={amt} onChange={(e) => setAmt(e.target.value)} />
            <button className="btn ghost" onClick={() => setAmt(tab === "repay" ? (Number(p.debt + 10n) / 1e6).toString() : tab === "add" ? (Number(bal.data?.tokens[mint.toBase58()] ?? 0n) / 1e6).toString() : (Number(p.collateral) / 1e6).toString())}>
              Max
            </button>
            <button className="btn" onClick={act}>Confirm</button>
          </div>
          <div style={{ marginTop: 10 }}>
            <button className="btn ghost wide" onClick={closeAll}>Repay all, withdraw, and close</button>
          </div>
        </div>
      )}
      {!open && mine && p.debt === 0n && p.collateral === 0n && (
        <button className="btn ghost" style={{ marginTop: 12 }} onClick={async () => send("Close position", [await client.closePositionIx(signer!.publicKey, l, p.address)])}>
          Close and reclaim rent
        </button>
      )}
      <div className="small muted" style={{ marginTop: 8 }}>
        Position <a href={explorerAddr(p.address.toBase58())} target="_blank" rel="noreferrer">{p.address.toBase58().slice(0, 8)}…</a>
      </div>
    </div>
  );
}
