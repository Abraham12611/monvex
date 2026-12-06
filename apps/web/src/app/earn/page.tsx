"use client";

import { useState } from "react";
import { useMonvex } from "@/app/providers";
import { useBalances, usePool, usePositions, useListings } from "@/lib/hooks";
import { bpsPct, dateTime, toRaw, usdc } from "@/lib/format";

export default function Earn() {
  const { client, signer, send } = useMonvex();
  const pool = usePool();
  const p = pool.data;
  const bal = useBalances(signer?.publicKey, p ? [p.shareMint] : []);
  const shares = p ? bal.data?.tokens[p.shareMint.toBase58()] ?? 0n : 0n;
  const positions = usePositions(undefined);
  const listings = useListings();
  const [amt, setAmt] = useState("");
  const [tab, setTab] = useState<"supply" | "withdraw">("supply");

  const schedule = (listings.data ?? [])
    .map((l) => ({ l, debt: (positions.data ?? []).filter((x) => x.listing.equals(l.address) && x.status === 0).reduce((s, x) => s + x.debt, 0n) }))
    .filter((x) => x.debt > 0n)
    .sort((a, b) => a.l.endTs - b.l.endTs);

  const act = async () => {
    if (!signer || !p) return;
    const raw = toRaw(amt);
    if (raw === 0n) return;
    if (tab === "supply") await send(`Supply ${amt} USDC`, [await client.supplyIx(signer.publicKey, raw)]);
    else {
      const sh = BigInt(Math.floor(Number(raw) / p.sharePrice));
      await send(`Withdraw ${amt} USDC`, [await client.withdrawSupplyIx(signer.publicKey, sh > shares ? shares : sh)]);
    }
    setAmt("");
  };

  return (
    <div>
      <h1>Earn</h1>
      <p className="muted">Supply USDC to the lending pool. Borrowers pay interest; 10% of interest goes to an insurance reserve that absorbs bad debt before lenders do.</p>
      <div className="grid4">
        <div className="stat"><span>Total supplied</span><b>${usdc((p?.cash ?? 0n) + (p?.borrows ?? 0n) - (p?.reserve ?? 0n))}</b></div>
        <div className="stat"><span>Borrowed · utilization</span><b>${usdc(p?.borrows ?? 0n)} · {bpsPct(p?.utilizationBps ?? 0n)}</b></div>
        <div className="stat"><span>Supply APY · borrow APR</span><b>{bpsPct(p?.supplyAprBps ?? 0n, 2)} · {bpsPct(p?.borrowAprBps ?? 0n)}</b></div>
        <div className="stat"><span>Reserve · bad debt to date</span><b>${usdc(p?.reserve ?? 0n)} · ${usdc(p?.badDebt ?? 0n)}</b></div>
      </div>
      <div className="grid2" style={{ marginTop: 20 }}>
        <div className="card">
          <h2>When lent USDC comes back</h2>
          <p className="small muted">Every loan is closed before its market ends, so the latest date lenders wait for liquidity is known.</p>
          {schedule.length === 0 ? (
            <div className="muted">No open loans.</div>
          ) : (
            <table>
              <thead><tr><th>Market</th><th>Debt</th><th>Closed by</th></tr></thead>
              <tbody>
                {schedule.map(({ l, debt }) => (
                  <tr key={l.address.toBase58()}><td>{l.name}</td><td>${usdc(debt)}</td><td>{dateTime(l.endTs - l.forceCloseSecs)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="card stack">
          <div className="tabs">
            <button className={tab === "supply" ? "on" : ""} onClick={() => setTab("supply")}>Supply</button>
            <button className={tab === "withdraw" ? "on" : ""} onClick={() => setTab("withdraw")}>Withdraw</button>
          </div>
          <div className="row"><span>Your wallet</span><b className="num">${usdc(bal.data?.usdc ?? 0n)}</b></div>
          <div className="row"><span>Your supply</span><b className="num">${usdc(BigInt(Math.floor(Number(shares) * (p?.sharePrice ?? 1))))}</b></div>
          <div className="input-row">
            <input inputMode="decimal" placeholder="USDC" value={amt} onChange={(e) => setAmt(e.target.value)} />
            <button className="btn" disabled={!signer || !p} onClick={act}>{tab === "supply" ? "Supply" : "Withdraw"}</button>
          </div>
          <div className="small muted">Share price {p ? p.sharePrice.toFixed(6) : "—"} USDC. Withdrawals are limited by idle cash in the pool.</div>
        </div>
      </div>
    </div>
  );
}
