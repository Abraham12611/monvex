//! Golden-vector cross-check: Rust must equal risk-sim/int_model.py bit for bit.

use pmc_risk::*;
use serde_json::Value;

fn load() -> Value {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../../risk-sim/vectors.json"
    );
    serde_json::from_str(&std::fs::read_to_string(path).expect("vectors.json")).unwrap()
}

fn i(v: &Value) -> i128 {
    v.as_str()
        .map(|s| s.parse::<i128>().unwrap())
        .unwrap_or_else(|| v.as_i64().unwrap() as i128)
}
fn u(v: &Value) -> u128 {
    v.as_str()
        .map(|s| s.parse::<u128>().unwrap())
        .unwrap_or_else(|| v.as_u64().unwrap() as u128)
}

#[test]
fn valuation_vectors() {
    let data = load();
    let p = RiskParams::default();
    let mut n = 0;
    for t in data["valuation"].as_array().unwrap() {
        let r = evaluate(
            t["side"].as_u64().unwrap() as u8,
            u(&t["c"]) as u64,
            i(&t["zSpotE9"]),
            i(&t["zEmaE9"]),
            u(&t["leffBits"]),
            t["tau"].as_i64().unwrap(),
            &p,
        );
        match t["err"].as_str() {
            Some("PriceOutOfRange") => assert_eq!(r, Err(RiskError::PriceOutOfRange), "{t}"),
            Some(other) => panic!("unknown err {other}"),
            None => {
                let v = r.unwrap_or_else(|e| panic!("{e:?} for {t}"));
                let o = &t["out"];
                assert_eq!(v.p_spot_e9, i(&o["p_spot_e9"]), "p_spot {t}");
                assert_eq!(v.p_ref_e9, i(&o["p_ref_e9"]), "p_ref {t}");
                assert_eq!(v.d_e9, i(&o["d_e9"]), "d {t}");
                assert_eq!(v.exit_value, u(&o["exit_value"]), "exit {t}");
                assert_eq!(v.h_e9, i(&o["h_e9"]), "h {t}");
                assert_eq!(v.stressed, u(&o["stressed"]), "stressed {t}");
                assert_eq!(v.borrow_limit, u(&o["borrow_limit"]), "limit {t}");
                assert_eq!(v.liq_value, u(&o["liq_value"]), "liq {t}");
                assert_eq!(v.depth_ok, o["depth_ok"].as_bool().unwrap(), "depth {t}");
            }
        }
        n += 1;
    }
    assert!(n >= 1000);
}

#[test]
fn market_vectors() {
    for t in load()["market"].as_array().unwrap() {
        let leff = l_eff_bits(u(&t["l0Bits"]), t["tau"].as_i64().unwrap()).unwrap();
        assert_eq!(leff, u(&t["leffBits"]), "{t}");
        if !t["zE9"].is_null() {
            assert_eq!(
                z_from_reserves(u(&t["xBits"]), u(&t["yBits"]), leff).unwrap(),
                i(&t["zE9"]),
                "{t}"
            );
        }
    }
}

#[test]
fn ema_vectors() {
    for t in load()["ema"].as_array().unwrap() {
        let out = ema_update(
            i(&t["ema"]),
            i(&t["spot"]),
            t["dt"].as_i64().unwrap(),
            t["tauEma"].as_u64().unwrap() as u32,
        );
        assert_eq!(out, i(&t["out"]), "{t}");
    }
}

#[test]
fn rate_vectors() {
    let r = RateParams::default();
    for t in load()["rate"].as_array().unwrap() {
        let util = utilization_bps(u(&t["cash"]), u(&t["borrows"]));
        assert_eq!(util, u(&t["util"]), "{t}");
        let apr = apr_bps(util, &r);
        assert_eq!(apr, u(&t["apr"]), "{t}");
        assert_eq!(
            accrue_index(u(&t["index"]), apr, t["dt"].as_i64().unwrap()).unwrap(),
            u(&t["indexOut"]),
            "{t}"
        );
        assert_eq!(
            debt_of(u(&t["scaled"]), u(&t["index"])).unwrap(),
            u(&t["debt"]),
            "{t}"
        );
    }
}

#[test]
fn waterfall_vectors() {
    for t in load()["waterfall"].as_array().unwrap() {
        let w = waterfall(
            u(&t["proceeds"]),
            u(&t["debt"]),
            t["maturity"].as_bool().unwrap(),
            300,
            50,
        );
        let o = &t["out"];
        assert_eq!(w.incentive, u(&o["incentive"]));
        assert_eq!(w.debt_paid, u(&o["debt_paid"]));
        assert_eq!(w.returned, u(&o["returned"]));
        assert_eq!(w.remaining_debt, u(&o["remaining_debt"]));
    }
}
