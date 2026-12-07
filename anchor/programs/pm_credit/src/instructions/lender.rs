use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Burn, Mint, MintTo, Token, TokenAccount};

use super::{transfer_signed, transfer_user};
use crate::errors::PmcError;
use crate::events::{Supplied, Withdrawn};
use crate::state::{Config, Pool};
use crate::util::*;

#[derive(Accounts)]
pub struct Supply<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [SEED_POOL], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, address = pool.usdc_vault)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, address = pool.share_mint)]
    pub share_mint: Box<Account<'info, Mint>>,
    #[account(mut, token::mint = config.usdc_mint, token::authority = user)]
    pub user_usdc: Box<Account<'info, TokenAccount>>,
    #[account(init_if_needed, payer = user, associated_token::mint = share_mint, associated_token::authority = user)]
    pub user_shares: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn supply_handler(ctx: Context<Supply>, amount: u64) -> Result<()> {
    require!(amount > 0, PmcError::NothingToDo);
    let params = ctx.accounts.config.params;
    require!(!ctx.accounts.config.paused_all, PmcError::Paused);
    let now = Clock::get()?.unix_timestamp;
    let cash = ctx.accounts.vault.amount;
    let pool_ai = ctx.accounts.pool.to_account_info();
    let pool = &mut ctx.accounts.pool;
    accrue_pool(pool, cash, &params, now)?;

    let assets = lender_assets(pool, cash)?;
    require!(
        assets + amount as u128 <= params.supply_cap as u128,
        PmcError::SupplyCap
    );
    let supply = ctx.accounts.share_mint.supply as u128;
    let shares = to_u64((amount as u128) * (supply + VIRTUAL_SHARES) / (assets + VIRTUAL_ASSETS))?;
    require!(shares > 0, PmcError::Dust);

    transfer_user(
        &ctx.accounts.token_program,
        ctx.accounts.user_usdc.to_account_info(),
        ctx.accounts.vault.to_account_info(),
        ctx.accounts.user.to_account_info(),
        amount,
    )?;
    let bump = pool.bump;
    let seeds: &[&[&[u8]]] = &[&[SEED_POOL, &[bump]]];
    token::mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            MintTo {
                mint: ctx.accounts.share_mint.to_account_info(),
                to: ctx.accounts.user_shares.to_account_info(),
                authority: pool_ai,
            },
            seeds,
        ),
        shares,
    )?;
    emit!(Supplied {
        owner: ctx.accounts.user.key(),
        amount,
        shares
    });
    Ok(())
}

#[derive(Accounts)]
pub struct Withdraw<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(seeds = [SEED_CONFIG], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [SEED_POOL], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, address = pool.usdc_vault)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, address = pool.share_mint)]
    pub share_mint: Box<Account<'info, Mint>>,
    #[account(mut, token::mint = config.usdc_mint, token::authority = user)]
    pub user_usdc: Box<Account<'info, TokenAccount>>,
    #[account(mut, token::mint = share_mint, token::authority = user)]
    pub user_shares: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

pub fn withdraw_handler(ctx: Context<Withdraw>, shares: u64) -> Result<()> {
    require!(shares > 0, PmcError::NothingToDo);
    let params = ctx.accounts.config.params;
    let now = Clock::get()?.unix_timestamp;
    let cash = ctx.accounts.vault.amount;
    let pool_ai = ctx.accounts.pool.to_account_info();
    let pool = &mut ctx.accounts.pool;
    accrue_pool(pool, cash, &params, now)?;

    let assets = lender_assets(pool, cash)?;
    let supply = ctx.accounts.share_mint.supply as u128;
    let amount = to_u64((shares as u128) * (assets + VIRTUAL_ASSETS) / (supply + VIRTUAL_SHARES))?;
    require!(amount > 0, PmcError::Dust);
    require!(
        amount <= cash.saturating_sub(pool.reserve),
        PmcError::PoolLiquidityLow
    );

    token::burn(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Burn {
                mint: ctx.accounts.share_mint.to_account_info(),
                from: ctx.accounts.user_shares.to_account_info(),
                authority: ctx.accounts.user.to_account_info(),
            },
        ),
        shares,
    )?;
    let bump = pool.bump;
    let seeds: &[&[&[u8]]] = &[&[SEED_POOL, &[bump]]];
    transfer_signed(
        &ctx.accounts.token_program,
        ctx.accounts.vault.to_account_info(),
        ctx.accounts.user_usdc.to_account_info(),
        pool_ai,
        seeds,
        amount,
    )?;
    emit!(Withdrawn {
        owner: ctx.accounts.user.key(),
        amount,
        shares
    });
    Ok(())
}
