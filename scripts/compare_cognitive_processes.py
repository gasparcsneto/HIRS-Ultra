#!/usr/bin/env python3
"""Compare synthetic cognitive-process results with SciPy and NumPy."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
import scipy
from scipy.integrate import quad
from scipy.optimize import nnls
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


def practice_basis(model, trials, rate):
    if model == "exponential":
        return np.exp(-rate * (trials - 1.))
    return trials**(-rate)


def fit_practice_curve(model, trials, times, rates):
    """Profile an unknown rate with nonnegative asymptote and initial excess."""
    profiles = []
    for rate in rates:
        basis = np.column_stack([np.ones(len(trials)), practice_basis(model, trials, rate)])
        weights, residual = nnls(basis, times)
        profiles.append((residual, float(rate), weights))
    residual, rate, (asymptote, excess) = min(profiles, key=lambda item: item[0])
    near = [trial_rate for loss, trial_rate, _ in profiles if loss <= residual * 1.01]
    return dict(rate=rate, asymptote=float(asymptote), initial_excess=float(excess),
                near_best_rates=[min(near), max(near)],
                rate_on_grid_boundary=rate in (rates[0], rates[-1]))


def practice_curves_study():
    trials = np.arange(1, 65, dtype=float)
    training_sizes = (12, 40)
    validation_start = training_sizes[-1]
    rates = np.geomspace(0.005, 2., 161)
    seeds = (47183, 47189, 47191, 47207, 47221, 47237)
    generating_curves = {
        "stationary": np.full_like(trials, .53),
        "exponential": .33 + .44 * practice_basis("exponential", trials, .10),
        "power": .33 + .44 * practice_basis("power", trials, .50),
        "combined_exponentials": .33 + .22 * practice_basis("exponential", trials, .22)
        + .22 * practice_basis("exponential", trials, .025),
    }

    def errors(predicted, held_out):
        residual = predicted - held_out
        return dict(rmse=float(np.sqrt(np.mean(residual**2))), bias=float(np.mean(residual)))

    results = []
    for seed in seeds:
        noise = np.random.default_rng(seed).normal(0., .045, len(trials))
        for generator, expected in generating_curves.items():
            observed = expected + noise
            for train_n in training_sizes:
                training, held_out = observed[:train_n], observed[validation_start:]
                stationary = errors(training.mean(), held_out)
                models = {}
                for model in ("exponential", "power"):
                    estimate = fit_practice_curve(model, trials[:train_n], training, rates)
                    forecast = estimate["asymptote"] + estimate["initial_excess"] * practice_basis(
                        model, trials[validation_start:], estimate["rate"])
                    models[model] = {**estimate, **errors(forecast, held_out),
                                     "abstention": ("amplitude_de_ganho_no_limite"
                                                    if estimate["initial_excess"] <= 1e-10 else
                                                    "taxa_no_limite_da_grade" if estimate["rate_on_grid_boundary"]
                                                    else None)}
                results.append(dict(seed=seed, generator=generator, train_n=train_n,
                                    held_out_n=len(held_out), stationary=stationary, **models))
    return dict(evidence="simulacao_exclusiva", training_sizes=training_sizes,
                validation_trials=[validation_start + 1, len(trials)],
                rate_grid=dict(n=len(rates), minimum=float(rates[0]), maximum=float(rates[-1])),
                near_best_training_residual_relative_tolerance=.01, seeds=seeds, results=results)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path, nargs="?")
    parser.add_argument("--latency-sensitivity", type=Path, help="salva a sensibilidade a atraso sintético do DDM")
    parser.add_argument("--practice-curves", type=Path, help="compara curvas sintéticas de prática com corte temporal")
    args = parser.parse_args()
    if args.practice_curves:
        study = practice_curves_study()
        args.practice_curves.write_text(json.dumps(study, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    if args.report is None:
        if args.practice_curves and not args.latency_sensitivity:
            return
        parser.error("informe o relatório sintético para a comparação dos processos ou use --practice-curves")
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
