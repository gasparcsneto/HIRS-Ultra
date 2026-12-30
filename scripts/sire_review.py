#!/usr/bin/env python3
"""Prepara e importa lotes imutáveis de revisão bibliográfica do SIRE."""

import argparse
import json
import os
from pathlib import Path
import re
import tempfile

if __package__:
    from .sire_search import ROOT, digest, load
else:
    from sire_search import ROOT, digest, load

DOMAINS = {"validade", "confiabilidade", "normas", "reproducao", "versao_br", "digital", "regulacao"}
DIRECTIONS = {"favoravel", "contraria", "inconclusiva"}
REVIEW_FIELDS = {"instrument", "edition", "reference", "kind", "match", "match_reason",
                 "methods", "evidence", "qualified_review"}


def candidates(snapshot, catalog):
    editions = {item["id"]: item["edition"] for item in catalog["dossiers"]}
    result = {}
    for item in snapshot["entries"]:
        for ref in item["references"]:
            key = item["instrument"], ref["id"]
            if key in result:
                raise ValueError("referência duplicada no lote")
            result[key] = {
                "instrument": item["instrument"], "edition": editions[item["instrument"]],
                "reference": ref["id"], "kind": "pendente", "match": "pendente",
                "match_reason": "", "methods": {"design": "", "sample": "", "limitations": ""}, "evidence": [],
                "qualified_review": {"role": "", "identifier": ""},
            }
    return result


def template(snapshot, catalog):
    entries = candidates(snapshot, catalog)
    return {"snapshot_sha256": digest(snapshot), "catalog_version": catalog["version"],
            "records": [entries[key] for key in sorted(entries)]}


def present(value):
    return isinstance(value, str) and bool(value.strip())


def assess(snapshot, catalog, review):
    expected = template(snapshot, catalog)
    available = {(row["instrument"], row["reference"]): row for row in expected["records"]}
    if (review["snapshot_sha256"] != expected["snapshot_sha256"]
            or review["catalog_version"] != expected["catalog_version"]):
        raise ValueError("lote bibliográfico ou versão do catálogo mudou desde a revisão")
    seen = set()
    for row in review["records"]:
        key = row["instrument"], row["reference"]
        if (set(row) != REVIEW_FIELDS or key in seen or key not in available
                or row["edition"] != available[key]["edition"]):
            raise ValueError("registro repetido, referência ausente ou edição sem correspondência")
        seen.add(key)
        assessor = row["qualified_review"]
        if (set(assessor) != {"role", "identifier"}
                or assessor["role"] not in {"metodologia", "psicometria", "psicologia", "etica"}
                or not isinstance(assessor["identifier"], str)
                or not re.fullmatch(r"[a-z0-9][a-z0-9-]{2,63}", assessor["identifier"])):
            raise ValueError("registre a função e o identificador organizacional do revisor")
        methods = row["methods"]
        if (row["kind"] not in {"primario", "secundario", "documento_oficial", "indeterminado"}
                or row["match"] not in {"exata", "parcial", "divergente", "indeterminada"}
                or not present(row["match_reason"]) or set(methods) != {"design", "sample", "limitations"}
                or not all(map(present, methods.values()))):
            raise ValueError("documente tipo de estudo, correspondência e método")
        for entry in row["evidence"]:
            if (set(entry) != {"domain", "direction", "locator", "finding"}
                    or entry["domain"] not in DOMAINS or entry["direction"] not in DIRECTIONS
                    or not present(entry["locator"]) or not present(entry["finding"])):
                raise ValueError("evidência requer domínio, direção, localização e síntese")
            eligible_kind = (row["kind"] == "primario" or (row["kind"] == "documento_oficial"
                             and entry["domain"] in {"reproducao", "regulacao", "versao_br"}))
            if entry["direction"] == "favoravel" and (row["match"] != "exata" or not eligible_kind):
                raise ValueError("evidência favorável requer edição exata e fonte apropriada")
        if not row["evidence"]:
            raise ValueError("registre evidência ou a lacuna explicitamente")
    if not seen:
        raise ValueError("lote de revisão vazio")
    canonical = {**expected, "records": sorted(review["records"], key=lambda row: (row["instrument"], row["reference"]))}
    return {**canonical, "version": "1.0.0", "review_sha256": digest(canonical)}


def store_batch(directory, token, serialized):
    target = directory / (token + ".json")
    with tempfile.NamedTemporaryFile(dir=directory, mode="w", encoding="utf-8") as handle:
        handle.write(serialized)
        handle.flush()
        os.fsync(handle.fileno())
        os.link(handle.name, target)
    return target.name


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--review", type=Path)
    parser.add_argument("--import-dir", type=Path)
    args = parser.parse_args()
    if args.import_dir and not args.review:
        parser.error("--import-dir requer --review")
    try:
        snapshot, catalog = load(args.snapshot), load(ROOT / "catalog/sire.json")
        result = assess(snapshot, catalog, load(args.review)) if args.review else template(snapshot, catalog)
        serialized = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
        if args.import_dir:
            print(store_batch(args.import_dir, result["review_sha256"], serialized))
        else:
            print(serialized, end="")
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"Lote recusado. {error}\n")


if __name__ == "__main__":
    main()
