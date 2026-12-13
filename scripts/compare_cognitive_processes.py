#!/usr/bin/env python3
"""Compare synthetic cognitive-process results with SciPy and NumPy."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
import scipy
from scipy.integrate import quad
from scipy.signal import lfilter
from scipy.special import expit, logit
from scipy.stats import norm

from compare_hpcl import SimulatedRandom


def diffusion_reference(row):
    training = row["training"]
    product = logit(training["upper"] / training["observations"]) / 2
    frequencies = np.pi * (np.arange(256) + 0.5)
    rates = frequencies**2 + product**2
    coefficients = 2 * frequencies * (-1.)**np.arange(len(rates)) / rates

    # Recover the first two exit-time moments by integrating survival on unit boundaries.
    def survival(t):
        return np.cosh(product) * np.dot(coefficients, np.exp(-t * rates / 2))

    first = quad(survival, 0, np.inf, epsabs=1e-9)[0]
    second = quad(lambda t: 2*t*survival(t), 0, np.inf, epsabs=1e-9)[0]
    a = (training["duration_variance"] / (second - first**2))**0.25
    return np.array([product / a, a, training["duration_mean"] - first * a*a])


def detection_reference(row):
    rates = (np.asarray(row["trained_yes"]) + 0.5) / (np.asarray(row["train_per_condition"]) + 1)
    false_alarm, hit = norm.ppf(rates)
    return np.array([hit - false_alarm, -(hit + false_alarm) / 2])


def learning_reference(row):
    rng = SimulatedRandom(row["seed"])
    total = row["trained_choices"] + row["held_out_choices"]
    draws = np.array([[rng.uniform(), rng.uniform()] for _ in range(total)])
    outcomes = (draws[:, 1] < np.where(np.arange(total) // 60 % 2 == 0, .85, .15)).astype(float)

    def states(alpha):
        return np.r_[.5, lfilter([alpha], [1, alpha - 1], outcomes[:-1],
                                zi=[(1 - alpha) * .5])[0]]

    chosen = draws[:, 0] < expit(4 * (states(row["generated_alpha"]) - .5))
    cut = row["trained_choices"]

    def loss(values):
        logits = 4 * (values - .5)
        return np.logaddexp(0, logits) - logits * chosen

    fits = [loss(states(index / 100.)) for index in range(101)]
    best = min(range(101), key=lambda i: fits[i][:cut].mean())
    coarse = min(range(0, 101, 5), key=lambda i: fits[i][:cut].mean())
    stationary = np.r_[1., 1. + np.cumsum(outcomes[:-1])] / (2 + np.arange(total))
    return np.array([best / 100, coarse / 100, fits[best][cut:].mean(),
                     loss(stationary)[cut:].mean(), loss(np.full(total, .5))[cut:].mean()])


def diffusion_latency_sensitivity(data):
    """Perturb synthetic training moments by a delay independent of decision time."""
    scenarios = {
        "constant_80ms": (0.08, 0.0),
        "balanced_40_and_120ms": (0.08, 0.04),
        "balanced_20_and_180ms": (0.10, 0.08),
        "balanced_20_and_480ms": (0.25, 0.23),
    }
    settings = ("drift", "half_boundary", "nondecision_seconds")
    results = []
    for row in data:
        for scenario, (delay_mean, delay_sd) in scenarios.items():
            training = row["training"]
            record = dict(seed=row["seed"], training_observations=training["observations"],
                          generating_parameters=row["generated"], scenario=scenario,
                          delay_mean_seconds=delay_mean, delay_sd_seconds=delay_sd)
            if row["estimated"] is None:
                results.append({**record, "abstention": row["abstention"]})
                continue
            contaminated = dict(training, duration_mean=training["duration_mean"] + delay_mean,
                                duration_variance=training["duration_variance"] + delay_sd**2)
            before = np.array([row["estimated"][key] for key in settings])
            after = diffusion_reference({"training": contaminated})

            # Independent check with the analytic scaling of the moment estimator.
            factor = (contaminated["duration_variance"] / training["duration_variance"])**0.25
            decision_mean = training["duration_mean"] - before[2]
            scale_check = np.array([before[0] / factor, before[1] * factor,
                                    before[2] + delay_mean - decision_mean * (factor**2 - 1.)])
            np.testing.assert_allclose(after, scale_check, rtol=0., atol=1e-7)
            np.testing.assert_allclose(after[0] * after[1], before[0] * before[1], rtol=0., atol=1e-9)
            results.append({**record, "baseline": dict(zip(settings, before.tolist())),
                            "with_delay": dict(zip(settings, after.tolist())),
                            "change": dict(zip(settings, (after - before).tolist())),
                            "abstention": ("parametros_fora_do_desenho" if not (
                                0.15 <= after[1] <= 2. and 0. <= after[2] <= 1.) else None)})
    return dict(evidence="sensibilidade_em_momentos_sinteticos", delay_assumption="independente_do_tempo_de_decisao",
                results=results)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    parser.add_argument("--latency-sensitivity", type=Path, help="salva a sensibilidade a atraso sintético do DDM")
    args = parser.parse_args()
    source = args.report.read_bytes()
    data = json.loads(source).get("cognitive_processes", {})
    if data.get("evidence") != "simulacao_exclusiva":
        parser.error("use o relatório sintético com processos cognitivos")
    if args.latency_sensitivity:
        sensitivity = diffusion_latency_sensitivity(data["diffusion"])
        sensitivity["simulation_sha256"] = sha256(source).hexdigest()
        args.latency_sensitivity.write_text(json.dumps(sensitivity, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    deviations = [
        ("DDM", max(np.max(np.abs(diffusion_reference(row) -
                                  [row["estimated"][key] for key in ("drift", "half_boundary", "nondecision_seconds")]))
                    for row in data["diffusion"] if row["estimated"]), 1e-7),
        ("SDT", max(np.max(np.abs(detection_reference(row) -
                                  [row["estimate"][key] for key in ("d_prime", "criterion")]))
                    for row in data["detection"] if row["estimate"]), 1e-10),
        ("Aprendizagem", max(np.max(np.abs(learning_reference(row) -
                                           [row[key] for key in ("fitted_alpha", "coarse_grid_alpha", "delta_log_loss",
                                                                 "stationary_bayes_log_loss", "constant_log_loss")]))
                             for row in data["learning"]), 1e-10),
    ]
    print(f"NumPy {np.__version__} · SciPy {scipy.__version__}")
    for name, delta, limit in deviations:
        print(f"{name} · diferença máxima {delta:.3e} · tolerância {limit:.1e}")
        if not delta <= limit:
            parser.exit(1, f"{name} fora da tolerância numérica.\n")


if __name__ == "__main__":
    main()
