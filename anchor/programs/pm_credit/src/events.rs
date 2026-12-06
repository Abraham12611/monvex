use anchor_lang::prelude::*;

#[event]
pub struct ListingCreated {
    pub listing: Pubkey,
    pub market: Pubkey,
    pub end_ts: i64,
}

#[event]
pub struct Supplied {
    pub owner: Pubkey,
    pub amount: u64,
    pub shares: u64,
}

#[event]
pub struct Withdrawn {
    pub owner: Pubkey,
    pub amount: u64,
    pub shares: u64,
}

#[event]
pub struct PositionOpened {
    pub position: Pubkey,
    pub owner: Pubkey,
    pub listing: Pubkey,
    pub side: u8,
}

#[event]
pub struct CollateralDeposited {
    pub position: Pubkey,
    pub amount: u64,
    pub collateral_after: u64,
}

#[event]
pub struct Borrowed {
    pub position: Pubkey,
    pub owner: Pubkey,
    pub amount: u64,
    pub debt_after: u64,
    pub borrow_limit: u64,
    pub liq_value: u64,
}

#[event]
pub struct Repaid {
    pub position: Pubkey,
    pub amount: u64,
    pub debt_after: u64,
}

#[event]
pub struct CollateralWithdrawn {
    pub position: Pubkey,
    pub amount: u64,
    pub collateral_after: u64,
}

#[event]
pub struct Liquidated {
    pub position: Pubkey,
    pub liquidator: Pubkey,
    /// 0 = unhealthy, 1 = maturity / wind-down
    pub reason: u8,
    pub amount_sold: u64,
    pub proceeds: u64,
    pub incentive: u64,
    pub debt_paid: u64,
    pub returned: u64,
    pub remaining_debt: u64,
}

#[event]
pub struct BadDebt {
    pub position: Pubkey,
    pub shortfall: u64,
    pub from_reserve: u64,
    pub from_lenders: u64,
}

#[event]
pub struct SettledResolved {
    pub position: Pubkey,
    pub proceeds: u64,
    pub debt_paid: u64,
    pub returned: u64,
}

#[event]
pub struct MarketPoked {
    pub listing: Pubkey,
    pub z_spot_e9: i64,
    pub ema_z_e9: i64,
}
