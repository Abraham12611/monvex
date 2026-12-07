"use client";

import { Buffer } from "buffer";
if (typeof window !== "undefined" && !(window as any).Buffer) (window as any).Buffer = Buffer;

import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { ConnectionProvider, WalletProvider, useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DEVNET_RPC, DEVNET_USDC, PM_AMM_PROGRAM_ID, explorerTx } from "@/lib/config";

import "@solana/wallet-adapter-react-ui/styles.css";

const BURNER_KEY = "averon-burner-v1";

export type Signer = { publicKey: PublicKey; signTransaction: (tx: Transaction) => Promise<Transaction> };
export type Toast = { id: number; kind: "pending" | "ok" | "err"; text: string; sig?: string; detail?: string };

type Ctx = {
  connection: Connection;
  pm: PmAmmClient;
  signer: Signer | null;
  mode: "burner" | "wallet" | "none";
  useBurner: () => void;
  forgetBurner: () => void;
  send: (label: string, ixs: TransactionInstruction[], cu?: number) => Promise<string | null>;
  toast: (t: Omit<Toast, "id">) => void;
  tick: number;
  refresh: () => void;
};

const AveronCtx = createContext<Ctx | null>(null);
export const useAveron = () => {
  const c = useContext(AveronCtx);
  if (!c) throw new Error("AveronCtx missing");
  return c;
};

function errText(e: any, logs?: string[] | null): string {
  const all = (logs ?? []).join("\n");
  if (/insufficient funds|0x1\b/.test(all)) return "Not enough test USDC. Click “Get test funds”.";
  if (/SlippageExceeded|slippage|0x1771/i.test(all)) return "Price moved more than your slippage. Try again.";
  if (/MarketEnded|MarketExpired/i.test(all)) return "This pm-AMM market has ended.";
  if (/exceeded CUs meter/.test(all)) return "Ran out of compute. Try again.";
  if (/Attempt to debit an account but found no record of a prior credit/.test(String(e?.message ?? e) + all)) return "This wallet has no devnet SOL. Click “Get test funds”.";
  const msg = typeof e === "string" ? e : e?.message ?? (e ? JSON.stringify(e) : "failed");
  return String(msg).slice(0, 160);
}

function Inner({ children }: { children: React.ReactNode }) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [burner, setBurner] = useState<Keypair | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    const raw = localStorage.getItem(BURNER_KEY);
    if (raw) setBurner(Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw))));
  }, []);

  const signer: Signer | null = useMemo(() => {
    if (wallet.publicKey && wallet.signTransaction) return { publicKey: wallet.publicKey, signTransaction: wallet.signTransaction as any };
    if (burner) return { publicKey: burner.publicKey, signTransaction: async (tx: Transaction) => { tx.partialSign(burner); return tx; } };
    return null;
  }, [wallet.publicKey, wallet.signTransaction, burner]);
  const mode = wallet.publicKey ? "wallet" : burner ? "burner" : "none";

  const pm = useMemo(() => {
    const pk = signer?.publicKey ?? Keypair.generate().publicKey;
    const w = { publicKey: pk, signTransaction: async (t: any) => t, signAllTransactions: async (t: any) => t };
    return PmAmmClient.fromProvider(new AnchorProvider(connection, w as any, { commitment: "confirmed" }), PM_AMM_PROGRAM_ID, DEVNET_USDC);
  }, [connection, signer?.publicKey?.toBase58()]); // eslint-disable-line react-hooks/exhaustive-deps

  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [...ts.slice(-3), { ...t, id }]);
    return id;
  }, []);
  const update = (id: number, t: Partial<Toast>) => setToasts((ts) => ts.map((x) => (x.id === id ? { ...x, ...t } : x)));

  const send = useCallback(
    async (label: string, ixs: TransactionInstruction[], cu = 1_400_000) => {
      if (!signer) {
        push({ kind: "err", text: "Use the demo wallet or connect a wallet first." });
        return null;
      }
      const id = push({ kind: "pending", text: `${label}…` });
      try {
        const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: cu }), ...ixs);
        tx.feePayer = signer.publicKey;
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
        tx.recentBlockhash = blockhash;
        const sim = await connection.simulateTransaction(tx);
        if (sim.value.err) {
          update(id, { kind: "err", text: `${label}: ${errText(sim.value.err, sim.value.logs)}`, detail: (sim.value.logs ?? []).slice(-5).join("\n") });
          return null;
        }
        const signed = await signer.signTransaction(tx);
        const sig = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: true });
        await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
        update(id, { kind: "ok", text: `${label}: done`, sig });
        refresh();
        return sig;
      } catch (e: any) {
        update(id, { kind: "err", text: `${label}: ${errText(e, e?.logs)}` });
        return null;
      }
    },
    [signer, connection, refresh, push],
  );

  const useBurner = useCallback(() => {
    const kp = Keypair.generate();
    localStorage.setItem(BURNER_KEY, JSON.stringify(Array.from(kp.secretKey)));
    setBurner(kp);
  }, []);
  const forgetBurner = useCallback(() => {
    localStorage.removeItem(BURNER_KEY);
    setBurner(null);
  }, []);

  const value: Ctx = { connection, pm, signer, mode, useBurner, forgetBurner, send, toast: push, tick, refresh };
  return (
    <AveronCtx.Provider value={value}>
      {children}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`} onClick={() => setToasts((ts) => ts.filter((x) => x.id !== t.id))}>
            <div>{t.text}</div>
            {t.sig && (
              <a href={explorerTx(t.sig)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                View transaction ↗
              </a>
            )}
            {t.detail && <pre>{t.detail}</pre>}
          </div>
        ))}
      </div>
    </AveronCtx.Provider>
  );
}

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ConnectionProvider endpoint={DEVNET_RPC} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={[]} autoConnect>
        <WalletModalProvider>
          <Inner>{children}</Inner>
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
