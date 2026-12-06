#!/usr/bin/env python3
"""Independently check the synthetic HPCL change-point report with SciPy."""

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.optimize import minimize
from scipy.special import betaln, logsumexp
from scipy.stats import beta, norm

from compare_hpcl import SimulatedRandom

HAZARDS = (0.0, 0.01, 0.025, 0.06, 0.12, 0.22)
DELTAS = (0.025, 0.05, 0.10, 0.20, 0.35, 0.50)
SCENARIOS = ("estavel", "abrupto", "gradual", "recorrente")
DEVELOPMENT = (1009, 1013)
VALIDATION = (2003, 2011, 2017, 2027)
TRIALS = 120


def observations(scenario, seed):
    t = np.arange(TRIALS)
    p = {
        "estavel": np.full(TRIALS, 0.2),
        "abrupto": np.where(t < 60, 0.2, 0.8),
        "gradual": 0.2 + 0.6 * np.clip(t - 30, 0, 60) / 60,
        "recorrente": np.where(t // 24 % 2 == 0, 0.2, 0.8),
    }[scenario]
    generator = SimulatedRandom(seed)
    y = np.array([generator.uniform() < value for value in p], dtype=int)
    return p, y


def dynamic(y, hazard, true_probability=None):
    """Enumerate suffix partitions by their integrated sequence likelihood."""
    prefix = np.r_[0, np.cumsum(y)]
    normalizers = np.zeros(len(y) + 1)
    pred, rank = np.empty(len(y)), np.empty(len(y))
    for t in range(len(y)):
        starts = np.arange(t + 1) if hazard else np.array([0])
        a = 2 + prefix[t] - prefix[starts]
        b = 2 + t - starts - (a - 2)
        if hazard:
            log_mass = normalizers[starts] + np.where(starts > 0, np.log(hazard), 0.0)
            log_mass += (t - starts) * np.log1p(-hazard)
        else:
            log_mass = np.zeros(1)
        log_mass += betaln(a, b) - betaln(2, 2)
        log_partition = logsumexp(log_mass)
        weights = np.exp(log_mass - log_partition)
        pred[t] = np.sum(weights * a / (a + b))
        if true_probability is not None:
            rank[t] = np.sum(weights * beta.cdf(true_probability[t], a, b))
        normalizers[t + 1] = log_partition + np.log(pred[t] if y[t] else 1 - pred[t])
    return pred, None if true_probability is None else rank


def delta(y, alpha):
    pred = np.empty(len(y))
    p = 0.5
    for t, observed in enumerate(y):
        pred[t] = p
        p += alpha * (observed - p)
    return pred


def log_loss(y, p):
    return -np.log(np.where(y, p, 1 - p)).mean()


def stats(y, truth, forecast, rank, start):
    selected = slice(start, None)
    y, truth, forecast = (v[selected] for v in (y, truth, forecast))
    return dict(log_loss=log_loss(y, forecast), brier=np.mean((forecast - y)**2),
                probability_rmse=np.sqrt(np.mean((forecast-truth)**2)),
                coverage_90=None if rank is None else np.mean((rank[selected] >= .05) & (rank[selected] <= .95)))


def reference(report):
    max_error = 0
    assert {(x["scenario"], x["seed"]) for x in report} == {(s, seed) for s in SCENARIOS for seed in VALIDATION}
    for scenario in SCENARIOS:
        dev = [observations(scenario, seed)[1] for seed in DEVELOPMENT]
        hazard = min(HAZARDS, key=lambda h: sum(log_loss(y, dynamic(y, h)[0]) for y in dev))
        alpha = min(DELTAS, key=lambda a: sum(log_loss(y, delta(y, a)) for y in dev))
        for row in (row for row in report if row["scenario"] == scenario):
            assert (hazard, alpha) == (row["selected_hazard"], row["selected_delta"])
            p, y = observations(scenario, row["seed"])
            for name, rate in {"stationary": 0, "dynamic": hazard, "lower_hazard": hazard / 2,
                               "higher_hazard": hazard * 2, "delta": None}.items():
                forecast, rank = dynamic(y, rate, p) if rate is not None else (delta(y, alpha), None)
                expected = stats(y, p, forecast, rank, row["validation_start"])
                for metric, value in expected.items():
                    if value is None:
                        assert row[name][metric] is None
                    else:
                        max_error = max(max_error, abs(value - row[name][metric]))
    np.testing.assert_allclose(max_error, 0, rtol=0, atol=1e-11)
    return float(max_error)


def recovery():
    rows = []
    for rate in (0.0, 0.06, 0.22):
        scores = np.zeros(len(HAZARDS))
        isolated = []
        for seed in VALIDATION:
            generator = np.random.default_rng(seed + 30_000)
            p = generator.beta(2, 2)
            y = []
            for _ in range(TRIALS):
                if generator.random() < rate:
                    p = generator.beta(2, 2)
                y.append(int(generator.random() < p))
            losses = np.array([log_loss(y, dynamic(y, h)[0]) for h in HAZARDS])
            scores += losses * len(y)
            isolated.append(HAZARDS[np.argmin(losses)])
        ranking = np.argsort(scores)
        rows.append(dict(rate=rate, estimates_one_series=isolated, pooled=HAZARDS[ranking[0]],
                         margin=float(scores[ranking[1]] - scores[ranking[0]])))
    return rows


DRIFT_SCALES = (0.025, 0.05, 0.10, 0.18)
BLIND_DEVELOPMENT = (5501, 5507, 5519)
BLIND_VALIDATION = (6607, 6619, 6637, 6653)


def filter_grid(y, grid, transition, prior):
    weights = prior / prior.sum()
    forecast, interval = [], []
    for observed in y:
        forecast.append(weights @ grid)
        interval.append(grid[np.minimum(np.searchsorted(np.cumsum(weights), [.05, .95]), len(grid)-1)])
        posterior = weights * (grid if observed else 1 - grid)
        weights = transition.T @ (posterior / posterior.sum())
    return np.asarray(forecast), np.asarray(interval)


def drift_grid(n, scale):
    grid = np.linspace(.01, .99, n)
    # Integrate Gaussian diffusion in each cell; boundary cells collect overflow.
    edges = (grid[1:] + grid[:-1]) / 2
    cdf = norm.cdf((edges[None, :] - grid[:, None]) / scale)
    transition = np.diff(np.column_stack((np.zeros(n), cdf, np.ones(n))), axis=1)
    assert np.allclose(transition.sum(axis=1), 1)
    return grid, transition, beta.pdf(grid, 2, 2)


def switching_grid(hazard):
    # Early-stage anchored reference; emission locations come from the design.
    return np.array([.2, .8]), np.array([[1-hazard, hazard], [hazard, 1-hazard]]), np.ones(2)


def blind_model_comparison():
    dev = [observations(s, seed)[1] for s in SCENARIOS for seed in BLIND_DEVELOPMENT]
    def select(candidates, forecast):
        return min(candidates, key=lambda choice: sum(log_loss(y, forecast(y, choice)) for y in dev))

    hazard = select(HAZARDS, lambda y, h: dynamic(y, h)[0])
    scale = select(DRIFT_SCALES, lambda y, d: filter_grid(y, *drift_grid(41, d))[0])
    switching = select(HAZARDS, lambda y, h: filter_grid(y, *switching_grid(h))[0])
    result = {}
    for scenario in SCENARIOS:
        batches = []
        for seed in BLIND_VALIDATION:
            p, y = observations(scenario, seed)
            row = {}
            for name, h in (("stationary", 0), ("change", hazard)):
                forecast, rank = dynamic(y, h, p)
                row[name] = stats(y, p, forecast, rank, 40)
            for name, args in (("drift", drift_grid(41, scale)), ("drift_refined", drift_grid(81, scale)),
                               ("anchored_switching", switching_grid(switching))):
                forecast, interval = filter_grid(y, *args)
                low, high = interval.T
                row[name] = stats(y, p, forecast, None, 40)
                row[name]["coverage_90"] = np.mean((low[40:] <= p[40:]+1e-12) & (p[40:] <= high[40:]+1e-12))
            batches.append(row)
        result[scenario] = {k: {metric: float(np.mean([r[k][metric] for r in batches]))
                                for metric in batches[0][k]} for k in batches[0]}
    return dict(seeds_development=BLIND_DEVELOPMENT, seeds_validation=BLIND_VALIDATION,
                hazard=hazard, drift_scale=scale, switching_rate=switching, scores=result)


def estimated_regimes():
    dev = (7559, 7573, 7577, 7583)
    verify = (8609, 8623, 8627, 8629)
    hazard_grid = (.005, .025, .06, .12, .22, .35)
    grid = [(lo, hi, h) for lo in (.1, .2, .35, .45) for hi in (.55, .65, .8, .9) for h in hazard_grid]

    def sample(seed, low, high, switching, length):
        rng = np.random.default_rng(seed)
        state = np.logical_xor.accumulate(rng.random(length) < switching)
        truth = np.where(state, high, low)
        return truth, (rng.random(length) < truth).astype(int)

    def forecast(y, parameters):
        lo, hi, h = parameters
        grid = np.array([lo, hi])
        return filter_grid(y, grid, np.array([[1-h, h], [h, 1-h]]), np.ones(2))[0]

    rows = []
    for lo, hi, h in ((.2, .8, .06), (.35, .65, .12), (.45, .55, .22)):
        train = [sample(seed, lo, hi, h, 200)[1] for seed in dev]

        def objective(parameters):
            return sum(log_loss(y, forecast(y, parameters)) for y in train)

        ordered = sorted(grid, key=objective)
        fit = minimize(objective, ordered[0], bounds=[(.01, .49), (.51, .99), (.001, .49)])
        estimates = {"grade": ordered[0], "continuo": fit.x.tolist() if fit.success else None,
                     "ancoras_anteriores": (.2, .8, .06)}
        by_seed = []
        for seed in verify:
            p, y = sample(seed, lo, hi, h, 200)
            candidates = {key: forecast(y, params) for key, params in estimates.items() if params is not None}
            candidates["reinicios"] = dynamic(y, .025)[0]
            candidates["estacionario"] = dynamic(y, 0)[0]
            by_seed.append({key: stats(y, p, prediction, None, 40) for key, prediction in candidates.items()})
        rows.append(dict(planted=[lo, hi, h], fit=estimates, converged=bool(fit.success),
                         near_grid_minimum=int(sum((objective(x) - objective(ordered[0])) / len(dev) < .002 for x in grid)),
                         held_out={key: {metric: float(np.mean([r[key][metric] for r in by_seed]))
                                         for metric in ("log_loss", "brier", "probability_rmse")}
                                   for key in by_seed[0]}))
    return dict(development=dev, validation=verify, results=rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    parser.add_argument("--blind", action="store_true", help="inclui competição sem o rótulo do cenário no ajuste")
    parser.add_argument("--unknown-regimes", action="store_true", help="estima as emissões e a transição no conjunto de desenvolvimento")
    args = parser.parse_args()
    data = json.loads(args.report.read_text())["cognitive_processes"]
    if data["evidence"] != "simulacao_exclusiva":
        parser.error("use exclusivamente o demonstrador sintético")
    result = dict(max_abs_reference_error=reference(data["change_detection"]), recovery=recovery())
    if args.blind:
        result["blind_model_comparison"] = blind_model_comparison()
    if args.unknown_regimes:
        result["estimated_regimes"] = estimated_regimes()
    print(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
