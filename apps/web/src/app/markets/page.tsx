"use client";

import { useRouter } from "next/navigation";
import { useMonvex } from "@/app/providers";
import { useListings, useNow } from "@/lib/hooks";
import { dur, pct } from "@/lib/format";
import { LISTING_STATUS } from "@/sdk/constants";

const REF = 100_000_000n; // 100 tokens

export default function Markets() {
  const { client } = useMonvex();
  const listings = useListings();
  const now = useNow();
  const router = useRouter();
  const rows = (listings.data ?? []).slice().sort((a, b) => a.endTs - b.endTs);
  return (
    <div>
      <h1>Markets</h1>
      <p className="muted">pm-AMM markets you can borrow against. Borrow limits are shown for 100 YES tokens at today&apos;s price; they fall as each market approaches its end.</p>
      {listings.loading && <div className="empty">Loading markets…</div>}
      {listings.error && <div className="refusal">Could not load markets: {listings.error}</div>}
      {!listings.loading && rows.length === 0 && <div className="empty">No markets listed yet.</div>}
      {rows.length > 0 && (
        <div className="card">
          <table>
            <thead>
              <tr><th>Market</th><th>YES price</th><th>Ends in</th><th>Borrow limit (100 YES)</th><th>Status</th></tr>
            </thead>
            <tbody>
              {rows.map((l) => {
                const q = client.quote(l, 0, REF, 0n, now);
                const mark = Number(REF) / 1e6 * l.priceYes;
                const phase = l.resolved ? "Resolved" : now >= l.endTs ? "Ended" : now >= l.endTs - l.forceCloseSecs ? "Closing" : now >= l.endTs - l.borrowCutoffSecs ? "Borrow closed" : LISTING_STATUS[l.status];
                return (
                  <tr key={l.address.toBase58()} className="click" onClick={() => router.push(`/markets/${l.address.toBase58()}`)}>
                    <td>{l.name}</td>
                    <td>{pct(l.priceYes)}</td>
                    <td>{dur(l.endTs - now)}</td>
                    <td>${(Number(q.borrowLimit) / 1e6).toFixed(2)} <span className="muted small">({mark > 0 ? pct(Number(q.borrowLimit) / 1e6 / mark) : "—"} of mark)</span></td>
                    <td><span className={`pill ${phase === "Active" ? "ok" : "watch"}`}>{phase}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
