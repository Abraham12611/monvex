"use client";

import Link from "next/link";
import { useMemo } from "react";
import { CATALOG, MARKETS, title } from "@/lib/catalog";
import { cents, qty, usd } from "@/lib/format";
import { useBooks, useMirror, useNow } from "@/lib/hooks";
import { VENUE_META, buildRows, rankRows } from "@/lib/quotes";

const FEATURED =
  MARKETS.find((m) => m.mirror && m.polymarket.feesEnabled) ??
  MARKETS.find((m) => m.polymarket.feesEnabled && m.snapshot.jupBuyYes > 0.25 && m.snapshot.jupBuyYes < 0.75) ??
  MARKETS[0];

const FAQ: [string, string][] = [
  ["Which venues does Averon compare?", "Pascal (a Solana order book) and Jupiter Predict (Polymarket markets from a Solana wallet), plus Polymarket direct as a reference and pm-AMM mirror markets on devnet."],
  ["How do you know two markets are the same?", "Every market in the catalog has the same Polymarket condition id on both venues. Pascal settles these markets to Polymarket's resolution, and Jupiter routes orders to Polymarket's book. Averon never matches by title."],
  ["Are the quotes real?", "Yes. Each market page reads the live order books from Jupiter's and Pascal's public APIs in your browser and walks them for your exact amount, including each venue's fee formula."],
  ["Why not just look at the price?", "Fees and depth change the answer. Jupiter adds a 2% builder fee to Polymarket's own fee, Pascal charges 2%·p(1−p), and a big order walks up the book. The top-of-book price hides all of that."],
  ["Can I trade from Averon?", "Mainnet venues open in a new tab with the market selected. In-app trades run on pm-AMM mirror markets on Solana devnet with free test USDC, signed by your wallet or a demo wallet."],
  ["Does Averon hold my funds?", "No. Averon has no account or balance. Every trade is signed in your wallet, and each venue applies its own region and identity rules."],
];

export default function Home() {
  const now = useNow(5000);
  const { jup, pas } = useBooks(FEATURED, 15_000);
  const { state: mirror } = useMirror(FEATURED);
  const rows = useMemo(() => buildRows(FEATURED, "yes", 100, jup, pas, mirror, now), [jup, pas, mirror, now]);
  const r = rankRows(rows, 100);
  const mirrors = MARKETS.filter((m) => m.mirror).length;

  return (
    <div>
      <section className="hero">
        <div>
          <div className="eyebrow">Prediction-market price router · Solana</div>
          <h1>
            The best price for your exact size, <em>on every Solana prediction market.</em>
          </h1>
          <p className="lead">
            The same contract trades on Pascal and Jupiter Predict at different all-in prices. Averon walks both live order books for the amount you type, fees
            included, and shows where it buys the most.
          </p>
          <div className="cta">
            <Link href="/compare" className="btn">Compare markets ↗</Link>
            <Link href={`/m/${FEATURED.id}`} className="btn ghost">See a live quote</Link>
          </div>
        </div>
        <div className="live">
          <div className="live-head">
            <span className="small muted">Live · $100 of YES on <Link href={`/m/${FEATURED.id}`}>{title(FEATURED)}</Link></span>
            <span className="pill mint">updates every 15 s</span>
          </div>
          <div className="live-row small dim"><span>Venue</span><span className="mono">Contracts</span><span className="mono">All-in price</span><span className="mono">Fees</span></div>
          {rows.map((row) => (
            <div key={row.venue} className={`live-row ${r.best?.venue === row.venue ? "best" : ""}`}>
              <span>
                {row.name} {row.network === "devnet" && <span className="pill violet">devnet</span>}
                {!row.onSolana && <span className="pill">reference</span>}
              </span>
              <span className="mono">{row.quote ? qty(row.quote.contracts) : "…"}</span>
              <span className="mono">{row.quote ? cents(row.quote.avgPrice) : "…"}</span>
              <span className="mono">{row.quote ? usd(row.quote.fees) : "…"}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section grid4">
        <div className="stat"><span>Markets compared</span><b>{MARKETS.length}</b></div>
        <div className="stat"><span>Same-contract overlaps found</span><b>{CATALOG.scanned.joinedOpen.toLocaleString()}</b></div>
        <div className="stat"><span>Markets scanned (Jupiter · Pascal)</span><b>{(CATALOG.scanned.jupiterMarkets / 1000).toFixed(1)}k · {(CATALOG.scanned.pascalMarkets / 1000).toFixed(1)}k</b></div>
        <div className="stat"><span>pm-AMM mirror markets</span><b>{mirrors}</b></div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">How it works</div>
            <h2>Three checks before you trade</h2>
          </div>
        </div>
        <div className="grid3">
          <div className="step"><span className="n">01 · SAME CONTRACT</span><h3>Exact matching</h3><p>Markets are joined by Polymarket condition id. Pascal settles to Polymarket&apos;s resolution, so a match is the same bet, not a lookalike.</p></div>
          <div className="step"><span className="n">02 · YOUR SIZE</span><h3>Walk the book</h3><p>Your amount is filled level by level on each venue&apos;s live book. Thin books show how much would actually fill.</p></div>
          <div className="step"><span className="n">03 · ALL-IN</span><h3>Fees included</h3><p>Each venue&apos;s own fee formula is applied per contract, so the price you compare is the price you pay.</p></div>
        </div>
      </section>

      <section className="section split">
        <img src="/art/compare.jpg" alt="" />
        <div>
          <div className="eyebrow">Fees decide more than price</div>
          <h2>Same contract, different bill</h2>
          <p className="lead">On a market priced at 50¢ with Polymarket&apos;s 5% fee rate, buying 200 contracts costs:</p>
          <table className="fees" style={{ marginTop: 16 }}>
            <thead><tr><th>Venue</th><th>Fee formula</th><th className="n">Fee on $100</th></tr></thead>
            <tbody>
              <tr><td>Pascal</td><td className="small muted">2% · p(1−p) per contract</td><td className="n mono">{usd(200 * 0.02 * 0.25)}</td></tr>
              <tr><td>Polymarket direct</td><td className="small muted">5% · p(1−p) per contract</td><td className="n mono">{usd(200 * 0.05 * 0.25)}</td></tr>
              <tr><td>Jupiter Predict</td><td className="small muted">Polymarket fee + 2% of trade value</td><td className="n mono">{usd(200 * 0.05 * 0.25 + 0.02 * 100)}</td></tr>
            </tbody>
          </table>
          <p className="small dim">Book depth then moves the average price. Averon does this math live for the amount you enter.</p>
        </div>
      </section>

      <section className="section split">
        <div>
          <div className="eyebrow">pm-AMM mirror markets</div>
          <h2>An on-chain price for every matched market</h2>
          <p className="lead">
            Averon creates pm-AMM pools that mirror matched markets, seeded at the Polymarket price. A pm-AMM always quotes, its price comes straight from on-chain
            reserves, and its liquidity providers lose value at a steady, predictable rate, which makes many small pools affordable to run. Mirrors are live on devnet
            and tradeable in-app with test USDC.
          </p>
          <div className="cta"><Link href="/compare" className="btn ghost">Find a mirror market</Link></div>
        </div>
        <img src="/art/pool.jpg" alt="" />
      </section>

      <section className="section">
        <div className="section-head"><h2>Questions</h2></div>
        <div className="faq">
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="section card" style={{ textAlign: "center", padding: "48px 24px" }}>
        <h2>Compare before you trade.</h2>
        <p className="lead" style={{ margin: "10px auto 22px" }}>{MARKETS.length} markets, live books, your exact size.</p>
        <Link href="/compare" className="btn">Open Compare ↗</Link>
        {r.best && (
          <p className="small dim" style={{ marginTop: 16 }}>
            Right now, $100 of YES on &ldquo;{title(FEATURED)}&rdquo; buys the most on {VENUE_META[r.best.venue].name}.
          </p>
        )}
      </section>
    </div>
  );
}
