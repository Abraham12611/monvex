"use client";

import Link from "next/link";
import { useMonvex } from "@/app/providers";
import { PositionPanel } from "@/components/PositionPanel";
import { useListings, usePositions } from "@/lib/hooks";

export default function Positions() {
  const { signer } = useMonvex();
  const positions = usePositions(signer?.publicKey ?? null);
  const listings = useListings();
  if (!signer)
    return (
      <div>
        <h1>Your positions</h1>
        <div className="empty-card">
          <img src="/art/empty.svg" alt="" />
          <h3>No wallet connected</h3>
          <p>Use the demo wallet (top right) or connect a wallet to see your positions.</p>
        </div>
      </div>
    );
  const byKey = new Map((listings.data ?? []).map((l) => [l.address.toBase58(), l]));
  const rows = (positions.data ?? []).slice().sort((a, b) => a.status - b.status || b.openedTs - a.openedTs);
  return (
    <div>
      <h1>Your positions</h1>
      {positions.loading && <div className="empty">Loading…</div>}
      {!positions.loading && rows.length === 0 && (
        <div className="empty-card">
          <img src="/art/empty.svg" alt="" />
          <h3>No open positions yet</h3>
          <p>Pick a market, buy YES or NO, and borrow USDC against it. Your loans show up here.</p>
          <Link href="/markets" className="btn">Browse markets <span className="arr">↗</span></Link>
        </div>
      )}
      {rows.map((p) => {
        const l = byKey.get(p.listing.toBase58());
        return l ? <PositionPanel key={p.address.toBase58()} l={l} p={p} compact /> : null;
      })}
    </div>
  );
}
