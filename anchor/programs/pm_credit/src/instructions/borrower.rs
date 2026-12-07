use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, CloseAccount, Mint, Token, TokenAccount};
use pmc_risk as risk;

use super::{transfer_signed, transfer_user};
use crate::errors::PmcError;
use crate::events::*;
use crate::pm_amm::program::PmAmm;
use crate::state::{listing_status, position_status, Config, Listing, Phase, Pool, Position};
use crate::util::*;

// ---------------------------------------------------------------------------
// open_position
// ---------------------------------------------------------------------------

#[derive(Accounts)]
#[instruction(side: u8)]
pub struct OpenPosition<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(seeds = [SEED_LISTING, listing.market.as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    #[account(
        init, payer = owner, space = 8 + Position::INIT_SPACE,
        seeds = [SEED_POSITION, listing.key().as_ref(), owner.key().as_ref(), &[side]], bump
    )]
    pub position: Box<Account<'info, Position>>,
    /// CHECK: PDA that owns the position's token accounts and signs pm-AMM CPIs. No data.
    #[account(seeds = [SEED_CUSTODY, position.key().as_ref()], bump)]
    pub custody: UncheckedAccount<'info>,
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Box<Account<'info, Mint>>,
    #[account(address = listing.yes_mint)]
    pub yes_mint: Box<Account<'info, Mint>>,
    #[account(address = listing.no_mint)]
    pub no_mint: Box<Account<'info, Mint>>,
    #[account(init, payer = owner, associated_token::mint = usdc_mint, associated_token::authority = custody)]
    pub custody_usdc: Box<Account<'info, TokenAccount>>,
    #[account(init, payer = owner, associated_token::mint = yes_mint, associated_token::authority = custody)]
    pub custody_yes: Box<Account<'info, TokenAccount>>,
    #[account(init, payer = owner, associated_token::mint = no_mint, associated_token::authority = custody)]
    pub custody_no: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn open_position_handler(ctx: Context<OpenPosition>, side: u8) -> Result<()> {
    require!(side <= 1, PmcError::WrongSide);
    require!(!ctx.accounts.config.paused_all, PmcError::Paused);
    let now = Clock::get()?.unix_timestamp;
    let l = &ctx.accounts.listing;
    require!(
        l.status == listing_status::ACTIVE,
        PmcError::ListingNotActive
    );
    require!(
        l.phase(now) == Phase::BorrowOpen,
        PmcError::BorrowWindowClosed
    );
    let p = &mut ctx.accounts.position;
    p.owner = ctx.accounts.owner.key();
    p.listing = l.key();
    p.side = side;
    p.collateral = 0;
    p.debt_scaled = 0;
    p.opened_ts = now;
    p.last_action_ts = now;
    p.status = position_status::OPEN;
    p.bump = ctx.bumps.position;
    p.custody_bump = ctx.bumps.custody;
    emit!(PositionOpened {
        position: p.key(),
        owner: p.owner,
        listing: p.listing,
        side
    });
    Ok(())
}

// ---------------------------------------------------------------------------
// deposit_collateral
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct DepositCollateral<'info> {
    pub owner: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [SEED_LISTING, listing.market.as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    #[account(mut, has_one = owner, has_one = listing)]
    pub position: Box<Account<'info, Position>>,
    #[account(constraint = collateral_mint.key() == side_mint(&listing, position.side) @ PmcError::WrongSide)]
    pub collateral_mint: Box<Account<'info, Mint>>,
    #[account(mut, token::mint = collateral_mint, token::authority = owner)]
    pub owner_token: Box<Account<'info, TokenAccount>>,
    /// CHECK: custody PDA (seeds checked).
    #[account(seeds = [SEED_CUSTODY, position.key().as_ref()], bump = position.custody_bump)]
    pub custody: UncheckedAccount<'info>,
    #[account(mut, associated_token::mint = collateral_mint, associated_token::authority = custody)]
    pub custody_collateral: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

pub fn side_mint(l: &Listing, side: u8) -> Pubkey {
    if side == 0 {
        l.yes_mint
    } else {
        l.no_mint
    }
}

fn add_listing_collateral(l: &mut Listing, side: u8, delta: i128) -> Result<()> {
    let slot = if side == 0 {
        &mut l.collateral_yes
    } else {
        &mut l.collateral_no
    };
    let v = (*slot as i128)
        .checked_add(delta)
        .ok_or(error!(PmcError::MathOverflow))?;
    *slot = u64::try_from(v.max(0)).map_err(|_| error!(PmcError::MathOverflow))?;
    Ok(())
}

pub fn deposit_collateral_handler(ctx: Context<DepositCollateral>, amount: u64) -> Result<()> {
    require!(amount > 0, PmcError::NothingToDo);
    require!(!ctx.accounts.config.paused_all, PmcError::Paused);
    let now = Clock::get()?.unix_timestamp;
    let l = &mut ctx.accounts.listing;
    require!(
        l.status == listing_status::ACTIVE,
        PmcError::ListingNotActive
    );
    require!(
        matches!(l.phase(now), Phase::BorrowOpen | Phase::BorrowClosed),
        PmcError::ForceCloseWindow
    );
    let p = &mut ctx.accounts.position;
    require!(p.status == position_status::OPEN, PmcError::NothingToDo);
    require!(
        l.collateral_yes as u128 + l.collateral_no as u128 + amount as u128
            <= l.max_collateral as u128,
        PmcError::ListingCollateralCap
    );
    transfer_user(
        &ctx.accounts.token_program,
        ctx.accounts.owner_token.to_account_info(),
        ctx.accounts.custody_collateral.to_account_info(),
        ctx.accounts.owner.to_account_info(),
        amount,
    )?;
    p.collateral = p
        .collateral
        .checked_add(amount)
        .ok_or(error!(PmcError::MathOverflow))?;
    p.last_action_ts = now;
    add_listing_collateral(l, p.side, amount as i128)?;
    emit!(CollateralDeposited {
        position: p.key(),
        amount,
        collateral_after: p.collateral
    });
    Ok(())
}

// ---------------------------------------------------------------------------
// borrow
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct Borrow<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [SEED_POOL], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, address = pool.usdc_vault)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, seeds = [SEED_LISTING, listing.market.as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    #[account(mut, has_one = owner, has_one = listing)]
    pub position: Box<Account<'info, Position>>,
    /// CHECK: pm-AMM market; address pinned to the listing, layout checked in load_market.
    #[account(mut, address = listing.market)]
    pub market: UncheckedAccount<'info>,
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Box<Account<'info, Mint>>,
    #[account(init_if_needed, payer = owner, associated_token::mint = usdc_mint, associated_token::authority = owner)]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
    pub pm_amm_program: Program<'info, PmAmm>,
}

pub fn borrow_handler(ctx: Context<Borrow>, amount: u64) -> Result<()> {
    require!(amount > 0, PmcError::NothingToDo);
    let now = Clock::get()?.unix_timestamp;
    let cfg = &ctx.accounts.config;
    require!(!cfg.paused_all && !cfg.paused_borrow, PmcError::Paused);
    let params = cfg.params;

    {
        let l = &ctx.accounts.listing;
        require!(
            l.status == listing_status::ACTIVE,
            PmcError::ListingNotActive
        );
        require!(
            l.phase(now) == Phase::BorrowOpen,
            PmcError::BorrowWindowClosed
        );
    }

    let market_ai = ctx.accounts.market.to_account_info();
    accrue_market(&ctx.accounts.pm_amm_program.to_account_info(), &market_ai)?;
    let snap = fresh_snapshot(&load_market(&market_ai)?, now)?;

    let cash = ctx.accounts.vault.amount;
    let pool_ai = ctx.accounts.pool.to_account_info();
    let pool = &mut ctx.accounts.pool;
    accrue_pool(pool, cash, &params, now)?;
    let idx = pool.borrow_index;

    let l = &mut ctx.accounts.listing;
    let p = &mut ctx.accounts.position;
    require!(p.status == position_status::OPEN, PmcError::NothingToDo);
    let debt = rk(risk::debt_of(p.debt_scaled, idx))?;
    let new_debt = debt + amount as u128;
    require!(new_debt >= params.min_debt as u128, PmcError::Dust);

    let v = rk(risk::evaluate(
        p.side,
        p.collateral,
        snap.z_e9,
        l.ema_z_e9 as i128,
        snap.leff_bits,
        snap.tau,
        &params.risk(),
    ))?;
    require!(v.depth_ok, PmcError::DepthCapExceeded);
    require!(new_debt <= v.borrow_limit, PmcError::ExceedsBorrowLimit);

    let add = rk(risk::scaled_up(amount as u128, idx))?;
    let listing_debt_after = rk(risk::debt_of(l.debt_scaled + add, idx))?;
    require!(
        listing_debt_after <= l.max_debt as u128,
        PmcError::ListingDebtCap
    );
    let borrows_after = pool_borrows(pool)? + amount as u128;
    require!(
        borrows_after <= params.global_debt_cap as u128,
        PmcError::GlobalDebtCap
    );
    require!(
        amount <= cash.saturating_sub(pool.reserve),
        PmcError::PoolLiquidityLow
    );
    let util_after = risk::utilization_bps((cash - amount) as u128, borrows_after);
    require!(
        util_after <= params.max_util_bps as u128,
        PmcError::UtilizationTooHigh
    );

    p.debt_scaled += add;
    p.last_action_ts = now;
    l.debt_scaled += add;
    pool.total_borrow_scaled += add;
    // EMA moves only after valuation, so a same-transaction pump cannot raise this borrow's limit.
    l.ema_z_e9 = risk::ema_update(
        l.ema_z_e9 as i128,
        snap.z_e9,
        now - l.ema_ts,
        params.ema_tau_secs,
    ) as i64;
    l.ema_ts = now;

    let bump = pool.bump;
    let seeds: &[&[&[u8]]] = &[&[SEED_POOL, &[bump]]];
    transfer_signed(
        &ctx.accounts.token_program,
        ctx.accounts.vault.to_account_info(),
        ctx.accounts.owner_usdc.to_account_info(),
        pool_ai,
        seeds,
        amount,
    )?;
    emit!(Borrowed {
        position: p.key(),
        owner: p.owner,
        amount,
        debt_after: to_u64(new_debt)?,
        borrow_limit: to_u64(v.borrow_limit)?,
        liq_value: to_u64(v.liq_value)?,
    });
    Ok(())
}

// ---------------------------------------------------------------------------
// repay (anyone may repay any position)
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct Repay<'info> {
    pub payer: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [SEED_POOL], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, address = pool.usdc_vault)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, seeds = [SEED_LISTING, listing.market.as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    #[account(mut, has_one = listing)]
    pub position: Box<Account<'info, Position>>,
    #[account(mut, token::mint = config.usdc_mint, token::authority = payer)]
    pub payer_usdc: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

/// Remove `paid` from a position's debt; returns scaled amount removed.
pub fn reduce_debt(
    pool: &mut Pool,
    l: &mut Listing,
    p: &mut Position,
    paid: u128,
    debt: u128,
) -> Result<u128> {
    let remove = if paid >= debt {
        p.debt_scaled
    } else {
        rk(risk::scaled_down(paid, pool.borrow_index))?.min(p.debt_scaled)
    };
    p.debt_scaled -= remove;
    l.debt_scaled = l.debt_scaled.saturating_sub(remove);
    pool.total_borrow_scaled = pool.total_borrow_scaled.saturating_sub(remove);
    Ok(remove)
}

pub fn repay_handler(ctx: Context<Repay>, amount: u64) -> Result<()> {
    let params = ctx.accounts.config.params;
    let now = Clock::get()?.unix_timestamp;
    let cash = ctx.accounts.vault.amount;
    let pool = &mut ctx.accounts.pool;
    accrue_pool(pool, cash, &params, now)?;
    let p = &mut ctx.accounts.position;
    let debt = rk(risk::debt_of(p.debt_scaled, pool.borrow_index))?;
    let pay = (amount as u128).min(debt);
    require!(pay > 0, PmcError::NothingToDo);
    let pay64 = to_u64(pay)?;
    transfer_user(
        &ctx.accounts.token_program,
        ctx.accounts.payer_usdc.to_account_info(),
        ctx.accounts.vault.to_account_info(),
        ctx.accounts.payer.to_account_info(),
        pay64,
    )?;
    reduce_debt(pool, &mut ctx.accounts.listing, p, pay, debt)?;
    p.last_action_ts = now;
    let debt_after = rk(risk::debt_of(p.debt_scaled, pool.borrow_index))?;
    emit!(Repaid {
        position: p.key(),
        amount: pay64,
        debt_after: to_u64(debt_after)?
    });
    Ok(())
}

// ---------------------------------------------------------------------------
// withdraw_collateral
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct WithdrawCollateral<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [SEED_POOL], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(address = pool.usdc_vault)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, seeds = [SEED_LISTING, listing.market.as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    #[account(mut, has_one = owner, has_one = listing)]
    pub position: Box<Account<'info, Position>>,
    /// CHECK: pm-AMM market pinned to the listing.
    #[account(mut, address = listing.market)]
    pub market: UncheckedAccount<'info>,
    #[account(constraint = collateral_mint.key() == side_mint(&listing, position.side) @ PmcError::WrongSide)]
    pub collateral_mint: Box<Account<'info, Mint>>,
    /// CHECK: custody PDA (seeds checked).
    #[account(seeds = [SEED_CUSTODY, position.key().as_ref()], bump = position.custody_bump)]
    pub custody: UncheckedAccount<'info>,
    #[account(mut, associated_token::mint = collateral_mint, associated_token::authority = custody)]
    pub custody_collateral: Box<Account<'info, TokenAccount>>,
    #[account(init_if_needed, payer = owner, associated_token::mint = collateral_mint, associated_token::authority = owner)]
    pub owner_token: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
    pub pm_amm_program: Program<'info, PmAmm>,
}

pub fn withdraw_collateral_handler(ctx: Context<WithdrawCollateral>, amount: u64) -> Result<()> {
    require!(amount > 0, PmcError::NothingToDo);
    let params = ctx.accounts.config.params;
    let now = Clock::get()?.unix_timestamp;
    let cash = ctx.accounts.vault.amount;
    accrue_pool(&mut ctx.accounts.pool, cash, &params, now)?;
    let idx = ctx.accounts.pool.borrow_index;

    let p = &ctx.accounts.position;
    require!(amount <= p.collateral, PmcError::NothingToDo);
    let debt = rk(risk::debt_of(p.debt_scaled, idx))?;
    if debt > 0 {
        let l = &ctx.accounts.listing;
        require!(
            matches!(l.phase(now), Phase::BorrowOpen | Phase::BorrowClosed),
            PmcError::ForceCloseWindow
        );
        let market_ai = ctx.accounts.market.to_account_info();
        accrue_market(&ctx.accounts.pm_amm_program.to_account_info(), &market_ai)?;
        let snap = fresh_snapshot(&load_market(&market_ai)?, now)?;
        let after = p.collateral - amount;
        let v = rk(risk::evaluate(
            p.side,
            after,
            snap.z_e9,
            l.ema_z_e9 as i128,
            snap.leff_bits,
            snap.tau,
            &params.risk(),
        ))?;
        require!(debt <= v.borrow_limit, PmcError::ExceedsBorrowLimit);
    }

    let pkey = p.key();
    let cb = p.custody_bump;
    let seeds: &[&[&[u8]]] = &[&[SEED_CUSTODY, pkey.as_ref(), &[cb]]];
    transfer_signed(
        &ctx.accounts.token_program,
        ctx.accounts.custody_collateral.to_account_info(),
        ctx.accounts.owner_token.to_account_info(),
        ctx.accounts.custody.to_account_info(),
        seeds,
        amount,
    )?;
    let p = &mut ctx.accounts.position;
    p.collateral -= amount;
    p.last_action_ts = now;
    let side = p.side;
    let after = p.collateral;
    add_listing_collateral(&mut ctx.accounts.listing, side, -(amount as i128))?;
    emit!(CollateralWithdrawn {
        position: pkey,
        amount,
        collateral_after: after
    });
    Ok(())
}

// ---------------------------------------------------------------------------
// close_position
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct ClosePosition<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [SEED_LISTING, listing.market.as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    #[account(mut, close = owner, has_one = owner, has_one = listing)]
    pub position: Box<Account<'info, Position>>,
    /// CHECK: custody PDA (seeds checked).
    #[account(seeds = [SEED_CUSTODY, position.key().as_ref()], bump = position.custody_bump)]
    pub custody: UncheckedAccount<'info>,
    #[account(mut, token::authority = custody)]
    pub custody_usdc: Box<Account<'info, TokenAccount>>,
    #[account(mut, token::mint = listing.yes_mint, token::authority = custody)]
    pub custody_yes: Box<Account<'info, TokenAccount>>,
    #[account(mut, token::mint = listing.no_mint, token::authority = custody)]
    pub custody_no: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

pub fn close_position_handler(ctx: Context<ClosePosition>) -> Result<()> {
    let p = &ctx.accounts.position;
    require!(p.debt_scaled == 0, PmcError::DebtOutstanding);
    require!(p.collateral == 0, PmcError::CollateralOutstanding);
    let pkey = p.key();
    let cb = p.custody_bump;
    let seeds: &[&[&[u8]]] = &[&[SEED_CUSTODY, pkey.as_ref(), &[cb]]];
    for acc in [
        ctx.accounts.custody_usdc.to_account_info(),
        ctx.accounts.custody_yes.to_account_info(),
        ctx.accounts.custody_no.to_account_info(),
    ] {
        token::close_account(CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            CloseAccount {
                account: acc,
                destination: ctx.accounts.owner.to_account_info(),
                authority: ctx.accounts.custody.to_account_info(),
            },
            seeds,
        ))?;
    }
    Ok(())
}
