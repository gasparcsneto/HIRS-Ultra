#!/usr/bin/env python3
"""Export public ontology coverage counters from a saved foundation response."""
import argparse
import csv
import json
from pathlib import Path
import sys

COUNTS = ("catalogued", "operationalized", "with_activity", "with_experiment",
          "with_automated_experiment", "documented_psychometrics")


def rows(foundation):
    coverage = foundation["scientific_coverage"]
    macros = {n["id"]: n["label"] for n in foundation["ontology"]["nodes"] if n["kind"] == "macrodominio"}
    yield ("atlas", "macrodominio_id", "macrodominio", "classe_id", "classe", *COUNTS)
    for scope, classes in [("all", coverage["all"]), *sorted(coverage["macros"].items())]:
        label = "Total deduplicado" if scope == "all" else macros[scope]
        for name, counters in sorted(classes.items()):
            yield (coverage["ontology_release"], scope, label, name, coverage["labels"][name],
                   *(counters.get(key, "") for key in COUNTS))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("foundation", type=Path)
    data = json.loads(parser.parse_args().foundation.read_text(encoding="utf-8"))
    csv.writer(sys.stdout, lineterminator="\n").writerows(rows(data))


if __name__ == "__main__":
    main()
