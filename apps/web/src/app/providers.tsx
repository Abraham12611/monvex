"use client";

import { Buffer } from "buffer";
if (typeof window !== "undefined" && !(window as any).Buffer) (window as any).Buffer = Buffer;

import { AnchorProvider } from "@anchor-lang/core";
import { ConnectionProvider, WalletProvider, useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { MonvexClient } from "@/sdk/client";
import { decodeError } from "@/sdk/errors";
import { DEMO_MODE, PROGRAM_ID, RPC_URL, USDC_MINT, explorerTx } from "@/lib/config";

import "@solana/wallet-adapter-react-ui/styles.css";

const BURNER_KEY = "monvex-burner-v1";

export type Signer = { publicKey: PublicKey; signTransaction: (tx: Transaction) => Promise<Transaction> };
export type Toast = { id: number; kind: "pending" | "ok" | "err"; text: string; sig?: string; detail?: string };

type Ctx = {
  connection: Connection;
  client: MonvexClient;
  signer: Signer | null;
  mode: "burner" | "wallet" | "none";
  useBurner: () => void;
  forgetBurner: () => void;
  burnerSecret: () => string | null;
  send: (label: string, ixs: TransactionInstruction[], cu?: number) => Promise<string | null>;
  toasts: Toast[];
  dismiss: (id: number) => void;
  tick: number;
  refresh: () => void;
};

const MonvexCtx = createContext<Ctx | null>(null);
export const useMonvex = () => {
  const c = useContext(MonvexCtx);
  if (!c) throw new Error("MonvexCtx missing");
  return c;
};

function Inner({ children }: { children: React.ReactNode }) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [burner, setBurner] = useState<Keypair | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!DEMO_MODE) return;
    const raw = localStorage.getItem(BURNER_KEY);
    if (raw) setBurner(Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw))));
  }, []);

  // A connected browser wallet takes priority over the burner.
  const signer: Signer | null = useMemo(() => {
    if (wallet.publicKey && wallet.signTransaction) return { publicKey: wallet.publicKey, signTransaction: wallet.signTransaction as any };
    if (burner) return { publicKey: burner.publicKey, signTransaction: async (tx: Transaction) => { tx.partialSign(burner); return tx; } };
    return null;
  }, [wallet.publicKey, wallet.signTransaction, burner]);
  const mode = wallet.publicKey ? "wallet" : burner ? "burner" : "none";

  const client = useMemo(() => {
    const pk = signer?.publicKey ?? Keypair.generate().publicKey;
    const w = { publicKey: pk, signTransaction: async (t: any) => t, signAllTransactions: async (t: any) => t };
    const provider = new AnchorProvider(connection, w as any, { commitment: "confirmed" });
    return new MonvexClient(connection, provider, USDC_MINT, PROGRAM_ID);
  }, [connection, signer?.publicKey?.toBase58()]); // eslint-disable-line react-hooks/exhaustive-deps

  const pushToast = (t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [...ts.slice(-3), { ...t, id }]);
    return id;
  };
  const updateToast = (id: number, t: Partial<Toast>) => setToasts((ts) => ts.map((x) => (x.id === id ? { ...x, ...t } : x)));

  const send = useCallback(
    async (label: string, ixs: TransactionInstruction[], cu = 1_400_000) => {
      if (!signer) {
        pushToast({ kind: "err", text: "Connect a wallet or create a demo wallet first." });
        return null;
      }
      const id = pushToast({ kind: "pending", text: `${label}â€¦` });
      try {
        const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: cu }), ...ixs);
        tx.feePayer = signer.publicKey;
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
        tx.recentBlockhash = blockhash;
        const sim = await connection.simulateTransaction(tx);
        if (sim.value.err) {
          const d = decodeError({ logs: sim.value.logs ?? [], message: JSON.stringify(sim.value.err) });
          updateToast(id, { kind: "err", text: `${label}: ${d.message}`, detail: (sim.value.logs ?? []).slice(-6).join("\n") });
          return null;
        }
        const signed = await signer.signTransaction(tx);
        const sig = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: true });
        await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
        updateToast(id, { kind: "ok", text: `${label}: done`, sig });
        refresh();
        return sig;
      } catch (e) {
        const d = decodeError(e);
        updateToast(id, { kind: "err", text: `${label}: ${d.message}`, detail: d.logs?.slice(-6).join("\n") });
        return null;
      }
    },
    [signer, connection, refresh],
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
  const burnerSecret = useCallback(() => (burner ? JSON.stringify(Array.from(burner.secretKey)) : null), [burner]);

  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 15_000);
    return () => clearInterval(t);
  }, [refresh]);

  const value: Ctx = { connection, client, signer, mode, useBurner, forgetBurner, burnerSecret, send, toasts, dismiss: (id) => setToasts((ts) => ts.filter((t) => t.id !== id)), tick, refresh };
  return (
    <MonvexCtx.Provider value={value}>
      {children}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`} onClick={() => value.dismiss(t.id)}>
            <div>{t.text}</div>
            {t.sig && (
              <a href={explorerTx(t.sig)} target="_blank" rel="noreferrer">
                View transaction
              </a>
            )}
            {t.detail && <pre>{t.detail}</pre>}
          </div>
        ))}
      </div>
    </MonvexCtx.Provider>
  );
}

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ConnectionProvider endpoint={RPC_URL} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={[]} autoConnect>
        <WalletModalProvider>
          <Inner>{children}</Inner>
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
