#!/usr/bin/env python3
"""Prepare reviewable HIO batches from source archives or curated descriptors."""
import argparse
import csv
import hashlib
import io
import json
import unicodedata
from pathlib import Path
from zipfile import ZipFile

if __package__:
    from . import review_ontology as review
else:
    import review_ontology as review

ARCHIVE_NAME = "db_30_3_text/Content Model Reference.txt"
SOURCE = {
    "id": "onet-content-30-3",
    "citation": "O*NET 30.3 Database, Content Model Reference. U.S. Department of Labor, Employment and Training Administration. Adaptação taxonômica HIRS, CC BY 4.0.",
    "locator": "https://www.onetcenter.org/dictionary/30.3/text/content_model_reference.html",
    "accessed_on": "2026-12-05",
}
# Classification is a HIRS curation decision. Leaves preserve the original English.
GROUPS = {
    "1.A.1.a": ("Habilidades verbais ocupacionais", "macro-24"),
    "1.A.1.b": ("Geração de ideias e raciocínio ocupacional", "macro-20"),
    "1.A.1.c": ("Habilidades quantitativas ocupacionais", "macro-20"),
    "1.A.1.d": ("Memória em tarefas de trabalho", "macro-17"),
    "1.A.1.e": ("Processamento perceptual em tarefas de trabalho", "macro-16"),
    "1.A.1.f": ("Habilidades espaciais ocupacionais", "macro-16"),
    "1.A.1.g": ("Atenção em tarefas de trabalho", "macro-15"),
    "1.A.2": ("Habilidades psicomotoras ocupacionais", "macro-37"),
    "1.A.4": ("Habilidades sensoriais ocupacionais", "macro-16"),
    "1.B.1": ("Interesses profissionais amplos", "macro-07"),
    "1.B.3": ("Interesses profissionais específicos", "macro-07"),
    "1.D.1": ("Proatividade e desenvolvimento no trabalho", "macro-06"),
    "1.D.2": ("Orientação interpessoal no trabalho", "macro-27"),
    "1.D.3": ("Estilos de atenção a regras no trabalho", "macro-46"),
    "1.D.4": ("Estilos de resiliência no trabalho", "macro-44"),
    "2.A.1": ("Habilidades ocupacionais fundamentais", "macro-46"),
    "2.A.2": ("Habilidades para aprender e monitorar o trabalho", "macro-18"),
    "2.B.1": ("Habilidades sociais transferíveis no trabalho", "macro-27"),
    "2.B.2": ("Solução de problemas complexos no trabalho", "macro-21"),
    "2.B.4": ("Análise de sistemas no trabalho", "macro-22"),
    "2.B.5": ("Gestão de recursos no trabalho", "macro-09"),
}
CROSSWALKS = {
    "1.D.1.h": "bfas-diligencia",
    "1.D.2.a": "hexaco-modestia",
    "1.D.2.c": "bfas-compaixao",
}
EXCLUDED = {"1.B.1.g", "1.B.1.h", "1.B.1.i"}


def key(code):
    return "onet-" + code.lower().replace(".", "-")


def make_batch(base, data, extra):
    records = review.index(data, lambda row: row["Element ID"], "descritores O*NET")
    if GROUPS.keys() - records.keys():
        raise ValueError("grupos ausentes na edição da taxonomia")
    hierarchy = {row["id"]: row["version"] for row in base["nodes"]}
    batch = review.expand_batch(base, extra)
    batch = {part: batch[part][len(base[part]):] for part in ("sources", "nodes", "relations")}
    batch.update(base_release=base["release"], release=extra["release"])
    batch["sources"].append(SOURCE)
    for code, (label, macro) in GROUPS.items():
        level = hierarchy[macro]
        for candidate, row in records.items():
            if (candidate != code and not candidate.startswith(code + ".")) or candidate in EXCLUDED:
                continue
            is_group = candidate == code
            is_intermediate = not is_group and any(k.startswith(candidate + ".") for k in records)
            batch["nodes"].append({
                "id": key(candidate), "version": 1,
                "kind": "subdominio" if is_group else "construto" if is_intermediate else "faceta",
                "label": label if is_group else row["Element Name"],
                "language": "pt-BR" if is_group else "en",
                "definition": ("Estrato de classificação ocupacional O*NET: " + row["Element Name"]
                               if is_group else row["Description"].strip()),
                "status": "candidato", "source_ids": [SOURCE["id"]],
            })
            immediate = key(candidate.rsplit(".", 1)[0])
            batch["relations"].append({
                "from": {"id": key(candidate), "version": 1},
                "to": {"id": macro if is_group else immediate,
                       "version": level if is_group else 1},
                "predicate": "parte_de", "source_ids": [SOURCE["id"]],
            })
    imported = {entry["id"] for entry in batch["nodes"]}
    original = {entry["id"]: entry for entry in base["nodes"]}
    for code, target in CROSSWALKS.items():
        candidate = key(code)
        if candidate in imported and target in original:
            batch["relations"].append({
                "from": {"id": candidate, "version": 1},
                "to": {"id": target, "version": hierarchy[target]},
                "predicate": "sobrepoe",
                "source_ids": [SOURCE["id"], *original[target]["source_ids"]],
            })
    proposed = review.expand_batch(base, batch)
    return batch, review.assess(base, proposed)


DESCRIPTOR_COLUMNS = ["id", "kind", "label", "definition", "parent", "source", "overlaps", "operationalization"]


def descriptor_batch(base, sources, text, release):
    reader = csv.DictReader(io.StringIO(text), delimiter="\t")
    if reader.fieldnames != DESCRIPTOR_COLUMNS:
        raise ValueError("colunas da ficha taxonômica divergentes")
    records = []
    for line in reader:
        if None in line or any(value is None for value in line.values()):
            raise ValueError("linha incompleta da ficha taxonômica")
        records.append({
            key: unicodedata.normalize("NFC", " ".join(value.split()))
            for key, value in line.items()
        })
    existing = {}
    for node in base["nodes"]:
        existing[node["id"]] = max(existing.get(node["id"], 0), node["version"])
    identifiers = review.index(records, lambda row: row["id"], "fichas")
    if identifiers.keys() & existing.keys():
        raise ValueError("identificador publicado repetido na ficha")
    revisions = {**existing, **dict.fromkeys(identifiers, 1)}
    known_sources = {source["id"] for source in base["sources"] + sources}
    nodes, relations = [], []
    for row in records:
        key = row["id"]
        if not row["definition"] or row["source"] not in known_sources or row["parent"] not in revisions:
            raise ValueError(f"definição, fonte ou pai ausente: {key}")
        node = {name: row[name] for name in ("id", "kind", "label", "definition")}
        node.update(version=1, language="pt-BR", status="candidato", source_ids=[row["source"]])
        if row["kind"] == "indicador":
            if not row["operationalization"]:
                raise ValueError(f"indicador sem descrição operacional: {key}")
            node["operationalization"] = row["operationalization"]
        nodes.append(node)
        targets = [(row["parent"], "operacionaliza" if row["kind"] == "indicador" else "parte_de")]
        targets.extend((target, "sobrepoe") for target in row["overlaps"].split())
        for target, predicate in targets:
            if target not in revisions or key == target:
                raise ValueError(f"vínculo taxonômico inválido: {key} → {target}")
            relations.append({
                "from": {"id": key, "version": 1},
                "to": {"id": target, "version": revisions[target]},
                "predicate": predicate,
                "source_ids": [row["source"]],
            })
    batch = dict(base_release=base["release"], release=release, nodes=nodes, relations=relations, sources=sources)
    review.assess(base, review.expand_batch(base, batch))
    return batch


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, nargs="?")
    parser.add_argument("--sha256", help="Digest do arquivo da receita aprovada")
    parser.add_argument("--base", type=Path, default=review.ROOT / "catalog/ontology.json")
    parser.add_argument("--additions", type=Path)
    parser.add_argument("--descriptors", type=Path)
    parser.add_argument("--sources", type=Path)
    parser.add_argument("--release")
    args = parser.parse_args()
    if args.descriptors:
        if args.archive or args.additions or args.sha256 or not (args.sources and args.release):
            parser.error("use --descriptors com --sources e --release")
        batch = descriptor_batch(review.load(args.base), review.load(args.sources),
                                 args.descriptors.read_text(encoding="utf-8"), args.release)
        print(json.dumps(batch, ensure_ascii=False, indent=2))
        return
    if not (args.archive and args.sha256 and args.additions) or args.sources or args.release:
        parser.error("use o arquivo O*NET com --sha256 e --additions")
    archive = args.archive.read_bytes()
    if hashlib.sha256(archive).hexdigest() != args.sha256:
        parser.error("O digest do arquivo difere da versão indicada.")
    with ZipFile(io.BytesIO(archive)) as file, file.open(ARCHIVE_NAME) as content:
        data = list(csv.DictReader(io.TextIOWrapper(content, encoding="utf-8-sig"), delimiter="\t"))
    batch, _ = make_batch(review.load(args.base), data, review.load(args.additions))
    print(json.dumps(batch, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
