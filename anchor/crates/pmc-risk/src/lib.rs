//! Pure-Rust risk and accounting math for Monvex. No Solana or Anchor
//! dependencies: it tests in seconds and the on-chain program uses it unchanged.
//!
//! This is a line-by-line port of `risk-sim/int_model.py` (the source of truth).
//! `tests/vectors.rs` checks every function against `risk-sim/vectors.json`.
//!
//! Rounding rule: values the user can take round DOWN; amounts owed round UP.

#![cfg_attr(not(test), no_std)]

mod tables;
pub use tables::{CDF_E9, N_TABLE, PDF_E9, Z_MIN_E9, Z_STEP_E9};

pub const E9: i128 = 1_000_000_000;
pub const BPS: u128 = 10_000;
pub const FRAC_BITS: u32 = 48;
pub const ONE_BITS: u128 = 1u128 << FRAC_BITS;
pub const PM_AMM_FEE_BPS: u128 = 200;
pub const YEAR_SECS: u128 = 31_536_000;
pub const INDEX_SCALE: u128 = 1_000_000_000_000;
pub const EMA_MAX_DT: i64 = 60;
pub const MAX_COLLATERAL: u64 = 1_000_000_000_000_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RiskError {
    PriceOutOfRange,
    Overflow,
    MarketEnded,
}

pub type R<T> = core::result::Result<T, RiskError>;

/// Integer square root, floor.
pub fn isqrt(n: u128) -> u128 {
    if n < 2 {
        return n;
    }
    let mut x = 1u128 << ((128 - n.leading_zeros()).div_ceil(2));
    loop {
        let y = (x + n / x) / 2;
        if y >= x {
            return x;
        }
        x = y;
    }
}

/// floor(a * b / d); None on overflow or d == 0.
pub fn mul_div_floor(a: u128, b: u128, d: u128) -> Option<u128> {
    if d == 0 {
        return None;
    }
    a.checked_mul(b).map(|p| p / d)
}

/// ceil(a * b / d); None on overflow or d == 0.
pub fn mul_div_ceil(a: u128, b: u128, d: u128) -> Option<u128> {
    if d == 0 {
        return None;
    }
    let p = a.checked_mul(b)?;
    Some(p / d + u128::from(p % d != 0))
}

// ---------------------------------------------------------------------------
// Normal tables
// ---------------------------------------------------------------------------

fn interp(table: &[u64; N_TABLE], z_e9: i128) -> i128 {
    let z_max = Z_MIN_E9 + Z_STEP_E9 * (N_TABLE as i128 - 1);
    if z_e9 <= Z_MIN_E9 {
        return table[0] as i128;
    }
    if z_e9 >= z_max {
        return table[N_TABLE - 1] as i128;
    }
    let off = z_e9 - Z_MIN_E9;
    let i = (off / Z_STEP_E9) as usize;
    let r = off % Z_STEP_E9;
    (table[i] as i128 * (Z_STEP_E9 - r) + table[i + 1] as i128 * r) / Z_STEP_E9
}

/// Phi(z), scaled 1e9.
pub fn cdf_e9(z_e9: i128) -> i128 {
    interp(&CDF_E9, z_e9)
}

/// phi(z), scaled 1e9.
pub fn pdf_e9(z_e9: i128) -> i128 {
    interp(&PDF_E9, z_e9)
}

// ---------------------------------------------------------------------------
// pm-AMM market -> (z, L_eff)
// ---------------------------------------------------------------------------

/// L_eff = L_0 * sqrt(tau) as I80F48 bits. 0 if the market has ended.
pub fn l_eff_bits(l_zero_bits: u128, tau_secs: i64) -> R<u128> {
    if tau_secs <= 0 {
        return Ok(0);
    }
    let s = isqrt(
        (tau_secs as u128)
            .checked_mul(1_000_000_000_000)
            .ok_or(RiskError::Overflow)?,
    );
    Ok(l_zero_bits.checked_mul(s).ok_or(RiskError::Overflow)? / 1_000_000)
}

/// z = (y - x) / L_eff, scaled 1e9 (truncates toward zero).
pub fn z_from_reserves(x_bits: u128, y_bits: u128, leff_bits: u128) -> R<i128> {
    if leff_bits == 0 {
        return Err(RiskError::MarketEnded);
    }
    let diff = (y_bits as i128)
        .checked_sub(x_bits as i128)
        .ok_or(RiskError::Overflow)?;
    let num = diff.checked_mul(E9).ok_or(RiskError::Overflow)?;
    Ok(num / leff_bits as i128)
}

// ---------------------------------------------------------------------------
// Valuation
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RiskParams {
    pub max_ltv_bps: u16,
    pub liq_ltv_bps: u16,
    pub k_x100: u16,
    pub horizon_secs: u32,
    pub jump_bps: u16,
    pub max_depth_bps: u16,
    pub price_min_bps: u16,
}

impl Default for RiskParams {
    fn default() -> Self {
        Self {
            max_ltv_bps: 6000,
            liq_ltv_bps: 8000,
            k_x100: 400,
            horizon_secs: 3600,
            jump_bps: 500,
            max_depth_bps: 500,
            price_min_bps: 100,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Valuation {
    pub p_spot_e9: i128,
    pub p_ref_e9: i128,
    pub d_e9: i128,
    pub exit_value: u128,
    pub h_e9: i128,
    pub stressed: u128,
    pub borrow_limit: u128,
    pub liq_value: u128,
    pub depth_ok: bool,
}

/// side: 0 = YES collateral, 1 = NO collateral. `c` raw tokens (6 dp). Values in raw USDC.
pub fn evaluate(
    side: u8,
    c: u64,
    z_spot_e9: i128,
    z_ema_e9: i128,
    leff_bits: u128,
    tau_secs: i64,
    p: &RiskParams,
) -> R<Valuation> {
    if c > MAX_COLLATERAL {
        return Err(RiskError::Overflow);
    }
    if leff_bits == 0 || tau_secs <= 0 {
        return Err(RiskError::MarketEnded);
    }
    let (zs, ze) = if side == 0 {
        (z_spot_e9, z_ema_e9)
    } else {
        (-z_spot_e9, -z_ema_e9)
    };

    let p_spot = cdf_e9(zs);
    let pmin = p.price_min_bps as i128 * (E9 / BPS as i128);
    if p_spot < pmin || p_spot > E9 - pmin {
        return Err(RiskError::PriceOutOfRange);
    }

    let zr = zs.min(ze);
    let c128 = c as u128;
    let d = c128
        .checked_mul(E9 as u128)
        .and_then(|v| v.checked_mul(ONE_BITS))
        .ok_or(RiskError::Overflow)?
        / leff_bits;
    let d = d as i128;
    let depth_ok = d <= p.max_depth_bps as i128 * (E9 / BPS as i128);

    let p_end = cdf_e9(zr - d) as u128;
    let exit_value = c128 * p_end * (BPS - PM_AMM_FEE_BPS) / (E9 as u128 * BPS);

    let g_ref = pdf_e9(zs).max(pdf_e9(ze));
    let p_ref = cdf_e9(zr);
    let ratio: i128 = if tau_secs as u128 <= p.horizon_secs as u128 {
        E9
    } else {
        isqrt(p.horizon_secs as u128 * (E9 * E9) as u128 / tau_secs as u128) as i128
    };
    let m = p.k_x100 as i128 * g_ref * ratio / (100 * E9);
    let h = if p_ref == 0 {
        E9
    } else {
        E9.min(m * E9 / p_ref)
    };
    let keep = (E9 - h - p.jump_bps as i128 * (E9 / BPS as i128)).max(0);
    let stressed = exit_value * keep as u128 / E9 as u128;
    Ok(Valuation {
        p_spot_e9: p_spot,
        p_ref_e9: p_ref,
        d_e9: d,
        exit_value,
        h_e9: h,
        stressed,
        borrow_limit: stressed * p.max_ltv_bps as u128 / BPS,
        liq_value: stressed * p.liq_ltv_bps as u128 / BPS,
        depth_ok,
    })
}

/// Minimum acceptable liquidation proceeds when the position is solvent at the EMA.
pub fn sale_floor(side: u8, amount: u64, z_ema_e9: i128, max_liq_slippage_bps: u16) -> u128 {
    let ze = if side == 0 { z_ema_e9 } else { -z_ema_e9 };
    let p = cdf_e9(ze) as u128;
    amount as u128 * p * (BPS - PM_AMM_FEE_BPS) * (BPS - max_liq_slippage_bps as u128)
        / (E9 as u128 * BPS * BPS)
}

// ---------------------------------------------------------------------------
// EMA (z-space)
// ---------------------------------------------------------------------------

pub fn ema_update(ema_e9: i128, spot_e9: i128, dt: i64, tau_ema: u32) -> i128 {
    if dt <= 0 {
        return ema_e9;
    }
    let dtc = dt.min(EMA_MAX_DT) as i128;
    let alpha = dtc * E9 / (dtc + tau_ema as i128);
    ema_e9 + (spot_e9 - ema_e9) * alpha / E9
}

// ---------------------------------------------------------------------------
// Interest
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RateParams {
    pub base_apr_bps: u16,
    pub slope1_bps: u16,
    pub slope2_bps: u16,
    pub kink_bps: u16,
}

impl Default for RateParams {
    fn default() -> Self {
        Self {
            base_apr_bps: 200,
            slope1_bps: 800,
            slope2_bps: 4000,
            kink_bps: 8000,
        }
    }
}

pub fn utilization_bps(cash: u128, borrows: u128) -> u128 {
    (borrows * BPS).checked_div(cash + borrows).unwrap_or(0)
}

pub fn apr_bps(util: u128, r: &RateParams) -> u128 {
    let (base, s1, s2, kink) = (
        r.base_apr_bps as u128,
        r.slope1_bps as u128,
        r.slope2_bps as u128,
        r.kink_bps as u128,
    );
    if util <= kink {
        base + s1 * util / kink
    } else {
        base + s1 + s2 * (util - kink) / (BPS - kink)
    }
}

pub fn accrue_index(index: u128, apr: u128, dt: i64) -> R<u128> {
    if dt <= 0 {
        return Ok(index);
    }
    let inc = index
        .checked_mul(apr)
        .and_then(|v| v.checked_mul(dt as u128))
        .ok_or(RiskError::Overflow)?
        / (BPS * YEAR_SECS);
    index.checked_add(inc).ok_or(RiskError::Overflow)
}

/// Debt owed for scaled debt (rounds up).
pub fn debt_of(scaled: u128, index: u128) -> R<u128> {
    mul_div_ceil(scaled, index, INDEX_SCALE).ok_or(RiskError::Overflow)
}

/// Scaled debt added for a new borrow (rounds up).
pub fn scaled_up(amount: u128, index: u128) -> R<u128> {
    mul_div_ceil(amount, INDEX_SCALE, index).ok_or(RiskError::Overflow)
}

/// Scaled debt removed by a repayment (rounds down).
pub fn scaled_down(amount: u128, index: u128) -> R<u128> {
    mul_div_floor(amount, INDEX_SCALE, index).ok_or(RiskError::Overflow)
}

// ---------------------------------------------------------------------------
// Liquidation waterfall
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Waterfall {
    pub incentive: u128,
    pub debt_paid: u128,
    pub returned: u128,
    pub remaining_debt: u128,
}

/// Caller incentive first (keeps liquidations live), then debt, then the borrower.
pub fn waterfall(
    proceeds: u128,
    debt: u128,
    maturity: bool,
    liq_bonus_bps: u16,
    maturity_tip_bps: u16,
) -> Waterfall {
    let bps = if maturity {
        maturity_tip_bps
    } else {
        liq_bonus_bps
    } as u128;
    let incentive = proceeds * bps / BPS;
    let rest = proceeds - incentive;
    let debt_paid = rest.min(debt);
    Waterfall {
        incentive,
        debt_paid,
        returned: rest - debt_paid,
        remaining_debt: debt - debt_paid,
    }
}

#[cfg(test)]
mod unit {
    use super::*;

    #[test]
    fn isqrt_floor() {
        for n in [
            0u128,
            1,
            2,
            3,
            4,
            15,
            16,
            17,
            99,
            100,
            1_000_000,
            u64::MAX as u128,
            u128::MAX,
        ] {
            let r = isqrt(n);
            assert!(r * r <= n);
            if let Some(next) = (r + 1).checked_mul(r + 1) {
                assert!(next > n);
            }
        }
    }

    #[test]
    fn rounding_directions() {
        assert_eq!(mul_div_floor(10, 1, 3), Some(3));
        assert_eq!(mul_div_ceil(10, 1, 3), Some(4));
        let idx = INDEX_SCALE + 100;
        assert_eq!(debt_of(1, idx), Ok(2));
        let s = scaled_up(1_000_000, idx).unwrap();
        assert!(debt_of(s, idx).unwrap() >= 1_000_000);
        assert!(scaled_down(1_000_000, idx).unwrap() <= s);
    }

    #[test]
    fn cdf_symmetry_and_monotone() {
        let mut prev = -1i128;
        let mut z = -8 * E9;
        while z <= 8 * E9 {
            let c = cdf_e9(z);
            assert!(c >= prev);
            assert!((c + cdf_e9(-z) - E9).abs() <= 2, "symmetry at {z}");
            prev = c;
            z += E9 / 50;
        }
    }

    #[test]
    fn worked_example_7d() {
        // c = 1000 tokens, P = 0.6, L_eff = 50,000 tokens, 7 days (plan 03-risk-engine.md section 4).
        let z = 253_347_103; // Phi^-1(0.6) * 1e9
        let leff = 50_000u128 * 1_000_000 * ONE_BITS;
        let v = evaluate(
            0,
            1_000_000_000,
            z,
            z,
            leff,
            7 * 86_400,
            &RiskParams::default(),
        )
        .unwrap();
        assert!(
            (v.borrow_limit as i128 - 261_632_974).abs() < 50_000,
            "{v:?}"
        );
        let v6h = evaluate(0, 1_000_000_000, z, z, leff, 21_600, &RiskParams::default()).unwrap();
        assert_eq!(v6h.borrow_limit, 0);
    }
}
