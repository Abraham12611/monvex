//! Monvex `pm_credit` program.
//!
//! Phase 0 contents: SPIKE S1 only. It proves that a program-derived address
//! (the future per-position custody authority) can sign pm-AMM `swap` by CPI.
//! The real instruction set is specified in plan/02-architecture/02-onchain-program.md
//! and replaces this spike in Phase 1.

use anchor_lang::prelude::*;

// Replaced by `anchor keys sync` once a program keypair exists.
declare_id!("4LFeZaPt9HTiMHTCmbwE9D1K6RmuTP32Bsr4Cx6um44f");

// Typed CPI into pm-AMM, generated from anchor/idls/pm_amm.json (taken unmodified from @pm-amm/sdk 0.2.0).
declare_program!(pm_amm);
use pm_amm::{cpi::accounts::Swap, program::PmAmm, types::SwapDirection};

#[program]
pub mod pm_credit {
    use super::*;

    /// SPIKE S1: sell or buy through pm-AMM with a PDA as the swap signer.
    /// `direction`: 0 UsdcToYes, 1 UsdcToNo, 2 YesToUsdc, 3 NoToUsdc, 4 YesToNo, 5 NoToYes.
    pub fn spike_swap(
        ctx: Context<SpikeSwap>,
        direction: u8,
        amount_in: u64,
        min_output: u64,
    ) -> Result<()> {
        let dir = match direction {
            0 => SwapDirection::UsdcToYes,
            1 => SwapDirection::UsdcToNo,
            2 => SwapDirection::YesToUsdc,
            3 => SwapDirection::NoToUsdc,
            4 => SwapDirection::YesToNo,
            5 => SwapDirection::NoToYes,
            _ => return err!(SpikeError::BadDirection),
        };

        let payer = ctx.accounts.payer.key();
        let bump = ctx.bumps.custody;
        let seeds: &[&[u8]] = &[b"cust", payer.as_ref(), &[bump]];
        let signer_seeds = &[seeds];

        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.pm_amm_program.key(),
            Swap {
                signer: ctx.accounts.custody.to_account_info(),
                market: ctx.accounts.market.to_account_info(),
                collateral_mint: ctx.accounts.collateral_mint.to_account_info(),
                yes_mint: ctx.accounts.yes_mint.to_account_info(),
                no_mint: ctx.accounts.no_mint.to_account_info(),
                vault: ctx.accounts.vault.to_account_info(),
                user_collateral: ctx.accounts.custody_usdc.to_account_info(),
                user_yes: ctx.accounts.custody_yes.to_account_info(),
                user_no: ctx.accounts.custody_no.to_account_info(),
                dao_usdc: ctx.accounts.dao_usdc.to_account_info(),
                creator_usdc: Some(ctx.accounts.creator_usdc.to_account_info()),
                token_program: ctx.accounts.token_program.to_account_info(),
            },
            signer_seeds,
        );
        pm_amm::cpi::swap(cpi_ctx, dir, amount_in, min_output)
    }
}

#[derive(Accounts)]
pub struct SpikeSwap<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    /// CHECK: PDA with no data; it only signs the pm-AMM CPI.
    /// pm-AMM marks `signer` as writable (mut), so the PDA must be writable here too.
    #[account(mut, seeds = [b"cust", payer.key().as_ref()], bump)]
    pub custody: UncheckedAccount<'info>,

    /// CHECK: validated by pm-AMM.
    #[account(mut)]
    pub market: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM.
    pub collateral_mint: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM.
    #[account(mut)]
    pub yes_mint: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM.
    #[account(mut)]
    pub no_mint: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM.
    #[account(mut)]
    pub vault: UncheckedAccount<'info>,
    /// CHECK: custody-owned token account, validated by pm-AMM.
    #[account(mut)]
    pub custody_usdc: UncheckedAccount<'info>,
    /// CHECK: custody-owned token account, validated by pm-AMM.
    #[account(mut)]
    pub custody_yes: UncheckedAccount<'info>,
    /// CHECK: custody-owned token account, validated by pm-AMM.
    #[account(mut)]
    pub custody_no: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM.
    #[account(mut)]
    pub dao_usdc: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM.
    #[account(mut)]
    pub creator_usdc: UncheckedAccount<'info>,

    pub token_program: Program<'info, anchor_spl::token::Token>,
    pub pm_amm_program: Program<'info, PmAmm>,
}

#[error_code]
pub enum SpikeError {
    #[msg("direction must be 0..=5")]
    BadDirection,
}
