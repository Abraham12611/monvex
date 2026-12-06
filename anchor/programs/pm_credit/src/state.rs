use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, InitSpace, PartialEq, Eq)]
pub struct Params {
    // risk
    pub max_ltv_bps: u16,
    pub liq_ltv_bps: u16,
    pub k_x100: u16,
    pub horizon_secs: u32,
    pub jump_bps: u16,
    pub max_depth_bps: u16,
    pub price_min_bps: u16,
    pub max_liq_slippage_bps: u16,
    // incentives
    pub liq_bonus_bps: u16,
    pub maturity_tip_bps: u16,
    // interest
    pub base_apr_bps: u16,
    pub slope1_bps: u16,
    pub slope2_bps: u16,
    pub kink_bps: u16,
    pub reserve_factor_bps: u16,
    pub max_util_bps: u16,
    // limits
    pub ema_tau_secs: u32,
    pub min_debt: u64,
    pub global_debt_cap: u64,
    pub supply_cap: u64,
}

impl Params {
    pub fn risk(&self) -> pmc_risk::RiskParams {
        pmc_risk::RiskParams {
            max_ltv_bps: self.max_ltv_bps,
            liq_ltv_bps: self.liq_ltv_bps,
            k_x100: self.k_x100,
            horizon_secs: self.horizon_secs,
            jump_bps: self.jump_bps,
            max_depth_bps: self.max_depth_bps,
            price_min_bps: self.price_min_bps,
        }
    }
    pub fn rate(&self) -> pmc_risk::RateParams {
        pmc_risk::RateParams {
            base_apr_bps: self.base_apr_bps,
            slope1_bps: self.slope1_bps,
            slope2_bps: self.slope2_bps,
            kink_bps: self.kink_bps,
        }
    }
    pub fn validate(&self) -> bool {
        self.max_ltv_bps > 0
            && self.max_ltv_bps < self.liq_ltv_bps
            && self.liq_ltv_bps <= 9_500
            && self.k_x100 >= 100
            && self.horizon_secs >= 60
            && self.jump_bps < 5_000
            && self.max_depth_bps > 0
            && self.max_depth_bps <= 5_000
            && self.price_min_bps >= 10
            && self.price_min_bps <= 2_000
            && self.max_liq_slippage_bps <= 5_000
            && self.liq_bonus_bps <= 1_000
            && self.maturity_tip_bps <= 500
            && self.kink_bps > 0
            && self.kink_bps < 10_000
            && self.reserve_factor_bps <= 5_000
            && self.max_util_bps <= 10_000
            && self.ema_tau_secs >= 10
    }
}

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub guardian: Pubkey,
    pub usdc_mint: Pubkey,
    pub params: Params,
    pub paused_borrow: bool,
    pub paused_all: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Pool {
    pub usdc_vault: Pubkey,
    pub share_mint: Pubkey,
    pub total_borrow_scaled: u128,
    pub borrow_index: u128,
    pub last_accrual_ts: i64,
    /// Insurance carved out of the vault balance (not lender assets).
    pub reserve: u64,
    /// Lifetime bad debt charged to lenders after the reserve.
    pub bad_debt: u64,
    pub total_interest: u64,
    pub bump: u8,
    pub vault_bump: u8,
    pub mint_bump: u8,
}

pub mod listing_status {
    pub const ACTIVE: u8 = 0;
    pub const WIND_DOWN: u8 = 1;
    pub const CLOSED: u8 = 2;
}

#[account]
#[derive(InitSpace)]
pub struct Listing {
    pub market: Pubkey,
    pub yes_mint: Pubkey,
    pub no_mint: Pubkey,
    pub pm_vault: Pubkey,
    pub market_authority: Pubkey,
    pub end_ts: i64,
    pub status: u8,
    pub borrow_cutoff_secs: u32,
    pub force_close_secs: u32,
    pub max_collateral: u64,
    pub max_debt: u64,
    pub collateral_yes: u64,
    pub collateral_no: u64,
    pub debt_scaled: u128,
    /// EMA of the pm-AMM quantile z (P_yes = Phi(z)), scaled 1e9.
    pub ema_z_e9: i64,
    pub ema_ts: i64,
    pub bump: u8,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Phase {
    BorrowOpen,
    BorrowClosed,
    ForceClose,
    Ended,
}

impl Listing {
    pub fn phase(&self, now: i64) -> Phase {
        if now >= self.end_ts {
            Phase::Ended
        } else if now >= self.end_ts - self.force_close_secs as i64 {
            Phase::ForceClose
        } else if now >= self.end_ts - self.borrow_cutoff_secs as i64 {
            Phase::BorrowClosed
        } else {
            Phase::BorrowOpen
        }
    }
    /// True when positions may be closed by anyone without being unhealthy.
    pub fn maturity_open(&self, now: i64) -> bool {
        self.status != listing_status::ACTIVE || self.phase(now) == Phase::ForceClose
    }
}

pub mod position_status {
    pub const OPEN: u8 = 0;
    pub const LIQUIDATED: u8 = 1;
    pub const MATURITY_CLOSED: u8 = 2;
    pub const SETTLED: u8 = 3;
}

#[account]
#[derive(InitSpace)]
pub struct Position {
    pub owner: Pubkey,
    pub listing: Pubkey,
    /// 0 = YES collateral, 1 = NO collateral.
    pub side: u8,
    pub collateral: u64,
    pub debt_scaled: u128,
    pub opened_ts: i64,
    pub last_action_ts: i64,
    pub status: u8,
    pub bump: u8,
    pub custody_bump: u8,
}
