"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useMonvex } from "@/app/providers";
import { BRAND, CLUSTER, DEMO_MODE } from "@/lib/config";
import { useBalances } from "@/lib/hooks";
import { short, usdc } from "@/lib/format";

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
      <Link href="/" className="brand">
        <span className="logo">â—†</span> {BRAND.name}
      </Link>
      <nav>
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
      setMsg(j.ok ? `+${j.amount ?? 1000} test USDC${j.note ? ` ${j.note}` : ""}` : j.error ?? "Faucet refused");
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
      <span className="sep">Â·</span> {usdc(bal.data?.usdc ?? 0n)} USDC <span className="sep">Â·</span> {(bal.data?.sol ?? 0).toFixed(3)} SOL
      <button className="btn tiny" disabled={busy} onClick={fund}>
        {busy ? "â€¦" : "Get test funds"}
      </button>
      {mode === "burner" && (
        <button className="btn tiny ghost" onClick={forgetBurner} title="Forget this demo wallet">
          âœ•
        </button>
      )}
      {msg && <span className="chip-msg">{msg}</span>}
    </div>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div>
        {BRAND.name} Â· {BRAND.tagline}
      </div>
      <div className="muted">
        Unaudited software on Solana {CLUSTER}. Test funds only. Built on{" "}
        <a href="https://predict-pm-amm.dev" target="_blank" rel="noreferrer">
          pm-AMM by PREDICT
        </a>{" "}
        (MIT). <a href={BRAND.repo}>Source</a>
      </div>
    </footer>
  );
}
