pub mod admin;
pub mod borrower;
pub mod keeper;
pub mod lender;

pub use admin::*;
pub use borrower::*;
pub use keeper::*;
pub use lender::*;

use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, Transfer};

/// SPL transfer signed by a PDA. No-op for zero.
pub fn transfer_signed<'info>(
    token_program: &Program<'info, Token>,
    from: AccountInfo<'info>,
    to: AccountInfo<'info>,
    authority: AccountInfo<'info>,
    seeds: &[&[&[u8]]],
    amount: u64,
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    token::transfer(
        CpiContext::new_with_signer(
            token_program.key(),
            Transfer {
                from,
                to,
                authority,
            },
            seeds,
        ),
        amount,
    )
}

/// SPL transfer signed by a wallet. No-op for zero.
pub fn transfer_user<'info>(
    token_program: &Program<'info, Token>,
    from: AccountInfo<'info>,
    to: AccountInfo<'info>,
    authority: AccountInfo<'info>,
    amount: u64,
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    token::transfer(
        CpiContext::new(
            token_program.key(),
            Transfer {
                from,
                to,
                authority,
            },
        ),
        amount,
    )
}
