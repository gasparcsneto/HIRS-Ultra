#!/usr/bin/env python3
"""Materialize independent HMAA guides from a pinned authoring family."""

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def materialize(catalogue, ontology, family):
    steps = family["steps"]
    if len(steps) != 3 or len(set(steps)) != 3:
        raise ValueError("A família deve declarar três etapas distintas.")
    activities = {activity["id"]: activity for activity in catalogue["activities"]}
    ids = [variant["id"] for variant in family["variants"]]
    if len(set(ids)) != len(ids):
        raise ValueError("A família contém identificadores de variantes duplicados.")
    current = {}
    for node in ontology["nodes"]:
        previous = current.get(node["id"])
        if previous is None or node["version"] > previous["version"]:
            current[node["id"]] = node
    for variant in family["variants"]:
        reference = variant["template"]
        base = activities[reference["id"]]
        if reference["id"] in ids or base["edition"] != reference["edition"] or (
            base["eligibility"] != "protocolo_descritivo_original"
            or base["protocol"]["execution"]["mode"] != "orientado"
        ):
            raise ValueError(f"Roteiro base inelegível ou edição divergente. {reference['id']}")
        scope = current.get(variant["scope"])
        if not scope or scope["kind"] != "subdominio" or scope["status"] == "descontinuado":
            raise ValueError(f"Escopo requer subdomínio vigente do Atlas. {variant['scope']}")
        indicator, target = variant["indicator"], variant["characteristic"]
        for pointer in (indicator, target):
            node = current[pointer["id"]]
            if node["version"] != pointer["version"] or node["status"] == "descontinuado":
                raise ValueError(f"Revisão incompatível do Atlas. {pointer['id']}")
        if current[indicator["id"]]["kind"] != "indicador" or base["protocol"]["atlas_node"] == indicator["id"]:
            raise ValueError(f"A variante requer um indicador próprio. {indicator['id']}")
        if not any(edge["predicate"] == "operacionaliza" and edge["from"] == indicator
                   and edge["to"] == target and variant["source"] in edge["source_ids"]
                   for edge in ontology["relations"]):
            raise ValueError(f"Vínculo ou procedência ausente. {indicator['id']}")
        prompts = variant["prompts"]
        if len(prompts) != len(steps) or not all(item["prompt"].strip() and item["observable"].strip() for item in prompts):
            raise ValueError(f"Etapas incompletas. {variant['id']}")
        if not variant["consent"].strip() or variant["consent"] == base["protocol"]["consent"]:
            raise ValueError(f"Consentimento próprio ausente. {variant['id']}")
        activity = {key: base[key] for key in ("level", "minutes", "effort", "route", "reuse_days")}
        activity.update({key: variant[key] for key in ("id", "title", "instruction", "edition", "method", "scope")})
        activity.update(eligibility="protocolo_descritivo_original", needs_observation=True)
        reason = (f"Família {family['family']} {family['version']}. Estrutura de {reference['id']}, edição "
                  f"{reference['edition']}. Indicador {indicator['id']}, revisão {indicator['version']}. "
                  f"Fonte {variant['source']}. Coleta própria.")
        protocol = {key: variant[key] for key in ("purpose", "completion", "limitation", "consent")}
        protocol.update(atlas_node=indicator["id"], require_diary=True, execution={
            "mode": "orientado", "version": variant["edition"], "reason": reason,
            "steps": [{"id": step, "prompt": item["prompt"], "observable": item["observable"]}
                      for step, item in zip(steps, prompts)],
        })
        activity["protocol"] = protocol
        yield activity


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Acrescenta variantes inéditas ao catálogo.")
    args = parser.parse_args()
    ontology = read("catalog/ontology.json")
    for manifest in ("catalog/ontology-observation-guides.json", "catalog/ontology-scientific-classes.json"):
        declared = read(manifest)["ontology_release"]
        if declared != ontology["release"]:
            parser.error(f"{manifest} declara Atlas {declared}. Use a edição {ontology['release']}.")
    path = "catalog/hmaa-protocols.json"
    catalogue = read(path)
    existing = {item["id"]: item for item in catalogue["activities"]}
    missing = []
    for item in materialize(catalogue, ontology, read("catalog/hmaa-guide-family.json")):
        prior = existing.get(item["id"])
        if prior is None:
            missing.append(item)
        elif prior != item:
            parser.error(f"Variante publicada diverge da especificação. {item['id']}")
    if missing and not args.write:
        parser.error("Existem variantes ainda não materializadas.")
    if missing:
        catalogue["activities"].extend(missing)
        (ROOT / path).write_text(json.dumps(catalogue, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
