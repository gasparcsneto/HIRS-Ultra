#!/usr/bin/env python3
"""Verify synthetic regime forecasts and assessment capacity independently."""
import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
import scipy
from scipy.optimize import Bounds, LinearConstraint, milp
from scipy.linalg import solve
from scipy.sparse import lil_matrix
from scipy.sparse.csgraph import maximum_flow
from scipy.special import expit, softmax
from scipy.stats import norm

from compare_hpcl import SimulatedRandom


def sequences(row):
    rng = SimulatedRandom(row["seed"])
    rate = row["generated_rate"]
    emission = np.array(row["anchored_emissions"])
    transition = np.array([[1 - rate, rate], [rate, 1 - rate]])
    prediction = np.array([.5, .5])
    state = False
    sequence = []
    for i in range(row["training"] + row["held_out"]):
        state ^= rng.uniform() < (.5 if i == 0 else rate)
        choice = rng.uniform() < expit(4 * (prediction[1] - .5))
        observed = rng.uniform() < emission[int(state)]
        time = -.35 + .42 * (1 - abs(2 * prediction[1] - 1)) + .18 * rng.normal()
        sequence.append((observed, choice, time))
        weight = prediction * (emission if observed else 1 - emission)
        prediction = (weight / weight.sum()) @ transition
    return emission, np.array(sequence)


def regime_reference(row):
    emission, data = sequences(row)
    train = row["training"]

    def forward(rates):
        rates = np.asarray(rates)
        transition = np.stack((np.stack((1-rates, rates), axis=1),
                               np.stack((rates, 1-rates), axis=1)), axis=1)
        probability = np.full((len(rates), 2), .5)
        scores = np.zeros(len(rates))
        path = []
        for i, sample in enumerate(data):
            path.append(probability[:, 1])
            weight = probability * (emission if sample[0] else 1-emission)
            magnitude = weight.sum(axis=1)
            if i < train:
                scores += np.log(magnitude)
            probability = np.einsum("ni,nij->nj", weight / magnitude[:, None], transition)
        return scores, np.array(path)

    rates = np.arange(1, 50) / 100
    scores, path = forward(rates)
    weights = softmax(scores)
    choice = expit(4*(path - .5)) @ weights
    conflict = (1 - abs(2*path - 1)) @ weights
    log_duration = data[:, 2]
    mean = np.mean(log_duration[:train])
    train_x = np.column_stack((np.ones(train), conflict[:train]))
    slope = np.linalg.lstsq(train_x, log_duration[:train], rcond=None)[0]
    timing = slope[0] + slope[1] * conflict
    tail = slice(train, None)
    mean_rate = rates @ weights
    interval = rates[np.searchsorted(weights.cumsum(), [.05, .95])]
    result = dict(
        estimated_rate=mean_rate, interval_90=interval,
        prior_shift=rates @ softmax(scores - 8*rates) - mean_rate,
        grid_shift=rates[::4] @ softmax(scores[::4]) - mean_rate,
        choice_brier=np.mean((choice[tail] - data[tail, 1])**2),
        stationary_brier=np.mean((.5 - data[tail, 1])**2),
        log_duration_rmse=np.sqrt(np.mean((timing[tail] - log_duration[tail])**2))
        if conflict[:train].var() > .005 else None,
        baseline_duration_rmse=np.sqrt(np.mean((mean - log_duration[tail])**2)),
    )
    return max(np.max(np.abs(np.asarray(estimate) - row["fit"][name]))
               for name, estimate in result.items() if estimate is not None)


def can_fill_with_flow(people, items, quota, cap):
    """Each person requests quota items; each person-item edge has capacity one."""
    sink = people + items + 1
    graph = lil_matrix((sink+1, sink+1), dtype=int)
    graph[0, 1:people+1] = quota
    graph[1:people+1, people+1:sink] = 1
    graph[people+1:sink, sink] = cap
    return maximum_flow(graph.tocsr(), 0, sink).flow_value == people * quota


def can_fill_with_binary_variables(people, items, quota, cap):
    by_person = np.kron(np.eye(people), np.ones((1, items)))
    by_item = np.tile(np.eye(items), people)
    return milp(np.zeros(people * items),
                integrality=np.ones(people * items),
                bounds=Bounds(0, 1),
                constraints=[LinearConstraint(by_person, quota, quota), LinearConstraint(by_item, 0, cap)]).success


def verify_allocations(report):
    optimized = {(row["seed"], row["design"]): row for row in report["design_optimization"]}
    checks = 0
    for original in report["design_feasibility"]:
        opt = optimized[(original["seed"], original["design"])]
        count = original["cohort"]
        cap = original["cap_per_item"]
        generated = {row["items"]: row for row in opt["evaluated"]}
        for length in (4, 8, 12, 20, opt["longest_combinatorial"], opt["longest_combinatorial"] + 2):
            possible = all(can_fill_with_flow(count, items, length//2, cap) for items in original["bank_per_axis"])
            assert possible == (length <= opt["longest_combinatorial"])
            if possible:
                assert generated[length]["reserved_policy"]["completed"] == count
            checks += 1
    for prototype in [(5, 4, 2, 3), (5, 4, 3, 3), (5, 3, 4, 9)]:
        assert can_fill_with_binary_variables(*prototype) == can_fill_with_flow(*prototype)
    return checks


def verify_anchors(report):
    groups = {}
    for row in report["calibration_transfer"]:
        groups.setdefault((row["seed"], row["paired"]), []).append(row)
        se = np.sqrt(.6**2 / row["paired"] + .4**2 / row["external_count"])
        conditional = row["relative_location"] + norm.ppf([.05, .95]) * se
        extra = row["assumed_maximum_anchor_shift"] * np.array([-1, 1])
        np.testing.assert_allclose(conditional, row["conditional_interval_90"], atol=1e-12, rtol=0)
        np.testing.assert_allclose(conditional+extra, row["sensitivity_interval_90"], atol=1e-12, rtol=0)
    for rows in groups.values():
        assert len({tuple(r["held_out_rmse"]) for r in rows}) == 1
    return len(groups)


def independent_anchor_transfer():
    """Location contrast for paired observations under known Gaussian scales."""
    generator = np.random.default_rng(86753)
    result = []
    z = norm.ppf(.95)
    for paired in (16, 64):
        anchor_n = 4 * paired
        sample_size = 4_000
        noise_relative = generator.normal(0, .6 / np.sqrt(paired), size=sample_size)
        noise_anchor = generator.normal(0, .4 / np.sqrt(anchor_n), size=sample_size)
        se = np.hypot(.6 / np.sqrt(paired), .4 / np.sqrt(anchor_n))
        present = .35
        relative = -present + noise_relative
        for transfer_bias in (0, .20):
            external = present + transfer_bias + noise_anchor
            estimate = relative + external
            result.append(dict(paired=paired, external=anchor_n, transfer_bias=transfer_bias,
                               unadjusted_coverage=float(np.mean(abs(relative) <= z * .6 / np.sqrt(paired))),
                               coverage=float(np.mean(abs(estimate) <= z * se)),
                               rmse=float(np.sqrt(np.mean(estimate**2)))))
    return result


def transfer_compatibility():
    """Two independent references test a relative discrepancy on an anchored scale."""
    rng = np.random.default_rng(87619)
    n = 8_000
    check = norm.ppf(.975)
    z = norm.ppf(.95)
    results = []
    for paired in (16, 64):
        rel_se, anchor_se = .6 / np.sqrt(paired), .4 / np.sqrt(4 * paired)
        relative = -.35 + rng.normal(0, rel_se, size=n)
        primary = .35 + rng.normal(0, anchor_se, size=n)
        secondary = .35 + rng.normal(0, anchor_se, size=n)
        se = np.hypot(rel_se, anchor_se)
        for label, error1, error2 in (("correta", 0, 0), ("diferencial", .20, 0), ("comum", .20, .20)):
            anchor = primary + error1
            independent = secondary + error2
            abstain = abs(anchor - independent) > check * np.sqrt(2) * anchor_se
            estimate = relative + anchor
            covered = abs(estimate) <= z * se
            partially_identified = abs(estimate) <= z * se + .20
            retained = covered[~abstain]
            results.append(dict(pairs=paired, error=label, abstention=float(abstain.mean()),
                                nominal=float(covered.mean()),
                                nominal_when_retained=float(retained.mean()) if retained.size >= 30 else None,
                                retained=int(retained.size),
                                sensitivity=float(partially_identified.mean())))
    return results


def multimethod_transfer():
    """Two traits, two dependent readouts and one calibration-only reference."""
    dev_seeds = (3911, 3917)
    validation_seeds = (5011, 5021, 5023, 5039)
    load = np.vstack((np.eye(2), np.eye(2)))
    systematic = np.array([.20, -.16])
    # Unit-scale target loadings are identified by design. Method B shares
    # reader A's common factor and additionally has trait-specific noise.
    common = np.array([.15, .12, .15, .12])
    residual = np.diag(np.square([.13, .12, .20, .18]))
    covariance = residual + np.outer(common, common)
    reference_cov = np.diag(np.square([.12, .10]))
    paired_noise = covariance + load @ reference_cov @ load.T

    def estimator(error_cov):
        projected = solve(error_cov, load, assume_a="pos")
        variance = solve(load.T @ projected, np.eye(2), assume_a="pos")
        return variance @ projected.T, variance

    gls, conditional_variance = estimator(covariance)
    naive, naive_variance = estimator(np.diag(covariance.diagonal()))
    np.testing.assert_allclose(gls @ load, np.eye(2), atol=1e-12)
    # Independent QR expression on whitened data for the same GLS operator.
    whiten = np.linalg.inv(np.linalg.cholesky(covariance))
    np.testing.assert_allclose(np.linalg.pinv(whiten @ load) @ whiten, gls, atol=1e-12)
    z = norm.ppf(.95)
    results = []
    for phase, seeds in (("desenvolvimento", dev_seeds), ("validacao", validation_seeds)):
        for size in (16, 64):
            samples = []
            for seed in seeds:
                rng = np.random.default_rng(seed)
                paired = rng.multivariate_normal(np.zeros(4), paired_noise, (1200, size))
                truth = rng.multivariate_normal([0, 0], [[1, .35], [.35, 1]], 1200)
                noise = rng.multivariate_normal(np.zeros(4), covariance, 1200)
                samples.append((paired.mean(axis=1), truth, noise))
            bridge, truth, noise = (np.concatenate(columns) for columns in zip(*samples))
            bridge_cov = paired_noise / size
            for study, target_bias, reference_bias in (
                ("compativel", np.zeros(2), np.zeros(2)),
                ("vies_compartilhado", systematic, np.zeros(2)),
                ("referencia_tambem_deslocada", systematic, systematic),
            ):
                paired_delta = bridge + (target_bias - reference_bias) @ load.T
                target = truth @ load.T + target_bias @ load.T + noise
                schemes = {
                    "independencia_presumida": (target @ naive.T, naive_variance, 0),
                    "covariancia_conhecida": (target @ gls.T, conditional_variance, 0),
                    "contraste_calibrado": ((target - paired_delta) @ gls.T,
                                            conditional_variance + gls @ bridge_cov @ gls.T, 0),
                    "sensibilidade_referencia": ((target - paired_delta) @ gls.T,
                                                  conditional_variance + gls @ bridge_cov @ gls.T, .20),
                }
                reference_contrast = paired_delta @ gls.T
                contrast_se = np.sqrt((gls @ bridge_cov @ gls.T).diagonal())
                # Bonferroni for two trait-specific two-sided contrasts.
                flagged = (np.abs(reference_contrast) > norm.ppf(.9875) * contrast_se).any(axis=1)
                for name, (fit, variance, bound) in schemes.items():
                    error = fit - truth
                    radius = z * np.sqrt(variance.diagonal()) + bound
                    results.append(dict(phase=phase, pairs=size, design=study, estimator=name,
                                        n=len(truth), flagged=float(flagged.mean()),
                                        coverage=(np.abs(error) <= radius).mean(axis=0).tolist(),
                                        rmse=np.sqrt((error**2).mean(axis=0)).tolist(),
                                        bias=error.mean(axis=0).tolist(),
                                        width=(2 * radius).tolist()))
    return {"development": dev_seeds, "validation": validation_seeds,
            "covariance": covariance.tolist(), "results": results}


def coverage_by_condition(adaptive, dchim):
    groups = defaultdict(list)
    for row in dchim["calibration_transfer"]:
        groups[row["paired"], row["simulated_anchor_shift"]].append(row)
    for (pairs, shift), rows in sorted(groups.items()):
        conditional, sensitivity = [sum(row[interval][0] <= row["true_location"] <= row[interval][1]
                                       for row in rows)
                                    for interval in ("conditional_interval_90", "sensitivity_interval_90")]
        print(f"Âncora · pares {pairs} · deslocamento {shift:+.2f} · inclusão condicional {conditional}/{len(rows)} e sensibilidade {sensitivity}/{len(rows)}")

    supported = [(scenario["nominal_coverage"], row["reserved_policy"])
                 for scenario in adaptive["design_optimization"] for row in scenario["evaluated"]
                 if row["reserved_policy"] is not None]
    marginal = [(nominal, fit) for nominal, fit in supported if min(fit["marginal_coverage"]) >= nominal]
    print(f"CAT/MCAT · {len(marginal)}/{len(supported)} montagens com cobertura nominal marginal em ambos os eixos")
    if marginal:
        tails = [fit["tail_coverage"] for _, fit in marginal]
        tail_passes = sum(fit["tail_coverage"] >= nominal for nominal, fit in marginal)
        print(f"Extremidades nessas montagens · {min(tails):.1%} a {max(tails):.1%} · {tail_passes}/{len(tails)} na cobertura nominal")
    diagnostics = [fit["conditional"] for _, fit in marginal if "conditional" in fit]
    if diagnostics:
        print("Ajustes pareados nas mesmas formas e respostas. Os denominadores incluem as mesmas pessoas em comprimentos diferentes.")
        for index, name in enumerate(("cauda inferior", "centro", "cauda superior")):
            regions = [axis[index] for row in diagnostics for axis in row["by_axis"] if axis[index] is not None]
            summarize_regions(name, regions, diagnostics[0]["estimators"][:3])
    perturbed = [fit["conditional"] for _, fit in supported
                 if fit.get("conditional", {}).get("item_uncertainty_available")]
    if perturbed:
        regions = [axis[band] for row in perturbed for axis in row["by_axis"] for band in (0, 2) if axis[band] is not None]
        summarize_regions("extremidades com itens perturbados", regions, perturbed[0]["estimators"], (0, 3))

    for result in conditional_prior_audit(adaptive):
        print(f"Prior {result['estimator']} · semente {result['seed']} · "
              f"{result['evaluable']}/{result['forms']} formas com estratos observados · "
              f"{result['both_margins']} com cobertura marginal nos dois eixos · "
              f"{result['all_tails']} com cobertura em todas as caudas · "
              f"{result['joint']} com ambos os critérios, "
              f"{result['fragile_joint']} sensíveis a uma cobertura a menos em alguma cauda")


def conditional_prior_audit(adaptive):
    groups = defaultdict(lambda: dict(forms=0, evaluable=0, both_margins=0, all_tails=0,
                                      joint=0, fragile_joint=0, smallest_tail_n=None))
    priors = ("normal_nominal", "normal_ampliada", "student_t3")
    for scenario in adaptive["design_optimization"]:
        seed = scenario["seed"]
        threshold = scenario["nominal_coverage"]
        for form in scenario["evaluated"]:
            policy = form["reserved_policy"]
            if policy is None:
                continue
            diagnostic = policy.get("conditional")
            if diagnostic is None:
                continue
            axes = diagnostic["by_axis"]
            for index, estimator in enumerate(diagnostic["estimators"]):
                if estimator not in priors:
                    continue
                result = groups[seed, estimator]
                result["forms"] += 1
                if any(region is None or region["cases"] == 0 for axis in axes for region in axis):
                    continue
                result["evaluable"] += 1
                marginals = [sum(region["cases"] * region["fits"][index]["coverage"] for region in axis)
                             / sum(region["cases"] for region in axis) for axis in axes]
                tails = [axis[band] for axis in axes for band in (0, 2)]
                smallest = min(region["cases"] for region in tails)
                previous = result["smallest_tail_n"]
                result["smallest_tail_n"] = smallest if previous is None else min(previous, smallest)
                marginal_pass = min(marginals) >= threshold
                tail_pass = all(region["fits"][index]["coverage"] >= threshold for region in tails)
                result["both_margins"] += int(marginal_pass)
                result["all_tails"] += int(tail_pass)
                if marginal_pass and tail_pass:
                    result["joint"] += 1
                    result["fragile_joint"] += int(any(
                        (round(region["cases"] * region["fits"][index]["coverage"]) - 1)
                        / region["cases"] < threshold for region in tails
                    ))
    return [dict(seed=seed, estimator=estimator, **counts) for (seed, estimator), counts in groups.items()]


def summarize_regions(name, regions, estimators, indices=None):
    if not regions:
        return
    weights = [region["cases"] for region in regions]
    info = np.average([region["mean_information"] for region in regions], weights=weights)
    print(f"{name} · {sum(weights)} observações eixo-forma · informação nominal no theta gerador {info:.2f}")
    for i in (range(len(estimators)) if indices is None else indices):
        coverage, bias, width = [np.average([region["fits"][i][field] for region in regions], weights=weights)
                                 for field in ("coverage", "bias", "mean_interval_width")]
        print(f"  {estimators[i]} · cobertura {coverage:.1%} · viés {bias:+.2f} · largura {width:.2f}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cognitive", type=Path)
    parser.add_argument("adaptive", type=Path)
    parser.add_argument("dchim", type=Path)
    parser.add_argument("--multimethod", type=Path, help="registra o ensaio MTMM sintético em JSON")
    args = parser.parse_args()
    row_data = json.loads(args.cognitive.read_text())["cognitive_processes"]["bayesian_regimes"]
    assert sum(row["fit"] is None for row in row_data) == 3
    deviation = max(regime_reference(row) for row in row_data if row["fit"])
    assert deviation < 1e-9
    print(f"NumPy {np.__version__} e SciPy {scipy.__version__}")
    print(f"Regimes · maior divergência numérica {deviation:.3e}")
    adaptive = json.loads(args.adaptive.read_text())
    dchim = json.loads(args.dchim.read_text())
    print(f"Alocação · {verify_allocations(adaptive)} verificações por fluxo e 3 por MIP")
    print(f"Âncoras · {verify_anchors(dchim)} grupos temporais com intervalos reproduzidos")
    coverage_by_condition(adaptive, dchim)
    for row in transfer_compatibility():
        coverage = ("indeterminada" if row["nominal_when_retained"] is None
                    else f"{row['nominal_when_retained']:.1%}")
        print(f"Cotejo de âncoras · pares {row['pairs']} · erro {row['error']} · "
              f"abstenção {row['abstention']:.1%} · cobertura retida {coverage} ({row['retained']} réplicas) · "
              f"cobertura com sensibilidade {row['sensitivity']:.1%}")
    for row in independent_anchor_transfer():
        print(f"Âncora independente · pares {row['paired']} · viés de transferência {row['transfer_bias']:+.2f} · "
              f"cobertura ajustada {row['coverage']:.1%} · cobertura sem ajuste {row['unadjusted_coverage']:.1%} · "
              f"RMSE {row['rmse']:.3f}")
    if args.multimethod:
        args.multimethod.write_text(
            json.dumps(multimethod_transfer(), indent=2, allow_nan=False) + "\n",
            encoding="utf-8",
        )


if __name__ == "__main__":
    main()
