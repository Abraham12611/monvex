/** Human-readable messages for pm_credit and pm-AMM errors (plan 01-product/04-ux-and-brand.md). */
export const PMC_ERROR_MESSAGES: Record<string, string> = {
  Unauthorized: "Your wallet is not allowed to do this.",
  Paused: "Monvex is paused right now. Repayments still work.",
  InvalidMarket: "This is not a valid pm-AMM market for this listing.",
  MarketResolved: "This market has already resolved.",
  MarketAttachedToGroup: "Multi-outcome markets are not supported.",
  WrongCollateralMint: "This market does not use the protocol's USDC.",
  MarketTooShort: "This market ends too soon to be listed.",
  ListingNotActive: "This market is winding down. You can still repay or withdraw.",
  BorrowWindowClosed: "Borrowing for this market has closed because it ends soon. You can still repay or withdraw.",
  ForceCloseWindow: "This market is in its closing window. Positions with debt are being closed.",
  MarketEnded: "This market has ended.",
  StaleMarketState: "The market changed while we prepared this. Please confirm again.",
  PriceOutOfRange: "The price is too close to 0 or 1 to lend against.",
  ExceedsBorrowLimit: "That is above your borrow limit. The limit changes with price and time.",
  DepthCapExceeded: "This position is too large for the market's depth.",
  ListingCollateralCap: "This market has reached its collateral cap.",
  ListingDebtCap: "This market has reached its borrowing cap.",
  GlobalDebtCap: "Monvex has reached its total borrowing cap.",
  SupplyCap: "The lending pool is full.",
  PoolLiquidityLow: "The pool does not have enough USDC right now.",
  UtilizationTooHigh: "The pool is almost fully lent out. Try a smaller amount.",
  PositionHealthy: "This position is healthy, so it cannot be liquidated.",
  DebtOutstanding: "Repay the debt first.",
  CollateralOutstanding: "Withdraw the collateral first.",
  Dust: "Amount is below the minimum.",
  SlippageFloor: "The pool price is far below its recent average; liquidation is paused to protect the borrower.",
  MathOverflow: "The numbers are out of range.",
  InvalidParams: "Invalid parameters.",
  NothingToDo: "Nothing to do.",
  WrongSide: "Wrong token for this position.",
  NotResolved: "The market has not resolved yet.",
  // pm-AMM
  SlippageExceeded: "The price moved. Please try again.",
  MarketExpired: "This market has expired.",
  InsufficientVault: "The pm-AMM pool cannot pay this out right now. Try a smaller amount.",
};

export function decodeError(e: unknown): { code?: string; message: string; logs?: string[] } {
  const anyE = e as any;
  const logs: string[] | undefined = anyE?.logs ?? anyE?.transactionLogs ?? anyE?.simulationResponse?.logs;
  let code: string | undefined = anyE?.error?.errorCode?.code;
  const text = [String(anyE?.message ?? ""), ...(logs ?? [])].join("\n");
  if (!code) {
    const m = text.match(/Error Code: (\w+)/);
    if (m) code = m[1];
  }
  if (!code) {
    for (const k of Object.keys(PMC_ERROR_MESSAGES)) if (text.includes(k)) code = k;
  }
  const message = (code && PMC_ERROR_MESSAGES[code]) || (anyE?.message ? String(anyE.message).split("\n")[0] : "Transaction failed.");
  return { code, message, logs };
}
