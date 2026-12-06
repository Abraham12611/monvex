import { ComputeBudgetProgram, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";

/** True if the instructions fit in one legacy transaction (with a compute-budget ix). */
export function fitsOneTx(ixs: TransactionInstruction[], payer: PublicKey): boolean {
  try {
    const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), ...ixs);
    tx.feePayer = payer;
    tx.recentBlockhash = "11111111111111111111111111111111";
    return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).length <= 1232;
  } catch {
    return false;
  }
}
