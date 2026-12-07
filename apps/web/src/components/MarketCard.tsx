"use client";

import Link from "next/link";
import { useMonvex } from "@/app/providers";
import type { ListingView } from "@/sdk/client";
import { LISTING_STATUS } from "@/sdk/constants";
import { marketArt } from "@/lib/art";
import { dur, pct } from "@/lib/format";

const REF = 100_000_000n; // 100 tokens

export function phaseOf(l: ListingView, now: number): string {
  if (l.resolved) return "Resolved";
  if (now >= l.endTs) return "Ended";
  if (now >= l.endTs - l.forceCloseSecs) return "Closing";
  if (now >= l.endTs - l.borrowCutoffSecs) return "Borrow closed";
  return LISTING_STATUS[l.status];
}

export function MarketCard({ l, now }: { l: ListingView; now: number }) {
  const { client } = useMonvex();
  const q = client.quote(l, 0, REF, 0n, now);
  const mark = (Number(REF) / 1e6) * l.priceYes;
  const limit = Number(q.borrowLimit) / 1e6;
  const phase = phaseOf(l, now);
  return (
    <Link href={`/markets/${l.address.toBase58()}`} className="mcard">
      <div className="art" style={{ backgroundImage: `url(${marketArt(l.name)})` }}>
        <span className={`pill ${phase === "Active" ? "ok" : "watch"}`}>{phase}</span>
      </div>
      <div className="body">
        <h3>{l.name}</h3>
        <div>
          <div className="odds">
            <span className="y">YES {pct(l.priceYes)}</span>
            <span className="n">NO {pct(1 - l.priceYes)}</span>
          </div>
          <div className="oddsbar"><i style={{ width: `${Math.round(l.priceYes * 100)}%` }} /></div>
        </div>
        <div className="mstats">
          <div><span>Borrow on 100 YES</span><b>${limit.toFixed(2)}</b> <span style={{ display: "inline" }}>{mark > 0 ? `${pct(limit / mark)} of mark` : ""}</span></div>
          <div><span>Ends in</span><b>{now >= l.endTs ? "Ended" : dur(l.endTs - now)}</b></div>
        </div>
      </div>
    </Link>
  );
}