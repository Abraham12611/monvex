use anchor_lang::prelude::*;

#[error_code]
pub enum PmcError {
    #[msg("Signer is not allowed to do this")]
    Unauthorized,
    #[msg("Protocol is paused")]
    Paused,
    #[msg("Account is not a valid pm-AMM market for this listing")]
    InvalidMarket,
    #[msg("Market is resolved")]
    MarketResolved,
    #[msg("Market is attached to a multi-outcome group")]
    MarketAttachedToGroup,
    #[msg("Market collateral mint does not match the protocol USDC mint")]
    WrongCollateralMint,
    #[msg("Market life is too short for the requested windows")]
    MarketTooShort,
    #[msg("Listing is not active")]
    ListingNotActive,
    #[msg("Borrowing for this market has closed")]
    BorrowWindowClosed,
    #[msg("Market is in its forced-close window")]
    ForceCloseWindow,
    #[msg("Market has ended")]
    MarketEnded,
    #[msg("Market state is stale; accrue first")]
    StaleMarketState,
    #[msg("Collateral price is outside the allowed range")]
    PriceOutOfRange,
    #[msg("Amount exceeds the borrow limit")]
    ExceedsBorrowLimit,
    #[msg("Position is too large for the market depth")]
    DepthCapExceeded,
    #[msg("Listing collateral cap reached")]
    ListingCollateralCap,
    #[msg("Listing debt cap reached")]
    ListingDebtCap,
    #[msg("Global debt cap reached")]
    GlobalDebtCap,
    #[msg("Supply cap reached")]
    SupplyCap,
    #[msg("Pool does not have enough USDC")]
    PoolLiquidityLow,
    #[msg("Utilization would exceed the maximum")]
    UtilizationTooHigh,
    #[msg("Position is healthy and cannot be liquidated")]
    PositionHealthy,
    #[msg("Position still has debt")]
    DebtOutstanding,
    #[msg("Position still has collateral")]
    CollateralOutstanding,
    #[msg("Debt below the minimum")]
    Dust,
    #[msg("Liquidation proceeds below the EMA floor")]
    SlippageFloor,
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Invalid parameters")]
    InvalidParams,
    #[msg("Nothing to do")]
    NothingToDo,
    #[msg("Wrong mint for this position side")]
    WrongSide,
    #[msg("Market is not resolved")]
    NotResolved,
}

impl From<pmc_risk::RiskError> for PmcError {
    fn from(e: pmc_risk::RiskError) -> Self {
        match e {
            pmc_risk::RiskError::PriceOutOfRange => PmcError::PriceOutOfRange,
            pmc_risk::RiskError::Overflow => PmcError::MathOverflow,
            pmc_risk::RiskError::MarketEnded => PmcError::MarketEnded,
        }
    }
}
