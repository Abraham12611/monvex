import sys; sys.path.insert(0, "risk-sim")
from montecarlo import simulate
prm = dict(k=5.0, horizon=7200, jump=0.25, max_ltv=0.4, liq_ltv=0.65)
rows = ["## conservative (k=5, 2h horizon, J=25%, LTV 40/65)", "", "| P0 | jump regime | liquidated | bad-debt freq | mean loss given default | p99 loss / debt | total loss / total debt |", "|---|---|---|---|---|---|---|"]
for p0 in (0.3, 0.5, 0.7):
    for name, lam, sd in [("1 jump/day, sd 0.5", 1.0, 0.5), ("3 jumps/day, sd 0.5", 3.0, 0.5), ("1 jump/day, sd 1.0", 1.0, 1.0)]:
        r = simulate(p0=p0, jumps_per_day=lam, jump_sd=sd, **prm)
        rows.append(f"| {p0:.1f} | {name} | {r['liquidated_pct']:.1f}% | {r['bad_debt_pct']:.2f}% | {r['lgd_mean_pct']:.1f}% | {r['loss_p99_pct']:.2f}% | {r['loss_total_pct']:.3f}% |")
open("risk-sim/results/montecarlo_conservative.md", "w").write("\n".join(rows) + "\n")
print("\n".join(rows))
