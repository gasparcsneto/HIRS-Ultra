#!/usr/bin/env python3
"""Sensitivity of synthetic two-method transfer with independently fitted measurement."""
import argparse
from fractions import Fraction
from hashlib import sha256
import json
from math import comb, sqrt
from pathlib import Path
from time import perf_counter

import numpy as np
from scipy.linalg import lstsq
from scipy.optimize import root
from scipy.stats import beta, binom, binomtest, chi2, f, fligner, mannwhitneyu, norm, t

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
SCALE_REFERENCE_SD = .20
SCALE_CORRELATION = .80
SCALE_SEEDS = {"development": (9133, 9151), "validation": (10103, 10111, 10133, 10139)}
SCALE_MARGIN = .10
MIN_REFERENCE_SIGNAL = .10
MIN_TRANSFER_SLOPE = .25
CURVATURE_SEEDS = {"development": (11909, 11939), "validation": (13001, 13003, 13007, 13009)}
REFERENCE_KNOTS = (-2., -1., 0., 1., 2.)
REFERENCE_DEPENDENCE_SEEDS = {"development": (14009, 14011), "validation": (15013, 15017, 15031, 15053)}
REFERENCE_CONFIRMATION_SEEDS = (23011, 23017, 23021, 23027)
QUARTIC_PROBES = np.linspace(0, 1, num=5)
BERNSTEIN_BASIS = np.stack([
    comb(4, index) * QUARTIC_PROBES**index * (1 - QUARTIC_PROBES)**(4-index)
    for index in range(5)
], axis=1)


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


def statistics(truth, estimate, radius, admitted, estimable=None):
    values = {}
    available = np.ones(len(truth), dtype=bool) if estimable is None else estimable
    for label, stratum in (("marginal", np.ones(len(truth), dtype=bool)),
                           ("lower_tail", truth < -TAIL), ("upper_tail", truth > TAIL)):
        error = estimate - truth
        covered = np.abs(error) <= radius
        rows = {}
        for name, keep in (("before_selection", stratum & available),
                           ("after_selection", stratum & available & admitted)):
            count = int(keep.sum())
            hits = int(covered[keep].sum())
            rows[name] = dict(n=count, covered=hits, coverage=hits / count if count else None,
                              width=float(np.mean(2 * radius[keep])) if count else None,
                              bias=float(np.mean(error[keep])) if count else None,
                              rmse=float(np.sqrt(np.mean(error[keep] ** 2))) if count else None)
        rows["retention"] = rows["after_selection"]["n"] / stratum.sum() if stratum.any() else None
        if estimable is not None:
            rows["attempted"] = int(stratum.sum())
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


def scale_draws(seeds, *, audit_n=CALIBRATION_N):
    cov = np.outer(METHOD_SD, METHOD_SD) * [[1., SCALE_CORRELATION], [SCALE_CORRELATION, 1.]]
    for seed in seeds:
        calibration, bridge, evaluation, audit = [np.random.default_rng(stream)
                                                  for stream in np.random.SeedSequence(seed).spawn(4)]
        labelled = calibration.normal(size=(REPLICATES, CALIBRATION_N))
        measured = INTERCEPTS + labelled[..., None] * LOADS + calibration.multivariate_normal(
            np.zeros(2), cov, size=labelled.shape)
        anchor, load, fitted_cov, _, _ = fit_measurement(labelled, measured)
        operator, variance = weights(load, fitted_cov)
        paired = bridge.normal(size=(REPLICATES, max(PAIRS)))
        method_noise = bridge.multivariate_normal(np.zeros(2), cov, size=paired.shape)
        reference_noise = SCALE_REFERENCE_SD * bridge.normal(size=paired.shape)
        target = evaluation.normal(size=REPLICATES)
        target_noise = evaluation.multivariate_normal(np.zeros(2), cov, size=target.shape)
        audit_truth = audit.normal(size=(REPLICATES, audit_n))
        audit_noise = SCALE_REFERENCE_SD * audit.normal(size=audit_truth.shape)
        yield (anchor, operator, variance, paired, method_noise, reference_noise,
               target, target_noise, audit_truth, audit_noise)


def anchor_equivalence(truth, observed):
    """Check both prespecified margins on a separately labelled reference audit."""
    center, load, cov, ss, mean = fit_measurement(truth, observed[..., None])
    residual_variance = cov[..., 0, 0]
    center_se = np.sqrt(residual_variance * (1 / truth.shape[-1] + mean**2 / ss))
    load_se = np.sqrt(residual_variance / ss)
    critical = t.ppf(1 - GATE_ALPHA / 4, truth.shape[-1] - 2)
    return ((np.abs(center[..., 0]) + critical * center_se <= SCALE_MARGIN)
            & (np.abs(load[..., 0] - 1) + critical * load_se <= SCALE_MARGIN))


def affine_transfer(reference, method, target, target_variance, error_variance, *, error_covariance=0.):
    """Fit an inverse affine transfer with fixed reference-error moments."""
    n = reference.shape[-1]
    r_mean = reference.mean(axis=-1)
    m_mean = method.mean(axis=-1)
    r = reference - r_mean[..., None]
    m = method - m_mean[..., None]
    products = r * m
    sample_covariance = products.sum(axis=-1) / (n - 1)
    sample_variance = (r**2).sum(axis=-1) / (n - 1)
    signal = sample_variance - error_variance
    supported = signal > MIN_REFERENCE_SIGNAL
    denominator = np.where(supported, signal, 1.)
    slope = (sample_covariance - error_covariance) / denominator
    estimable = supported & (slope > MIN_TRANSFER_SLOPE)
    safe_slope = np.where(estimable, slope, 1.)
    difference = target - m_mean
    # Delta method using joint, centered linearizations of all four moments.
    squared_reference = r**2
    slope_if = (n / (n - 1)) * (products - products.mean(axis=-1, keepdims=True)
                        - safe_slope[..., None] * (squared_reference - squared_reference.mean(axis=-1, keepdims=True))
                        ) / denominator[..., None]
    influence = r - m / safe_slope[..., None] - (difference / safe_slope**2)[..., None] * slope_if
    bridge_variance = (influence**2).sum(axis=-1) / (n * (n - 1))
    return r_mean + difference / safe_slope, target_variance / safe_slope**2 + bridge_variance, slope, estimable


def verify_affine_reference():
    """Check scale, sign, orientation and the corrected moment independently."""
    x = np.linspace(-2, 2, num=16)
    y = .25 + 1.3 * x
    estimate, variance, slope, valid = affine_transfer(x, y, .25 + 1.3 * .65, .04, 0.)
    np.testing.assert_allclose([estimate, slope, variance], [.65, 1.3, .04 / 1.3**2], atol=1e-12, rtol=0)
    np.testing.assert_(valid)
    np.testing.assert_(not affine_transfer(np.zeros_like(x), y, .65, .04, .01)[3])
    error_var = .04

    def equations(params):
        residual = y - params[0] - params[1] * x
        return [residual.mean(), (x @ residual) / (len(x) - 1) + params[1] * error_var]

    alternate = root(equations, [0., 1.])
    np.testing.assert_(alternate.success)
    estimate, _, slope, _ = affine_transfer(x, y, 1., .04, error_var)
    np.testing.assert_allclose([slope, estimate], [alternate.x[1], (1. - alternate.x[0]) / alternate.x[1]],
                               atol=1e-12, rtol=0)


def scale_study():
    verify_affine_reference()
    designs = {"aligned": (1., 1., False), "method_scale": (1.25, 1., False),
               "reference_scale": (1., 1.25, False), "shared_scale": (1.25, 1.25, False),
               "stale_reference_audit": (1., 1.25, True)}
    output = dict(nominal=NOMINAL, seeds=SCALE_SEEDS, tail=TAIL, replicates_per_seed=REPLICATES,
                  audit_n=CALIBRATION_N, calibration_n=CALIBRATION_N, correlation=SCALE_CORRELATION,
                  reference_sd=SCALE_REFERENCE_SD, equivalence_margin=SCALE_MARGIN,
                  gate_alpha=GATE_ALPHA, min_reference_signal=MIN_REFERENCE_SIGNAL,
                  min_transfer_slope=MIN_TRANSFER_SLOPE, results=[])
    critical = norm.ppf((1 + NOMINAL) / 2)
    for phase, seeds in SCALE_SEEDS.items():
        (anchor, operator, variance, paired, method_noise, reference_noise, truth, target_noise,
         audit_truth, audit_noise) = [np.concatenate(column) for column in zip(*scale_draws(seeds))]
        for design, (method_scale, reference_scale, stale) in designs.items():
            for shift in (0., SHIFT):
                r = reference_scale * paired + shift + reference_noise
                method = INTERCEPTS + (method_scale * paired + shift)[..., None] * LOADS + method_noise
                target = INTERCEPTS + (method_scale * truth + shift)[..., None] * LOADS + target_noise
                projected = np.sum(operator[:, None, :] * (method - anchor[:, None, :]), axis=-1)
                projected_target = np.sum(operator * (target - anchor), axis=-1)
                audit_observed = audit_truth + audit_noise if stale else reference_scale * audit_truth + shift + audit_noise
                eligible = anchor_equivalence(audit_truth, audit_observed)
                for n in PAIRS:
                    rn, mn = r[:, :n], projected[:, :n]
                    delta = rn - mn
                    affine, affine_variance, slope, estimable = affine_transfer(
                        rn, mn, projected_target, variance, SCALE_REFERENCE_SD**2)
                    slope_diff = slope[estimable] - method_scale / reference_scale
                    for name, estimate, predicted_variance, available in (
                        ("intercept", projected_target + delta.mean(axis=1),
                         variance + delta.var(axis=1, ddof=1) / n, np.ones(len(truth), dtype=bool)),
                        ("affine_eiv", affine, affine_variance, estimable),
                    ):
                        output["results"].append(dict(
                            phase=phase, design=design, method=name, pairs=n, common_shift=shift,
                            generating_reference_scale=reference_scale, generating_method_scale=method_scale,
                            slope_rmse=float(np.sqrt(np.mean(slope_diff**2))) if name == "affine_eiv" and slope_diff.size else None,
                            audit_passes=int(eligible.sum()),
                            statistics=statistics(truth, estimate, critical * np.sqrt(predicted_variance),
                                                  eligible, available)))
    return output


def anchor_basis(values):
    return np.stack((np.ones_like(values), values, values**2 - 1.), axis=-1)


def anchor_knots(truth, observed):
    """Simultaneous equivalence at prespecified, empirically bracketed anchors."""
    basis = anchor_basis(truth)
    error = observed - truth
    transposed = np.swapaxes(basis, -1, -2)
    gram = transposed @ basis
    coefficients = np.linalg.solve(gram, transposed @ error[..., None])[..., 0]
    residual = error - np.sum(basis * coefficients[..., None, :], axis=-1)
    dof = truth.shape[-1] - basis.shape[-1]
    variance = (residual**2).sum(axis=-1) / dof
    targets = anchor_basis(np.array(REFERENCE_KNOTS))
    projected = coefficients @ targets.T
    uncertainty = np.sqrt(variance[..., None] * (targets.T * np.linalg.solve(gram, targets.T)).sum(axis=-2))
    critical = t.ppf(1 - GATE_ALPHA / (2 * len(targets)), dof)
    bracketed = (truth.min(axis=-1) <= min(REFERENCE_KNOTS)) & (truth.max(axis=-1) >= max(REFERENCE_KNOTS))
    eligible = bracketed & np.all(np.abs(projected) + critical * uncertainty <= SCALE_MARGIN, axis=-1)
    return eligible, projected


def verify_anchor_knots():
    labels = np.linspace(-2.5, 2.5, 32)
    observed = labels + .06 * (labels**2 - 1.)
    eligible, predicted = anchor_knots(labels, observed)
    coefficients, _, rank, _ = lstsq(anchor_basis(labels), observed - labels, lapack_driver="gelsd")
    np.testing.assert_(rank == 3)
    np.testing.assert_allclose(predicted, anchor_basis(np.array(REFERENCE_KNOTS)) @ coefficients, atol=1e-12, rtol=0)
    np.testing.assert_(not eligible)
    np.testing.assert_(anchor_knots(labels, labels)[0])
    unsupported = np.linspace(-1.5, 1.5, 32)
    np.testing.assert_(not anchor_knots(unsupported, unsupported)[0])


def curvature_study():
    verify_affine_reference()
    verify_anchor_knots()
    audits = (128, 384)
    designs = {
        "aligned": (0., 0.), "reference_curved_low": (.06, .06),
        "reference_curved_high": (.12, .12), "stale_audit": (.12, 0.),
    }
    paired_n = 64
    critical = norm.ppf((1 + NOMINAL) / 2)
    results = []
    for phase, seeds in CURVATURE_SEEDS.items():
        (anchor, operator, variance, paired, method_noise, reference_noise,
         truth, target_noise, audit_truth, audit_noise) = [
            np.concatenate(column) for column in zip(*scale_draws(seeds, audit_n=max(audits)))
        ]
        centered_methods = paired[..., None] * LOADS + INTERCEPTS + method_noise - anchor[:, None, :]
        target_methods = truth[:, None] * LOADS + INTERCEPTS + target_noise - anchor
        projected = np.sum(operator[:, None, :] * centered_methods, axis=-1)
        target = np.sum(operator * target_methods, axis=-1)
        for design, (reference_curve, audit_curve) in designs.items():
            reference = paired + reference_curve * (paired**2 - 1.) + reference_noise
            estimate, predicted_variance, _, supported = affine_transfer(
                reference[:, :paired_n], projected[:, :paired_n], target, variance, SCALE_REFERENCE_SD**2,
            )
            audit_observed = audit_truth + audit_curve * (audit_truth**2 - 1.) + audit_noise
            radius = critical * np.sqrt(predicted_variance)
            for n in audits:
                labels, measured = audit_truth[:, :n], audit_observed[:, :n]
                quadratic, _ = anchor_knots(labels, measured)
                for audit, eligible in (("linear", anchor_equivalence(labels, measured)), ("knots", quadratic)):
                    results.append(dict(phase=phase, design=design, audit=audit, audit_n=n,
                                        audit_passes=int(eligible.sum()),
                                        statistics=statistics(truth, estimate, radius, eligible, supported)))
    return dict(nominal=NOMINAL, seeds=CURVATURE_SEEDS, audit_sizes=audits, knots=REFERENCE_KNOTS,
                pairs=paired_n, replicates_per_seed=REPLICATES, correlation=SCALE_CORRELATION,
                equivalence_margin=SCALE_MARGIN, gate_alpha=GATE_ALPHA, designs=designs, results=results)


def reference_covariance_envelope(reference, method, target, variance, error_variance,
                                  covariance_bound, critical, *, polynomial=False):
    """Bound the original affine predictive intervals over symmetric covariance assumptions."""
    bound = np.abs(covariance_bound)
    first, first_var, first_slope, first_valid = affine_transfer(
        reference, method, target, variance, error_variance, error_covariance=-bound)
    last, last_var, last_slope, last_valid = affine_transfer(
        reference, method, target, variance, error_variance, error_covariance=bound)
    supported = first_valid & last_valid
    if polynomial:
        start_slope = np.where(supported, first_slope, 1.)
        end_slope = np.where(supported, last_slope, 1.)
        samples = [first_var]
        for point in QUARTIC_PROBES[1:-1]:
            weight = point * start_slope / (end_slope * (1 - point) + start_slope * point)
            _, sample, _, valid = affine_transfer(reference, method, target, variance, error_variance,
                                                  error_covariance=bound * (2 * weight - 1))
            samples.append(sample)
            supported = supported & valid
        samples = np.stack([*samples, last_var])
        # The variance is quartic in reciprocal slope. The normalized Bernstein
        # basis is nonnegative and sums to one throughout the support interval.
        coefficients = np.linalg.solve(BERNSTEIN_BASIS, samples.reshape(5, -1)).reshape(samples.shape)
        rounding = 128 * np.finfo(float).eps * np.max(np.abs(coefficients), axis=0)
        upper_var = np.where(bound > 0, coefficients.max(axis=0) + rounding, first_var)
        spread = critical * np.sqrt(upper_var)
    else:
        # The vector of scaled influence terms and future error is quadratic in inverse slope.
        # At the endpoints and midpoint, quadratic Lagrange weights have absolute sum <= 1.25.
        upper_weight = np.where(supported, first_slope, 1.) / np.where(supported, first_slope + last_slope, 2.)
        _, middle_var, _, middle_valid = affine_transfer(
            reference, method, target, variance, error_variance,
            error_covariance=bound * (2 * upper_weight - 1))
        scale = np.where(bound > 0, 1.25, 1.)
        spread = critical * scale * np.sqrt(np.maximum(np.maximum(first_var, last_var), middle_var))
        supported = supported & middle_valid
    return (first + last) / 2, np.abs(first - last) / 2 + spread, supported


def verify_reference_covariance_envelope(*, polynomial=False):
    reference = np.linspace(-1.2, 1.2, num=16)
    method = .35 + 1.1 * reference + .15 * np.cos(2 * reference)
    targets = np.array([-1.7, .35, 1.8])
    variance, error_variance = .04, .04
    critical = norm.ppf((1 + NOMINAL) / 2)
    bound = .08

    def envelope(span):
        return reference_covariance_envelope(reference, method, targets, variance,
                                             error_variance, span, critical, polynomial=polynomial)

    center, radius, available = envelope(bound)
    np.testing.assert_(available)
    for covariance in np.linspace(-bound, bound, num=41):
        fitted, forecast, _, _ = affine_transfer(reference, method, targets, variance,
                                                  error_variance, error_covariance=covariance)
        np.testing.assert_(np.all(np.abs(fitted - center) + critical * np.sqrt(forecast) <= radius + 1e-12))
    point, width, available = envelope(0.)
    fitted, forecast, _, _ = affine_transfer(reference, method, targets, variance, error_variance)
    np.testing.assert_(available)
    np.testing.assert_allclose(point, fitted, rtol=0, atol=1e-12)
    np.testing.assert_allclose(width, critical * np.sqrt(forecast), rtol=0, atol=1e-12)
    np.testing.assert_(not envelope(1.)[2])
    flat_reference = np.zeros_like(reference)
    np.testing.assert_(not reference_covariance_envelope(
        flat_reference, method, targets, variance, error_variance, bound, critical, polynomial=polynomial)[2])


def reference_dependence_study(*, include_covariance_bounds=False, include_polynomial_envelope=False):
    """Evaluate a marginally aligned reference with a correlated-in-pair error."""
    reference_example = np.linspace(-1.5, 1.5, num=16)
    method_example = .4 + 1.2 * reference_example + .03 * np.cos(reference_example)
    error_covariance = .025
    error_variance = .04

    def estimating_equations(params):
        residuals = method_example - params[0] - params[1] * reference_example
        return [
            residuals.mean(),
            reference_example @ residuals / (len(reference_example) - 1)
            + error_variance * params[1] - error_covariance,
        ]

    alternate = root(estimating_equations, [0., 1.])
    np.testing.assert_(alternate.success)
    estimate, _, slope, valid = affine_transfer(
        reference_example, method_example, 1., .04, error_variance, error_covariance=error_covariance,
    )
    np.testing.assert_(valid)
    np.testing.assert_allclose(
        [slope, estimate], [alternate.x[1], (1. - alternate.x[0]) / alternate.x[1]], atol=1e-12, rtol=0,
    )

    bridge_spreads = (.6, 1.)
    reference_correlations = (-.6, 0., .6)
    paired_sizes = (64, 128)
    reference_variance = SCALE_REFERENCE_SD**2
    covariance = np.outer(METHOD_SD, METHOD_SD) * [[1., SCALE_CORRELATION], [SCALE_CORRELATION, 1.]]
    critical = norm.ppf((1 + NOMINAL) / 2)
    correlation_bounds = (.30, .65) if include_covariance_bounds or include_polynomial_envelope else ()
    envelope_methods = (("covariance_envelope", False),)
    seeds_by_phase = REFERENCE_DEPENDENCE_SEEDS.copy()
    if include_polynomial_envelope:
        envelope_methods += (("covariance_envelope_bernstein", True),)
        seeds_by_phase["confirmation"] = REFERENCE_CONFIRMATION_SEEDS
    if correlation_bounds:
        for _, polynomial in envelope_methods:
            verify_reference_covariance_envelope(polynomial=polynomial)
    results = []
    for phase, seeds in seeds_by_phase.items():
        (anchor, operator, variance, paired, method_noise, independent_noise,
         truth, target_noise, audit_truth, audit_noise) = [
            np.concatenate(column) for column in zip(*scale_draws(seeds))]
        audit_passes = anchor_equivalence(audit_truth, audit_truth + audit_noise)
        target = np.sum(operator * (truth[:, None] * LOADS + INTERCEPTS + target_noise - anchor), axis=-1)
        for spread in bridge_spreads:
            bridge = spread * paired
            methods = bridge[..., None] * LOADS + INTERCEPTS + method_noise
            projected = np.sum(operator[:, None, :] * (methods - anchor[:, None, :]), axis=-1)
            covariance_per_correlation = (SCALE_REFERENCE_SD / METHOD_SD[0]) * (operator @ covariance[:, 0])
            for correlation in reference_correlations:
                shared = correlation * SCALE_REFERENCE_SD / METHOD_SD[0]
                reference = bridge + shared * method_noise[..., 0] + np.sqrt(1 - correlation**2) * independent_noise
                known_covariance = shared * (operator @ covariance[:, 0])
                for n in paired_sizes:
                    r, m = reference[:, :n], projected[:, :n]
                    for model, correction in (("independence_assumed", 0.), ("oracle_covariance", known_covariance)):
                        estimate, forecast_variance, slope, estimable = affine_transfer(
                            r, m, target, variance, reference_variance, error_covariance=correction,
                        )
                        results.append(dict(
                            phase=phase, bridge_spread=spread, pairs=n, reference_error_rho=correlation,
                            model=model, marginal_audit_passes=int(audit_passes.sum()),
                            slope_bias=float(np.mean(slope[estimable] - 1)) if estimable.any() else None,
                            statistics=statistics(truth, estimate, critical * np.sqrt(forecast_variance),
                                                  audit_passes, estimable),
                        ))
                    for bound in correlation_bounds:
                        for model, polynomial in envelope_methods:
                            midpoint, radius, estimable = reference_covariance_envelope(
                                r, m, target, variance, reference_variance,
                                bound * covariance_per_correlation, critical, polynomial=polynomial)
                            results.append(dict(
                                phase=phase, bridge_spread=spread, pairs=n, reference_error_rho=correlation,
                                model=model, assumed_abs_rho_max=bound,
                                truth_within_bound=abs(correlation) <= bound,
                                marginal_audit_passes=int(audit_passes.sum()),
                                interval_statistics=statistics(truth, midpoint, radius, audit_passes, estimable),
                            ))
    report = dict(nominal=NOMINAL, seeds=seeds_by_phase, bridge_spreads=bridge_spreads,
                  paired_sizes=paired_sizes, reference_correlations=reference_correlations,
                  replicates_per_seed=REPLICATES, calibration_n=CALIBRATION_N, correlation=SCALE_CORRELATION,
                  equivalence_margin=SCALE_MARGIN, gate_alpha=GATE_ALPHA, tail=TAIL, results=results)
    if correlation_bounds:
        report["correlation_bounds"] = correlation_bounds
    return report



def paired_target_coverage(truth, before, after, eligible):
    """Summarize matched reference and oracle intervals on the same retained draws."""
    confidence_level = .95

    def exact_interval(hits, total):
        if total == 0:
            return None
        interval = binomtest(hits, total).proportion_ci(confidence_level=confidence_level, method="exact")
        return [float(interval.low), float(interval.high)]

    strata = {
        "marginal": np.ones(len(truth), dtype=bool),
        "lower_tail": truth < -TAIL,
        "upper_tail": truth > TAIL,
    }
    intervals = {}
    for stratum, condition in strata.items():
        keep = condition & eligible
        reference, oracle = before[keep], after[keep]
        n = len(reference)
        reference_only = int((reference & ~oracle).sum())
        oracle_only = int((oracle & ~reference).sum())
        both = int((reference & oracle).sum())
        neither = n - both - reference_only - oracle_only
        intervals[stratum] = dict(
            n=n, both=both, neither=neither, nominal_only=reference_only, oracle_only=oracle_only,
            coverage_gain=(oracle_only - reference_only) / n if n else None,
            nominal_coverage_interval=exact_interval(both + reference_only, n),
            oracle_coverage_interval=exact_interval(both + oracle_only, n),
            oracle_fraction_of_discordance_interval=exact_interval(oracle_only, oracle_only + reference_only),
        )
    return dict(confidence_level=confidence_level, strata=intervals)


def target_distribution_study():
    """Paired target-only variance shifts with untouched bridge and audit samples."""
    seeds_by_phase = {"development": (25013, 25031), "validation": (26003, 26017, 26029, 26041)}
    correlation = .60
    bound = .65
    degrees_of_freedom = 5
    tail_scale = 1.80
    probability_tail = 2 * norm.sf(TAIL)
    center_variance = (1 - probability_tail * tail_scale**2) / (1 - probability_tail)
    assert 0 < center_variance < 1
    np.testing.assert_allclose(
        probability_tail * tail_scale**2 + (1 - probability_tail) * center_variance, 1,
    )
    covariance = np.outer(METHOD_SD, METHOD_SD) * [[1., SCALE_CORRELATION], [SCALE_CORRELATION, 1.]]
    reference_variance = SCALE_REFERENCE_SD**2
    critical = norm.ppf((1 + NOMINAL) / 2)
    sizes = (64, 128)
    spreads = (.6, 1.)
    verify_reference_covariance_envelope(polynomial=True)
    results = []
    paired_uncertainty = []
    for phase, seeds in seeds_by_phase.items():
        (anchor, operator, variance, paired, method_noise, independent_noise,
         truth, gaussian, audit_truth, audit_noise) = [
            np.concatenate(column) for column in zip(*scale_draws(seeds))]
        mixtures = [
            np.random.default_rng(np.random.SeedSequence(seed).spawn(5)[4])
            .chisquare(degrees_of_freedom, size=REPLICATES)
            for seed in seeds
        ]
        noise_scales = (
            ("normal", np.ones_like(truth)),
            ("student_t_standardized", np.sqrt((degrees_of_freedom - 2) / np.concatenate(mixtures))),
            ("higher_variance_in_latent_tails", np.where(np.abs(truth) > TAIL, tail_scale, np.sqrt(center_variance))),
        )
        audit_passes = anchor_equivalence(audit_truth, audit_truth + audit_noise)
        covariance_per_correlation = (SCALE_REFERENCE_SD / METHOD_SD[0]) * (operator @ covariance[:, 0])
        shared = correlation * SCALE_REFERENCE_SD / METHOD_SD[0]
        targets = truth[:, None] * LOADS + INTERCEPTS - anchor
        for spread in spreads:
            bridge = spread * paired
            projected = np.sum(
                operator[:, None, :] * (bridge[..., None] * LOADS + INTERCEPTS + method_noise - anchor[:, None, :]),
                axis=-1,
            )
            reference = bridge + shared * method_noise[..., 0] + np.sqrt(1 - correlation**2) * independent_noise
            for n in sizes:
                for distribution, scale in noise_scales:
                    observed = np.sum(operator * (targets + scale[:, None] * gaussian), axis=-1)
                    arm_data = []
                    for model, target_variance in (
                        ("nominal_variance", variance),
                        ("oracle_target_variance", variance * scale**2),
                    ):
                        midpoint, radius, estimable = reference_covariance_envelope(
                            reference[:, :n], projected[:, :n], observed, target_variance, reference_variance,
                            bound * covariance_per_correlation, critical, polynomial=True,
                        )
                        arm_data.append((midpoint, radius, estimable))
                        results.append(dict(
                            phase=phase, bridge_spread=spread, pairs=n, target_noise=distribution, model=model,
                            marginal_audit_passes=int(audit_passes.sum()),
                            interval_statistics=statistics(truth, midpoint, radius, audit_passes, estimable),
                        ))
                    (baseline, baseline_radius, baseline_supported), (oracle, oracle_radius, oracle_supported) = arm_data
                    np.testing.assert_array_equal(baseline_supported, oracle_supported)
                    np.testing.assert_array_equal(baseline, oracle)
                    paired_uncertainty.append(dict(
                        phase=phase, bridge_spread=spread, pairs=n, target_noise=distribution,
                        **paired_target_coverage(
                            truth, np.abs(baseline - truth) <= baseline_radius,
                            np.abs(oracle - truth) <= oracle_radius, audit_passes & baseline_supported,
                        ),
                    ))
    return dict(
        nominal=NOMINAL, tail=TAIL, calibration_n=CALIBRATION_N, replicates_per_seed=REPLICATES,
        seeds=seeds_by_phase, paired_sizes=sizes, bridge_spreads=spreads,
        true_reference_error_rho=correlation, assumed_abs_rho_max=bound,
        student_t_degrees_of_freedom=degrees_of_freedom,
        extreme_noise_scale=tail_scale, central_noise_scale=np.sqrt(center_variance), results=results,
        paired_coverage_uncertainty=paired_uncertainty,
    )


def empirical_prediction_radius(scores, included, minimum):
    """Select the finite split-conformal order statistic within each row."""
    count = included.sum(axis=-1)
    rank = np.ceil((count + 1) * NOMINAL).astype(int)
    supported = (count >= minimum) & (rank <= count)
    ordered = np.sort(np.where(included, scores, np.inf), axis=-1)
    value = np.take_along_axis(ordered, np.where(supported, rank - 1, 0)[:, None], axis=-1)[:, 0]
    return np.where(supported, value, 0.), supported


def verify_empirical_prediction_radius():
    sample = np.broadcast_to(np.arange(1, 13, dtype=float), (3, 12))
    included = sample <= np.array([[8], [9], [12]])
    radius, supported = empirical_prediction_radius(sample, included, minimum=1)
    np.testing.assert_array_equal(radius, [0., 9., 12.])
    np.testing.assert_array_equal(supported, [False, True, True])


def target_quality_study(*, include_scale_bound=False, include_empirical=False):
    """Compare variance calibration with a label available at prediction time."""
    seeds_by_phase = {"development": (27011, 27031), "validation": (28001, 28019, 28031, 28051)}
    if include_empirical:
        seeds_by_phase = {"development": (31013, 31039), "validation": (32003, 32009, 32027, 32029)}
        verify_empirical_prediction_radius()
    calibration_sizes = (32, 256)
    group_minimum = 12
    scale_bound_level = .90
    probability_tail = 2 * norm.sf(TAIL)
    probability_high = .20 + .55 * probability_tail
    covariance = np.outer(METHOD_SD, METHOD_SD) * [[1., SCALE_CORRELATION], [SCALE_CORRELATION, 1.]]
    reference_variance = SCALE_REFERENCE_SD**2
    critical = norm.ppf((1 + NOMINAL) / 2)
    correlation = .60
    bound = .65

    def scale(high, probability, high_sd):
        low_sd = np.sqrt((1 - probability * high_sd**2) / (1 - probability))
        return np.where(high, high_sd, low_sd)

    def calibration_draws(seeds):
        for seed in seeds:
            calibration_stream, target_stream = np.random.SeedSequence(seed).spawn(6)[4:]
            rng = np.random.default_rng(calibration_stream)
            shape = (REPLICATES, max(calibration_sizes))
            ref_truth = rng.normal(size=shape)
            ref_noise = rng.multivariate_normal(np.zeros(2), covariance, size=shape)
            yield ref_truth, ref_noise, rng.random(shape), np.random.default_rng(target_stream).random(REPLICATES)

    results = []
    for phase, seeds in seeds_by_phase.items():
        (anchor, operator, variance, paired, noise, independent, truth, gaussian, audit_truth, audit_noise) = [
            np.concatenate(column) for column in zip(*scale_draws(seeds))]
        ref_truth, ref_noise, ref_uniform, target_uniform = [
            np.concatenate(column) for column in zip(*calibration_draws(seeds))]
        target_tail = np.abs(truth) > TAIL
        ref_tail = np.abs(ref_truth) > TAIL
        target_high = target_uniform < np.where(target_tail, .75, .20)
        ref_high = ref_uniform < np.where(ref_tail, .75, .20)
        audit_passes = anchor_equivalence(audit_truth, audit_truth + audit_noise)
        covariance_per_correlation = (SCALE_REFERENCE_SD / METHOD_SD[0]) * (operator @ covariance[:, 0])
        shared = correlation * SCALE_REFERENCE_SD / METHOD_SD[0]
        reference = paired + shared * noise[..., 0] + np.sqrt(1 - correlation**2) * independent
        projected = np.sum(operator[:, None, :] * (paired[..., None] * LOADS + INTERCEPTS + noise
                                                   - anchor[:, None, :]), axis=-1)
        projected_ref_noise = np.sum(operator[:, None, :] * ref_noise, axis=-1)
        targets = truth[:, None] * LOADS + INTERCEPTS - anchor
        designs = [
            ("variance_explained_by_observed_label", scale(target_high, probability_high, 1.50),
             scale(ref_high, probability_high, 1.50)),
            ("latent_tail_variance_with_incomplete_label", scale(target_tail, probability_tail, 1.80),
             scale(ref_tail, probability_tail, 1.80)),
        ]
        if include_empirical:
            designs.append(("target_tail_scale_shift", designs[1][1] * np.where(target_tail, 1.35, 1.), designs[1][2]))
        for design, target_scale, ref_scale in designs:
            observed = np.sum(operator * (targets + target_scale[:, None] * gaussian), axis=-1)
            squared_error = (projected_ref_noise * ref_scale)**2
            if include_empirical:
                # The midpoint of the sensitivity envelope is affine in the new measurement.
                # Freeze both bridge fits before using the independent residual sample.
                bridge_covariance = bound * covariance_per_correlation
                origin = np.zeros_like(observed)
                first, _, first_slope, first_valid = affine_transfer(
                    reference[:, :128], projected[:, :128], origin, variance,
                    reference_variance, error_covariance=-bridge_covariance)
                last, _, last_slope, last_valid = affine_transfer(
                    reference[:, :128], projected[:, :128], origin, variance,
                    reference_variance, error_covariance=bridge_covariance)
                valid = first_valid & last_valid
                inverse_slope = .5 * (1 / np.where(valid, first_slope, 1.) + 1 / np.where(valid, last_slope, 1.))
                projected_calibration = np.sum(
                    operator[:, None, :] * (ref_truth[..., None] * LOADS + INTERCEPTS - anchor[:, None, :]), axis=-1,
                ) + projected_ref_noise * ref_scale
                origin_center = (first + last) / 2
                calibration_error = np.abs(origin_center[:, None] + projected_calibration
                                           * inverse_slope[:, None] - ref_truth)
            for size in calibration_sizes:
                same_label = ref_high[:, :size] == target_high[:, None]
                count = same_label.sum(axis=-1)
                errors = squared_error[:, :size]
                pooled = errors.mean(axis=-1)
                selected = np.divide((same_label * errors).sum(axis=-1), np.maximum(count, 1))
                context_supported = count >= group_minimum
                model_results = []
                strategies = [
                    ("nominal", variance, audit_passes),
                    ("pooled_independent_calibration", pooled, audit_passes),
                    ("observed_label_calibration", np.where(context_supported, selected, pooled),
                     audit_passes & context_supported),
                ]
                if include_scale_bound:
                    # Exact for independent zero-mean Gaussian residuals in this label.
                    # In the incomplete-label arm the residuals are a mixture.
                    degrees = np.maximum(count, 1)
                    upper = selected * degrees / chi2.ppf(1 - scale_bound_level, degrees)
                    strategies.append(("observed_label_scale_upper_bound", np.where(context_supported, upper, pooled),
                                       audit_passes & context_supported))
                for method, error_variance, eligible in strategies:
                    point, radius, estimable = reference_covariance_envelope(
                        reference[:, :128], projected[:, :128], observed, error_variance,
                        reference_variance, bound * covariance_per_correlation, critical, polynomial=True,
                    )
                    model_results.append((point, radius, estimable))
                    results.append(dict(
                        phase=phase, design=design, calibration_n=size, method=method,
                        label_sample_supported=int(context_supported.sum()),
                        native=statistics(truth, point, radius, eligible, estimable),
                        matched=statistics(truth, point, radius, audit_passes & context_supported, estimable),
                    ))
                first_point, _, first_supported = model_results[0]
                for point, _, estimable in model_results[1:]:
                    np.testing.assert_array_equal(point, first_point)
                    np.testing.assert_array_equal(estimable, first_supported)
                if include_empirical:
                    calibrated_center = origin_center + observed * inverse_slope
                    np.testing.assert_allclose(calibrated_center[valid], first_point[valid], rtol=0, atol=1e-12)
                    np.testing.assert_array_equal(valid, first_supported)
                    for method, mask in (
                        ("empirical_pooled_interval", np.ones_like(same_label, dtype=bool)),
                        ("empirical_label_interval", same_label),
                    ):
                        radius, rank_supported = empirical_prediction_radius(calibration_error[:, :size], mask, group_minimum)
                        estimable = valid & rank_supported
                        results.append(dict(
                            phase=phase, design=design, calibration_n=size, method=method,
                            label_sample_supported=int(context_supported.sum()),
                            native=statistics(truth, first_point, radius, audit_passes, estimable),
                            matched=statistics(truth, first_point, radius, audit_passes & context_supported, estimable),
                        ))
    result = dict(nominal=NOMINAL, tail=TAIL, seeds=seeds_by_phase, replicates_per_seed=REPLICATES,
                  pairs=128, correlation=correlation, correlation_bound=bound, calibration_sizes=calibration_sizes,
                  label_minimum=group_minimum, high_label_probability_under_tail=.75,
                  high_label_probability_under_center=.20, results=results)
    if include_scale_bound:
        result["scale_bound_level"] = scale_bound_level
    if include_empirical:
        result["target_tail_shift_factor"] = 1.35
    return result


def paired_variance_shift_study(*, robustness=False, tail_degrees=None, estimate_centers=False):
    """Compare observable and reference-based gates under equal projected noise shifts."""
    if tail_degrees is not None and (not robustness or tail_degrees <= 2):
        raise ValueError("O ensaio de caudas requer variância finita e comparação robusta ativa.")
    if estimate_centers and not robustness:
        raise ValueError("A incerteza de centro requer comparação robusta ativa.")
    seeds = {"development": (33013, 33023), "validation": (34019, 34031, 34033, 34039)}
    if robustness:
        seeds = {"development": (37003, 37013), "validation": (38011, 38023, 38039, 38047)}
    calibration_rows = 0
    if estimate_centers:
        seeds = {"development": (41011, 41017), "validation": (42013, 42017, 42019, 42023)}
        calibration_rows = 32
    audit_sizes = (16, 64, 128)
    covariance = np.outer(METHOD_SD, METHOD_SD) * [[1., SCALE_CORRELATION], [SCALE_CORRELATION, 1.]]
    projection, variance = weights(LOADS, covariance)
    contrast = np.array([1., -1.]) / LOADS
    differential = np.array([1. / projection[0], 0.])
    shift_sd = .26
    critical = norm.ppf((1 + NOMINAL) / 2)
    np.testing.assert_allclose(LOADS @ contrast, 0., atol=1e-12)
    np.testing.assert_allclose((differential - LOADS) @ projection, 0., atol=1e-12)

    def draw(seed):
        baseline, audit, target = [np.random.default_rng(stream) for stream in np.random.SeedSequence(seed).spawn(3)]
        shape = (REPLICATES, max(audit_sizes) + calibration_rows)
        baseline_noise = baseline.multivariate_normal(np.zeros(2), covariance, size=shape)
        reference_baseline = baseline.normal(0, SCALE_REFERENCE_SD, size=shape)
        audit_noise = audit.multivariate_normal(np.zeros(2), covariance, size=shape)
        reference_audit = audit.normal(0, SCALE_REFERENCE_SD, size=shape)
        perturb_audit = audit.normal(0, shift_sd, size=shape)
        truth = target.normal(size=REPLICATES)
        target_noise = target.multivariate_normal(np.zeros(2), covariance, size=REPLICATES)
        perturb_target = target.normal(0, shift_sd, size=REPLICATES)
        if tail_degrees is not None:
            # Use one variance-preserving factor per observation. Methods and their
            # paired reference share the factor, with independent Gaussian draws.
            tail = np.random.default_rng(np.random.SeedSequence(seed, spawn_key=(3,)))
            scale_baseline = np.sqrt((tail_degrees - 2) / tail.chisquare(tail_degrees, size=shape))
            scale_audit = np.sqrt((tail_degrees - 2) / tail.chisquare(tail_degrees, size=shape))
            scale_target = np.sqrt((tail_degrees - 2) / tail.chisquare(tail_degrees, size=REPLICATES))
            baseline_noise *= scale_baseline[..., None]
            reference_baseline *= scale_baseline
            audit_noise *= scale_audit[..., None]
            reference_audit *= scale_audit
            target_noise *= scale_target[..., None]
        return baseline_noise, reference_baseline, audit_noise, reference_audit, perturb_audit, truth, target_noise, perturb_target

    def variance_ratio(candidate, baseline):
        return np.var(candidate, axis=1, ddof=1) / np.var(baseline, axis=1, ddof=1)

    def absolute_rank_rejection(candidate, baseline):
        test = mannwhitneyu(np.abs(candidate), np.abs(baseline), axis=1,
                            alternative="greater", method="asymptotic")
        return test.pvalue < GATE_ALPHA / 2

    def location_or_scale(candidate, baseline, scale_pvalue):
        location_pvalue = mannwhitneyu(candidate, baseline, axis=1,
                                     alternative="two-sided", method="asymptotic").pvalue
        cutoff = GATE_ALPHA / 4
        return (location_pvalue < cutoff) | (scale_pvalue < cutoff)

    scenarios = [
        ("compatible", np.zeros_like(LOADS), 0., False),
        ("excess_method_specific_noise", differential, 0., False),
        ("excess_shared_noise", LOADS, 0., False),
        ("excess_shared_noise_also_in_reference", LOADS, 1., False),
    ]
    if estimate_centers:
        scenarios.extend((
            ("method_specific_location_shift", differential, 0., True),
            ("shared_location_shift", LOADS, 0., True),
            ("shared_location_shift_also_in_reference", LOADS, 1., True),
        ))

    development_thresholds = {}
    results = []
    for phase, phase_seeds in seeds.items():
        baseline, ref_base, audit, ref_audit, shift_audit, truth, target, shift_target = [
            np.concatenate(column) for column in zip(*(draw(seed) for seed in phase_seeds))]
        baseline_difference = baseline @ contrast
        baseline_reference = baseline @ projection - ref_base
        if estimate_centers:
            method_center = np.median(baseline_difference[:, :calibration_rows], axis=1, keepdims=True)
            reference_center = np.median(baseline_reference[:, :calibration_rows], axis=1, keepdims=True)
            baseline_difference = baseline_difference[:, calibration_rows:]
            baseline_reference = baseline_reference[:, calibration_rows:]
        target_error = target @ projection
        audit_projection = audit @ projection
        audit_difference = audit @ contrast
        radius = np.full(len(truth), critical * np.sqrt(variance))
        for mode, direction, reference_shift, location_only in scenarios:
            audit_disturbance = shift_sd if location_only else shift_audit
            target_disturbance = shift_sd if location_only else shift_target
            delta_difference = audit_disturbance * (direction @ contrast)
            delta_estimate = target_disturbance * (direction @ projection)
            delta_reference = audit_disturbance * (direction @ projection - reference_shift)
            if np.array_equal(direction, LOADS):
                np.testing.assert_allclose(delta_difference, 0., atol=1e-12)
            if reference_shift:
                np.testing.assert_allclose(delta_reference, 0., atol=1e-12)
            point = truth + target_error + delta_estimate
            for size in audit_sizes:
                threshold = f.ppf(1 - GATE_ALPHA / 2, size - 1, size - 1)
                method_base = baseline_difference[:, :size]
                method_audit = (audit_difference + delta_difference)[:, :size]
                reference_base = baseline_reference[:, :size]
                reference_audit = (audit_projection - ref_audit + delta_reference)[:, :size]
                method_ratio = variance_ratio(method_audit, method_base)
                reference_ratio = variance_ratio(reference_audit, reference_base)
                criteria = [("nominal_f", method_ratio > threshold, reference_ratio > threshold)]
                if robustness:
                    if phase == "development" and mode == "compatible":
                        development_thresholds[size] = {
                            "method": np.quantile(method_ratio, 1 - GATE_ALPHA / 2, method="higher"),
                            "reference": np.quantile(reference_ratio, 1 - GATE_ALPHA / 2, method="higher"),
                        }
                    cutoffs = development_thresholds[size]
                    criteria.extend((
                        ("development_calibrated_variance_ratio", method_ratio > cutoffs["method"],
                         reference_ratio > cutoffs["reference"]),
                        ("absolute_ranks_with_known_center", absolute_rank_rejection(method_audit, method_base),
                         absolute_rank_rejection(reference_audit, reference_base)),
                    ))
                if estimate_centers:
                    method_scale = fligner(method_audit, method_base, axis=1, center="median").pvalue
                    reference_scale = fligner(reference_audit, reference_base, axis=1, center="median").pvalue
                    criteria.extend((
                        ("absolute_ranks_with_independently_estimated_center",
                         absolute_rank_rejection(method_audit - method_center, method_base - method_center),
                         absolute_rank_rejection(reference_audit - reference_center, reference_base - reference_center)),
                        ("median_centered_fligner",
                         method_scale < GATE_ALPHA / 2, reference_scale < GATE_ALPHA / 2),
                        ("location_or_fligner_split_alpha", location_or_scale(method_audit, method_base, method_scale),
                         location_or_scale(reference_audit, reference_base, reference_scale)),
                    ))
                for gate, contrast_failed, reference_failed in criteria:
                    rejected = contrast_failed | reference_failed
                    result = dict(
                        phase=phase, mode=mode, paired_audit_n=size,
                        method_contrast_rejections=int(contrast_failed.sum()), reference_rejections=int(reference_failed.sum()),
                        joint_rejections=int(rejected.sum()),
                        predictive=statistics(truth, point, radius, ~rejected),
                    )
                    if robustness:
                        result["gate"] = gate
                    results.append(result)
    report = dict(nominal=NOMINAL, tail=TAIL, family_gate_alpha=GATE_ALPHA,
                  paired_audit_sizes=audit_sizes, seeds=seeds, replicates_per_seed=REPLICATES,
                  projected_shift_sd=shift_sd, results=results)
    if robustness:
        report.update(error_model="gaussian" if tail_degrees is None else "student_t",
                      tail_degrees=tail_degrees, development_thresholds=development_thresholds)
    if estimate_centers:
        report.update(independent_center_calibration_pairs=calibration_rows, projected_location_shift=shift_sd)
    return report


def mixture_summary(control, perturbed, perturbed_fraction):
    if not 0 <= perturbed_fraction <= 1:
        raise ValueError("Fração sintética fora do intervalo unitário.")
    scenarios = [(1 - perturbed_fraction, control), (perturbed_fraction, perturbed)]
    output = {}
    for stage in ("before_selection", "after_selection"):
        weighted_groups = []
        for fraction, statistics_by_stage in scenarios:
            available = statistics_by_stage["before_selection"]["n"]
            group = statistics_by_stage[stage]
            if not 0 <= group["covered"] <= group["n"] <= available or not available:
                raise ValueError("Contagens da auditoria incompatíveis.")
            weighted_groups.append((fraction / available, group))
        masses = [weight * group["n"] for weight, group in weighted_groups]
        mass = sum(masses)
        output[stage] = {"available_fraction": mass, "perturbed_fraction": None,
                         "coverage": None, "width": None, "bias": None, "rmse": None}
        if mass:
            output[stage].update(
                perturbed_fraction=masses[1] / mass,
                coverage=sum(weight * group["covered"] for weight, group in weighted_groups) / mass,
                width=sum(w * group["width"] for w, (_, group) in zip(masses, weighted_groups) if w) / mass,
                bias=sum(w * group["bias"] for w, (_, group) in zip(masses, weighted_groups) if w) / mass,
                rmse=sqrt(sum(w * group["rmse"] ** 2 for w, (_, group) in zip(masses, weighted_groups) if w) / mass),
            )
    return output


MIXTURE_GATE = "location_or_fligner_split_alpha"


def audit_mixture_groups(report):
    scenarios = ("shared_location_shift", "shared_location_shift_also_in_reference",
                 "excess_shared_noise", "excess_shared_noise_also_in_reference")
    for error_model in ("gaussian", "student_t3"):
        experiment = report[error_model]
        rows = {(row["paired_audit_n"], row["mode"]): row["predictive"] for row in experiment["results"]
                if row["phase"] == "validation" and row["gate"] == MIXTURE_GATE}
        for size in experiment["paired_audit_sizes"]:
            for mode in scenarios:
                control, perturbed = rows[size, "compatible"], rows[size, mode]
                yield error_model, size, mode, {
                    stratum: (control[stratum], perturbed[stratum])
                    for stratum in ("marginal", "lower_tail", "upper_tail")
                }


def audit_mixture_study(report):
    fractions = (.10, .30, .50)
    results = []
    for error_model, size, mode, strata in audit_mixture_groups(report):
        for stratum, groups in strata.items():
            for fraction in fractions:
                summary = mixture_summary(*groups, fraction)
                results.append(dict(error_model=error_model, paired_audit_n=size, mode=mode,
                                    stratum=stratum, mixture_fraction=fraction, **summary))
    return dict(nominal=NOMINAL, gate=MIXTURE_GATE, mixture_fractions=fractions, results=results)


def nonnegative_mixture_interval(lines):
    lower, upper = Fraction(0), Fraction(1)
    for start, end in lines:
        slope = end - start
        if slope > 0:
            lower = max(lower, -start / slope)
        elif slope < 0:
            upper = min(upper, -start / slope)
        elif start < 0:
            return None
    return (lower, upper) if lower <= upper else None


def mixture_counts(group):
    available = group["before_selection"]["n"]
    selected = group["after_selection"]
    count, hits = selected["n"], selected["covered"]
    if not 0 <= hits <= count <= available or not available:
        raise ValueError("Contagens da auditoria incompatíveis.")
    return available, count, hits


def mixture_feasible_interval(strata, minimum_coverage, minimum_retained):
    """Intersect admitted-mass and covered-mass conditions on the same mixture fraction."""
    if not strata or not 0 < minimum_retained <= 1 or not 0 <= minimum_coverage <= 1:
        raise ValueError("Critérios de viabilidade da mistura inválidos.")
    lines = []
    for control, perturbed in strata:
        retained, covered = [], []
        for group in (control, perturbed):
            available, count, hits = mixture_counts(group)
            retained.append(Fraction(count, available))
            covered.append(Fraction(hits, available))
        lines.append(tuple(a - minimum_retained for a in retained))
        lines.append(tuple(c - minimum_coverage * a for a, c in zip(retained, covered)))
    return nonnegative_mixture_interval(lines)


def audit_mixture_frontier(report):
    nominal = Fraction(str(NOMINAL))
    floors = (Fraction(3, 5), Fraction(4, 5), Fraction(19, 20))
    results = []
    for error_model, size, mode, strata in audit_mixture_groups(report):
        for floor in floors:
            interval = mixture_feasible_interval(list(strata.values()), nominal, floor)
            endpoints = []
            for fraction in sorted(set(interval or ())):
                endpoints.append(dict(
                    fraction=str(fraction),
                    admitted={stratum: mixture_summary(*groups, float(fraction))["after_selection"]
                              for stratum, groups in strata.items()},
                ))
            results.append(dict(error_model=error_model, paired_audit_n=size, mode=mode,
                                minimum_retained=float(floor), feasible_mixture=endpoints))
    return dict(nominal=NOMINAL, gate=MIXTURE_GATE, results=results)


def lower_admission_and_coverage_margin(group, alpha):
    """Bound the admission rate and the unconditional excess of covered mass."""
    available, count, hits = mixture_counts(group)
    low_retained = beta.ppf(alpha, count, available - count + 1) if count else 0.
    high_retained = beta.isf(alpha, count + 1, available - count) if count < available else 1.
    low_coverage = beta.ppf(alpha, hits, count - hits + 1) if hits else 0.
    excess = low_coverage - NOMINAL
    # A negative excess is smallest at the upper admission bound.
    return float(low_retained), float((low_retained if excess >= 0 else high_retained) * excess)


def audit_mixture_frontier_monte_carlo(report):
    """Reuse validation counts with simultaneous one-sided binomial bounds."""
    groups = list(audit_mixture_groups(report))
    # Across designs, arms and strata, three one-sided bounds per arm.
    comparisons = sum(6 * len(strata) for _, _, _, strata in groups)
    if not comparisons:
        raise ValueError("A auditoria precisa de contagens de validação nos braços.")
    alpha = .05 / comparisons
    results = []
    for error_model, size, mode, strata in groups:
        bounds = [tuple(lower_admission_and_coverage_margin(group, alpha) for group in arms)
                  for arms in strata.values()]
        coverage_lines = [(first[1], second[1]) for first, second in bounds]
        for floor in (Fraction(3, 5), Fraction(4, 5), Fraction(19, 20)):
            point = mixture_feasible_interval(list(strata.values()), Fraction(str(NOMINAL)), floor)
            retained_lines = [(first[0] - float(floor), second[0] - float(floor)) for first, second in bounds]
            interval = nonnegative_mixture_interval(coverage_lines + retained_lines)
            results.append(dict(error_model=error_model, paired_audit_n=size, mode=mode,
                                minimum_retained=float(floor),
                                mixture_from_counts=[float(value) for value in point] if point else None,
                                mixture_with_simultaneous_bounds=[float(value) for value in interval] if interval else None))
    return dict(nominal=NOMINAL, gate=MIXTURE_GATE, confidence=0.95,
                comparisons=comparisons, individual_alpha=alpha, results=results)


def joint_validation_power(total, retained, covered_given_retained, minimum_retained, alpha):
    """Calculate the probability both one-sided lower bounds meet their floors."""
    minimum_admitted = int(binom.isf(alpha, total, minimum_retained)) + 1
    admitted = np.arange(minimum_admitted, total + 1)
    # Conditional on admission, only these opportunities enter the coverage bound.
    last_failing_cover_count = binom.isf(alpha, admitted, NOMINAL)
    probability = binom.pmf(admitted, total, retained) * binom.sf(
        last_failing_cover_count, admitted, covered_given_retained)
    return float(probability.sum())


def validation_count_planning():
    totals = (128, 256, 512, 1024, 2048, 4096, 8192)
    target_power = .80
    results = []
    for bounds in (2, 432):
        alpha = .05 / bounds
        for floor in (.60, .80, .95):
            for retention_margin, coverage_margin in ((.03, 0.), (.01, .01), (.03, .03)):
                retention, coverage = floor + retention_margin, NOMINAL + coverage_margin
                powers = [joint_validation_power(n, retention, coverage, floor, alpha) for n in totals]
                first_n = next((n for n, power in zip(totals, powers) if power >= target_power), None)
                results.append(dict(bounds_in_family=bounds, alpha_per_bound=alpha,
                                    minimum_retained=floor, assumed_retained=retention,
                                    assumed_coverage_given_admission=coverage,
                                    powers=powers, first_grid_n_at_target=first_n))
    return dict(nominal=NOMINAL, target_power=target_power, totals_per_stratum=totals,
                assumptions="one_fixed_arm_independent_targets_no_mixture_selection", results=results)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    study_group = parser.add_mutually_exclusive_group()
    study_group.add_argument("--scale-study", action="store_true", help="experimento de viés de escala e erro na referência")
    study_group.add_argument("--curvature-study", action="store_true", help="auditoria sintética de curvatura da referência")
    study_group.add_argument("--reference-dependence", action="store_true", help="simula o erro da referência dependente do método")
    study_group.add_argument("--reference-bounds", action="store_true", help="compara envelopes para dependência desconhecida")
    study_group.add_argument("--reference-bernstein", action="store_true", help="valida um limite polinomial para a dependência")
    study_group.add_argument("--reference-target-variance", action="store_true", help="testa distribuição de erros e variância no alvo sintético")
    study_group.add_argument("--reference-target-quality", action="store_true", help="compara calibração sintética por informação conhecida na previsão")
    study_group.add_argument("--reference-target-quality-with-scale-bound", action="store_true",
                             help="investiga um limite para incerteza da variância de calibração")
    study_group.add_argument("--reference-target-quality-empirical", action="store_true",
                             help="compara intervalos empíricos com rótulo observado e mudança de escala na cauda")
    study_group.add_argument("--paired-variance-shifts", action="store_true",
                             help="compara auditorias de variância com método e referência sintéticos")
    study_group.add_argument("--paired-variance-robustness", action="store_true",
                             help="compara rejeição e sensibilidade das auditorias sob caudas pesadas sintéticas")
    study_group.add_argument("--paired-location-and-scale", action="store_true",
                             help="compara dispersão e deslocamentos sob centros estimados independentemente")
    study_group.add_argument("--paired-audit-mixtures", type=Path,
                             help="repondera o JSON sintético de localização e dispersão, sem nova simulação")
    study_group.add_argument("--paired-audit-frontier", type=Path,
                             help="resolve a faixa de mistura com cobertura e retenção simultâneas")
    study_group.add_argument("--paired-audit-frontier-monte-carlo", type=Path,
                             help="testa a faixa de mistura com limites simultâneos de erro Monte Carlo")
    study_group.add_argument("--validation-count-planning", action="store_true",
                             help="calcula o poder exato de retenção e cobertura em um estrato pré-especificado")
    args = parser.parse_args()
    start = perf_counter()
    mixture_analyses = ((args.paired_audit_mixtures, audit_mixture_study),
                        (args.paired_audit_frontier, audit_mixture_frontier),
                        (args.paired_audit_frontier_monte_carlo, audit_mixture_frontier_monte_carlo))
    mixture = next(((path, analyze) for path, analyze in mixture_analyses if path is not None), None)
    if mixture:
        path, analyze = mixture
        source = path.read_bytes()
        results = analyze(json.loads(source))
        results["simulation_sha256"] = sha256(source).hexdigest()
    elif args.reference_dependence or args.reference_bounds or args.reference_bernstein:
        results = reference_dependence_study(include_covariance_bounds=args.reference_bounds,
                                             include_polynomial_envelope=args.reference_bernstein)
    elif args.reference_target_variance:
        results = target_distribution_study()
    elif args.reference_target_quality or args.reference_target_quality_with_scale_bound or args.reference_target_quality_empirical:
        results = target_quality_study(include_scale_bound=args.reference_target_quality_with_scale_bound,
                                       include_empirical=args.reference_target_quality_empirical)
    elif args.paired_variance_shifts:
        results = paired_variance_shift_study()
    elif args.paired_variance_robustness:
        results = {"gaussian": paired_variance_shift_study(robustness=True),
                   "student_t3": paired_variance_shift_study(robustness=True, tail_degrees=3)}
    elif args.paired_location_and_scale:
        results = {"gaussian": paired_variance_shift_study(robustness=True, estimate_centers=True),
                   "student_t3": paired_variance_shift_study(robustness=True, estimate_centers=True, tail_degrees=3)}
    elif args.validation_count_planning:
        results = validation_count_planning()
    elif args.curvature_study:
        results = curvature_study()
    elif args.scale_study:
        results = scale_study()
    else:
        results = study()
    args.output.write_text(json.dumps(results, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    print(f"Resultados sintéticos em {perf_counter() - start:.2f} s · {args.output}")


if __name__ == "__main__":
    main()
