//! Monvex `pm_credit`: borrow USDC against pm-AMM YES/NO positions.
//!
//! Spec: plan/02-architecture/02-onchain-program.md and 03-risk-engine.md.
//! Risk math lives in the pure-Rust crate `pmc-risk` (bit-exact with risk-sim/int_model.py).

use anchor_lang::prelude::*;

declare_id!("4LFeZaPt9HTiMHTCmbwE9D1K6RmuTP32Bsr4Cx6um44f");

// Typed CPI into pm-AMM, generated from anchor/idls/pm_amm.json (from @pm-amm/sdk 0.2.0).
declare_program!(pm_amm);

pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;
pub mod util;

pub use instructions::*;
pub use state::Params;

#[program]
pub mod pm_credit {
    use super::*;

    // ---- admin ----
    pub fn init_config(ctx: Context<InitConfig>, params: Params, guardian: Pubkey) -> Result<()> {
        instructions::admin::init_config_handler(ctx, params, guardian)
    }
    pub fn init_pool(ctx: Context<InitPool>) -> Result<()> {
        instructions::admin::init_pool_handler(ctx)
    }
    pub fn set_params(ctx: Context<AdminOnly>, params: Params) -> Result<()> {
        instructions::admin::set_params_handler(ctx, params)
    }
    pub fn set_flags(
        ctx: Context<AdminOrGuardian>,
        paused_borrow: bool,
        paused_all: bool,
    ) -> Result<()> {
        instructions::admin::set_flags_handler(ctx, paused_borrow, paused_all)
    }
    pub fn list_market(
        ctx: Context<ListMarket>,
        borrow_cutoff_secs: u32,
        force_close_secs: u32,
        max_collateral: u64,
        max_debt: u64,
    ) -> Result<()> {
        instructions::admin::list_market_handler(
            ctx,
            borrow_cutoff_secs,
            force_close_secs,
            max_collateral,
            max_debt,
        )
    }
    pub fn set_listing(
        ctx: Context<SetListing>,
        status: u8,
        max_collateral: u64,
        max_debt: u64,
    ) -> Result<()> {
        instructions::admin::set_listing_handler(ctx, status, max_collateral, max_debt)
    }

    // ---- lender ----
    pub fn supply(ctx: Context<Supply>, amount: u64) -> Result<()> {
        instructions::lender::supply_handler(ctx, amount)
    }
    pub fn withdraw(ctx: Context<Withdraw>, shares: u64) -> Result<()> {
        instructions::lender::withdraw_handler(ctx, shares)
    }

    // ---- borrower ----
    pub fn open_position(ctx: Context<OpenPosition>, side: u8) -> Result<()> {
        instructions::borrower::open_position_handler(ctx, side)
    }
    pub fn deposit_collateral(ctx: Context<DepositCollateral>, amount: u64) -> Result<()> {
        instructions::borrower::deposit_collateral_handler(ctx, amount)
    }
    pub fn borrow(ctx: Context<Borrow>, amount: u64) -> Result<()> {
        instructions::borrower::borrow_handler(ctx, amount)
    }
    pub fn repay(ctx: Context<Repay>, amount: u64) -> Result<()> {
        instructions::borrower::repay_handler(ctx, amount)
    }
    pub fn withdraw_collateral(ctx: Context<WithdrawCollateral>, amount: u64) -> Result<()> {
        instructions::borrower::withdraw_collateral_handler(ctx, amount)
    }
    pub fn close_position(ctx: Context<ClosePosition>) -> Result<()> {
        instructions::borrower::close_position_handler(ctx)
    }

    // ---- keeper (permissionless) ----
    pub fn poke(ctx: Context<Poke>) -> Result<()> {
        instructions::keeper::poke_handler(ctx)
    }
    pub fn liquidate(ctx: Context<Liquidate>, amount: u64, min_output: u64) -> Result<()> {
        instructions::keeper::liquidate_handler(ctx, amount, min_output)
    }
    pub fn settle_resolved(ctx: Context<SettleResolved>) -> Result<()> {
        instructions::keeper::settle_resolved_handler(ctx)
    }
}
