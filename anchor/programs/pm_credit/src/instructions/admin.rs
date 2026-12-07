use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::errors::PmcError;
use crate::events::ListingCreated;
use crate::pm_amm::program::PmAmm;
use crate::state::{listing_status, Config, Listing, Params, Pool};
use crate::util::*;

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [SEED_CONFIG], bump)]
    pub config: Box<Account<'info, Config>>,
    pub usdc_mint: Box<Account<'info, Mint>>,
    pub system_program: Program<'info, System>,
}

pub fn init_config_handler(
    ctx: Context<InitConfig>,
    params: Params,
    guardian: Pubkey,
) -> Result<()> {
    require!(params.validate(), PmcError::InvalidParams);
    let c = &mut ctx.accounts.config;
    c.admin = ctx.accounts.admin.key();
    c.guardian = guardian;
    c.usdc_mint = ctx.accounts.usdc_mint.key();
    c.params = params;
    c.paused_borrow = false;
    c.paused_all = false;
    c.bump = ctx.bumps.config;
    Ok(())
}

#[derive(Accounts)]
pub struct InitPool<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump, has_one = admin, has_one = usdc_mint)]
    pub config: Box<Account<'info, Config>>,
    #[account(init, payer = admin, space = 8 + Pool::INIT_SPACE, seeds = [SEED_POOL], bump)]
    pub pool: Box<Account<'info, Pool>>,
    pub usdc_mint: Box<Account<'info, Mint>>,
    #[account(init, payer = admin, seeds = [SEED_VAULT], bump, token::mint = usdc_mint, token::authority = pool)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(init, payer = admin, seeds = [SEED_SHARES], bump, mint::decimals = 6, mint::authority = pool)]
    pub share_mint: Box<Account<'info, Mint>>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn init_pool_handler(ctx: Context<InitPool>) -> Result<()> {
    let p = &mut ctx.accounts.pool;
    p.usdc_vault = ctx.accounts.vault.key();
    p.share_mint = ctx.accounts.share_mint.key();
    p.total_borrow_scaled = 0;
    p.borrow_index = pmc_risk::INDEX_SCALE;
    p.last_accrual_ts = Clock::get()?.unix_timestamp;
    p.reserve = 0;
    p.bad_debt = 0;
    p.total_interest = 0;
    p.bump = ctx.bumps.pool;
    p.vault_bump = ctx.bumps.vault;
    p.mint_bump = ctx.bumps.share_mint;
    Ok(())
}

#[derive(Accounts)]
pub struct AdminOnly<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [SEED_CONFIG], bump = config.bump, has_one = admin)]
    pub config: Box<Account<'info, Config>>,
}

/// SIMPLIFIED (cut line 4): parameters change immediately; no timelock queue. Disclosed.
pub fn set_params_handler(ctx: Context<AdminOnly>, params: Params) -> Result<()> {
    require!(params.validate(), PmcError::InvalidParams);
    ctx.accounts.config.params = params;
    Ok(())
}

#[derive(Accounts)]
pub struct AdminOrGuardian<'info> {
    pub signer: Signer<'info>,
    #[account(mut, seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
}

/// Admin may set any flags. Guardian may only pause (never unpause).
pub fn set_flags_handler(
    ctx: Context<AdminOrGuardian>,
    paused_borrow: bool,
    paused_all: bool,
) -> Result<()> {
    let c = &mut ctx.accounts.config;
    let s = ctx.accounts.signer.key();
    if s == c.admin {
        c.paused_borrow = paused_borrow;
        c.paused_all = paused_all;
    } else if s == c.guardian {
        require!(paused_borrow || !c.paused_borrow, PmcError::Unauthorized);
        require!(paused_all || !c.paused_all, PmcError::Unauthorized);
        c.paused_borrow = paused_borrow;
        c.paused_all = paused_all;
    } else {
        return err!(PmcError::Unauthorized);
    }
    Ok(())
}

#[derive(Accounts)]
pub struct ListMarket<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump, has_one = admin)]
    pub config: Box<Account<'info, Config>>,
    #[account(init, payer = admin, space = 8 + Listing::INIT_SPACE, seeds = [SEED_LISTING, market.key().as_ref()], bump)]
    pub listing: Box<Account<'info, Listing>>,
    /// CHECK: owner and layout validated in the handler (load_market).
    #[account(mut)]
    pub market: UncheckedAccount<'info>,
    pub pm_amm_program: Program<'info, PmAmm>,
    pub system_program: Program<'info, System>,
}

pub fn list_market_handler(
    ctx: Context<ListMarket>,
    borrow_cutoff_secs: u32,
    force_close_secs: u32,
    max_collateral: u64,
    max_debt: u64,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    require!(
        force_close_secs >= 60 && force_close_secs < borrow_cutoff_secs,
        PmcError::InvalidParams
    );

    let market_ai = ctx.accounts.market.to_account_info();
    accrue_market(&ctx.accounts.pm_amm_program.to_account_info(), &market_ai)?;
    let m = load_market(&market_ai)?;
    require!(!m.resolved, PmcError::MarketResolved);
    require!(m.l_zero > 0, PmcError::InvalidMarket);
    require_keys_eq!(m.group, Pubkey::default(), PmcError::MarketAttachedToGroup);
    require_keys_eq!(
        m.collateral_mint,
        ctx.accounts.config.usdc_mint,
        PmcError::WrongCollateralMint
    );
    require!(
        m.end_ts - now > borrow_cutoff_secs as i64 + 300,
        PmcError::MarketTooShort
    );
    let snap = fresh_snapshot(&m, now)?;

    let l = &mut ctx.accounts.listing;
    l.market = market_ai.key();
    l.yes_mint = m.yes_mint;
    l.no_mint = m.no_mint;
    l.pm_vault = m.vault;
    l.market_authority = m.authority;
    l.end_ts = m.end_ts;
    l.status = listing_status::ACTIVE;
    l.borrow_cutoff_secs = borrow_cutoff_secs;
    l.force_close_secs = force_close_secs;
    l.max_collateral = max_collateral;
    l.max_debt = max_debt;
    l.collateral_yes = 0;
    l.collateral_no = 0;
    l.debt_scaled = 0;
    l.ema_z_e9 = snap.z_e9 as i64;
    l.ema_ts = now;
    l.bump = ctx.bumps.listing;
    emit!(ListingCreated {
        listing: l.key(),
        market: l.market,
        end_ts: l.end_ts
    });
    Ok(())
}

#[derive(Accounts)]
pub struct SetListing<'info> {
    pub signer: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [SEED_LISTING, listing.market.as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
}

/// Admin may set anything. Guardian may only wind down/close and lower caps.
pub fn set_listing_handler(
    ctx: Context<SetListing>,
    status: u8,
    max_collateral: u64,
    max_debt: u64,
) -> Result<()> {
    require!(status <= listing_status::CLOSED, PmcError::InvalidParams);
    let s = ctx.accounts.signer.key();
    let c = &ctx.accounts.config;
    let l = &mut ctx.accounts.listing;
    if s == c.guardian && s != c.admin {
        require!(
            status != listing_status::ACTIVE || l.status == listing_status::ACTIVE,
            PmcError::Unauthorized
        );
        require!(
            max_collateral <= l.max_collateral && max_debt <= l.max_debt,
            PmcError::Unauthorized
        );
    } else {
        require_keys_eq!(s, c.admin, PmcError::Unauthorized);
    }
    l.status = status;
    l.max_collateral = max_collateral;
    l.max_debt = max_debt;
    Ok(())
}
