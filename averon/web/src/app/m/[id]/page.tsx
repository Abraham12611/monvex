import Link from "next/link";
import { notFound } from "next/navigation";
import { QuoteBoard } from "@/components/VenueTable";
import { MARKETS, byId, title } from "@/lib/catalog";
import { closeLabel } from "@/lib/format";
import { explorerAddr } from "@/lib/config";

export function generateStaticParams() {
  return MARKETS.map((m) => ({ id: m.id }));
}

export default async function MarketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = byId(id);
  if (!m) notFound();
  return (
    <div>
      <Link href="/compare" className="small muted">← All matched markets</Link>
      <div className="mtop" style={{ marginTop: 14 }}>
        {m.image ? <img src={m.image} alt="" /> : <div className="ph" />}
        <div>
          <h1 style={{ fontSize: "clamp(1.6rem,2.8vw,2.3rem)" }}>{title(m)}</h1>
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <span className="pill" style={{ textTransform: "capitalize" }}>{m.category}</span>
            <span className="pill">Closes {closeLabel(m.closeTime)}</span>
            <span className="pill mint">Same contract on Pascal and Jupiter</span>
            {m.mirror && <span className="pill violet">pm-AMM mirror on devnet</span>}
          </div>
        </div>
      </div>

      <QuoteBoard m={m} />

      <div className="grid2" style={{ marginTop: 18 }}>
        <div className="card">
          <h3>Resolution rules</h3>
          <p className="small muted">From Polymarket, via Jupiter. Every venue below settles on this outcome.</p>
          <div className="rules">{m.rules || "No rules text returned."}</div>
        </div>
        <div className="card">
          <h3>Why these are the same bet</h3>
          <div className="kv"><span>Polymarket condition id</span><span className="mono small" title={m.conditionId}>{m.conditionId.slice(0, 10)}…{m.conditionId.slice(-6)}</span></div>
          <div className="kv"><span>Jupiter Predict</span><span>routes to Polymarket&apos;s book ({m.jupiter.marketId})</span></div>
          <div className="kv"><span>Pascal</span><span>references the same condition id and settles to Polymarket&apos;s resolution (<a href={m.pascal.rulesUrl} target="_blank" rel="noreferrer">rules</a>)</span></div>
          {m.mirror ? (
            <div className="kv"><span>pm-AMM mirror</span><span>created by Averon on devnet, resolved by Averon following Polymarket (<a href={explorerAddr(m.mirror.market)} target="_blank" rel="noreferrer">market</a>)</span></div>
          ) : (
            <div className="kv"><span>pm-AMM mirror</span><span className="muted">not created for this market</span></div>
          )}
          <p className="small dim" style={{ marginBottom: 0 }}>Averon matches markets by Polymarket condition id only, never by title, so a match is always the same contract.</p>
        </div>
      </div>
    </div>
  );
}
