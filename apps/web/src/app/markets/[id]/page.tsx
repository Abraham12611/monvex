"use client";

import { use } from "react";
import { useMonvex } from "@/app/providers";
import { BorrowPanel } from "@/components/BorrowPanel";
import { LineChart } from "@/components/Chart";
import { PositionPanel } from "@/components/PositionPanel";
import { phaseOf } from "@/components/MarketCard";
import { marketArt } from "@/lib/art";
import Link from "next/link";
import { explorerAddr } from "@/lib/config";
import { dateTime, dur, pct, tokens } from "@/lib/format";
import { useListing, useNow, usePositions } from "@/lib/hooks";

const REF = 100_000_000n;

export default function MarketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { client, signer } = useMonvex();
  const listing = useListing(id);
  const positions = usePositions(signer?.publicKey ?? null);
  const now = useNow();
  const l = listing.data;
  if (listing.loading && !l) return <div className="empty">Loading…</div>;
  if (!l) return <div className="empty">Market not found.</div>;
  const mine = (positions.data ?? []).filter((p) => p.listing.equals(l.address));
  const q = client.quote(l, 0, REF, 0n, now);
  const mark = (Number(REF) / 1e6) * l.priceYes;

  return (
    <div>
      <div className="mhead">
        <div className="art" style={{ backgroundImage: `url(${marketArt(l.name)})` }} />
        <div>
          <Link href="/markets" className="small muted">← All markets</Link>
          <h1>{l.name}</h1>
          <span className={`pill ${phaseOf(l, now) === "Active" ? "ok" : "watch"}`}>{phaseOf(l, now)}</span>
        </div>
      </div>
      <div className="grid4">
        <div className="stat"><span>YES price (pm-AMM)</span><b>{pct(l.priceYes)}</b></div>
        <div className="stat"><span>Ends</span><b>{dur(l.endTs - now)}</b><div className="small muted">{dateTime(l.endTs)}</div></div>
        <div className="stat"><span>Borrowing closes</span><b>{dur(l.endTs - l.borrowCutoffSecs - now)}</b><div className="small muted">{dateTime(l.endTs - l.borrowCutoffSecs)}</div></div>
        <div className="stat"><span>Collateral in Monvex</span><b>{tokens(l.collateralYes)} YES</b><div className="small muted">{tokens(l.collateralNo)} NO</div></div>
      </div>

      <div className="grid2" style={{ marginTop: 20 }}>
        <div>
          <div className="card">
            <h2>Borrowing power over time</h2>
            <p className="small muted">For 100 YES at today&apos;s price ({pct(l.priceYes)}). The limit is what selling into the pool would return, minus a stress buffer from the pm-AMM&apos;s own volatility, which grows as expiry nears.</p>
            <LineChart
              ariaLabel="Borrow limit as a share of mark value over time"
              series={[{ label: "Borrow limit, % of mark", color: "var(--accent)", points: q.runway.map((p) => ({ x: p.ts, y: mark > 0 ? (100 * Number(p.borrowLimit)) / 1e6 / mark : 0 })) }]}
              markers={[{ x: q.cutoffTs, label: "borrow cutoff" }, { x: q.forceCloseTs, label: "force close" }]}
              yFmt={(v) => `${v.toFixed(0)}%`}
            />
          </div>
          {mine.map((p) => (
            <PositionPanel key={p.address.toBase58()} l={l} p={p} />
          ))}
          <div className="card small muted">
            pm-AMM market <a href={explorerAddr(l.market.toBase58())} target="_blank" rel="noreferrer">{l.market.toBase58()}</a>
            {l.resolved && <div>Resolved: {l.winningSide === 1 ? "YES" : "NO"}</div>}
          </div>
        </div>
        <div>
          <BorrowPanel l={l} existing={mine} />
        </div>
      </div>
    </div>
  );
}
