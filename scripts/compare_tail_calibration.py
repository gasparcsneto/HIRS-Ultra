#!/usr/bin/env python3
"""Paired synthetic validation on fixed, content-balanced forms. No participant inputs."""

import argparse
import json

import numpy as np
from numpy.polynomial.hermite import hermgauss
from scipy.special import expit, logsumexp

GRID = np.linspace(-8, 8, 401)
NORMAL = -GRID**2 / 2
BROAD = -GRID**2 / 6
T3 = -2 * np.log1p(GRID**2 / 3)
# Normalize each prior before mixing. Mass, rather than peak height, sets the mixture.
MIXTURE = np.logaddexp(NORMAL - logsumexp(NORMAL) + np.log(0.8),
                       BROAD - logsumexp(BROAD) + np.log(0.2))
POINTS, WEIGHTS = hermgauss(11)
SHIFTS = 0.40 * np.sqrt(2) * POINTS
LOG_WEIGHTS = np.log(WEIGHTS / np.sqrt(np.pi))
SEEDS = {"desenvolvimento": (70493, 70501), "validacao": (81307, 81317, 81323, 81331)}
LENGTHS = (8, 16)
PERTURBATIONS = ("nominal", "independente", "deslocamento_compartilhado")


def shared_likelihood(response, probabilities):
    return logsumexp(np.stack([float_log_likelihood(response, node) for node in probabilities])
                     + LOG_WEIGHTS[:, None, None], axis=0)


def beliefs(response, discrimination, difficulty, anchor=None, bridge_noise=None):
    # Likelihoods over the common theta grid at all shift quadrature nodes.
    p = expit(discrimination * (GRID[None, :, None] - difficulty - SHIFTS[:, None, None]))
    baseline = float_log_likelihood(response, p[len(SHIFTS) // 2])
    averaged = np.einsum("q,qgi->gi", np.exp(LOG_WEIGHTS), p)
    independent = float_log_likelihood(response, averaged)
    models = {
        "normal": baseline + NORMAL,
        "amplo": baseline + BROAD,
        "student_t3": baseline + T3,
        "mistura": baseline + MIXTURE,
        "itens_independentes": independent + NORMAL,
        "deslocamento_compartilhado": shared_likelihood(response, p) + NORMAL,
    }
    if anchor is not None:
        # One external observation measures the common shift with known SE 0.20.
        # Update N(0, 0.40²) conjugately before using any participant response.
        mean, scale = 0.8 * anchor, np.sqrt(0.032)
        shifts = mean + scale * np.sqrt(2) * POINTS
        p = expit(discrimination * (GRID[None, :, None] - difficulty - shifts[:, None, None]))
        anchored = shared_likelihood(response, p)
        models["ancora_externa"] = anchored + NORMAL
        models["ancora_externa_prior_amplo"] = anchored + BROAD
        # Stress the same validation responses with a systematic error in transfer.
        for suffix, error in (("positivo", .20), ("negativo", -.20)):
            biased_shifts = shifts + 0.8 * error
            biased = expit(discrimination * (GRID[None, :, None] - difficulty - biased_shifts[:, None, None]))
            models["ancora_vies_" + suffix] = shared_likelihood(response, biased) + BROAD
            if bridge_noise is not None:
                # In 16 independent pairs the observed contrast has SD .30.
                # The bridge estimates the transfer error against a matched scale.
                raw_anchor = anchor + error
                offset_estimate = error + bridge_noise
                variance = .20**2 + .30**2 / 16
                posterior_variance = 1 / (1 / .40**2 + 1 / variance)
                matched = posterior_variance / variance * (raw_anchor - offset_estimate)
                nodes = matched + np.sqrt(2 * posterior_variance) * POINTS
                p = expit(discrimination * (GRID[None, :, None] - difficulty - nodes[:, None, None]))
                models["ponte_" + suffix] = shared_likelihood(response, p) + BROAD
    return models


def float_log_likelihood(response, p):
    return response @ np.log(p).T + (1 - response) @ np.log1p(-p).T


def summaries(theta, log_mass, information, sensitivity=0):
    posterior = np.exp(log_mass - logsumexp(log_mass, axis=1, keepdims=True))
    cumulative = np.cumsum(posterior, axis=1)
    bounds = np.array([np.interp((0.05, 0.95), row, GRID) for row in cumulative])
    bounds += sensitivity * np.array([-1, 1])
    estimate = posterior @ GRID
    return np.column_stack((
        (bounds[:, 0] <= theta) & (theta <= bounds[:, 1]),
        bounds[:, 1] - bounds[:, 0],
        estimate - theta,
        (estimate - theta)**2,
        information,
    ))


def run(seed, population, perturbation, n=600, bridge=False):
    # Preserve the three established streams and add independent calibration noise.
    ability_rng, item_rng, response_rng, calibration_rng = (
        np.random.default_rng(stream) for stream in np.random.SeedSequence(seed).spawn(4)
    )
    theta = (ability_rng.normal(size=n) if population == "normal"
             else ability_rng.standard_t(4, size=n) / np.sqrt(2))
    discrimination = item_rng.uniform(0.85, 1.65, 32)
    difficulty = np.tile(np.linspace(-2.5, 2.5, 16), 2)
    if perturbation == "independente":
        perturb = item_rng.normal(0, 0.40, size=32)
    elif perturbation == "deslocamento_compartilhado":
        perturb = item_rng.normal(0, 0.40)
    else:
        perturb = 0
    anchor = float(perturb + calibration_rng.normal(0, .20)) if perturbation == "deslocamento_compartilhado" else None
    bridge_noise = (np.random.default_rng(np.random.SeedSequence(seed).spawn(5)[4]).normal(0, .30 / np.sqrt(16))
                    if bridge and anchor is not None else None)
    p = expit(discrimination * (theta[:, None] - difficulty - perturb))
    response = (response_rng.uniform(size=p.shape) < p).astype(float)
    panel_order = np.stack([item_rng.permutation(16), item_rng.permutation(16) + 16])
    for length in LENGTHS:
        selected = np.zeros((n, 32), dtype=bool)
        results = {}
        # Four equally allocated panels, paired across all estimators.
        for panel in range(4):
            rows = np.arange(panel, n, 4)
            item = panel_order[:, (np.arange(length // 2) + 4 * panel) % 16].ravel()
            selected[np.ix_(rows, item)] = True
            info = ((discrimination[item] ** 2) * p[np.ix_(rows, item)] * (1 - p[np.ix_(rows, item)])).sum(axis=1)
            result = beliefs(response[np.ix_(rows, item)], discrimination[item], difficulty[item], anchor, bridge_noise)
            for method, log_mass in result.items():
                results.setdefault(method, np.empty((n, 5)))[rows] = summaries(theta[rows], log_mass, info)
            for suffix in ("positivo", "negativo"):
                biased = result.get("ancora_vies_" + suffix)
                if biased is not None:
                    results.setdefault("sensibilidade_" + suffix, np.empty((n, 5)))[rows] = (
                        summaries(theta[rows], biased, info, sensitivity=.20)
                    )
        assert np.all(selected[:, :16].sum(axis=1) == length // 2)
        assert np.all(selected[:, 16:].sum(axis=1) == length // 2)
        yield length, theta, results, float(selected.mean(axis=0).max())


def aggregate(blocks):
    theta = np.concatenate([block[0] for block in blocks])
    regions = {"todos": np.ones(theta.shape, dtype=bool), "inferior": theta < -1.5,
               "centro": np.abs(theta) <= 1.5, "superior": theta > 1.5}
    table = {}
    for estimator in blocks[0][1]:
        values = np.concatenate([block[1][estimator] for block in blocks])
        table[estimator] = {}
        for name, mask in regions.items():
            coverage, width, bias, mse, info = values[mask].mean(axis=0)
            table[estimator][name] = dict(n=int(mask.sum()), coverage=float(coverage), width=float(width),
                                          bias=float(bias), rmse=float(np.sqrt(mse)), information=float(info))
    return dict(max_exposure=max(block[2] for block in blocks), results=table)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bridge", action="store_true", help="acrescenta calibração por contraste externo")
    args = parser.parse_args()
    groups = []
    for phase, seeds in SEEDS.items():
        for population in ("normal", "t4"):
            for perturbation in PERTURBATIONS:
                blocks = {length: [] for length in LENGTHS}
                for seed in seeds:
                    for length, theta, results, exposure in run(seed, population, perturbation, bridge=args.bridge):
                        blocks[length].append((theta, results, exposure))
                groups.extend(dict(phase=phase, population=population, perturbation=perturbation,
                                   length=length, **aggregate(rows)) for length, rows in blocks.items())
    print(json.dumps(dict(seeds=SEEDS, target=0.90, groups=groups), indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
