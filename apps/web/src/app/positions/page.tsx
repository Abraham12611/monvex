"use client";

import Link from "next/link";
import { useMonvex } from "@/app/providers";
import { PositionPanel } from "@/components/PositionPanel";
import { useListings, usePositions } from "@/lib/hooks";

export default function Positions() {
  const { signer } = useMonvex();
  const positions = usePositions(signer?.publicKey ?? null);
  const listings = useListings();
  if (!signer) return <div className="empty">Use the demo wallet or connect a wallet to see your positions.</div>;
  const byKey = new Map((listings.data ?? []).map((l) => [l.address.toBase58(), l]));
  const rows = (positions.data ?? []).slice().sort((a, b) => a.status - b.status || b.openedTs - a.openedTs);
  return (
    <div>
      <h1>Your positions</h1>
      {positions.loading && <div className="empty">Loading…</div>}
      {!positions.loading && rows.length === 0 && (
        <div className="empty">
          No positions yet. <Link href="/markets">Pick a market</Link> to borrow against a prediction.
        </div>
      )}
      {rows.map((p) => {
        const l = byKey.get(p.listing.toBase58());
        return l ? <PositionPanel key={p.address.toBase58()} l={l} p={p} compact /> : null;
      })}
    </div>
  );
}
