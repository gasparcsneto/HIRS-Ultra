#!/usr/bin/env python3
"""Review an additive ontology snapshot and apply an explicitly reviewed pair."""
import argparse
from collections import defaultdict
import fcntl
import hashlib
import json
import os
from pathlib import Path
import tempfile
import unicodedata

from jsonschema import Draft202012Validator, FormatChecker
from jsonschema.exceptions import ValidationError

ROOT = Path(__file__).resolve().parents[1]
SCHEMA = ROOT / "schemas/ontology.schema.json"


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def normalize(label):
    unicode = unicodedata.normalize("NFKD", label.casefold())
    return " ".join("".join(ch for ch in unicode if not unicodedata.combining(ch)).split())


def pointer(value):
    return value["id"], value["version"]


def index(records, key, kind):
    result = {key(record): record for record in records}
    if len(result) != len(records):
        raise ValueError(f"{kind}: há identificadores repetidos")
    return result


def must_preserve(previous, proposed, kind):
    if any(proposed.get(key) != value for key, value in previous.items()):
        raise ValueError(f"{kind}: versões publicadas devem permanecer intactas")


def ancestry(parents, start):
    found = set()
    queue = list(parents[start])
    while queue:
        current = queue.pop()
        if current == start:
            raise ValueError(f"hierarquia cíclica em {start[0]}")
        if current in found:
            continue
        found.add(current)
        queue.extend(parents[current])
    return found


def assess(before, after):
    schema = json.loads(SCHEMA.read_text())
    Draft202012Validator(schema, format_checker=FormatChecker()).validate(after)
    if tuple(map(int, after["release"].split("."))) <= tuple(map(int, before["release"].split("."))):
        raise ValueError("incremente a versão da edição do catálogo")
    nodes = index(after["nodes"], pointer, "nós")
    sources = index(after["sources"], lambda source: source["id"], "fontes")
    previous_nodes = index(before["nodes"], pointer, "nós anteriores")
    must_preserve(previous_nodes, nodes, "nós")
    must_preserve(index(before["sources"], lambda source: source["id"], "fontes anteriores"), sources, "fontes")
    previous_relations = set(map(canonical, before["relations"]))
    new_relations = list(map(canonical, after["relations"]))
    if not previous_relations.issubset(new_relations) or len(set(new_relations)) != len(new_relations):
        raise ValueError("relações publicadas devem permanecer intactas, sem duplicatas")

    latest = {}
    parents = defaultdict(set)
    for key, entry in sorted(nodes.items()):
        latest[key[0]] = key
        if not set(entry["source_ids"]).issubset(sources):
            raise ValueError(f"fonte ausente para {key[0]}")
    for edge in after["relations"]:
        start, end = pointer(edge["from"]), pointer(edge["to"])
        if start not in nodes or end not in nodes or not set(edge["source_ids"]).issubset(sources):
            raise ValueError("relação com referência ausente")
        if edge["predicate"] == "parte_de":
            parents[start].add(end)
    macros = {node["id"] for node in nodes.values() if node["kind"] == "macrodominio"}
    original_macros = {node["id"] for node in before["nodes"] if node["kind"] == "macrodominio"}
    if macros != original_macros or len(macros) != 50:
        raise ValueError("preserve os 50 macrodomínios publicados")

    counts = dict.fromkeys(sorted(macros), 0)
    labels = set()
    across_hierarchies = defaultdict(list)
    for node in nodes:
        ancestry(parents, node)
    for node in latest.values():
        item = nodes[node]
        signature = (item["kind"], item["language"], normalize(item["label"]), frozenset(parent[0] for parent in parents[node]))
        if signature in labels:
            raise ValueError(f"rótulo redundante no mesmo nível e hierarquia: {item['label']}")
        labels.add(signature)
        if item["kind"] != "macrodominio":
            across_hierarchies[(item["language"], normalize(item["label"]))].append(item["id"])
            for macro in {ancestor[0] for ancestor in ancestry(parents, node)} & macros:
                counts[macro] += 1
    token = hashlib.sha256(canonical([before, after]).encode("utf-8")).hexdigest()
    return {
        "edicao_base": before["release"], "edicao_proposta": after["release"],
        "revisoes_adicionadas": len(nodes) - len(previous_nodes),
        "descendentes_por_macrodominio": counts, "sha256_da_revisao": token,
        "sobreposicoes_propostas": [
            [edge["from"]["id"], edge["to"]["id"]]
            for edge in after["relations"]
            if edge["predicate"] == "sobrepoe" and canonical(edge) not in previous_relations
        ],
        "rotulos_para_revisao_conceitual": sorted(sorted(ids) for ids in across_hierarchies.values() if len(ids) > 1),
    }


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def expand_batch(before, batch):
    parts = ("sources", "nodes", "relations")
    if set(batch) != {"base_release", "release", *parts} or batch["base_release"] != before["release"]:
        raise ValueError("o lote deve indicar a edição base e as três listas de adições")
    if not all(isinstance(batch[key], list) for key in parts) or not any(batch[key] for key in parts):
        raise ValueError("o lote deve conter adições em listas")
    return {**before, "release": batch["release"], **{key: before[key] + batch[key] for key in parts}}


def apply_review(base, candidate, accepted):
    if base.is_symlink():
        raise ValueError("escolha um catálogo regular")
    with (base.parent / ".ontology-review.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        report = assess(load(base), candidate)
        if report["sha256_da_revisao"] != accepted:
            raise ValueError("a base ou a proposta mudou desde a revisão")
        descriptor, name = tempfile.mkstemp(dir=base.parent)
        try:
            with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
                json.dump(candidate, handle, ensure_ascii=False, indent=2)
                handle.write("\n")
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(name, base)
        finally:
            Path(name).unlink(missing_ok=True)
        return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("--base", type=Path, default=ROOT / "catalog/ontology.json")
    parser.add_argument("--batch", action="store_true", help="trata a proposta como lote aditivo")
    parser.add_argument("--apply-review", metavar="SHA256")
    args = parser.parse_args()
    try:
        candidate = load(args.candidate)
        base = load(args.base)
        if args.batch:
            candidate = expand_batch(base, candidate)
        if args.apply_review:
            report = apply_review(args.base, candidate, args.apply_review)
        else:
            report = assess(base, candidate)
        print(json.dumps(report, ensure_ascii=False, indent=2))
    except (OSError, ValueError, KeyError, TypeError, ValidationError) as error:
        parser.exit(1, "Proposta recusada. " + str(error) + "\n")


if __name__ == "__main__":
    main()
