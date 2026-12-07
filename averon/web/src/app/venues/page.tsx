import { VENUE_META } from "@/lib/quotes";

const VENUES = [
  {
    id: "pascal" as const,
    what: "A non-custodial order book on Solana. USDC collateral sits in a Solana program; an off-chain matching engine settles trades on-chain.",
    fee: "Taker pays taker_fee_rate × p × (1 − p) per contract, 2% by default. Makers get 25% back.",
    settle: "Markets that reference Polymarket settle to Polymarket's resolution.",
    read: "GET data.pascal.trade/api/v1/markets and /api/v1/books (public, CORS-enabled).",
    trade: "Deposit USDC to Pascal, then trade on app.pascal.trade. Averon links to the market.",
  },
  {
    id: "jupiter" as const,
    what: "Jupiter's prediction app. Most markets are Polymarket's, bought from a Solana wallet in JupUSD or USDC and filled by Jupiter's keeper network.",
    fee: "Polymarket's platform fee (rate × (p(1−p))^exponent per contract, from the market's fee schedule) plus a 2% Jupiter builder fee on trade value, rounded up to the cent.",
    settle: "Polymarket.",
    read: "GET api.jup.ag/prediction/v1/orderbook/{marketId} (keyless, 0.5 requests per second, called from your browser).",
    trade: "$5 minimum. Not available from US, South Korea or Australia. Averon links to the event on jup.ag.",
  },
  {
    id: "polymarket" as const,
    what: "The largest prediction market, on Polygon. Shown as a reference: it is the same book Jupiter routes to, without Jupiter's builder fee.",
    fee: "rate × (p(1−p))^exponent per contract on markets with fees enabled; some categories have no fee.",
    settle: "Polymarket (UMA oracle).",
    read: "Fee schedules from gamma-api.polymarket.com; book via Jupiter.",
    trade: "Needs funds on Polygon. Not ranked by Averon because it does not settle on Solana.",
  },
  {
    id: "pmamm" as const,
    what: "PREDICT's implementation of Paradigm's pm-AMM on Solana. Prices come from on-chain reserves: P = Φ((y − x) / L_eff), and liquidity decays as √(T − t).",
    fee: "2% of the USDC leg, split between the protocol and the market creator.",
    settle: "Averon's mirror markets are resolved by the Averon operator following Polymarket's result.",
    read: "Market account over Solana RPC; quotes use the closed-form swap, the same math as @pm-amm/sdk.",
    trade: "In-app on devnet with test USDC, one atomic transaction tagged with an Averon memo.",
  },
];

export default function Venues() {
  return (
    <div>
      <div className="eyebrow">Venues & fees</div>
      <h1>How Averon reads each venue</h1>
      <p className="lead">Every number on a quote comes from one of these sources and one of these fee formulas.</p>
      <div className="grid2" style={{ marginTop: 24, gridTemplateColumns: "1fr 1fr" }}>
        {VENUES.map((v) => (
          <div key={v.id} className="card">
            <div className="vname" style={{ marginBottom: 12 }}>
              <span className="dot" style={{ background: VENUE_META[v.id].color }} />
              <h3>{VENUE_META[v.id].name}</h3>
            </div>
            <p className="muted" style={{ marginTop: 0 }}>{v.what}</p>
            <div className="kv"><span>Fee</span><span style={{ maxWidth: 360, textAlign: "right" }}>{v.fee}</span></div>
            <div className="kv"><span>Settles on</span><span style={{ maxWidth: 360, textAlign: "right" }}>{v.settle}</span></div>
            <div className="kv"><span>Data</span><span style={{ maxWidth: 360, textAlign: "right" }} className="small">{v.read}</span></div>
            <div className="kv"><span>Trading</span><span style={{ maxWidth: 360, textAlign: "right" }} className="small">{v.trade}</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}
