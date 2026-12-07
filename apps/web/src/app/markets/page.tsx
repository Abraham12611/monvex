"use client";

import { MarketCard } from "@/components/MarketCard";
import { useListings, useNow } from "@/lib/hooks";

export default function Markets() {
  const listings = useListings();
  const now = useNow();
  const rows = (listings.data ?? []).slice().sort((a, b) => a.endTs - b.endTs);
  return (
    <div>
      <div className="eyebrow"><span className="dot" /> {rows.length || "—"} pm-AMM markets</div>
      <h1>Markets</h1>
      <p className="muted">
        pm-AMM markets you can borrow against. Each card shows the borrow limit for 100 YES tokens at today&apos;s price. Limits fall on a fixed schedule as each
        market approaches its end.
      </p>
      {listings.error && <div className="refusal">Could not load markets: {listings.error}</div>}
      {listings.loading && rows.length === 0 && (
        <div className="mgrid">
          <div className="skeleton" /><div className="skeleton" /><div className="skeleton" />
        </div>
      )}
      {!listings.loading && rows.length === 0 && (
        <div className="empty-card">
          <img src="/art/empty.svg" alt="" />
          <h3>No markets listed yet</h3>
          <p>Markets appear here once the operator lists a pm-AMM market.</p>
        </div>
      )}
      {rows.length > 0 && (
        <div className="mgrid">
          {rows.map((l) => (
            <MarketCard key={l.address.toBase58()} l={l} now={now} />
          ))}
        </div>
      )}
    </div>
  );
}