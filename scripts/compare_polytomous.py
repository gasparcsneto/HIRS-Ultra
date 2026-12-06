#!/usr/bin/env python3
"""Independent SciPy verification of the synthetic ordinal HPCL report."""
import argparse
import json
from pathlib import Path

import numpy as np
import scipy
from scipy.optimize import minimize
from scipy.special import expit, softmax

from compare_hpcl import SimulatedRandom

TRAIN = np.linspace(-2.5, 2.5, 41)
ABILITY = np.linspace(-5, 5, 61)


def probabilities(family, slope, steps, theta):
    ability = np.atleast_1d(theta)
    if family == "grm":
        upper = expit(slope * (ability[:, None] - steps))
        return np.column_stack((1 - upper[:, 0], upper[:, 0] - upper[:, 1], upper[:, 1]))
    increments = slope * (ability[:, None] - steps)
    return softmax(np.column_stack((np.zeros(len(ability)), increments.cumsum(axis=1))), axis=1)


def estimate_reference(row):
    simulated = row["simulated"]
    family = simulated["family"]
    generator = SimulatedRandom(row["seed"] + 6000)
    probabilities_by_theta = probabilities(family, simulated["slope"], simulated["steps"], TRAIN)
    draws = np.array([[generator.uniform() for _ in range(80)] for _ in TRAIN])
    labels = (draws >= probabilities_by_theta[:, 0, None]).astype(int)
    labels += (draws >= probabilities_by_theta[:, :2].sum(axis=1)[:, None]).astype(int)
    counts = np.array([np.bincount(sample, minlength=3) for sample in labels])

    def unpack(x):
        slope = 1 if family == "pcm" else np.exp(x[2])
        return slope, np.array([x[0], x[0] + np.exp(x[1]) if family == "grm" else x[1]])

    def loss(x):
        slope, steps = unpack(x)
        p = probabilities(family, slope, steps, TRAIN)
        return -np.mean(np.sum(counts * np.log(np.maximum(p, 1e-300)), axis=1)) / 80

    initial = [-0.6, np.log(1.2) if family == "grm" else 0.6]
    if family != "pcm":
        initial.append(0)
    result = minimize(loss, initial, method="BFGS", jac="3-point", options={"gtol": 1e-8})
    if not result.success:
        raise ValueError(result.message)
    return np.r_[unpack(result.x)[0], unpack(result.x)[1]]


def check_ordinal(row):
    estimated = row["estimated"]
    fitted = np.r_[estimated["slope"], estimated["steps"]]
    theta = np.array([point["theta"] for point in row["curve"]])
    p = probabilities(estimated["family"], estimated["slope"], estimated["steps"], theta)
    plus = probabilities(estimated["family"], estimated["slope"], estimated["steps"], theta + 1e-5)
    minus = probabilities(estimated["family"], estimated["slope"], estimated["steps"], theta - 1e-5)
    info = np.sum(((plus - minus) / 2e-5)**2 / p, axis=1)
    return (np.max(np.abs(fitted - estimate_reference(row))),
            np.max(np.abs(p - [point["probabilities"] for point in row["curve"]])),
            np.max(np.abs(info - [point["information"] for point in row["curve"]])))


def check_trace(example):
    posterior = np.exp(-ABILITY**2 / 2)
    posterior /= posterior.sum()
    errors = []
    for record in example["trace"]:
        index = record["item"] - 1
        center = (index // 3) * 0.78 - 1.56
        slope = [0.78, 1.53, 1.16, 1.78, 0.94][(index * 7) % 5]
        likelihood = probabilities("gpcm", slope, [center - 0.62, center + 0.62], ABILITY)
        posterior *= likelihood[:, record["response"]]
        posterior /= posterior.sum()
        mean = posterior @ ABILITY
        sd = np.sqrt(posterior @ (ABILITY - mean)**2)
        errors.append(abs(record["posterior_sd"] - sd))
    return max(*errors, abs(example["estimate"] - mean))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    path = parser.parse_args().report
    report = json.loads(path.read_text())
    if report.get("version") not in {"1.0.0", "1.1.0", "1.2.0", "1.3.0", "1.4.0"} or report.get("training_anchor") != "theta_conhecido_no_treino_sintetico":
        parser.error("use o relatório sintético de modelos politômicos")
    maxima = np.max([check_ordinal(row) for row in report["calibrations"]], axis=0)
    trace = max(check_trace(strategy["example"]) for run in report["cat"] for strategy in run["strategies"])
    print(f"NumPy {np.__version__} · SciPy {scipy.__version__}")
    print("Máximos · parâmetros {:.3e} · curvas {:.3e} · informação {:.3e} · posterior CAT {:.3e}".format(*maxima, trace))
    if np.any(maxima > [1e-4, 1e-12, 1e-8]) or trace > 1e-12:
        parser.exit(1, "Divergência acima da tolerância.\n")


if __name__ == "__main__":
    main()
