#!/usr/bin/env python3
"""Exporte cobertura e lacunas do retrato de fundação sintético do Atlas."""
import argparse
import csv
import json
from pathlib import Path
import sys

COUNTS = ("catalogued", "operationalized", "with_activity", "with_experiment",
          "with_automated_experiment", "documented_psychometrics")
GAP_COUNTS = ("catalogued", "operationalized", "with_activity", "documented_psychometrics")


def macro_labels(foundation):
    return {n["id"]: n["label"] for n in foundation["ontology"]["nodes"] if n["kind"] == "macrodominio"}


def rows(foundation):
    coverage = foundation["scientific_coverage"]
    macros = macro_labels(foundation)
    yield ("atlas", "macrodominio_id", "macrodominio", "classe_id", "classe", *COUNTS)
    for scope, classes in [("all", coverage["all"]), *sorted(coverage["macros"].items())]:
        label = "Total deduplicado" if scope == "all" else macros[scope]
        for name, counters in sorted(classes.items()):
            yield (coverage["ontology_release"], scope, label, name, coverage["labels"][name],
                   *(counters.get(key, "") for key in COUNTS))


def checked_counts(counters):
    values = {key: counters[key] for key in GAP_COUNTS}
    if any(type(value) is not int or not 0 <= value <= values["catalogued"] for value in values.values()):
        raise ValueError("Contadores de cobertura devem ser inteiros entre zero e o total catalogado.")
    return values


def proportion(numerator, denominator):
    return {"numerador": numerator, "denominador": denominator,
            "taxa": numerator / denominator if denominator else None}


def priority(entry):
    return (-entry["numerador"], -entry["taxa"], entry["macrodominio_id"], entry["classe_id"])


def gaps(foundation):
    coverage = foundation["scientific_coverage"]
    labels = coverage["labels"]
    macros = macro_labels(foundation)
    global_rows = [checked_counts(counters) for counters in coverage["all"].values()]
    totals = {key: sum(row[key] for row in global_rows) for key in GAP_COUNTS}
    denominator = totals["catalogued"]
    output = {
        "atlas": coverage["ontology_release"],
        "versao_cobertura": coverage["version"],
        "total_deduplicado": {
            "catalogado": denominator,
            "sem_indicador_direto": proportion(denominator - totals["operationalized"], denominator),
            "sem_atividade_associada": proportion(denominator - totals["with_activity"], denominator),
        },
        "sem_indicador_direto": [],
        "sem_atividade_associada": [],
        "celulas_vazias": {},
        "psicometria_documentada": {
            "total_deduplicado": proportion(totals["documented_psychometrics"], denominator),
            "celulas_com_documentacao": [],
        },
    }
    for scope, classes in sorted(coverage["macros"].items()):
        empty = set(labels) - classes.keys()
        for name, counters in sorted(classes.items()):
            counts = checked_counts(counters)
            cell = {"macrodominio_id": scope, "macrodominio": macros[scope],
                    "classe_id": name, "classe": labels[name]}
            size = counts["catalogued"]
            if not size:
                empty.add(name)
                continue
            for output_key, count_key in (("sem_indicador_direto", "operationalized"),
                                          ("sem_atividade_associada", "with_activity")):
                missing = size - counts[count_key]
                if missing:
                    output[output_key].append(cell | proportion(missing, size))
            documented = counts["documented_psychometrics"]
            if documented:
                output["psicometria_documentada"]["celulas_com_documentacao"].append(
                    cell | proportion(documented, size))
        if empty:
            output["celulas_vazias"][scope] = sorted(empty)
    output["sem_indicador_direto"].sort(key=priority)
    output["sem_atividade_associada"].sort(key=priority)
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("foundation", type=Path)
    parser.add_argument("--lacunas", action="store_true", help="emite lacunas priorizadas em JSON")
    args = parser.parse_args()
    data = json.loads(args.foundation.read_text(encoding="utf-8"))
    if args.lacunas:
        try:
            report = gaps(data)
        except (KeyError, TypeError, ValueError) as error:
            parser.error(f"Retrato de cobertura incompatível. {error}")
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        csv.writer(sys.stdout, lineterminator="\n").writerows(rows(data))


if __name__ == "__main__":
    main()
