"use client";

import { i80f48ToNumber } from "@pm-amm/sdk";
import { PublicKey } from "@solana/web3.js";
import { useEffect, useMemo, useState } from "react";
import { useAveron } from "@/app/providers";
import type { CatalogMarket } from "./catalog";
import { jupiterBook, pascalBook, type BookSnap } from "./venues";
import type { PmAmmState } from "@/core/pmamm";
import { DEVNET_USDC } from "./config";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";

export function useNow(stepMs = 1000) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), stepMs);
    return () => clearInterval(t);
  }, [stepMs]);
  return now;
}

/** Live books for both mainnet venues, refreshed every `everyMs` while the tab is visible. */
export function useBooks(m: CatalogMarket | null, everyMs = 12_000) {
  const [jup, setJup] = useState<BookSnap | null>(null);
  const [pas, setPas] = useState<BookSnap | null>(null);
  useEffect(() => {
    if (!m) return;
    let live = true;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const [a, b] = await Promise.all([jupiterBook(m.jupiter.marketId), pascalBook(m.pascal.symbol)]);
      if (!live) return;
      // Keep the last good book if a refresh fails (e.g. a 429 from Jupiter's keyless limit).
      setJup((prev) => (a.error && prev && !prev.error ? { ...prev, error: a.error } : a));
      setPas((prev) => (b.error && prev && !prev.error ? { ...prev, error: b.error } : b));
    };
    load();
    const t = setInterval(load, everyMs);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [m?.id, everyMs]); // eslint-disable-line react-hooks/exhaustive-deps
  return { jup, pas };
}

const num = (x: any) => i80f48ToNumber(BigInt(x.toString()));

/** pm-AMM mirror market state (devnet). */
export function useMirror(m: CatalogMarket | null) {
  const { pm, tick } = useAveron();
  const [state, setState] = useState<(PmAmmState & { raw: any }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!m?.mirror) return;
    let live = true;
    pm.fetchMarket(new PublicKey(m.mirror.market))
      .then((a: any) => {
        if (!live || !a) return;
        setState({
          reserveYes: num(a.reserveYes), reserveNo: num(a.reserveNo), lZero: num(a.lZero),
          endTs: Number(a.endTs), lastAccrualTs: Number(a.lastAccrualTs), resolved: !!a.resolved, raw: a,
        });
        setError(null);
      })
      .catch((e) => live && setError(String(e?.message ?? e)));
    return () => {
      live = false;
    };
  }, [m?.mirror?.market, pm, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return { state, error };
}

/** Devnet SOL, test USDC and (optionally) token balances for the current signer. */
export function useBalances(mints: string[] = []) {
  const { connection, signer, tick } = useAveron();
  const [bal, setBal] = useState<{ sol: number; usdc: number; tokens: Record<string, number> } | null>(null);
  const key = useMemo(() => mints.join(","), [mints]);
  useEffect(() => {
    if (!signer) return setBal(null);
    let live = true;
    (async () => {
      const owner = signer.publicKey;
      const all = [DEVNET_USDC.toBase58(), ...mints];
      const atas = all.map((mm) => getAssociatedTokenAddressSync(new PublicKey(mm), owner, true));
      const [sol, infos] = await Promise.all([connection.getBalance(owner), connection.getMultipleParsedAccounts(atas)]);
      const amt = (i: number) => Number((infos.value[i] as any)?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0);
      const tokens: Record<string, number> = {};
      mints.forEach((mm, i) => (tokens[mm] = amt(i + 1)));
      if (live) setBal({ sol: sol / 1e9, usdc: amt(0), tokens });
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [signer?.publicKey?.toBase58(), tick, key, connection]); // eslint-disable-line react-hooks/exhaustive-deps
  return bal;
}
