"use client";

import Link from "next/link";
import { useMonvex } from "@/app/providers";
import { useListings, useNow, usePositions } from "@/lib/hooks";
import { dur, healthState, short, usdc } from "@/lib/format";
import { explorerAddr } from "@/lib/config";

export default function Liquidations() {
  const { client, signer, send } = useMonvex();
  const listings = useListings();
  const positions = usePositions(undefined);
  const now = useNow();
  const byKey = new Map((listings.data ?? []).map((l) => [l.address.toBase58(), l]));
  const rows = (positions.data ?? [])
    .filter((p) => p.status === 0 && p.collateral > 0n)
    .map((p) => {
      const l = byKey.get(p.listing.toBase58())!;
      const q = l ? client.quote(l, p.side, p.collateral, p.debt, now) : null;
      const maturity = l ? l.status !== 0 || (now >= l.endTs - l.forceCloseSecs && now < l.endTs) : false;
      return { p, l, q, maturity, liquidatable: !!q && p.debt > 0n && (maturity || q.healthFactor < 1) };
    })
    .filter((r) => r.l)
    .sort((a, b) => (a.q?.healthFactor ?? 9) - (b.q?.healthFactor ?? 9));
  const lastPoke = Math.max(0, ...(listings.data ?? []).map((l) => l.emaTs));

  const liquidate = async (r: (typeof rows)[number]) => {
    if (!signer) return;
    await send(r.maturity ? "Close at maturity" : "Liquidate", [await client.liquidateIx(signer.publicKey, r.l, r.p, r.p.collateral, 0n)]);
  };

  return (
    <div>
      <h1>Liquidations</h1>
      <p className="muted">
        Anyone can liquidate an unhealthy position. Monvex sells the collateral into the same pm-AMM pool inside the transaction, repays the debt, pays the caller a 3%
        bonus (0.5% at maturity) and returns the rest to the borrower.
      </p>
      <div className="grid3">
        <div className="stat"><span>Open positions with collateral</span><b>{rows.length}</b></div>
        <div className="stat"><span>Liquidatable now</span><b>{rows.filter((r) => r.liquidatable).length}</b></div>
        <div className="stat"><span>Last keeper refresh</span><b>{lastPoke ? `${dur(now - lastPoke)} ago` : "—"}</b></div>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        {rows.length === 0 ? (
          <div className="muted">Nothing to liquidate.</div>
        ) : (
          <table>
            <thead>
              <tr><th>Market</th><th>Borrower</th><th>Side</th><th>Debt</th><th>Liq. value</th><th>Health</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const hs = healthState(r.q!.healthFactor);
                return (
                  <tr key={r.p.address.toBase58()}>
                    <td><Link href={`/markets/${r.l.address.toBase58()}`}>{r.l.name}</Link></td>
                    <td><a href={explorerAddr(r.p.owner.toBase58())} target="_blank" rel="noreferrer">{short(r.p.owner.toBase58())}</a></td>
                    <td>{r.p.side === 0 ? "YES" : "NO"}</td>
                    <td>${usdc(r.p.debt)}</td>
                    <td>${usdc(r.q!.liqValue)}</td>
                    <td><span className={`pill ${hs.cls}`}>{r.maturity ? "Maturity" : hs.label}</span></td>
                    <td>
                      <button className="btn tiny" disabled={!signer || !r.liquidatable} onClick={() => liquidate(r)}>
                        {r.maturity ? "Close" : "Liquidate"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
