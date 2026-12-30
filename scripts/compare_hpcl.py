#!/usr/bin/env python3
"""Check HPCL 1.2 synthetic 2PL and omega outputs against SciPy and NumPy."""
import argparse
import json
from math import cos, log, sqrt, tau
from pathlib import Path

import numpy as np
import scipy
from scipy.linalg import eigh
from scipy.optimize import minimize
from scipy.special import logsumexp


class SimulatedRandom:
    def __init__(self, seed):
        self.state = seed

    def uniform(self):
        self.state = (6364136223846793005 * self.state + 1442695040888963407) % (1 << 64)
        return ((self.state >> 12) + 0.5) / (1 << 52)

    def normal(self):
        return sqrt(-2 * log(self.uniform())) * cos(tau * self.uniform())


def mle_reference(seed, experiment):
    rng = SimulatedRandom(seed + 3000)
    slopes = np.array(experiment["true_slopes"])
    difficulties = np.array(experiment["true_difficulties"])
    n = experiment["train"]
    patterns = np.array([[(row >> k) & 1 for k in range(slopes.size)] for row in range(1 << slopes.size)])
    counts = np.zeros(len(patterns))
    for _ in range(n):
        theta = rng.normal()
        uniform = np.array([rng.uniform() for _ in slopes])
        success = uniform < 1 / (1 + np.exp(-slopes * (theta - difficulties)))
        counts[int(success @ (1 << np.arange(slopes.size)))] += 1
    grid = np.linspace(-5, 5, 51)
    log_weights = -grid**2 / 2 - logsumexp(-grid**2 / 2)
    prior_sd = np.array([3.0] * slopes.size + [0.7] * slopes.size)

    def marginal_loss(parameters):
        intercept, log_slopes = np.split(parameters, 2)
        logits = intercept + grid[:, None] * np.exp(log_slopes)
        log_probability = (logits @ patterns.T) - np.logaddexp(0, logits).sum(axis=1)[:, None]
        marginal = logsumexp(log_weights[:, None] + log_probability, axis=0)
        return (-counts @ marginal + np.sum((parameters / prior_sd)**2) / 2) / n

    reference = minimize(marginal_loss, np.zeros(prior_sd.size), method="BFGS",
                         jac="3-point", options={"gtol": 2e-8, "maxiter": 250})
    if not reference.success:
        raise ValueError(reference.message)
    return reference.x


def omega_reference(seed):
    rng = SimulatedRandom(seed + 5000)
    loadings = np.array([0.47, 0.61, 0.72, 0.81, 0.88])
    noise = np.sqrt(1 - loadings**2)
    sample = np.array([rng.normal() * loadings + noise * [rng.normal() for _ in loadings]
                       for _ in range(2000)])
    correlation = np.corrcoef(sample, rowvar=False)
    reduced = correlation.copy()
    np.fill_diagonal(reduced, 1 - 1 / np.diag(np.linalg.inv(correlation)))
    for _ in range(250):
        values, vectors = eigh(reduced, subset_by_index=[4, 4])
        estimated = np.sqrt(values[0]) * vectors[:, 0]
        if np.max(np.abs(np.diag(reduced) - estimated**2)) < 1e-9:
            common = estimated.sum()**2
            return common / (common + np.sum(1 - estimated**2))
        np.fill_diagonal(reduced, estimated**2)
    raise ValueError("eixos principais sem convergência")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    args = parser.parse_args()
    report = json.loads(args.report.read_text())
    if report.get("version") not in {"1.2.0", "1.3.0", "1.4.0"} or report.get("evidence") != "simulacao_exclusiva":
        parser.error("use um relatório sintético HPCL 1.2.0 a 1.4.0")
    experiment = report["two_parameter"]
    omegas = {row["seed"]: row["estimate"]["coefficient"] for row in report["omega_standardized"]}
    print(f"NumPy {np.__version__} · SciPy {scipy.__version__}")
    worst_parameters = worst_omega = 0.0
    for row in experiment["trials"]:
        estimate = row["calibration"]
        slopes = np.array(estimate["slopes"])
        parameters = np.r_[-slopes * estimate["difficulties"], np.log(slopes)]
        difference = np.max(np.abs(parameters - mle_reference(row["seed"], experiment)))
        omega_difference = abs(omegas[row["seed"]] - omega_reference(row["seed"]))
        worst_parameters = max(worst_parameters, difference)
        worst_omega = max(worst_omega, omega_difference)
        print(f"Semente {row['seed']} · diferença 2PL {difference:.3e} · diferença ômega {omega_difference:.3e}")
    if worst_parameters > 1e-4 or worst_omega > 1e-8:
        parser.exit(1, "Divergência acima da tolerância numérica.\n")


if __name__ == "__main__":
    main()
