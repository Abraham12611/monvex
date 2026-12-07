import { jupiterFee, pascalFee, polymarketFee, rank, walkBook, type FeeSchedule, type Quote, type Side, type VenueId } from "@/core/quote";
import { quotePmAmm, type PmAmmState } from "@/core/pmamm";
import type { CatalogMarket } from "./catalog";
import type { BookSnap } from "./venues";

export type VenueRow = {
  venue: VenueId;
  name: string;
  settles: string;
  onSolana: boolean;
  network: "mainnet" | "devnet";
  feeText: string;
  quote: Quote | null;
  error?: string;
  minUsd?: number;
  url?: string | null;
  tradeable: "in-app" | "link" | "reference";
  note?: string;
};

export const VENUE_META: Record<VenueId, { name: string; color: string }> = {
  pascal: { name: "Pascal", color: "#8B7CFF" },
  jupiter: { name: "Jupiter Predict", color: "#F5B93D" },
  polymarket: { name: "Polymarket", color: "#6B8AFF" },
  pmamm: { name: "pm-AMM", color: "#3DF5B0" },
};

export function feeSchedule(m: CatalogMarket): FeeSchedule {
  return { feesEnabled: m.polymarket.feesEnabled, rate: m.polymarket.feeRate, exponent: m.polymarket.feeExponent };
}

export function buildRows(m: CatalogMarket, side: Side, budget: number, jup: BookSnap | null, pas: BookSnap | null, mirror: PmAmmState | null, nowTs: number): VenueRow[] {
  const fs = feeSchedule(m);
  const pmFeeText = fs.feesEnabled ? `${fs.rate}·(p(1−p))${fs.exponent === 1 ? "" : `^${fs.exponent}`}` : "none on this market";
  const rows: VenueRow[] = [];
  rows.push({
    venue: "pascal", name: "Pascal", settles: "Polymarket's resolution", onSolana: true, network: "mainnet",
    feeText: `${(m.pascal.takerFeeRate * 100).toFixed(0)}%·p(1−p) per contract`,
    quote: pas && pas.asks[side].length ? walkBook("pascal", side, pas.asks[side], pascalFee(m.pascal.takerFeeRate), budget) : null,
    error: pas?.error, url: m.pascal.url, tradeable: "link", note: "Deposit USDC to Pascal first",
  });
  rows.push({
    venue: "jupiter", name: "Jupiter Predict", settles: "Polymarket", onSolana: true, network: "mainnet",
    feeText: `Polymarket ${pmFeeText} + 2% of trade value`,
    quote: jup && jup.asks[side].length ? walkBook("jupiter", side, jup.asks[side], jupiterFee(fs), budget, { roundFeeToCent: true }) : null,
    error: jup?.error, minUsd: 5, url: m.jupiter.url, tradeable: "link", note: "Not available from US, KR or AU",
  });
  rows.push({
    venue: "polymarket", name: "Polymarket direct", settles: "Polymarket", onSolana: false, network: "mainnet",
    feeText: `${pmFeeText}`,
    quote: jup && jup.asks[side].length ? walkBook("polymarket", side, jup.asks[side], polymarketFee(fs), budget) : null,
    error: jup?.error, url: m.polymarket.url, tradeable: "reference", note: "Polygon: needs bridging from Solana. Same book Jupiter routes to.",
  });
  if (m.mirror) {
    rows.push({
      venue: "pmamm", name: "pm-AMM mirror", settles: "Averon, following Polymarket", onSolana: true, network: "devnet",
      feeText: "2% of the USDC leg", quote: mirror && !mirror.resolved && nowTs < mirror.endTs ? quotePmAmm(mirror, side, budget, nowTs) : null,
      url: null, tradeable: "in-app", note: "Test market on devnet, seeded at the Polymarket price",
    });
  }
  return rows;
}

/** Best venue among mainnet Solana venues that can fill (Pascal, Jupiter). Reference and devnet rows are shown but not ranked. */
export function rankRows(rows: VenueRow[], budget: number) {
  const eligible = rows.filter((r) => r.onSolana && r.network === "mainnet" && r.quote && r.quote.contracts > 0 && (!r.minUsd || budget >= r.minUsd));
  return rank(eligible.map((r) => r.quote!));
}
