#!/usr/bin/env python3
"""Sensitivity of synthetic two-method transfer with independently fitted measurement."""
import argparse
import json
from pathlib import Path
from time import perf_counter

import numpy as np
from scipy.linalg import lstsq
from scipy.stats import norm, t

LOADS = np.array([1., .8])
INTERCEPTS = np.array([.12, -.08])
METHOD_SD = np.array([.22, .26])
REFERENCE_SD = .12
REFERENCE_BOUND = .20
SHIFT = .20
CALIBRATION_N = 128
PAIRS = (16, 64, 128)
CORRELATIONS = (0., .45, .80)
SEEDS = {"development": (7207, 7211), "validation": (8209, 8219, 8221, 8231)}
REPLICATES = 512
TAIL = 1.5
NOMINAL = .90
GATE_ALPHA = .05


def fit_measurement(theta, y):
    """OLS conditional on a labelled calibration factor; subjects are rows."""
    centered = theta - theta.mean(axis=-1, keepdims=True)
    ss = (centered**2).sum(axis=-1)
    if np.any(ss <= 1e-10):
        raise ValueError("Calibração sem amplitude para identificar cargas.")
    load = (centered[..., None] * y).sum(axis=-2) / ss[..., None]
    center = y.mean(axis=-2) - load * theta.mean(axis=-1)[..., None]
    residual = y - center[..., None, :] - theta[..., None] * load[..., None, :]
    covariance = np.swapaxes(residual, -2, -1) @ residual / (theta.shape[-1] - 2)
    if np.any(np.linalg.eigvalsh(covariance)[..., 0] <= 1e-10):
        raise ValueError("Covariância singular na calibração.")
    return center, load, covariance, ss, theta.mean(axis=-1)


def weights(load, covariance):
    inverse = np.linalg.solve(covariance, load[..., None])[..., 0]
    information = (inverse * load).sum(axis=-1)
    if np.any(information <= 1e-10):
        raise ValueError("Cargas sem informação para o contraste.")
    return inverse / information[..., None], 1 / information


def independent_check(theta, responses, anchor, load, covariance, operator):
    design = np.column_stack((np.ones(len(theta)), theta))
    coefficients = lstsq(design, responses, lapack_driver="gelsd")[0]
    np.testing.assert_allclose(coefficients, np.stack((anchor, load)), atol=1e-12)
    whiten = np.linalg.solve(np.linalg.cholesky(covariance), np.eye(len(load)))
    reference = lstsq((whiten @ load)[:, None], whiten, lapack_driver="gelsy")[0][0]
    np.testing.assert_allclose(reference, operator, atol=1e-12)
    np.testing.assert_allclose(operator @ load, 1, atol=1e-12)


def draws(seeds, covariance):
    """Calibration, paired reference, and held-out targets use disjoint RNG streams."""
    for seed in seeds:
        calibration, pairing, holdout = [np.random.default_rng(stream)
                                         for stream in np.random.SeedSequence(seed).spawn(3)]
        theta = calibration.normal(size=(REPLICATES, CALIBRATION_N))
        calibrated = INTERCEPTS + theta[..., None] * LOADS + calibration.multivariate_normal(
            np.zeros(2), covariance, size=theta.shape)
        pairs = pairing.normal(size=(REPLICATES, max(PAIRS)))
        methods = INTERCEPTS + pairs[..., None] * LOADS + pairing.multivariate_normal(
            np.zeros(2), covariance, size=pairs.shape)
        reference = pairs + REFERENCE_SD * pairing.normal(size=pairs.shape)
        target = holdout.normal(size=REPLICATES)
        observed = INTERCEPTS + target[:, None] * LOADS + holdout.multivariate_normal(
            np.zeros(2), covariance, size=REPLICATES)
        yield theta, calibrated, methods, reference, target, observed


def statistics(truth, estimate, radius, admitted):
    values = {}
    for label, stratum in (("marginal", np.ones(len(truth), dtype=bool)),
                           ("lower_tail", truth < -TAIL), ("upper_tail", truth > TAIL)):
        error = estimate - truth
        covered = np.abs(error) <= radius
        rows = {}
        for name, keep in (("before_selection", stratum), ("after_selection", stratum & admitted)):
            count = int(keep.sum())
            hits = int(covered[keep].sum())
            rows[name] = dict(n=count, covered=hits, coverage=hits / count if count else None,
                              width=float(np.mean(2 * radius[keep])) if count else None,
                              bias=float(np.mean(error[keep])) if count else None,
                              rmse=float(np.sqrt(np.mean(error[keep] ** 2))) if count else None)
        rows["retention"] = rows["after_selection"]["n"] / stratum.sum() if stratum.any() else None
        values[label] = rows
    return values


def study():
    output = dict(nominal=NOMINAL, gate_alpha=GATE_ALPHA, reference_bound=REFERENCE_BOUND,
                  shift=SHIFT, calibration_n=CALIBRATION_N, tail=TAIL, seeds=SEEDS,
                  replicates_per_seed=REPLICATES, parameter_recovery=[], results=[])
    for rho in CORRELATIONS:
        covariance = np.outer(METHOD_SD, METHOD_SD) * [[1., rho], [rho, 1.]]
        for phase, seeds in SEEDS.items():
            theta, calibrated, methods, reference, truth, observed = [
                np.concatenate(column) for column in zip(*draws(seeds, covariance))]
            anchor, load, fitted_covariance, ss, mean_theta = fit_measurement(theta, calibrated)
            operator, variance = weights(load, fitted_covariance)
            independent_check(theta[0], calibrated[0], anchor[0], load[0], fitted_covariance[0], operator[0])
            fitted_correlation = fitted_covariance[:, 0, 1] / np.sqrt(
                fitted_covariance[:, 0, 0] * fitted_covariance[:, 1, 1])
            output["parameter_recovery"].append(dict(
                phase=phase, correlation=rho,
                load_rmse=np.sqrt(((load - LOADS) ** 2).mean(axis=0)).tolist(),
                intercept_rmse=np.sqrt(((anchor - INTERCEPTS) ** 2).mean(axis=0)).tolist(),
                correlation_bias=float(np.mean(fitted_correlation - rho)),
                correlation_rmse=float(np.sqrt(np.mean((fitted_correlation - rho) ** 2)))))
            diag_covariance = fitted_covariance * np.eye(2)
            naive, naive_variance = weights(load, diag_covariance)
            factor = 1 / CALIBRATION_N
            z, gate = norm.ppf((1 + NOMINAL) / 2), t.ppf(1 - GATE_ALPHA / 2, CALIBRATION_N - 2)
            for size in PAIRS:
                method_average, paired_reference = methods[:, :size].mean(axis=1), reference[:, :size].mean(axis=1)
                for design, method_bias, reference_bias, documented_anchor in (
                    ("compatible", 0., 0., True),
                    ("target_shared_bias", SHIFT, 0., True),
                    ("reference_shared_bias", SHIFT, SHIFT, False),
                    ("undocumented_compatible", 0., 0., False),
                ):
                    target = observed + method_bias * LOADS
                    bridge = method_average + method_bias * LOADS
                    anchor_reference = paired_reference + reference_bias
                    raw = np.sum(operator * (target - anchor), axis=-1)
                    contrast = np.sum(operator * (bridge - anchor), axis=-1) - anchor_reference
                    corrected = raw - contrast
                    # The same fitted intercept cancels in the paired estimator.
                    # Delta approximation for slope estimation, evaluated at the
                    # estimated positions. Reference error enters only the bridge.
                    se_contrast = np.sqrt((variance + REFERENCE_SD**2) / size
                                          + variance * (factor + (anchor_reference - mean_theta)**2 / ss))
                    eligible_contrast = np.abs(contrast) <= gate * se_contrast
                    position_difference = corrected - anchor_reference
                    paired_radius = z * np.sqrt(variance * (1 + 1 / size)
                                                + REFERENCE_SD**2 / size
                                                + variance * position_difference**2 / ss)
                    raw_radius = z * np.sqrt(variance * (1 + factor + (raw - mean_theta)**2 / ss))
                    naive_fit = np.sum(naive * (target - anchor), axis=-1)
                    naive_radius = z * np.sqrt(naive_variance *
                                                (1 + factor + (naive_fit - mean_theta)**2 / ss))
                    for method, estimate, radius, admitted in (
                        ("diagonal", naive_fit, naive_radius, eligible_contrast),
                        ("covariance", raw, raw_radius, eligible_contrast),
                        ("contrast_only", corrected, paired_radius, eligible_contrast),
                        ("anchor_gate", corrected, paired_radius, eligible_contrast & documented_anchor),
                        ("bound_sensitivity", corrected, paired_radius + REFERENCE_BOUND,
                         eligible_contrast & documented_anchor),
                    ):
                        output["results"].append(dict(phase=phase, correlation=rho, pairs=size, design=design,
                                                      method=method, statistics=statistics(truth, estimate,
                                                                                           radius, admitted)))
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    start = perf_counter()
    args.output.write_text(json.dumps(study(), indent=2, allow_nan=False) + "\n", encoding="utf-8")
    print(f"Resultados sintéticos em {perf_counter() - start:.2f} s · {args.output}")


if __name__ == "__main__":
    main()
