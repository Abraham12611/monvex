"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAveron } from "@/app/providers";
import { BRAND } from "@/lib/config";
import { useBalances } from "@/lib/hooks";
import { short } from "@/lib/format";
import { Mark } from "./Mark";

const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), { ssr: false });

const LINKS = [
  ["/compare", "Compare"],
  ["/portfolio", "Portfolio"],
  ["/venues", "Venues & fees"],
] as const;

export function Nav() {
  const path = usePathname();
  return (
    <header className="nav">
      <Link href="/" className="brand" aria-label={`${BRAND.name} home`}>
        <Mark /> {BRAND.name}
      </Link>
      <nav className="links">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className={path?.startsWith(href) ? "on" : ""}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="spacer" />
      <div className="right">
        <WalletChip />
        <WalletMultiButton />
      </div>
    </header>
  );
}

export function WalletChip() {
  const { signer, mode, useBurner, forgetBurner, refresh } = useAveron();
  const bal = useBalances();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (mode === "none")
    return (
      <button className="btn ghost" onClick={useBurner} title="Creates a throwaway devnet wallet in this browser">
        Use demo wallet
      </button>
    );
  const fund = async () => {
    if (!signer) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: signer.publicKey.toBase58() }) });
      const j = await r.json();
      setMsg(j.ok ? `+${j.amount} test USDC${j.note ? ` ${j.note}` : ""}` : `${j.error ?? "Faucet refused"}${j.note ? ` (${j.note})` : ""}`);
      refresh();
      setTimeout(refresh, 4000);
    } catch (e: any) {
      setMsg(String(e?.message ?? e));
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(null), 9000);
    }
  };
  return (
    <div className="chip" title={signer?.publicKey.toBase58()}>
      <span className="muted">{mode === "burner" ? "Demo" : "Wallet"}</span> <span className="mono">{signer ? short(signer.publicKey.toBase58()) : ""}</span>
      <span className="sep">·</span> <span className="mono">{(bal?.usdc ?? 0).toFixed(2)}</span> tUSDC <span className="sep">·</span> <span className="mono">{(bal?.sol ?? 0).toFixed(3)}</span> SOL
      <button className="btn tiny" disabled={busy} onClick={fund}>
        {busy ? "…" : "Get test funds"}
      </button>
      {mode === "burner" && (
        <button className="btn tiny dark" onClick={forgetBurner} title="Forget this demo wallet">
          ✕
        </button>
      )}
      {msg && <span className="chip-msg">{msg}</span>}
    </div>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div>
          <Link href="/" className="brand">
            <Mark /> {BRAND.name}
          </Link>
          <p>{BRAND.tagline}</p>
          <p className="small dim">
            Averon is a quote and routing interface, not a venue. Mainnet quotes come from each venue's public API and can be out of date by a few seconds. In-app
            trades use pm-AMM test markets on Solana devnet with test USDC. Prediction markets are restricted in some regions; each venue applies its own rules.
            Nothing here is financial advice.
          </p>
        </div>
        <div>
          <h4>Product</h4>
          <ul>
            {LINKS.map(([href, label]) => (
              <li key={href}><Link href={href}>{label}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h4>Data from</h4>
          <ul>
            <li><a href="https://developers.jup.ag/docs/prediction" target="_blank" rel="noreferrer">Jupiter Prediction API</a></li>
            <li><a href="https://docs.pascal.trade" target="_blank" rel="noreferrer">Pascal read API</a></li>
            <li><a href="https://docs.polymarket.com" target="_blank" rel="noreferrer">Polymarket Gamma API</a></li>
            <li><a href="https://predict-pm-amm.dev" target="_blank" rel="noreferrer">pm-AMM by PREDICT</a></li>
            <li><a href={BRAND.repo} target="_blank" rel="noreferrer">Source code</a></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}