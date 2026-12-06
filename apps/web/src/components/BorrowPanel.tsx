"use client";

import { useMemo, useState } from "react";
import { useMonvex } from "@/app/providers";
import type { ListingView, PositionView } from "@/sdk/client";
import { useBalances, useNow } from "@/lib/hooks";
import { fitsOneTx } from "@/lib/tx";
import { dateTime, dur, pct, toRaw, tokens, usdc } from "@/lib/format";

export function BorrowPanel({ l, existing }: { l: ListingView; existing: PositionView[] }) {
  const { client, signer, send, mode } = useMonvex();
  const now = useNow();
  const [side, setSide] = useState<0 | 1>(0);
  const mint = side === 0 ? l.yesMint : l.noMint;
  const bal = useBalances(signer?.publicKey, [l.yesMint, l.noMint]);
  const pos = existing.find((p) => p.side === side && p.status === 0);
  const held = bal.data?.tokens[mint.toBase58()] ?? 0n;
  const [buy, setBuy] = useState("50");
  const [dep, setDep] = useState("");
  const [borrowPct, setBorrowPct] = useState(50);

  const depositRaw = dep === "" ? held : toRaw(dep);
  const collateral = (pos?.collateral ?? 0n) + depositRaw;
  const debt = pos?.debt ?? 0n;
  const q = useMemo(() => client.quote(l, side, collateral, debt, now), [client, l, side, collateral, debt, now]);
  const room = q.borrowLimit > debt ? q.borrowLimit - debt : 0n;
  const holdRoom = q.holdToCutoff > debt ? q.holdToCutoff - debt : 0n;
  const borrowRaw = (room * BigInt(borrowPct)) / 100n;
  const after = client.quote(l, side, collateral, debt + borrowRaw, now);
  const phaseOpen = now < q.cutoffTs && l.status === 0;
  const sideName = side === 0 ? "YES" : "NO";
  const price = side === 0 ? l.priceYes : 1 - l.priceYes;

  const doBuy = async () => {
    const raw = toRaw(buy);
    if (!signer || raw === 0n) return;
    await send(`Buy ${sideName} on pm-AMM`, await client.takePositionIx(signer.publicKey, l, side, raw, 1n));
  };

  const doBorrow = async () => {
    if (!signer) return;
    const ixs = [];
    if (!pos) ixs.push(await client.openPositionIx(signer.publicKey, l, side));
    if (depositRaw > 0n) ixs.push(await client.depositIx(signer.publicKey, l, side, depositRaw));
    const borrowIx = borrowRaw > 0n ? await client.borrowIx(signer.publicKey, l, side, borrowRaw) : null;
    if (borrowIx && fitsOneTx([...ixs, borrowIx], signer.publicKey)) {
      await send(`Deposit and borrow ${usdc(borrowRaw)} USDC`, [...ixs, borrowIx]);
      return;
    }
    if (ixs.length) {
      const sig = await send(pos ? "Deposit collateral" : "Open position and deposit", ixs);
      if (!sig) return;
    }
    if (borrowIx) await send(`Borrow ${usdc(borrowRaw)} USDC`, [borrowIx]);
  };

  return (
    <div className="card stack">
      <h2>Borrow against this prediction</h2>
      <div className="tabs">
        <button className={side === 0 ? "on" : ""} onClick={() => setSide(0)}>YES @ {pct(l.priceYes)}</button>
        <button className={side === 1 ? "on" : ""} onClick={() => setSide(1)}>NO @ {pct(1 - l.priceYes)}</button>
      </div>

      <div>
        <h3>Step 1 · Get a {sideName} position</h3>
        <div className="small muted">You hold {tokens(held)} {sideName}. Buying goes straight through the pm-AMM pool (2% pool fee).</div>
        <div className="input-row" style={{ marginTop: 6 }}>
          <input inputMode="decimal" value={buy} onChange={(e) => setBuy(e.target.value)} aria-label="USDC to spend" />
          <button className="btn ghost" disabled={!signer || !phaseOpen} onClick={doBuy}>Buy {sideName}</button>
        </div>
      </div>

      <div>
        <h3>Step 2 · Deposit and borrow</h3>
        <div className="field">
          <label>Deposit {sideName} (default: all you hold)</label>
          <input inputMode="decimal" placeholder={tokens(held)} value={dep} onChange={(e) => setDep(e.target.value)} />
        </div>
        <div className="row"><span>Collateral after deposit</span><b className="num">{tokens(collateral)} {sideName} (${(Number(collateral) / 1e6 * price).toFixed(2)} at mark)</b></div>
        <div className="row"><span>Borrow limit now</span><b className="num">${usdc(q.borrowLimit)}</b></div>
        <div className="row"><span>Safe to hold until cutoff</span><b className="num">${usdc(q.holdToCutoff)}</b></div>
        <div className="field" style={{ marginTop: 10 }}>
          <label>
            Borrow {borrowPct}% of available room: <b>${usdc(borrowRaw)}</b>
            {holdRoom > 0n && borrowRaw > holdRoom && <span className="refusal"> · above the hold-to-cutoff amount: time alone will push this toward liquidation</span>}
          </label>
          <input type="range" min={0} max={100} value={borrowPct} onChange={(e) => setBorrowPct(Number(e.target.value))} aria-label="Borrow amount" />
        </div>
        <div className="row"><span>Health after</span><b className="num">{Number.isFinite(after.healthFactor) ? after.healthFactor.toFixed(2) : "∞"}</b></div>
        <div className="row"><span>Liquidation price (YES) after</span><b className="num">{after.liquidationPriceYes != null ? pct(after.liquidationPriceYes) : "—"}</b></div>
        <div className="row"><span>Margin call at constant price</span><b className="num">{after.marginCallTs && borrowRaw + debt > 0n ? `${dateTime(after.marginCallTs)} (in ${dur(after.marginCallTs - now)})` : "—"}</b></div>
        <div className="row"><span>Borrowing closes</span><b className="num">{dateTime(q.cutoffTs)}</b></div>
        <button className="btn wide" style={{ marginTop: 12 }} disabled={!signer || !phaseOpen || (borrowRaw === 0n && depositRaw === 0n)} onClick={doBorrow}>
          {borrowRaw > 0n ? `Borrow ${usdc(borrowRaw)} USDC` : "Deposit collateral"}
        </button>
        {!signer && <div className="refusal">{mode === "none" ? "Use the demo wallet (top right) or connect a wallet." : ""}</div>}
        {!phaseOpen && <div className="refusal">Borrowing for this market has closed (it ends soon). You can still repay or withdraw.</div>}
        {q.valuation && !q.valuation.depthOk && <div className="refusal">This position is too large for the market depth. Deposit less.</div>}
        <div className="small muted" style={{ marginTop: 8 }}>
          One transaction: Monvex refreshes the pm-AMM pool, values your collateral at what selling it would return, and lends against it.
        </div>
      </div>
    </div>
  );
}
