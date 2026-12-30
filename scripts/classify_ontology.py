#!/usr/bin/env python3
"""Produce a versioned scientific classification, orthogonal to the HIO hierarchy."""
import argparse
import csv
import json
import io
from pathlib import Path

if __package__:
    from . import acquire_ontology as acquire
else:
    import acquire_ontology as acquire

CLASSES = {
    "agrupamento": "Agrupamentos taxonômicos",
    "traco_latente": "Traços latentes candidatos",
    "faceta": "Facetas",
    "estado": "Estados",
    "capacidade_cognitiva": "Capacidades cognitivas",
    "preferencia": "Preferências",
    "crenca": "Crenças",
    "comportamento": "Comportamentos",
    "atividade": "Classes de atividade",
    "contexto": "Contextos",
    "indicador": "Indicadores operacionais",
    "condicao_funcional": "Condições funcionais",
    "relacao": "Relações",
    "parametro": "Parâmetros matemáticos",
    "evidencia": "Evidências individuais",
    "indeterminado": "Classificação em revisão",
}


def classify(node, curated):
    identifier = node["id"]
    kind = node["kind"]
    if identifier in curated:
        return curated[identifier], "ficha_de_curadoria"
    if kind == "indicador":
        return "indicador", "tipo_de_registro"
    if kind in {"macrodominio", "subdominio"}:
        return "agrupamento", "tipo_de_registro"
    if identifier.startswith("atus24-"):
        return "atividade", "taxonomia_primaria"
    if identifier.startswith(("cif-b", "cif-d", "cif-e")) and any(
        source.startswith("oms-cif-") for source in node["source_ids"]
    ):
        return ("contexto" if identifier.startswith("cif-e") else "condicao_funcional"), "taxonomia_primaria"
    if identifier == "caps-unidades-expectativas" and "mischel-shoda-1995" in node["source_ids"]:
        return "crenca", "taxonomia_primaria"
    if identifier.startswith("diamonds-"):
        return "contexto", "taxonomia_primaria"
    if identifier.startswith(("chc-", "chc21-", "rdoc20-memoria-", "rdoc20-trabalho-")):
        return "capacidade_cognitiva", "taxonomia_primaria"
    if identifier.startswith(("bfi2-", "atq-", "hexaco-", "bfas-", "bffm-", "ab5c-")):
        return ("traco_latente" if kind == "construto" else "faceta"), "taxonomia_primaria"
    if identifier.startswith(("onet-1-b-1-", "onet-1-b-3-")):
        return "preferencia", "taxonomia_primaria"
    if identifier in {"rdoc-estados-sono-vigilia", "rdoc-ameaca-aguda", "promis-sono-qualidade-percebida"}:
        return "estado", "descritores_existentes"
    if kind == "faceta":
        return "faceta", "tipo_de_registro"
    return "indeterminado", "revisao_pendente"


def overrides(path):
    with path.open(encoding="utf-8", newline="") as stream:
        rows = list(csv.DictReader(stream, delimiter="\t"))
    pointers = {row["id"]: (int(row["version"]), row["class"]) for row in rows}
    if len(rows) != len(pointers) or any(value not in CLASSES for _, value in pointers.values()):
        raise ValueError("classe desconhecida ou revisão duplicada")
    return pointers


def manifest(ontology, curated):
    nodes = {node["id"]: node for node in sorted(ontology["nodes"], key=lambda x: x["version"])}
    if any(identifier not in nodes or nodes[identifier]["version"] != version
           for identifier, (version, _) in curated.items()):
        raise ValueError("classificação curada não corresponde à revisão publicada")
    active = {node["id"]: node for node in nodes.values() if node["status"] != "descontinuado"}
    picked = {identifier: value for identifier, (_, value) in curated.items()}
    classes = {}
    for identifier, node in sorted(active.items()):
        name, basis = classify(node, picked)
        classes[identifier] = {"revision": node["version"], "class": name, "basis": basis}
    return {"version": "1.0.0", "ontology_release": ontology["release"], "labels": CLASSES, "nodes": classes}


def batch(base, curated, sources, release):
    with curated.open(encoding="utf-8", newline="") as stream:
        records = list(csv.DictReader(stream, delimiter="\t"))
    text = io.StringIO()
    table = csv.DictWriter(text, fieldnames=acquire.DESCRIPTOR_COLUMNS, delimiter="\t")
    table.writeheader()
    for row in records:
        if row["version"] != "1":
            raise ValueError("a aquisição inicial requer revisão 1")
        table.writerow({key: "" if row[key] == "-" else row[key] for key in acquire.DESCRIPTOR_COLUMNS})
    proposal = acquire.descriptor_batch(base, sources, text.getvalue(), release)
    existing = {item["id"]: item for item in base["nodes"] + proposal["nodes"]}
    for edge in proposal["relations"]:
        if edge["predicate"] == "sobrepoe":
            edge["source_ids"] = list(dict.fromkeys(edge["source_ids"] + existing[edge["to"]["id"]]["source_ids"]))
    return proposal


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ontology", type=Path)
    parser.add_argument("curation", type=Path)
    parser.add_argument("--additional-curation", type=Path, action="append", default=[])
    parser.add_argument("--sources", type=Path)
    parser.add_argument("--release")
    args = parser.parse_args()
    if bool(args.sources) != bool(args.release):
        parser.error("--sources e --release são usados juntos para gerar um lote")
    content = json.loads(args.ontology.read_text(encoding="utf-8"))
    if args.sources:
        if args.additional_curation:
            parser.error("gere um lote por folha de curadoria")
        sources = json.loads(args.sources.read_text(encoding="utf-8"))
        result = batch(content, args.curation, sources, args.release)
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        curated = overrides(args.curation)
        for path in args.additional_curation:
            added = overrides(path)
            if curated.keys() & added.keys():
                parser.error("identificador repetido entre folhas de curadoria")
            curated.update(added)
        result = manifest(content, curated)
        nodes = result.pop("nodes")
        encode = lambda value: json.dumps(value, ensure_ascii=False)
        body = ",\n".join(f"    {encode(key)}: {encode(value)}" for key, value in nodes.items())
        print(json.dumps(result, ensure_ascii=False, indent=2)[:-2] + ',\n  "nodes": {\n' + body + "\n  }\n}")


if __name__ == "__main__":
    main()
