"use client";

import Link from "next/link";
import { MarketCard } from "@/components/MarketCard";
import { useListings, useNow, usePool, usePositions } from "@/lib/hooks";
import { bpsPct, usdc } from "@/lib/format";

const FAQ: [string, string][] = [
  [
    "What can I borrow against?",
    "YES or NO tokens from a pm-AMM prediction market that Monvex has listed. You deposit the tokens, borrow USDC, and get the same tokens back when you repay.",
  ],
  [
    "How much can I borrow?",
    "Monvex works out what selling your tokens into the pm-AMM pool would return right now, then subtracts a stress buffer taken from the pm-AMM's own volatility model. On devnet you can borrow up to 60% of that stressed value.",
  ],
  [
    "Why does my borrowing power fall over time?",
    "As a market nears its end, its price can jump further in a short time. The stress buffer grows on a schedule the app shows you in advance, so you can see the date a loan would need topping up even if the price never moves.",
  ],
  [
    "What happens at liquidation?",
    "Anyone can call it. In one transaction Monvex sells the collateral into the same pm-AMM pool, pays the caller a 3% incentive, repays the debt, and returns whatever is left to you.",
  ],
  [
    "What if the market resolves while my loan is open?",
    "It cannot. Borrowing closes a day before the market ends and open loans are closed hours before it, so no loan ever depends on how the market resolves.",
  ],
  [
    "Is this real money?",
    "No. Monvex runs on Solana devnet with test USDC from the built-in faucet. The code is unaudited and open source.",
  ],
];

export default function Home() {
  const pool = usePool();
  const listings = useListings();
  const positions = usePositions(undefined);
  const now = useNow();
  const open = (positions.data ?? []).filter((p) => p.status === 0);
  const featured = (listings.data ?? [])
    .filter((l) => now < l.endTs && !l.resolved)
    .sort((a, b) => b.endTs - a.endTs)
    .slice(0, 3);

  return (
    <div>
      <section className="hero">
        <div>
          <div className="eyebrow"><span className="dot" /> Live on Solana devnet · built on pm-AMM</div>
          <h1>
            Borrow against your prediction. <em>Keep your position.</em>
          </h1>
          <p>
            Deposit YES or NO tokens from a pm-AMM market and borrow USDC against them. The pool that prices your collateral is the pool that liquidates it,
            and every loan closes before its market ends.
          </p>
          <div className="cta">
            <Link href="/markets" className="btn">Try the demo <span className="arr">↗</span></Link>
            <Link href="/risk" className="btn glass">How the risk engine works</Link>
          </div>
        </div>
        <div className="hero-stats">
          <div><span>Supplied by lenders</span><b>${usdc((pool.data?.cash ?? 0n) + (pool.data?.borrows ?? 0n))}</b></div>
          <div><span>Borrowed</span><b>${usdc(pool.data?.borrows ?? 0n)}</b></div>
          <div><span>Utilization · borrow APR</span><b>{bpsPct(pool.data?.utilizationBps ?? 0n)} · {bpsPct(pool.data?.borrowAprBps ?? 0n)}</b></div>
          <div><span>Markets · open positions</span><b>{listings.data?.length ?? 0} · {open.length}</b></div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <h2>Your conviction, without locking up your cash.</h2>
            <p>Three steps, one transaction each. Your tokens never leave the program while the loan is open.</p>
          </div>
          <Link href="/markets" className="btn ghost">Open the app <span className="arr">↗</span></Link>
        </div>
        <div className="steps">
          <div className="step">
            <span className="n">01</span>
            <h3>Hold a prediction</h3>
            <p>Buy YES or NO through the pm-AMM pool, or bring tokens you already own.</p>
            <div className="widget">
              <div className="ticket"><span><span className="side yes">YES</span> BTC above $100k</span><b>62%</b></div>
              <div className="ticket"><span><span className="side no">NO</span> Fed cuts in January</span><b>41%</b></div>
            </div>
          </div>
          <div className="step">
            <span className="n">02</span>
            <h3>Borrow USDC</h3>
            <p>Valued at what selling into the pool would return, minus a stress buffer that grows as expiry nears.</p>
            <div className="widget">
              <div className="legend"><span>100 YES at mark</span><b style={{ color: "var(--text)" }}>$62.00</b></div>
              <div className="meter">
                <i style={{ width: "42%", background: "var(--accent)" }} />
                <i style={{ width: "14%", background: "#a9bcff" }} />
                <i style={{ width: "44%", background: "#e3e6eb" }} />
              </div>
              <div className="legend"><span>● Borrow limit $26</span><span>● Liquidation $35</span></div>
            </div>
          </div>
          <div className="step">
            <span className="n">03</span>
            <h3>Repay, keep the upside</h3>
            <p>Repay whenever you like and take your tokens back. If you were right, you still collect the win.</p>
            <div className="widget">
              <div className="timeline">
                <span style={{ left: "6%", color: "var(--accent)" }}>Open</span>
                <span style={{ left: "50%", color: "var(--watch)" }}>Borrow closes</span>
                <span style={{ left: "86%", color: "var(--bad)" }}>Force close</span>
              </div>
              <div className="legend"><span>Loans end before markets do</span><span>Market ends →</span></div>
            </div>
          </div>
        </div>
      </section>

      {featured.length > 0 && (
        <section className="section">
          <div className="section-head">
            <div>
              <h2>Markets you can borrow against</h2>
              <p>Live pm-AMM markets on devnet. Borrow limits update with every pool trade.</p>
            </div>
            <Link href="/markets" className="btn ghost">All markets <span className="arr">↗</span></Link>
          </div>
          <div className="mgrid">
            {featured.map((l) => (
              <MarketCard key={l.address.toBase58()} l={l} now={now} />
            ))}
          </div>
        </section>
      )}

      <section className="section dark-band">
        <div>
          <div className="eyebrow" style={{ background: "rgba(43,89,255,.18)", color: "#a9bcff" }}>Why this needs the pm-AMM</div>
          <h2>Serious about solvency.</h2>
          <p>Lending against prediction tokens fails when the lender can&apos;t price them or can&apos;t sell them. The pm-AMM solves both on-chain.</p>
          <div className="feat">
            <div><div className="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M5.6 5.6l12.8 12.8" /></svg></div><b>No oracle</b><span>The pool is deterministic, so Monvex computes exactly what a sale of your collateral returns.</span></div>
            <div><div className="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 12c2.5-6 5.5-6 8 0s5.5 6 8 0 3-3 4-3" /></svg></div><b>Volatility from the model</b><span>The pm-AMM says how fast a price can move: dP = φ(Φ⁻¹(P)) / √(T−t) · dW. That is the stress buffer.</span></div>
            <div><div className="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h14l-3-3M20 16H6l3 3" /></svg></div><b>Same-pool liquidation</b><span>Collateral is sold into the same pool inside the liquidation transaction. No trusted bot.</span></div>
            <div><div className="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></div><b>Closed before expiry</b><span>Borrowing stops a day early and loans close hours before the end, so resolution never touches a loan.</span></div>
          </div>
        </div>
        <img src="/art/secure.jpg" alt="" />
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Questions, answered</h2>
        </div>
        <div className="faq">
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="section banner">
        <h2>Ready to put your conviction to work?</h2>
        <p>Grab a demo wallet and test USDC in one click, buy a position, and borrow against it in under a minute.</p>
        <div className="cta">
          <Link href="/markets" className="btn light">Start borrowing <span className="arr">↗</span></Link>
          <Link href="/earn" className="btn glass">Lend USDC instead</Link>
        </div>
      </section>
    </div>
  );
}
