use anchor_lang::prelude::*;
use pmc_risk as risk;

use crate::errors::PmcError;
use crate::pm_amm;
use crate::state::{Params, Pool};

pub const SEED_CONFIG: &[u8] = b"cfg";
pub const SEED_POOL: &[u8] = b"pool";
pub const SEED_VAULT: &[u8] = b"vault";
pub const SEED_SHARES: &[u8] = b"shares";
pub const SEED_LISTING: &[u8] = b"list";
pub const SEED_POSITION: &[u8] = b"pos";
pub const SEED_CUSTODY: &[u8] = b"cust";

/// Virtual offsets against share-price inflation on the first deposit.
pub const VIRTUAL_SHARES: u128 = 1_000_000;
pub const VIRTUAL_ASSETS: u128 = 1_000_000;

pub fn to_u64(v: u128) -> Result<u64> {
    u64::try_from(v).map_err(|_| error!(PmcError::MathOverflow))
}

pub fn rk<T>(r: risk::R<T>) -> Result<T> {
    r.map_err(|e| error!(PmcError::from(e)))
}

/// Deserialize a pm-AMM `Market` after checking the owner (discriminator checked by Anchor).
pub fn load_market(ai: &AccountInfo) -> Result<pm_amm::accounts::Market> {
    require_keys_eq!(*ai.owner, pm_amm::ID, PmcError::InvalidMarket);
    let data = ai.try_borrow_data()?;
    pm_amm::accounts::Market::try_deserialize(&mut &data[..])
        .map_err(|_| error!(PmcError::InvalidMarket))
}

/// CPI pm-AMM `accrue` so stored reserves are current for `now`.
pub fn accrue_market<'info>(
    pm_amm_program: &AccountInfo<'info>,
    market: &AccountInfo<'info>,
) -> Result<()> {
    pm_amm::cpi::accrue(CpiContext::new(
        pm_amm_program.key(),
        pm_amm::cpi::accounts::Accrue {
            market: market.clone(),
        },
    ))
}

#[derive(Clone, Copy, Debug)]
pub struct Snap {
    pub z_e9: i128,
    pub leff_bits: u128,
    pub tau: i64,
}

/// Fresh market snapshot. Requires that accrual ran at `now` (freshness rule).
pub fn fresh_snapshot(m: &pm_amm::accounts::Market, now: i64) -> Result<Snap> {
    require!(!m.resolved, PmcError::MarketResolved);
    require!(m.last_accrual_ts == now, PmcError::StaleMarketState);
    let tau = m.end_ts - now;
    require!(tau > 0, PmcError::MarketEnded);
    let leff_bits = rk(risk::l_eff_bits(m.l_zero, tau))?;
    let z_e9 = rk(risk::z_from_reserves(
        m.reserve_yes,
        m.reserve_no,
        leff_bits,
    ))?;
    Ok(Snap {
        z_e9,
        leff_bits,
        tau,
    })
}

/// Accrue pool interest up to `now`. `cash` is the vault balance.
pub fn accrue_pool(pool: &mut Pool, cash: u64, params: &Params, now: i64) -> Result<()> {
    let dt = now - pool.last_accrual_ts;
    if dt <= 0 {
        return Ok(());
    }
    let borrows = rk(risk::debt_of(pool.total_borrow_scaled, pool.borrow_index))?;
    let util = risk::utilization_bps(cash as u128, borrows);
    let apr = risk::apr_bps(util, &params.rate());
    let new_index = rk(risk::accrue_index(pool.borrow_index, apr, dt))?;
    let new_borrows = rk(risk::debt_of(pool.total_borrow_scaled, new_index))?;
    let interest = new_borrows.saturating_sub(borrows);
    let to_reserve = interest * params.reserve_factor_bps as u128 / risk::BPS;
    pool.reserve = pool.reserve.saturating_add(to_u64(to_reserve)?);
    pool.total_interest = pool.total_interest.saturating_add(to_u64(interest)?);
    pool.borrow_index = new_index;
    pool.last_accrual_ts = now;
    Ok(())
}

pub fn pool_borrows(pool: &Pool) -> Result<u128> {
    rk(risk::debt_of(pool.total_borrow_scaled, pool.borrow_index))
}

/// Lender assets = cash + borrows - reserve.
pub fn lender_assets(pool: &Pool, cash: u64) -> Result<u128> {
    Ok((cash as u128 + pool_borrows(pool)?).saturating_sub(pool.reserve as u128))
}

/// Remove `shortfall` of debt that no collateral backs. Reserve first, then lenders.
/// Returns (from_reserve, from_lenders). Caller already removed the scaled debt.
pub fn write_off(pool: &mut Pool, shortfall: u64) -> (u64, u64) {
    let from_reserve = shortfall.min(pool.reserve);
    pool.reserve -= from_reserve;
    let from_lenders = shortfall - from_reserve;
    pool.bad_debt = pool.bad_debt.saturating_add(from_lenders);
    (from_reserve, from_lenders)
}
