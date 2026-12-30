#!/usr/bin/env python3
"""Independent SciPy comparison for synthetic multidimensional HPCL output."""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.linalg import eigh
from scipy.optimize import least_squares, minimize
from scipy.special import expit, logsumexp
from scipy.stats import binomtest

from compare_hpcl import SimulatedRandom

ITEMS = 8
RESPONSES = (np.arange(2**ITEMS)[:, None] >> np.arange(ITEMS)) & 1


def model(parameters, cfa=False):
    intercepts = np.zeros(ITEMS) if cfa else parameters[:ITEMS]
    loadings = np.zeros((ITEMS, 2))
    loadings[np.arange(ITEMS), np.arange(ITEMS) // 4] = np.exp(parameters[-11:-3])
    loadings[[3, 7], [1, 0]] = parameters[-3:-1]
    return intercepts, loadings, 0.9 * np.tanh(parameters[-1])


def quadrature(order, rho):
    roots, weights = np.polynomial.hermite_e.hermegauss(order)
    z = np.array(np.meshgrid(roots, roots, indexing="ij")).reshape(2, -1).T
    weight = np.outer(weights, weights).ravel() / (2 * np.pi)
    return z @ np.linalg.cholesky([[1, rho], [rho, 1]]).T, np.log(weight)


def counts(seed, n, generating):
    rng = SimulatedRandom(seed)
    rho = generating["rho"]
    factor = np.linalg.cholesky([[1, rho], [rho, 1]])
    loadings = np.asarray(generating["loadings"])
    intercepts = np.asarray(generating["intercepts"])
    patterns = []
    for _ in range(n):
        p = expit(loadings @ factor @ [rng.normal(), rng.normal()] + intercepts)
        vector = np.array([rng.uniform() for _ in range(ITEMS)]) < p
        patterns.append(int(vector @ (1 << np.arange(ITEMS))))
    return np.bincount(patterns, minlength=2**ITEMS)


def conditional(intercepts, loadings, theta):
    logits = intercepts + theta @ loadings.T
    return logits @ RESPONSES.T - np.logaddexp(0, logits).sum(axis=1)[:, None]


def propagate_reference(x, total_loss):
    """Central differences on the objective, independent of the Rust gradient."""
    steps = np.eye(x.size) * 1e-3
    hessian = np.zeros((x.size, x.size))
    center = total_loss(x)
    for i, di in enumerate(steps):
        hessian[i, i] = (total_loss(x + di) + total_loss(x - di) - 2 * center) / 1e-6
        for j, dj in enumerate(steps[:i]):
            hessian[i, j] = hessian[j, i] = (
                total_loss(x + di + dj) - total_loss(x + di - dj)
                - total_loss(x - di + dj) + total_loss(x - di - dj)
            ) / 4e-6
    eigenvalues, eigenvectors = eigh(hessian)
    center_weight = 1 / (x.size + 1)
    step = (eigenvectors / np.sqrt(eigenvalues * center_weight)).T
    points = np.vstack([x, x + step, x - step])
    prior_weights = np.r_[center_weight, np.full(2*x.size, center_weight / 2)]
    masses, means, variances = [], [], []
    for params, weight in zip(points, prior_weights):
        intercepts, loadings, rho = model(params)
        ability, log_weights = quadrature(13, rho)
        log_weights += conditional(intercepts, loadings, ability)[:, 0b10110101]
        log_total = logsumexp(log_weights)
        posterior = np.exp(log_weights - log_total)
        mean = posterior @ ability
        masses.append(weight * np.exp(log_total))
        means.append(mean)
        variances.append(posterior @ (ability - mean)**2)
    mean = np.average(means, axis=0, weights=masses)
    within = np.average(variances, axis=0, weights=masses)
    between = np.average((means - mean)**2, axis=0, weights=masses)
    return mean, within, between


def mirt(row, data):
    sample = counts(row["seed"] + 21000, data["train"], data["generating_model"])
    holdout = counts(row["seed"] + 22000, data["holdout"], data["generating_model"])
    penalty = np.array([1/9]*8 + [1]*8 + [4, 4, 1])

    def log_marginal(x, order):
        intercepts, loadings, rho = model(x)
        theta, log_mass = quadrature(order, rho)
        return logsumexp(log_mass[:, None] + conditional(intercepts, loadings, theta), axis=0)

    def loss(x):
        return (-sample @ log_marginal(x, 9) + 0.5 * np.dot(penalty, x**2)) / sample.sum()

    reference = minimize(loss, np.zeros(19), method="BFGS", jac="3-point",
                         options={"gtol": 8e-8, "maxiter": 230})
    if not reference.success and np.linalg.norm(reference.jac, ord=np.inf) > 1e-7:
        raise ValueError(reference.message)
    fitted = row["calibration"]
    item = fitted["model"]
    a = np.array(item["loadings"])
    x = np.r_[item["intercepts"], np.log(a[np.arange(ITEMS), np.arange(ITEMS)//4]),
              a[3, 1], a[7, 0], np.arctanh(item["rho"]/0.9)]
    theta, log_mass = quadrature(13, item["rho"])
    log_weights = log_mass + conditional(item["intercepts"], a, theta)[:, 0b10110101]
    eap = np.exp(log_weights - logsumexp(log_weights)) @ theta
    differences = [np.max(np.abs(x-reference.x)), abs(-holdout @ log_marginal(x, 13) / holdout.sum() -
                   fitted["heldout_log_loss"]), np.max(np.abs(eap - fitted["example_eap"]))]
    if "item_uncertainty" in fitted:
        reported = fitted["item_uncertainty"]
        if reported is None:
            raise ValueError("Abstenção no cenário de referência para propagação.")
        expected = propagate_reference(x, lambda parameters: sample.sum() * loss(parameters))
        differences.append(max(np.max(np.abs(v - reported[k])) for v, k in
                               zip(expected, ("mean", "within_variance", "between_variance"))))
    return differences


def quadratic_covariance(a, rho):
    a = np.asarray(a)
    return a @ np.array([[1, rho], [rho, 1]]) @ a.T


def verify_factorial(report):
    train = np.array(report["train"])
    off_diag = np.triu_indices(ITEMS, k=1)
    def cfa_error(x, crossed):
        params = x if crossed else np.r_[x[:8], 0, 0, x[8]]
        _, a, rho = model(params, cfa=True)
        return (quadratic_covariance(a, rho) - train)[off_diag]

    difference = []
    for row, crossed in zip(report["models"][1:], (False, True)):
        reference = least_squares(cfa_error, np.r_[[np.log(0.6)]*8, np.zeros(3 if crossed else 1)],
                                  args=(crossed,), gtol=1e-12, xtol=1e-12, ftol=1e-12)
        if not reference.success:
            raise ValueError(reference.message)
        x = reference.x if crossed else np.r_[reference.x[:8], 0, 0, reference.x[8]]
        _, a, rho = model(x, cfa=True)
        difference.append(np.max(np.abs(quadratic_covariance(a, rho) -
                                       quadratic_covariance(row["loadings"], row["factor_correlation"]))))
    common = 1 - 1 / np.diag(np.linalg.inv(train))
    for _ in range(160):
        modified = train.copy()
        np.fill_diagonal(modified, common)
        eigenvalues, eigenvectors = eigh(modified, subset_by_index=[6, 7])
        a = eigenvectors * np.sqrt(eigenvalues)
        updated = (a**2).sum(axis=1)
        if np.max(np.abs(updated-common)) < 1e-7:
            difference.append(np.max(np.abs(a @ a.T - quadratic_covariance(report["models"][0]["loadings"], 0))))
            return max(difference)
        common = updated
    raise ValueError("A referência EFA não convergiu.")


def previous_cat(path):
    report = json.loads(path.read_text())
    print("Cobertura do CAT original · contagem exata e IC binomial de 95%")
    for simulation in report["cat"]:
        for policy in simulation["strategies"]:
            n = simulation["people"]
            covered = round(n * policy["coverage90"])
            if not policy["strategy"].startswith("fixed") and covered/n < 0.9:
                interval = binomtest(covered, n, 0.9).proportion_ci(0.95)
                print(simulation["seed"], policy["strategy"], f"{covered}/{n} [{interval.low:.3f}, {interval.high:.3f}]")


def structural_reference(trials):
    deviations = []
    for row in trials:
        observed = np.array(row["train"])
        assignment = np.repeat(np.eye(3), 3, axis=0)
        a, b = np.tril_indices(9, k=-1)
        unique = np.array([(i, j) for i in range(3) for j in range(i+1)])
        design = np.array([assignment[a, i]*assignment[b, j] + (i != j)*assignment[a, j]*assignment[b, i]
                           for i, j in unique]).T
        moments = np.linalg.lstsq(design, observed[a, b], rcond=None)[0]
        latent = np.zeros((3, 3))
        for (i, j), value in zip(unique, moments):
            latent[i, j] = latent[j, i] = value
        direct, mediator = np.linalg.lstsq(latent[:2, :2], latent[:2, 2], rcond=None)[0]
        chain = latent.copy()
        chain[0, 2] = chain[2, 0] = latent[0, 1]*latent[1, 2]/latent[1, 1]
        holdout = np.array(row["holdout"])[a, b]
        error = lambda implied: np.sqrt(np.mean((holdout - (assignment @ implied @ assignment.T)[a, b])**2))
        fit = row["fit"]
        deviations.append(np.max(np.abs(np.r_[fit["paths"], fit["chain_holdout_rmse"], fit["direct_holdout_rmse"]] -
                                       np.r_[latent[1,0]/latent[0,0], mediator, direct, error(chain), error(latent)])))
    return max(deviations)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    parser.add_argument("--cat-original", type=Path)
    args = parser.parse_args()
    report = json.loads(args.report.read_text())
    if report.get("evidence") != "simulacao_exclusiva" or report.get("version") not in {"1.0.0", "1.1.0", "1.2.0", "1.3.0", "1.4.0", "1.5.0", "1.6.0", "1.7.0"}:
        parser.error("use o relatório multidimensional sintético")
    comparison = np.max([mirt(row, report) for row in report["mirt"]], axis=0)
    factor_difference = verify_factorial(report["factorial"])
    print("Diferenças máximas · parâmetros MIRT {:.3e} · perda {:.3e} · EAP {:.3e}".format(*comparison))
    print(f"Diferença máxima · covariância comum EFA/CFA {factor_difference:.3e}")
    if len(comparison) == 4:
        print(f"Diferença máxima · propagação da incerteza dos itens {comparison[3]:.3e}")
    if report.get("structural"):
        difference = structural_reference(report["structural"])
        print(f"Diferença máxima · SEM ancorado {difference:.3e}")
        if difference > 1e-12:
            parser.exit(1, "Divergência acima da tolerância no SEM.\n")
    if args.cat_original:
        previous_cat(args.cat_original)
    if np.any(comparison > [3e-4, 1e-12, 1e-12, 5e-6][:len(comparison)]) or factor_difference > 1e-5:
        parser.exit(1, "Divergência acima da tolerância.\n")


if __name__ == "__main__":
    main()
