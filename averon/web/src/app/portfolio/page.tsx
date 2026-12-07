"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useAveron } from "@/app/providers";
import { MARKETS, title } from "@/lib/catalog";
import { explorerAddr } from "@/lib/config";
import { qty } from "@/lib/format";
import { useBalances } from "@/lib/hooks";

const MIRRORS = MARKETS.filter((m) => m.mirror);

export default function Portfolio() {
  const { signer } = useAveron();
  const mints = useMemo(() => MIRRORS.flatMap((m) => [m.mirror!.yesMint, m.mirror!.noMint]), []);
  const bal = useBalances(mints);
  const held = MIRRORS.flatMap((m) =>
    (["yes", "no"] as const)
      .map((side) => ({ m, side, amount: bal?.tokens[side === "yes" ? m.mirror!.yesMint : m.mirror!.noMint] ?? 0 }))
      .filter((x) => x.amount > 0),
  );

  return (
    <div>
      <div className="eyebrow">Portfolio</div>
      <h1>Your positions</h1>
      <p className="lead">pm-AMM mirror positions held by this wallet on devnet. Positions on Pascal and Jupiter live in those venues&apos; own apps.</p>
      {!signer ? (
        <div className="card empty" style={{ marginTop: 24 }}>
          <img src="/art/compare.jpg" alt="" />
          <h3>No wallet yet</h3>
          <p>Use the demo wallet (top right) or connect a wallet on devnet.</p>
        </div>
      ) : held.length === 0 ? (
        <div className="card empty" style={{ marginTop: 24 }}>
          <img src="/art/pool.jpg" alt="" />
          <h3>No positions yet</h3>
          <p>Open a market with a pm-AMM mirror and buy YES or NO with test USDC.</p>
          <Link href="/compare" className="btn">Find a mirror market</Link>
        </div>
      ) : (
        <div className="card" style={{ marginTop: 24 }}>
          <table>
            <thead><tr><th>Market</th><th>Side</th><th className="n">Contracts</th><th className="n">Pays if right</th><th></th></tr></thead>
            <tbody>
              {held.map(({ m, side, amount }) => (
                <tr key={`${m.id}-${side}`}>
                  <td><Link href={`/m/${m.id}`}>{title(m)}</Link></td>
                  <td><span className={`pill ${side === "yes" ? "mint" : "red"}`}>{side.toUpperCase()}</span></td>
                  <td className="n">{qty(amount)}</td>
                  <td className="n">{qty(amount)} tUSDC</td>
                  <td className="n"><a className="small" href={explorerAddr(m.mirror!.market)} target="_blank" rel="noreferrer">pool ↗</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
