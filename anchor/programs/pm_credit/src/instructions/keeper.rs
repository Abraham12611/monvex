use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{Mint, Token, TokenAccount};
use pmc_risk as risk;

use super::borrower::reduce_debt;
use super::transfer_signed;
use crate::errors::PmcError;
use crate::events::*;
use crate::pm_amm;
use crate::pm_amm::program::PmAmm;
use crate::state::{position_status, Config, Listing, Phase, Pool, Position};
use crate::util::*;

// ---------------------------------------------------------------------------
// poke: refresh pm-AMM accrual and the listing EMA (permissionless)
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct Poke<'info> {
    #[account(seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [SEED_LISTING, listing.market.as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    /// CHECK: pm-AMM market pinned to the listing.
    #[account(mut, address = listing.market)]
    pub market: UncheckedAccount<'info>,
    pub pm_amm_program: Program<'info, PmAmm>,
}

pub fn poke_handler(ctx: Context<Poke>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let market_ai = ctx.accounts.market.to_account_info();
    accrue_market(&ctx.accounts.pm_amm_program.to_account_info(), &market_ai)?;
    let snap = fresh_snapshot(&load_market(&market_ai)?, now)?;
    let l = &mut ctx.accounts.listing;
    l.ema_z_e9 = risk::ema_update(
        l.ema_z_e9 as i128,
        snap.z_e9,
        now - l.ema_ts,
        ctx.accounts.config.params.ema_tau_secs,
    ) as i64;
    l.ema_ts = now;
    emit!(MarketPoked {
        listing: l.key(),
        z_spot_e9: snap.z_e9 as i64,
        ema_z_e9: l.ema_z_e9
    });
    Ok(())
}

// ---------------------------------------------------------------------------
// liquidate: sell collateral into the same pm-AMM pool (permissionless)
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct Liquidate<'info> {
    #[account(mut)]
    pub liquidator: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [SEED_POOL], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, address = pool.usdc_vault)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, seeds = [SEED_LISTING, listing.market.as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    #[account(mut, has_one = listing, has_one = owner)]
    pub position: Box<Account<'info, Position>>,
    /// CHECK: position owner; receives any remainder.
    pub owner: UncheckedAccount<'info>,
    /// CHECK: pm-AMM market pinned to the listing.
    #[account(mut, address = listing.market)]
    pub market: UncheckedAccount<'info>,
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Box<Account<'info, Mint>>,
    #[account(mut, address = listing.yes_mint)]
    pub yes_mint: Box<Account<'info, Mint>>,
    #[account(mut, address = listing.no_mint)]
    pub no_mint: Box<Account<'info, Mint>>,
    /// CHECK: pm-AMM USDC vault, pinned to the listing.
    #[account(mut, address = listing.pm_vault)]
    pub pm_vault: UncheckedAccount<'info>,
    /// CHECK: custody PDA; signs the pm-AMM swap. Writable because pm-AMM marks the swap signer mut.
    #[account(mut, seeds = [SEED_CUSTODY, position.key().as_ref()], bump = position.custody_bump)]
    pub custody: UncheckedAccount<'info>,
    #[account(mut, associated_token::mint = usdc_mint, associated_token::authority = custody)]
    pub custody_usdc: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = yes_mint, associated_token::authority = custody)]
    pub custody_yes: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = no_mint, associated_token::authority = custody)]
    pub custody_no: Box<Account<'info, TokenAccount>>,
    #[account(init_if_needed, payer = liquidator, associated_token::mint = usdc_mint, associated_token::authority = owner)]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    #[account(mut, token::mint = usdc_mint, token::authority = liquidator)]
    pub liquidator_usdc: Box<Account<'info, TokenAccount>>,
    /// CHECK: pm-AMM protocol DAO fee account; validated by pm-AMM.
    #[account(mut)]
    pub dao_usdc: UncheckedAccount<'info>,
    /// CHECK: market creator fee account; validated by pm-AMM (owner == market.authority).
    #[account(mut)]
    pub creator_usdc: UncheckedAccount<'info>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
    pub pm_amm_program: Program<'info, PmAmm>,
}

pub fn liquidate_handler(ctx: Context<Liquidate>, amount: u64, min_output: u64) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let params = ctx.accounts.config.params;
    {
        let p = &ctx.accounts.position;
        require!(
            p.status == position_status::OPEN && p.collateral > 0,
            PmcError::NothingToDo
        );
        require!(
            ctx.accounts.listing.phase(now) != Phase::Ended,
            PmcError::MarketEnded
        );
    }

    let market_ai = ctx.accounts.market.to_account_info();
    accrue_market(&ctx.accounts.pm_amm_program.to_account_info(), &market_ai)?;
    let snap = fresh_snapshot(&load_market(&market_ai)?, now)?;

    let cash = ctx.accounts.vault.amount;
    accrue_pool(&mut ctx.accounts.pool, cash, &params, now)?;
    let idx = ctx.accounts.pool.borrow_index;

    let (side, collateral, debt_scaled, pkey, cb) = {
        let p = &ctx.accounts.position;
        (p.side, p.collateral, p.debt_scaled, p.key(), p.custody_bump)
    };
    let debt = rk(risk::debt_of(debt_scaled, idx))?;
    require!(debt > 0, PmcError::NothingToDo);

    let ema = ctx.accounts.listing.ema_z_e9 as i128;
    let maturity = ctx.accounts.listing.maturity_open(now);
    if !maturity {
        let v = rk(risk::evaluate(
            side,
            collateral,
            snap.z_e9,
            ema,
            snap.leff_bits,
            snap.tau,
            &params.risk(),
        ))?;
        require!(debt > v.liq_value, PmcError::PositionHealthy);
    }
    let sell = amount.min(collateral);
    require!(sell > 0, PmcError::NothingToDo);

    // Borrower protection: when the position is still solvent at the EMA, a sandwich
    // that pushes the pool far below the EMA cannot complete (Regime A).
    let value_at_ema = risk::sale_floor(side, collateral, ema, 0);
    let regime_a = debt * 10 <= value_at_ema * 9;

    let seeds: &[&[&[u8]]] = &[&[SEED_CUSTODY, pkey.as_ref(), &[cb]]];
    let before = ctx.accounts.custody_usdc.amount;
    let dir = if side == 0 {
        pm_amm::types::SwapDirection::YesToUsdc
    } else {
        pm_amm::types::SwapDirection::NoToUsdc
    };
    pm_amm::cpi::swap(
        CpiContext::new_with_signer(
            ctx.accounts.pm_amm_program.key(),
            pm_amm::cpi::accounts::Swap {
                signer: ctx.accounts.custody.to_account_info(),
                market: market_ai.clone(),
                collateral_mint: ctx.accounts.usdc_mint.to_account_info(),
                yes_mint: ctx.accounts.yes_mint.to_account_info(),
                no_mint: ctx.accounts.no_mint.to_account_info(),
                vault: ctx.accounts.pm_vault.to_account_info(),
                user_collateral: ctx.accounts.custody_usdc.to_account_info(),
                user_yes: ctx.accounts.custody_yes.to_account_info(),
                user_no: ctx.accounts.custody_no.to_account_info(),
                dao_usdc: ctx.accounts.dao_usdc.to_account_info(),
                creator_usdc: Some(ctx.accounts.creator_usdc.to_account_info()),
                token_program: ctx.accounts.token_program.to_account_info(),
            },
            seeds,
        ),
        dir,
        sell,
        min_output,
    )?;
    ctx.accounts.custody_usdc.reload()?;
    let proceeds = ctx
        .accounts
        .custody_usdc
        .amount
        .checked_sub(before)
        .ok_or(error!(PmcError::MathOverflow))?;
    if regime_a {
        let floor = risk::sale_floor(side, sell, ema, params.max_liq_slippage_bps);
        require!(proceeds as u128 >= floor, PmcError::SlippageFloor);
    }

    let wf = risk::waterfall(
        proceeds as u128,
        debt,
        maturity,
        params.liq_bonus_bps,
        params.maturity_tip_bps,
    );
    let custody_ai = ctx.accounts.custody.to_account_info();
    let from = ctx.accounts.custody_usdc.to_account_info();
    let tp = &ctx.accounts.token_program;
    transfer_signed(
        tp,
        from.clone(),
        ctx.accounts.liquidator_usdc.to_account_info(),
        custody_ai.clone(),
        seeds,
        to_u64(wf.incentive)?,
    )?;
    transfer_signed(
        tp,
        from.clone(),
        ctx.accounts.vault.to_account_info(),
        custody_ai.clone(),
        seeds,
        to_u64(wf.debt_paid)?,
    )?;
    transfer_signed(
        tp,
        from,
        ctx.accounts.owner_usdc.to_account_info(),
        custody_ai,
        seeds,
        to_u64(wf.returned)?,
    )?;

    let pool = &mut ctx.accounts.pool;
    let l = &mut ctx.accounts.listing;
    let p = &mut ctx.accounts.position;
    reduce_debt(pool, l, p, wf.debt_paid, debt)?;
    p.collateral -= sell;
    p.last_action_ts = now;
    if side == 0 {
        l.collateral_yes = l.collateral_yes.saturating_sub(sell);
    } else {
        l.collateral_no = l.collateral_no.saturating_sub(sell);
    }
    let mut remaining = wf.remaining_debt;
    if p.collateral == 0 {
        p.status = if maturity {
            position_status::MATURITY_CLOSED
        } else {
            position_status::LIQUIDATED
        };
        if p.debt_scaled > 0 {
            // No collateral left: the rest is bad debt. Reserve first, then lenders.
            let left = p.debt_scaled;
            p.debt_scaled = 0;
            l.debt_scaled = l.debt_scaled.saturating_sub(left);
            pool.total_borrow_scaled = pool.total_borrow_scaled.saturating_sub(left);
            let shortfall = to_u64(remaining)?;
            let (from_reserve, from_lenders) = write_off(pool, shortfall);
            emit!(BadDebt {
                position: pkey,
                shortfall,
                from_reserve,
                from_lenders
            });
            remaining = 0;
        }
    }
    l.ema_z_e9 = risk::ema_update(ema, snap.z_e9, now - l.ema_ts, params.ema_tau_secs) as i64;
    l.ema_ts = now;
    emit!(Liquidated {
        position: pkey,
        liquidator: ctx.accounts.liquidator.key(),
        reason: u8::from(maturity),
        amount_sold: sell,
        proceeds,
        incentive: to_u64(wf.incentive)?,
        debt_paid: to_u64(wf.debt_paid)?,
        returned: to_u64(wf.returned)?,
        remaining_debt: to_u64(remaining)?,
    });
    Ok(())
}

// ---------------------------------------------------------------------------
// settle_resolved: fallback after resolution (should be rare)
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct SettleResolved<'info> {
    pub caller: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [SEED_POOL], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, address = pool.usdc_vault)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, seeds = [SEED_LISTING, listing.market.as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    #[account(mut, has_one = listing, has_one = owner)]
    pub position: Box<Account<'info, Position>>,
    /// CHECK: position owner.
    pub owner: UncheckedAccount<'info>,
    /// CHECK: pm-AMM market pinned to the listing.
    #[account(address = listing.market)]
    pub market: UncheckedAccount<'info>,
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Box<Account<'info, Mint>>,
    #[account(mut, address = listing.yes_mint)]
    pub yes_mint: Box<Account<'info, Mint>>,
    #[account(mut, address = listing.no_mint)]
    pub no_mint: Box<Account<'info, Mint>>,
    /// CHECK: pm-AMM USDC vault pinned to the listing.
    #[account(mut, address = listing.pm_vault)]
    pub pm_vault: UncheckedAccount<'info>,
    #[account(mut, token::mint = usdc_mint, token::authority = owner)]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    /// CHECK: custody PDA.
    #[account(mut, seeds = [SEED_CUSTODY, position.key().as_ref()], bump = position.custody_bump)]
    pub custody: UncheckedAccount<'info>,
    #[account(mut, associated_token::mint = usdc_mint, associated_token::authority = custody)]
    pub custody_usdc: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = yes_mint, associated_token::authority = custody)]
    pub custody_yes: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = no_mint, associated_token::authority = custody)]
    pub custody_no: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub pm_amm_program: Program<'info, PmAmm>,
}

pub fn settle_resolved_handler(ctx: Context<SettleResolved>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let params = ctx.accounts.config.params;
    let m = load_market(&ctx.accounts.market.to_account_info())?;
    require!(m.resolved, PmcError::NotResolved);
    require!(
        ctx.accounts.position.status == position_status::OPEN,
        PmcError::NothingToDo
    );

    let cash = ctx.accounts.vault.amount;
    accrue_pool(&mut ctx.accounts.pool, cash, &params, now)?;
    let idx = ctx.accounts.pool.borrow_index;
    let (side, collateral, debt_scaled, pkey, cb) = {
        let p = &ctx.accounts.position;
        (p.side, p.collateral, p.debt_scaled, p.key(), p.custody_bump)
    };
    let debt = rk(risk::debt_of(debt_scaled, idx))?;
    let seeds: &[&[&[u8]]] = &[&[SEED_CUSTODY, pkey.as_ref(), &[cb]]];

    let before = ctx.accounts.custody_usdc.amount;
    pm_amm::cpi::claim_winnings(
        CpiContext::new_with_signer(
            ctx.accounts.pm_amm_program.key(),
            pm_amm::cpi::accounts::ClaimWinnings {
                signer: ctx.accounts.custody.to_account_info(),
                market: ctx.accounts.market.to_account_info(),
                collateral_mint: ctx.accounts.usdc_mint.to_account_info(),
                yes_mint: ctx.accounts.yes_mint.to_account_info(),
                no_mint: ctx.accounts.no_mint.to_account_info(),
                vault: ctx.accounts.pm_vault.to_account_info(),
                user_yes: ctx.accounts.custody_yes.to_account_info(),
                user_no: ctx.accounts.custody_no.to_account_info(),
                user_collateral: ctx.accounts.custody_usdc.to_account_info(),
                token_program: ctx.accounts.token_program.to_account_info(),
            },
            seeds,
        ),
        0,
    )?;
    ctx.accounts.custody_usdc.reload()?;
    let proceeds = ctx.accounts.custody_usdc.amount.saturating_sub(before) as u128;
    let debt_paid = proceeds.min(debt);
    let returned = proceeds - debt_paid;
    let custody_ai = ctx.accounts.custody.to_account_info();
    let from = ctx.accounts.custody_usdc.to_account_info();
    let tp = &ctx.accounts.token_program;
    transfer_signed(
        tp,
        from.clone(),
        ctx.accounts.vault.to_account_info(),
        custody_ai.clone(),
        seeds,
        to_u64(debt_paid)?,
    )?;
    transfer_signed(
        tp,
        from,
        ctx.accounts.owner_usdc.to_account_info(),
        custody_ai,
        seeds,
        to_u64(returned)?,
    )?;

    let pool = &mut ctx.accounts.pool;
    let l = &mut ctx.accounts.listing;
    let p = &mut ctx.accounts.position;
    let shortfall = debt - debt_paid;
    let left = p.debt_scaled;
    p.debt_scaled = 0;
    l.debt_scaled = l.debt_scaled.saturating_sub(left);
    pool.total_borrow_scaled = pool.total_borrow_scaled.saturating_sub(left);
    if shortfall > 0 {
        let s = to_u64(shortfall)?;
        let (from_reserve, from_lenders) = write_off(pool, s);
        emit!(BadDebt {
            position: pkey,
            shortfall: s,
            from_reserve,
            from_lenders
        });
    }
    if side == 0 {
        l.collateral_yes = l.collateral_yes.saturating_sub(collateral);
    } else {
        l.collateral_no = l.collateral_no.saturating_sub(collateral);
    }
    p.collateral = 0;
    p.status = position_status::SETTLED;
    p.last_action_ts = now;
    emit!(SettledResolved {
        position: pkey,
        proceeds: to_u64(proceeds)?,
        debt_paid: to_u64(debt_paid)?,
        returned: to_u64(returned)?
    });
    Ok(())
}
