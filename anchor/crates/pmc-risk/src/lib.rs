//! Pure-Rust math for Monvex. No Solana or Anchor dependencies on purpose:
//! it compiles and tests in seconds on any machine, and the on-chain program
//! re-uses it unchanged. See plan/02-architecture/03-risk-engine.md.
//!
//! Rounding rule (plan 02-onchain-program.md section 8): anything that raises
//! what the user can take rounds DOWN; anything that raises what the user owes
//! rounds UP.

#![cfg_attr(not(test), no_std)]

pub const BPS: u128 = 10_000;
/// Price scale: 1.0 == 1_000_000_000.
pub const PRICE_SCALE: u128 = 1_000_000_000;
/// Borrow-index scale: 1.0 == 1_000_000_000_000.
pub const INDEX_SCALE: u128 = 1_000_000_000_000;
/// pm-AMM swap fee on the USDC leg, in bps (2%).
pub const PM_AMM_FEE_BPS: u128 = 200;

/// Integer square root, floor. Newton iteration, no floats.
pub fn isqrt(n: u128) -> u128 {
    if n < 2 {
        return n;
    }
    // Start from a power of two at least sqrt(n).
    let mut x = 1u128 << ((128 - n.leading_zeros() + 1) / 2);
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

/// Debt from scaled debt and the pool borrow index (rounds up: owed amounts round up).
pub fn debt_from_scaled(debt_scaled: u128, borrow_index: u128) -> Option<u128> {
    mul_div_ceil(debt_scaled, borrow_index, INDEX_SCALE)
}

/// Scaled debt for a newly borrowed amount (rounds up).
pub fn scaled_from_amount_up(amount: u128, borrow_index: u128) -> Option<u128> {
    mul_div_ceil(amount, INDEX_SCALE, borrow_index)
}

/// Scaled debt reduction for a repayment (rounds down, so the borrower never over-reduces).
pub fn scaled_from_amount_down(amount: u128, borrow_index: u128) -> Option<u128> {
    mul_div_floor(amount, INDEX_SCALE, borrow_index)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn isqrt_matches_floor_sqrt() {
        for n in [0u128, 1, 2, 3, 4, 15, 16, 17, 99, 100, 1_000_000, u64::MAX as u128, u128::MAX] {
            let r = isqrt(n);
            assert!(r * r <= n, "r^2 <= n for {n}");
            if let Some(next) = (r + 1).checked_mul(r + 1) {
                assert!(next > n, "(r+1)^2 > n for {n}");
            }
        }
    }

    #[test]
    fn mul_div_rounding_directions() {
        assert_eq!(mul_div_floor(10, 1, 3), Some(3));
        assert_eq!(mul_div_ceil(10, 1, 3), Some(4));
        assert_eq!(mul_div_ceil(9, 1, 3), Some(3));
        assert_eq!(mul_div_floor(1, 1, 0), None);
        assert_eq!(mul_div_floor(u128::MAX, 2, 1), None);
    }

    #[test]
    fn debt_rounds_against_the_borrower() {
        // index 1.0000000001 -> 1 unit of scaled debt is owed as 2 units (ceil).
        let idx = INDEX_SCALE + 100;
        assert_eq!(debt_from_scaled(1, idx), Some(2));
        let scaled = scaled_from_amount_up(1_000_000, idx).unwrap();
        let back = debt_from_scaled(scaled, idx).unwrap();
        assert!(back >= 1_000_000);
        let reduce = scaled_from_amount_down(1_000_000, idx).unwrap();
        assert!(reduce <= scaled);
    }
}
