"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CATALOG, CATEGORIES, MARKETS, title } from "@/lib/catalog";
import { cents, closeLabel } from "@/lib/format";
import { pascalTops } from "@/lib/venues";

export default function Compare() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [mirrorsOnly, setMirrorsOnly] = useState(false);
  const [tops, setTops] = useState<Record<string, { ask: number | null; bid: number | null }>>({});
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return MARKETS.filter((m) => (cat === "all" || m.category === cat) && (!mirrorsOnly || m.mirror) && (!s || title(m).toLowerCase().includes(s)));
  }, [q, cat, mirrorsOnly]);
  const visible = rows.slice(0, 80);
  const key = visible.map((m) => m.pascal.symbol).join(",");
  useEffect(() => {
    pascalTops(visible.map((m) => m.pascal.symbol)).then((t) => setTops((old) => ({ ...old, ...t })));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const mirrors = MARKETS.filter((m) => m.mirror).length;

  return (
    <div>
      <div className="eyebrow">{MARKETS.length} matched markets</div>
      <h1>Compare</h1>
      <p className="lead">
        Markets listed on both Pascal and Jupiter Predict, matched by Polymarket condition id, so each row is the same contract on every venue. Picked from{" "}
        {CATALOG.scanned.joinedOpen.toLocaleString()} open overlaps for depth on both venues. Open one to see what your exact amount buys on each venue.
      </p>
      <div className="filters">
        <input placeholder="Search markets" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search markets" />
        <div className="cats">
          {["all", ...CATEGORIES].map((c) => (
            <button key={c} className={cat === c ? "on" : ""} onClick={() => setCat(c)}>{c}</button>
          ))}
          {mirrors > 0 && (
            <button className={mirrorsOnly ? "on" : ""} onClick={() => setMirrorsOnly((v) => !v)}>pm-AMM mirrors ({mirrors})</button>
          )}
        </div>
      </div>
      <div className="mlist">
        <div className="mrow mhead-row">
          <span />
          <span>Market</span>
          <span className="v hide-sm">Closes</span>
          <span className="v">Pascal YES ask</span>
          <span className="v hide-sm">Jupiter YES</span>
          <span className="v hide-sm">Gap</span>
        </div>
        {visible.map((m) => {
          const t = tops[m.pascal.symbol];
          const pa = t?.ask ?? m.snapshot.pasBestAsk ?? NaN;
          const ja = m.snapshot.jupBuyYes;
          return (
            <Link key={m.id} href={`/m/${m.id}`} className="mrow">
              {m.image ? <img src={m.image} alt="" loading="lazy" /> : <span className="ph" />}
              <span>
                <span className="t">{title(m)}</span>
                <span className="s"> {m.category}{m.mirror ? " · pm-AMM mirror" : ""}</span>
              </span>
              <span className="v hide-sm small">{closeLabel(m.closeTime)}</span>
              <span className="v">{cents(pa)}<small>{t ? "live" : "last scan"}</small></span>
              <span className="v hide-sm">{cents(ja)}<small>last scan</small></span>
              <span className="v hide-sm">{Number.isFinite(pa) ? `${((ja - pa) * 100).toFixed(1)}¢` : "—"}<small>before fees</small></span>
            </Link>
          );
        })}
        {rows.length === 0 && <div className="empty">No markets match.</div>}
      </div>
      {rows.length > visible.length && <p className="small dim">Showing 80 of {rows.length}. Search to narrow down.</p>}
      <p className="small dim">Catalog scanned {new Date(CATALOG.builtAt).toUTCString()}. Prices on each market page are live.</p>
    </div>
  );
}
