"use client";

import { PublicKey } from "@solana/web3.js";
import { useEffect, useState } from "react";
import { useMonvex } from "@/app/providers";
import type { ListingView, PoolView, PositionView } from "@/sdk/client";
import { USDC_MINT } from "@/lib/config";
import { ata } from "@/sdk/client";

export function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | undefined; error: string | null; loading: boolean } {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    fn()
      .then((d) => live && (setData(d), setError(null)))
      .catch((e) => live && setError(String(e?.message ?? e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, loading };
}

export function useListings() {
  const { client, tick } = useMonvex();
  return useAsync<ListingView[]>(() => client.fetchListings(), [client, tick]);
}

export function useListing(address: string) {
  const { client, tick } = useMonvex();
  return useAsync<ListingView | null>(() => client.fetchListing(new PublicKey(address)), [client, tick, address]);
}

export function usePool() {
  const { client, tick } = useMonvex();
  return useAsync<PoolView | null>(() => client.fetchPool(), [client, tick]);
}

export function useConfig() {
  const { client, tick } = useMonvex();
  return useAsync<any>(() => client.fetchConfig(), [client, tick]);
}

export function usePositions(owner?: PublicKey | null) {
  const { client, tick } = useMonvex();
  return useAsync<PositionView[]>(() => (owner === null ? Promise.resolve([]) : client.fetchPositions(owner)), [client, tick, owner?.toBase58() ?? "all"]);
}

/** SOL, USDC and arbitrary token balances for a wallet. */
export function useBalances(owner: PublicKey | null | undefined, mints: PublicKey[] = []) {
  const { connection, tick } = useMonvex();
  const key = mints.map((m) => m.toBase58()).join(",");
  return useAsync<{ sol: number; usdc: bigint; tokens: Record<string, bigint> }>(async () => {
    if (!owner) return { sol: 0, usdc: 0n, tokens: {} };
    const all = [USDC_MINT, ...mints];
    const infos = await connection.getMultipleParsedAccounts(all.map((m) => ata(m, owner)));
    const amt = (i: number) => {
      const v: any = infos.value[i]?.data;
      return v?.parsed?.info?.tokenAmount?.amount ? BigInt(v.parsed.info.tokenAmount.amount) : 0n;
    };
    const tokens: Record<string, bigint> = {};
    mints.forEach((m, i) => (tokens[m.toBase58()] = amt(i + 1)));
    const sol = (await connection.getBalance(owner)) / 1e9;
    return { sol, usdc: amt(0), tokens };
  }, [connection, tick, owner?.toBase58(), key]);
}
