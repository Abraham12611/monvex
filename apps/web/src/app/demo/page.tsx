"use client";

import { useState } from "react";
import { useMonvex } from "@/app/providers";
import { useListings } from "@/lib/hooks";
import { DEMO_MODE, explorerTx } from "@/lib/config";
import { pct } from "@/lib/format";

export default function Demo() {
  const { signer, useBurner, mode, burnerSecret, refresh } = useMonvex();
  const listings = useListings();
  const [market, setMarket] = useState("");
  const [dir, setDir] = useState<"down" | "up">("down");
  const [size, setSize] = useState("200");
  const [out, setOut] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!DEMO_MODE) return <div className="empty">Demo tools are only available on devnet.</div>;

  const call = async (path: string, body: unknown) => {
    setBusy(true);
    setOut(null);
    try {
      const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      setOut(j.ok ? `OK${j.signature ? ` Â· ${j.signature}` : ""}${j.note ? ` Â· ${j.note}` : ""}` : `Refused: ${j.error}`);
      refresh();
      setTimeout(refresh, 4000);
    } catch (e: any) {
      setOut(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };
  const sel = (listings.data ?? []).find((l) => l.address.toBase58() === market) ?? listings.data?.[0];

  return (
    <div>
      <h1>Demo tools (devnet only)</h1>
      <p className="muted">Test tooling for judges and testers. None of this exists on mainnet builds.</p>
      <div className="grid2">
        <div className="card stack">
          <h2>1 Â· Wallet and test funds</h2>
          {mode === "none" ? (
            <button className="btn" onClick={useBurner}>Create a demo wallet in this browser</button>
          ) : (
            <div className="small">Wallet {signer?.publicKey.toBase58()}</div>
          )}
          <button className="btn ghost" disabled={!signer || busy} onClick={() => call("/api/faucet", { wallet: signer!.publicKey.toBase58() })}>
            Get 1,000 test USDC (+ a little SOL if available)
          </button>
          {mode === "burner" && (
            <details>
              <summary className="small muted">Export demo wallet key</summary>
              <pre className="formula">{burnerSecret()}</pre>
            </details>
          )}
        </div>
        <div className="card stack">
          <h2>2 Â· Move a market (chaos)</h2>
          <p className="small muted">A server-held test wallet trades the pm-AMM pool to push the YES price, so you can watch health change and trigger a liquidation. Trades are tagged and excluded from traction numbers.</p>
          <div className="field">
            <label>Market</label>
            <select value={sel?.address.toBase58() ?? ""} onChange={(e) => setMarket(e.target.value)}>
              {(listings.data ?? []).map((l) => (
                <option key={l.address.toBase58()} value={l.address.toBase58()}>
                  {l.name} Â· YES {pct(l.priceYes)}
                </option>
              ))}
            </select>
          </div>
          <div className="tabs">
            <button className={dir === "down" ? "on" : ""} onClick={() => setDir("down")}>Push YES down</button>
            <button className={dir === "up" ? "on" : ""} onClick={() => setDir("up")}>Push YES up</button>
          </div>
          <div className="field"><label>Trade size (USDC, max 1,000)</label><input value={size} onChange={(e) => setSize(e.target.value)} /></div>
          <button className="btn" disabled={!sel || busy} onClick={() => call("/api/chaos", { market: sel!.market.toBase58(), direction: dir, sizeUsdc: Number(size) })}>
            {busy ? "Workingâ€¦" : "Trade"}
          </button>
        </div>
      </div>
      {out && (
        <div className="card small">
          {out.includes("Â· ") && out.startsWith("OK") ? (
            <a href={explorerTx(out.split("Â· ")[1])} target="_blank" rel="noreferrer">{out}</a>
          ) : (
            out
          )}
        </div>
      )}
    </div>
  );
}
