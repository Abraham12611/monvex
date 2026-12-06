"use client";

import Link from "next/link";
import { useListings, usePool, usePositions } from "@/lib/hooks";
import { bpsPct, usdc } from "@/lib/format";
import { BRAND } from "@/lib/config";

export default function Home() {
  const pool = usePool();
  const listings = useListings();
  const positions = usePositions(undefined);
  const open = (positions.data ?? []).filter((p) => p.status === 0);
  return (
    <div>
      <section className="hero">
        <h1>{BRAND.tagline}</h1>
        <p>
          Deposit your YES or NO tokens from a pm-AMM prediction market, borrow USDC against them, and keep your exposure. The pool that prices your collateral is
          the pool that liquidates it, and every loan closes before its market ends.
        </p>
        <div className="cta">
          <Link href="/markets" className="btn">Try the demo</Link>
          <Link href="/risk" className="btn ghost">How the risk engine works</Link>
        </div>
      </section>

      <div className="grid4">
        <div className="stat"><span>Supplied by lenders</span><b>${usdc((pool.data?.cash ?? 0n) + (pool.data?.borrows ?? 0n))}</b></div>
        <div className="stat"><span>Borrowed</span><b>${usdc(pool.data?.borrows ?? 0n)}</b></div>
        <div className="stat"><span>Utilization · borrow APR</span><b>{bpsPct(pool.data?.utilizationBps ?? 0n)} · {bpsPct(pool.data?.borrowAprBps ?? 0n)}</b></div>
        <div className="stat"><span>Markets · open positions</span><b>{listings.data?.length ?? 0} · {open.length}</b></div>
      </div>

      <section className="how grid4">
        <div className="card"><h3>1 · Hold a prediction</h3>Buy YES or NO in a pm-AMM market, or bring tokens you already hold.</div>
        <div className="card"><h3>2 · Borrow</h3>Monvex values your tokens at what selling them into the pool would return, minus a stress buffer that grows as expiry nears.</div>
        <div className="card"><h3>3 · Keep your position</h3>Repay whenever you like to get your tokens back. If you were right, you still win.</div>
        <div className="card"><h3>Loans end before markets do</h3>Borrowing closes a day before expiry and positions are closed hours before it, so no loan ever depends on how the market is resolved.</div>
      </section>

      <section className="card" style={{ marginTop: 24 }}>
        <h2>Why this needs the pm-AMM</h2>
        <ul>
          <li>The pool is on-chain and deterministic, so Monvex knows exactly what a sale of your collateral returns. No oracle, no off-chain order book.</li>
          <li>The pm-AMM&apos;s own model says how fast an outcome price can move: <code>dP = φ(Φ⁻¹(P)) / √(T−t) · dW</code>. That is the stress buffer, and it is why borrowing power falls on a schedule you can see.</li>
          <li>Liquidation sells into the same pool in the same transaction, so liquidations need no trusted bot.</li>
        </ul>
      </section>
    </div>
  );
}
