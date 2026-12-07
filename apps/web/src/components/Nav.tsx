"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useMonvex } from "@/app/providers";
import { BRAND, CLUSTER, DEMO_MODE } from "@/lib/config";
import { useBalances } from "@/lib/hooks";
import { short, usdc } from "@/lib/format";
import { Mark } from "./Mark";

const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), { ssr: false });

const LINKS = [
  ["/markets", "Markets"],
  ["/positions", "Positions"],
  ["/earn", "Earn"],
  ["/liquidations", "Liquidations"],
  ["/risk", "Risk"],
] as const;

export function Nav() {
  const path = usePathname();
  return (
    <header className="nav">
      <Link href="/" className="brand" aria-label={`${BRAND.name} home`}>
        <Mark /> {BRAND.name}
      </Link>
      <nav className="segnav">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className={path?.startsWith(href) ? "active" : ""}>
            {label}
          </Link>
        ))}
        {DEMO_MODE && (
          <Link href="/demo" className={path?.startsWith("/demo") ? "active" : ""}>
            Demo tools
          </Link>
        )}
      </nav>
      <div className="nav-spacer" />
      <div className="nav-right">
        <span className="badge">{CLUSTER}</span>
        <WalletChip />
        <WalletMultiButton />
      </div>
    </header>
  );
}
function WalletChip() {
  const { signer, mode, useBurner, forgetBurner, refresh } = useMonvex();
  const bal = useBalances(signer?.publicKey);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!DEMO_MODE) return null;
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
      setMsg(j.ok ? `+${j.amount ?? 1000} test USDC${j.note ? ` ${j.note}` : ""}` : `${j.error ?? "Faucet refused"}${j.note ? ` (${j.note})` : ""}`);
      refresh();
      setTimeout(refresh, 4000);
    } catch (e: any) {
      setMsg(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="chip" title={signer?.publicKey.toBase58()}>
      <span className="muted">{mode === "burner" ? "Demo wallet" : "Wallet"}</span> {signer ? short(signer.publicKey.toBase58()) : ""}
      <span className="sep">·</span> {usdc(bal.data?.usdc ?? 0n)} USDC <span className="sep">·</span> {(bal.data?.sol ?? 0).toFixed(3)} SOL
      <button className="btn tiny" disabled={busy} onClick={fund}>
        {busy ? "…" : "Get test funds"}
      </button>
      {mode === "burner" && (
        <button className="btn tiny ghost" onClick={forgetBurner} title="Forget this demo wallet">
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
            <Mark color="#fff" /> {BRAND.name}
          </Link>
          <p style={{ margin: "14px 0 0", color: "#aab2c2" }}>{BRAND.tagline}</p>
          <p className="risk">
            Unaudited software running on Solana {CLUSTER} with test funds only. Prediction-market tokens can go to zero; a borrowed position can be liquidated
            if its price falls or as its market nears the end. Nothing here is financial advice.
          </p>
        </div>
        <div>
          <h4>App</h4>
          <ul>
            {LINKS.map(([href, label]) => (
              <li key={href}><Link href={href}>{label}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h4>Resources</h4>
          <ul>
            <li><a href={BRAND.repo} target="_blank" rel="noreferrer">Source code</a></li>
            <li><a href={`${BRAND.repo}/blob/main/RISKS.md`} target="_blank" rel="noreferrer">Risk disclosures</a></li>
            <li><a href={`${BRAND.repo}/tree/main/evidence`} target="_blank" rel="noreferrer">Devnet evidence</a></li>
          </ul>
        </div>
        <div>
          <h4>Built on</h4>
          <ul>
            <li><a href="https://predict-pm-amm.dev" target="_blank" rel="noreferrer">pm-AMM by PREDICT</a></li>
            <li><a href="https://solana.com" target="_blank" rel="noreferrer">Solana</a></li>
            <li><a href="https://www.paradigm.xyz/2024/11/pm-amm" target="_blank" rel="noreferrer">pm-AMM paper</a></li>
          </ul>
        </div>
      </div>
      <div className="wordmark" aria-hidden="true">monvex</div>
    </footer>
  );
}