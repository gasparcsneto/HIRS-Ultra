#!/usr/bin/env python3
"""Compare serial-recall schedules and synthetic order effects offline."""

import argparse
from collections import Counter, defaultdict
from hashlib import sha256
from itertools import product
import json
from math import exp
from pathlib import Path
from statistics import fmean

ROOT = Path(__file__).resolve().parents[1]
CONDITIONS = ("visual", "verbal")
SYNTHETIC_EFFECT = -.18
CARRYOVER = -.20


def schedules(design):
    """Return the deployed order and two prospective allocations of its stimuli."""
    trials = design["trials"]
    groups = []
    for offset in range(0, len(trials), 2):
        pair = trials[offset:offset + 2]
        if len({trial["pair"] for trial in pair}) != 1 or {t["condition"] for t in pair} != set(CONDITIONS):
            raise ValueError("Cada par deve ter um estímulo em cada condição.")
        lengths = {tuple(len(design["word_bank"][code]) for code in row["target"]) for row in pair}
        lengths.update(tuple(map(len, row["distractors"])) for row in pair)
        if len(lengths) != 1 or len(next(iter(lengths))) != 3:
            raise ValueError("Os estímulos e alvos de cada par precisam manter os comprimentos.")
        groups.append(pair)
    if len(groups) != 4 or len({group[0]["pair"] for group in groups}) != 4:
        raise ValueError("O desenho deve conter quatro pares distintos.")

    def assignment(pair, target, condition):
        interval = next(row["distractors"] for row in pair if row["condition"] == condition)
        return {"pair": pair[0]["pair"], "target": target, "condition": condition, "distractors": interval}

    mirror = [assignment(pair, row["target"], CONDITIONS[1 - CONDITIONS.index(row["condition"])])
              for pair in groups for row in pair]
    forms = []
    for rotation, first, swapped in product(range(4), range(2), range(2)):
        rotated = groups[rotation:] + groups[:rotation]
        form = []
        for index, pair in enumerate(rotated):
            # Alternating first conditions make all three inter-pair boundaries
            # repeat the condition, while each within-pair boundary switches it.
            initial = (first + index) % 2
            for slot in range(2):
                form.append(assignment(pair, pair[slot ^ swapped]["target"], CONDITIONS[initial ^ slot]))
        forms.append(form)
    return {"ordem_vigente": [trials], "espelho": [trials, mirror], "cruzado": forms}


def counts(forms):
    pairs = defaultdict(Counter)
    targets = defaultdict(Counter)
    periods = defaultdict(Counter)
    previous = Counter()
    for form in forms:
        for period, trial in enumerate(form):
            condition = trial["condition"]
            pairs[str(trial["pair"])][period // 2] += 1
            targets[tuple(trial["target"])][condition] += 1
            periods[period][condition] += 1
            if period:
                previous[(form[period - 1]["condition"], condition)] += 1

    def largest_difference(groups):
        return max(abs(row["visual"] - row["verbal"]) / row.total() for row in groups.values())

    return {
        "formas": len(forms),
        "desequilibrio_maximo_por_posicao": largest_difference(periods),
        "desequilibrio_maximo_por_material": largest_difference(targets),
        "desequilibrio_maximo_do_par_entre_blocos": max(
            (max(row.values()) - min(row[i] for i in range(4))) / row.total() for row in pairs.values()),
        "transicoes": {f"{left}->{right}": previous[left, right] for left, right in product(CONDITIONS, repeat=2)},
    }


def expected_contrast(forms, variation):
    values = defaultdict(list)
    for form in forms:
        for index, trial in enumerate(form):
            verbal = trial["condition"] == "verbal"
            previous_verbal = index > 0 and form[index - 1]["condition"] == "verbal"
            mean = 1.6 + SYNTHETIC_EFFECT * verbal + variation(index, trial["target"], previous_verbal)
            if not 0 <= mean <= 3:
                raise ValueError("Média sintética fora da faixa de três posições.")
            values[trial["condition"]].append(mean)
    observed = fmean(values["verbal"]) - fmean(values["visual"])
    return {"contraste_verbal_menos_visual": round(observed, 8),
            "vies_em_posicoes": round(observed - SYNTHETIC_EFFECT, 8)}


def report(design):
    variants = schedules(design)

    def practice(period, target, previous):
        return .34 * (1 - exp(-period / 1.8))

    def fatigue(period, target, previous):
        return -.22 * (period >= 5) - .012 * period

    def material(period, target, previous):
        return .022 * (sum(target) - 12) + .02 * (target[0] - 4) * period

    def carryover(period, target, previous):
        return CARRYOVER * previous

    def combined(period, target, previous):
        return sum(effect(period, target, previous) for effect in (practice, fatigue, material, carryover))

    scenarios = {"pratica": practice, "fadiga": fatigue, "material_por_posicao": material,
                 "transferencia_da_condicao_anterior": carryover, "combinado": combined}
    variants["cruzado_sem_uma_forma"] = variants["cruzado"][:-1]
    return {
        "versao_da_fonte": design["version"], "efeito_arbitrario_simulado": SYNTHETIC_EFFECT,
        "transferencia_arbitraria_simulada": CARRYOVER,
        "desenhos": {name: {"equilibrio": counts(forms),
                           "cenarios": {label: expected_contrast(forms, scenario) for label, scenario in scenarios.items()},
                           "formas": forms}
                    for name, forms in variants.items()},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    data = (ROOT / "catalog/hmaa-verbal-interference.json").read_bytes()
    results = report(json.loads(data))
    results["sha256_da_fonte"] = sha256(data).hexdigest()
    args.output.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
