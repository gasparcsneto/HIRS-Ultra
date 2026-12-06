#!/usr/bin/env python3
"""Independently check the synthetic HPCL change-point report with SciPy."""

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.special import betaln, logsumexp
from scipy.stats import beta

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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    data = json.loads(parser.parse_args().report.read_text())["cognitive_processes"]
    if data["evidence"] != "simulacao_exclusiva":
        parser.error("use exclusivamente o demonstrador sintético")
    print(json.dumps(dict(max_abs_reference_error=reference(data["change_detection"]), recovery=recovery()),
                     ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
