# User journeys

## J1. Judge path (must work in under 90 s)

1. Open the landing page. Headline: "The best price for your exact size, on every Solana prediction market." A live ticker shows one matched event with prices on 3–4 venues.
2. Click **Compare**. The catalog lists matched events with venue logos and the current best YES/NO price.
3. Open "BTC above $X on <date>". The quote panel defaults to $20 YES.
4. The table shows each venue: contracts, average price, fee, impact, status. pm-AMM and Jupiter rows have a **Trade** button; DFlow shows "Needs Proof KYC" with a link; Pascal shows "Quote only".
5. The rules diff box shows, for example, "Polymarket: Binance BTC/USDT 1m close at 12:00 ET. Kalshi: CF Benchmarks RTI average 15:59–16:00 ET."
6. Connect wallet → **Trade on pm-AMM** → sign → toast with explorer link within ~2 s.
7. Portfolio shows the new position with venue, cost and current best exit.

Fallback if the judge has no funded mainnet wallet: a recorded video plus an explorer link list of real routed trades on the landing page ("Recent Averon trades").

## J2. Trader compares and buys on Jupiter

1. Search "Fed" → matched event (Polymarket via Jupiter + Kalshi via DFlow + pm-AMM mirror).
2. Enter $100 NO. Jupiter is best after fees for this size.
3. Trade → Averon asks Jupiter for an unsigned transaction **from the user's browser**, the wallet signs, Averon submits through Jupiter `/execute`.
4. Averon polls order status (`created → filled`) and shows the fill price against the quote.
5. If the region is blocked, Jupiter returns `unsupported_region`; Averon shows the venue's message and the next best venue. It does not retry from another region.

## J3. Size trader sees the split (v1.1)

1. Enter $1,000 YES. The book venue's average price climbs with size.
2. Averon shows "Split: $640 on Jupiter + $360 on pm-AMM saves $4.10 vs best single venue". Two transactions, pm-AMM first (atomic), Jupiter second (async).
3. If the second leg fails, the first leg stands and the UI says so plainly.

## J4. Rules-diff warning stops a bad trade

1. The cheapest YES is on a venue whose market resolves on a different source and a day later.
2. The row carries an amber "Different rules" chip. Hover shows the diff. The best-price highlight moves to the cheapest venue with **equivalent** rules unless the user ticks "include non-equivalent".

## J5. Operator creates a mirror market

1. Admin script picks a matched event, reads the book mid-price, creates a pm-AMM market with that initial price, the event's end time and a $40 seed.
2. The mirror market is added to the catalog. Its 50% creator fee accrues to the operator wallet.
3. Before expiry, the operator resolves the mirror market from the source named in the rules (manual in v1, documented).
