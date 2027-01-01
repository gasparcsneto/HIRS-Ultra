#!/usr/bin/env python3
"""Matriz descritiva de currículo, questionário e curadoria.

Deriva exclusivamente de catalog/curriculum.json, catalog/questionnaire.json e
catalog/curation.json e dos vínculos declarados por esses arquivos com
catalog/ontology.json, catalog/registry.json, catalog/hmaa-protocols.json e
catalog/skae-*.json. Não deduz vínculos a partir de textos livres.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import html
import io
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_ID = "hirs-ultra.catalog.curriculum-matrix/v1"
SCHEMA_VERSION = "1.0.0"
NOT_DECLARED = "não declarado"
PRIMARY_FILES = ("curriculum.json", "questionnaire.json", "curation.json")
FIXED_TARGETS = ("ontology.json", "registry.json", "hmaa-protocols.json")
PRIVATE_FIELDS_EXCLUDED = ["personal_entries.narrative", "personal_profile.alias"]
PRIVATE_KEYS = frozenset({"narrative", "alias", "personal_entries", "personal_profile"})
ABSTENTION_STATEMENT = (
    "Matriz estritamente descritiva, gerada de forma determinística a partir dos catálogos "
    "existentes de currículo, questionário e curadoria e dos vínculos declarados por eles. "
    "Contém apenas contagens inteiras, estrutura, referências cruzadas declaradas e digests "
    "SHA-256. Abstém-se de inferência conjunta, causal ou clínica e não constitui escore, "
    "índice, norma, estimativa de precisão ou confiabilidade, tendência, ranking, "
    "diagnóstico, nem indicação de progresso, melhoria ou deterioração."
)

CURATION_STATUS_FIELDS = ("rights", "edition_match", "scoring", "validation", "regulatory")
# Campos de referência explícitos e os catálogos de destino que cada um declara.
TYPED_REFERENCES: dict[str, tuple[str, bool]] = {
    "construct_ids": ("ontology", True),
    "ontology_id": ("ontology", False),
    "ontology_ids": ("ontology", True),
    "registry_id": ("registry", False),
    "registry_ids": ("registry", True),
    "protocol_id": ("hmaa", False),
    "protocol_ids": ("hmaa", True),
    "hmaa_protocol_id": ("hmaa", False),
    "hmaa_protocol_ids": ("hmaa", True),
    "skae_id": ("skae", False),
    "skae_ids": ("skae", True),
}
TEXT_FIELDS: dict[str, tuple[str, ...]] = {
    "curriculum": ("id", "name", "practice", "exercise", "deliverable"),
    "questionnaire": ("id", "version", "instruction"),
    "questionnaire_item": ("id",),
    "curation": ("id", "name", "source", "rights_source", *CURATION_STATUS_FIELDS, "note"),
}
LIST_FIELDS: dict[str, tuple[str, ...]] = {
    "curriculum": (),
    "questionnaire": (),
    "questionnaire_item": ("shapes", "options"),
    "curation": (),
}
IDENTITY_BASIS = "igualdade_exata_do_id_declarado_com_identificador_do_destino"
TYPED_BASIS = "campo_de_referencia_declarado"


def canonical_json(payload: Any) -> str:
    return json.dumps(
        payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False
    )


def sha256_canonical(payload: Any) -> str:
    return hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


def is_private_key(key: str) -> bool:
    normalized = key.casefold().replace("-", "_").replace(" ", "_")
    parts = [p for p in re.split(r"[^\w]+|_", normalized) if p]
    compact = re.sub(r"[^a-z0-9]", "", normalized)
    if normalized in PRIVATE_KEYS:
        return True
    if any(p in ("narrative", "alias") for p in parts):
        return True
    return any(
        token in compact
        for token in ("personalentries", "personalprofile")
    )


def strip_private(value: Any) -> Any:
    """Remove estruturalmente o conteúdo pessoal antes de qualquer projeção."""
    if isinstance(value, dict):
        return {
            str(k): strip_private(v)
            for k, v in value.items()
            if not is_private_key(str(k))
        }
    if isinstance(value, list):
        return [strip_private(v) for v in value]
    return value


def json_type(value: Any) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, int):
        return "integer"
    if isinstance(value, float):
        return "number"
    if isinstance(value, str):
        return "string"
    if isinstance(value, list):
        return "array"
    if isinstance(value, dict):
        return "object"
    return "desconhecido"


def _pairs(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Chave JSON duplicada em um catálogo.")
        result[key] = value
    return result


def _bad_constant(_: str) -> Any:
    raise ValueError("Constante numérica inválida em um catálogo.")


def target_files(catalog_dir: Path) -> list[str]:
    skae = sorted(p.name for p in catalog_dir.glob("skae-*.json") if p.is_file())
    return [*FIXED_TARGETS, *skae]


def load_inputs(catalog_dir: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    loaded: dict[str, Any] = {}
    for name in [*PRIMARY_FILES, *target_files(catalog_dir)]:
        path = catalog_dir / name
        try:
            raw = path.read_text(encoding="utf-8")
        except FileNotFoundError as exc:
            raise ValueError(f"Catálogo obrigatório ausente: catalog/{name}.") from exc
        try:
            loaded[name] = strip_private(
                json.loads(raw, object_pairs_hook=_pairs, parse_constant=_bad_constant)
            )
        except json.JSONDecodeError as exc:
            raise ValueError(f"JSON inválido em catalog/{name}, linha {exc.lineno}.") from None
    primary = {name: loaded[name] for name in PRIMARY_FILES}
    targets = {name: value for name, value in loaded.items() if name not in PRIMARY_FILES}
    return primary, targets


def _object(value: Any, where: str) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise ValueError(f"Estrutura inválida: {where} deve ser um objeto.")
    return value


def _array(value: Any, where: str) -> list[Any]:
    if not isinstance(value, list):
        raise ValueError(f"Estrutura inválida: {where} deve ser uma lista.")
    return value


def _declared(value: Any) -> Any:
    if value is None or value == "" or value == []:
        return NOT_DECLARED
    return value


def _scalar(obj: dict[str, Any], field: str) -> Any:
    value = obj.get(field)
    if value is None or isinstance(value, (dict, list)):
        return NOT_DECLARED
    return _declared(value)


def _text(obj: dict[str, Any], field: str, where: str) -> Any:
    value = obj.get(field)
    if value is None:
        return NOT_DECLARED
    if not isinstance(value, str):
        raise ValueError(f"Estrutura inválida: {where}.{field} deve ser texto.")
    return _declared(value)


def _target_kind(name: str) -> str:
    if name == "ontology.json":
        return "ontology"
    if name == "registry.json":
        return "registry"
    if name == "hmaa-protocols.json":
        return "hmaa"
    if re.fullmatch(r"skae-.+\.json", name):
        return "skae"
    raise ValueError("Catálogo de destino fora do escopo desta matriz.")


def index_target(name: str, data: Any) -> tuple[dict[str, list[dict[str, Any]]], int]:
    """Indexa somente identificadores declarados nas coleções conhecidas."""
    obj = _object(data, f"catalog/{name}")
    index: dict[str, list[dict[str, Any]]] = defaultdict(list)
    total = 0

    def add_list(collection: str, required: bool = True) -> None:
        nonlocal total
        if collection not in obj and not required:
            return
        items = _array(obj.get(collection), f"catalog/{name}.{collection}")
        for i, item in enumerate(items):
            record = _object(item, f"catalog/{name}.{collection}[{i}]")
            ident = record.get("id")
            if not isinstance(ident, str) or not ident:
                raise ValueError(f"Estrutura inválida: catalog/{name}.{collection}[{i}] sem identificador textual.")
            meta: dict[str, Any] = {
                "target_id": ident,
                "collection": collection,
                "version": _scalar(record, "version"),
            }
            if name == "ontology.json":
                meta.update({
                    "kind": _scalar(record, "kind"),
                    "label": _scalar(record, "label"),
                    "status": _scalar(record, "status"),
                })
            elif name.startswith("skae-"):
                meta["status"] = _scalar(record, "status")
            index[ident].append(meta)
            total += 1

    def add_dict(collection: str) -> None:
        nonlocal total
        records = _object(obj.get(collection), f"catalog/{name}.{collection}")
        for ident, value in records.items():
            record = _object(value, f"catalog/{name}.{collection}")
            meta: dict[str, Any] = {
                "target_id": ident,
                "collection": collection,
                "version": _scalar(record, "version"),
            }
            if collection == "records":
                meta.update({
                    "canonical_id": _scalar(record, "canonical_id"),
                    "relation": _scalar(record, "relation"),
                    "parent": _scalar(record, "parent"),
                })
            index[ident].append(meta)
            total += 1

    if name == "ontology.json":
        add_list("nodes")
    elif name == "registry.json":
        add_list("instruments")
        add_list("development_fixtures", required=False)
    elif name == "hmaa-protocols.json":
        add_list("activities")
    elif "candidates" in obj:
        add_list("candidates")
    elif "records" in obj or "identities" in obj:
        if "records" in obj:
            add_dict("records")
        if "identities" in obj:
            add_dict("identities")
    else:
        raise ValueError(f"Estrutura não reconhecida em catalog/{name}.")
    for matches in index.values():
        matches.sort(key=lambda m: (
            0 if isinstance(m.get("version"), int) else 1,
            m["version"] if isinstance(m.get("version"), int) else 0,
            canonical_json(m),
        ))
    return dict(index), total


def _relations(ontology: dict[str, Any]) -> dict[str, list[dict[str, Any]]]:
    result: dict[str, list[dict[str, Any]]] = defaultdict(list)
    relations = _array(ontology.get("relations", []), "catalog/ontology.json.relations")
    seen: set[str] = set()
    for i, raw in enumerate(relations):
        rel = _object(raw, f"catalog/ontology.json.relations[{i}]")
        src = rel.get("from")
        dst = rel.get("to")
        if not isinstance(src, dict) or not isinstance(dst, dict):
            continue
        a, b = src.get("id"), dst.get("id")
        if not isinstance(a, str) or not isinstance(b, str):
            continue
        base = {
            "from_id": a,
            "from_version": _scalar(src, "version"),
            "to_id": b,
            "to_version": _scalar(dst, "version"),
            "predicate": _scalar(rel, "predicate"),
        }
        key = canonical_json(base)
        if key in seen:
            continue
        seen.add(key)
        result[a].append({**base, "direction": "saida"})
        result[b].append({**base, "direction": "entrada"})
    for values in result.values():
        values.sort(key=canonical_json)
    return dict(result)


def _dimensions(objects: list[dict[str, Any]], kind: str) -> list[dict[str, Any]]:
    fields = sorted({*TEXT_FIELDS[kind], *LIST_FIELDS[kind]} |
                    {f for o in objects for f in TYPED_REFERENCES if f in o})
    result = []
    for field in fields:
        present = [o[field] for o in objects if field in o]
        result.append({
            "field": field,
            "present_count": len(present),
            "missing_count": len(objects) - len(present),
            "json_types": sorted({json_type(v) for v in present}),
        })
    return result


def _sorted_counter(values: Any) -> dict[str, int]:
    return dict(sorted(Counter(values).items()))


def build_matrix(primary: dict[str, Any], targets: dict[str, Any]) -> dict[str, Any]:
    primary = strip_private(primary)
    targets = strip_private(targets)
    for name in PRIMARY_FILES:
        if name not in primary:
            raise ValueError(f"Catálogo obrigatório ausente: catalog/{name}.")
    for name in FIXED_TARGETS:
        if name not in targets:
            raise ValueError(f"Catálogo obrigatório ausente: catalog/{name}.")

    target_names = [
        *FIXED_TARGETS,
        *sorted(n for n in targets if n not in FIXED_TARGETS),
    ]
    indexes: dict[str, dict[str, list[dict[str, Any]]]] = {}
    totals: dict[str, int] = {}
    kinds: dict[str, str] = {}
    for name in target_names:
        kinds[name] = _target_kind(name)
        indexes[name], totals[name] = index_target(name, targets[name])
    relations = _relations(targets["ontology.json"])

    curriculum = [
        _object(v, f"catalog/curriculum.json[{i}]")
        for i, v in enumerate(_array(primary["curriculum.json"], "catalog/curriculum.json"))
    ]
    questionnaire = _object(primary["questionnaire.json"], "catalog/questionnaire.json")
    items = [
        _object(v, f"catalog/questionnaire.json.items[{i}]")
        for i, v in enumerate(_array(questionnaire.get("items"), "catalog/questionnaire.json.items"))
    ]
    curation = _object(primary["curation.json"], "catalog/curation.json")
    candidates = [
        _object(v, f"catalog/curation.json.candidates[{i}]")
        for i, v in enumerate(_array(curation.get("candidates"), "catalog/curation.json.candidates"))
    ]

    groups: list[tuple[str, str, list[tuple[str, dict[str, Any]]]]] = [
        ("curriculum", "curriculum.json", [(f"$[{i}]", v) for i, v in enumerate(curriculum)]),
        ("questionnaire", "questionnaire.json", [("$", questionnaire)]),
        ("questionnaire_item", "questionnaire.json", [(f"$.items[{i}]", v) for i, v in enumerate(items)]),
        ("curation", "curation.json", [(f"$.candidates[{i}]", v) for i, v in enumerate(candidates)]),
    ]

    entries: list[dict[str, Any]] = []
    unresolved: list[dict[str, Any]] = []
    for kind, fname, rows in groups:
        for position, (path, obj) in enumerate(rows):
            where = f"catalog/{fname}{path[1:]}"
            fields: dict[str, Any] = {}
            for field in TEXT_FIELDS[kind]:
                fields[field] = _text(obj, field, where)
            counts: dict[str, int] = {}
            for field in LIST_FIELDS[kind]:
                if obj.get(field) is None:
                    fields[field] = NOT_DECLARED
                    continue
                values = _array(obj[field], f"{where}.{field}")
                if any(v is None or isinstance(v, (dict, list)) for v in values):
                    raise ValueError(f"Estrutura inválida: {where}.{field} deve conter apenas valores escalares não nulos.")
                fields[field] = list(values)
                counts[field] = len(values)

            refs: dict[str, list[dict[str, Any]]] = {name: [] for name in target_names}
            ident = obj.get("id")
            declarations: list[tuple[str, str, list[str], str]] = []
            if isinstance(ident, str) and ident:
                # A identidade declarada é comparada somente com identificadores dos destinos.
                for name in target_names:
                    if ident in indexes[name]:
                        declarations.append(("id", ident, [name], IDENTITY_BASIS))

            for field, (target_kind, multiple) in TYPED_REFERENCES.items():
                value = obj.get(field)
                if value is None:
                    if field == "construct_ids" and kind == "curation":
                        fields[field] = NOT_DECLARED
                    continue
                if multiple:
                    values = _array(value, f"{where}.{field}")
                else:
                    values = [value]
                if any(not isinstance(v, str) for v in values):
                    raise ValueError(f"Estrutura inválida: {where}.{field} deve declarar identificadores textuais.")
                fields[field] = list(values) if multiple and values else (
                    NOT_DECLARED if not any(values) else (list(values) if multiple else values[0])
                )
                destinations = [n for n in target_names if kinds[n] == target_kind]
                seen_values: set[str] = set()
                for ref in values:
                    if not ref or ref in seen_values:
                        continue
                    seen_values.add(ref)
                    declarations.append((field, ref, destinations, TYPED_BASIS))

            entry_id = f"{fname}:{path}"
            for field, ref, destinations, basis in declarations:
                matched = [n for n in destinations if ref in indexes[n]]
                if matched:
                    selected = matched
                elif len(destinations) == 1:
                    selected = destinations
                else:
                    selected = []
                    unresolved.append({
                        "entry": entry_id,
                        "source_field": field,
                        "reference_id": ref,
                        "target_catalogs": [f"catalog/{n}" for n in destinations],
                    })
                for name in selected:
                    matches = indexes[name].get(ref, [])
                    record: dict[str, Any] = {
                        "source_field": field,
                        "reference_id": ref,
                        "basis": basis,
                        "status": "encontrado" if matches else "não encontrado",
                        "matches": matches,
                    }
                    if name == "ontology.json" and matches:
                        record["ontology_relations"] = relations.get(ref, [])
                    refs[name].append(record)
                    if not matches:
                        unresolved.append({
                            "entry": entry_id,
                            "source_field": field,
                            "reference_id": ref,
                            "target_catalogs": [f"catalog/{name}"],
                        })

            cross: dict[str, Any] = {}
            for name in target_names:
                cross[f"catalog/{name}"] = refs[name] if refs[name] else NOT_DECLARED
            linked = [f"catalog/{n}" for n in target_names if any(r["matches"] for r in refs[n])]
            declared = [f"catalog/{n}" for n in target_names if refs[n]]

            known = {*TEXT_FIELDS[kind], *LIST_FIELDS[kind], *TYPED_REFERENCES}
            if kind == "questionnaire":
                known.add("items")
            entries.append({
                "entry": entry_id,
                "source_catalog": f"catalog/{fname}",
                "kind": kind,
                "position": position,
                "fields": fields,
                "counts": counts,
                "other_fields_not_exported_count": len(set(obj) - known),
                "cross_references": cross,
                "link_status": (
                    "declarado"
                    if declared or any(u["entry"] == entry_id for u in unresolved)
                    else NOT_DECLARED
                ),
                "linked_catalogs": linked if linked else NOT_DECLARED,
            })

    structure = []
    duplicates = []
    for kind, fname, rows in groups:
        objects = [obj for _, obj in rows]
        structure.append({
            "source_catalog": f"catalog/{fname}",
            "kind": kind,
            "root_type": json_type(primary[fname]),
            "entry_count": len(objects),
            "fields": _dimensions(objects, kind),
        })
        id_counts = Counter(o["id"] for o in objects if isinstance(o.get("id"), str) and o["id"])
        for ident, count in sorted(id_counts.items()):
            if count > 1:
                duplicates.append({"kind": kind, "id": ident, "count": count})

    by_target = []
    for name in target_names:
        path = f"catalog/{name}"
        ref_list = [
            r
            for e in entries
            if isinstance(e["cross_references"][path], list)
            for r in e["cross_references"][path]
        ]
        linked_entries = sum(
            1 for e in entries
            if isinstance(e["linked_catalogs"], list) and path in e["linked_catalogs"]
        )
        by_target.append({
            "catalog_file": path,
            "indexed_records": totals[name],
            "reference_count": len(ref_list),
            "resolved_reference_count": sum(r["status"] == "encontrado" for r in ref_list),
            "unresolved_reference_count": sum(r["status"] != "encontrado" for r in ref_list),
            "entries_with_resolved_link": linked_entries,
            "distinct_resolved_target_ids": len({r["reference_id"] for r in ref_list if r["matches"]}),
            "link_status": "declarado" if ref_list else NOT_DECLARED,
        })

    def source(name: str, data: Any, role: str) -> dict[str, Any]:
        d = data if isinstance(data, dict) else {}
        return {
            "catalog_file": f"catalog/{name}",
            "role": role,
            "root_type": json_type(data),
            "declared_version": _scalar(d, "version") if "version" in d else _scalar(d, "schema_version"),
            "declared_release": _scalar(d, "release"),
            "sanitized_canonical_sha256": sha256_canonical(data),
        }

    constructs = [
        ref
        for c in candidates
        for ref in (c.get("construct_ids") or [])
    ]
    unlinked = [e["entry"] for e in entries if e["link_status"] == NOT_DECLARED]
    base_payload: dict[str, Any] = {
        "schema": SCHEMA_ID,
        "version": SCHEMA_VERSION,
        "source_catalogs": [
            *[source(n, primary[n], "fonte_primaria") for n in PRIMARY_FILES],
            *[source(n, targets[n], "destino_de_referencia") for n in target_names],
        ],
        "summary": {
            "curriculum_entries": len(curriculum),
            "questionnaires": 1,
            "questionnaire_items": len(items),
            "questionnaire_shape_occurrences": sum(len(i.get("shapes") or []) for i in items),
            "questionnaire_shapes_by_value": _sorted_counter(
                canonical_json(s) if not isinstance(s, str) else s
                for i in items for s in (i.get("shapes") or [])
            ),
            "questionnaire_options_total": sum(len(i.get("options") or []) for i in items),
            "curation_candidates": len(candidates),
            "curation_construct_references": len(constructs),
            "curation_distinct_constructs": len(set(constructs)),
            "curation_candidates_without_constructs": sum(not c.get("construct_ids") for c in candidates),
            "curation_declared_status_counts": {
                field: _sorted_counter(
                    _text(c, field, "catalog/curation.json.candidates") for c in candidates
                )
                for field in CURATION_STATUS_FIELDS
            },
            "entries_total": len(entries),
            "entries_with_declared_links": len(entries) - len(unlinked),
            "entries_without_declared_links": len(unlinked),
            "resolved_references": sum(t["resolved_reference_count"] for t in by_target),
            "unresolved_references": len(unresolved),
            "duplicate_ids": duplicates,
        },
        "structure": structure,
        "targets": by_target,
        "entries": entries,
        "unlinked_entries": {
            "status": NOT_DECLARED if unlinked else "nenhuma",
            "entries": unlinked,
        },
        "unresolved_references": unresolved,
        "linkage_policy": (
            "Somente campos estruturais de identificador e de referência são usados. "
            "Nomes, textos livres, URLs de documentos e construtos compartilhados não criam vínculos."
        ),
        "private_fields_excluded": list(PRIVATE_FIELDS_EXCLUDED),
        "inference": {
            "joint_inference": "abstenção",
            "causal_inference": "abstenção",
            "clinical_inference": "abstenção",
        },
        "abstention_statement": ABSTENTION_STATEMENT,
    }
    return {**base_payload, "matrix_sha256": sha256_canonical(base_payload)}


def verify_digest(matrix: dict[str, Any]) -> bool:
    base = {k: v for k, v in matrix.items() if k != "matrix_sha256"}
    return matrix.get("matrix_sha256") == sha256_canonical(base)


def _csv_cell(value: Any) -> Any:
    if isinstance(value, int) and not isinstance(value, bool):
        return value
    text = str(value)
    if text.lstrip().startswith(("=", "+", "-", "@")) or text.startswith(("\t", "\r", "\n")):
        return "'" + text
    return text


CSV_COLUMNS = [
    "entry",
    "source_catalog",
    "kind",
    "declared_id",
    "name",
    "field_counts",
    "entry_link_status",
    "target_catalog",
    "source_field",
    "reference_id",
    "link_basis",
    "reference_status",
    "target_collections",
    "matrix_sha256",
    "abstention_statement",
]


def render_csv(matrix: dict[str, Any]) -> str:
    matrix = strip_private(matrix)
    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf, lineterminator="\r\n")
    writer.writerow(CSV_COLUMNS)
    for e in matrix["entries"]:
        for target in matrix["targets"]:
            path = target["catalog_file"]
            refs = e["cross_references"][path]
            if not isinstance(refs, list):
                refs = [None]
            for ref in refs:
                row = [
                    e["entry"],
                    e["source_catalog"],
                    e["kind"],
                    e["fields"].get("id", NOT_DECLARED),
                    e["fields"].get("name", NOT_DECLARED),
                    canonical_json(e["counts"]) if e["counts"] else NOT_DECLARED,
                    e["link_status"],
                    path,
                    ref["source_field"] if ref else NOT_DECLARED,
                    ref["reference_id"] if ref else NOT_DECLARED,
                    ref["basis"] if ref else NOT_DECLARED,
                    ref["status"] if ref else NOT_DECLARED,
                    " ".join(m["collection"] for m in ref["matches"]) if ref and ref["matches"] else NOT_DECLARED,
                    matrix["matrix_sha256"],
                    matrix["abstention_statement"],
                ]
                writer.writerow([_csv_cell(v) for v in row])
    return buf.getvalue()


def render_html(matrix: dict[str, Any]) -> str:
    matrix = strip_private(matrix)

    def e(value: Any) -> str:
        if isinstance(value, (dict, list)):
            value = canonical_json(value)
        return html.escape(str(value), quote=True)

    def table(headers: list[str], rows: list[list[Any]]) -> str:
        if not rows:
            return f"<p>{e(NOT_DECLARED)}</p>"
        head = "".join(f'<th scope="col">{e(h)}</th>' for h in headers)
        body = "".join(
            "<tr>" + "".join(f"<td>{e(c)}</td>" for c in row) + "</tr>"
            for row in rows
        )
        return f"<table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>"

    s = matrix["summary"]
    summary_labels = [
        ("curriculum_entries", "Entradas do currículo"),
        ("questionnaires", "Questionários"),
        ("questionnaire_items", "Itens do questionário"),
        ("questionnaire_shape_occurrences", "Ocorrências de figuras no questionário"),
        ("questionnaire_options_total", "Opções listadas no questionário"),
        ("curation_candidates", "Candidatos de curadoria"),
        ("curation_construct_references", "Referências a construtos na curadoria"),
        ("curation_distinct_constructs", "Construtos distintos referenciados"),
        ("curation_candidates_without_constructs", "Candidatos sem construtos declarados"),
        ("entries_total", "Total de entradas da matriz"),
        ("entries_with_declared_links", "Entradas com vínculo declarado"),
        ("entries_without_declared_links", "Entradas sem vínculo declarado"),
        ("resolved_references", "Referências encontradas"),
        ("unresolved_references", "Referências não encontradas"),
    ]
    parts = [
        '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width,initial-scale=1">',
        "<title>HIRS Ultra — Matriz de Currículo, Questionário e Curadoria</title>",
        "<style>"
        "*{box-sizing:border-box}body{font-family:system-ui,-apple-system,sans-serif;max-width:1100px;margin:24px auto;padding:0 16px;color:#0f172a;line-height:1.5;overflow-wrap:anywhere}"
        "table{width:100%;border-collapse:collapse;margin:16px 0;font-size:.9rem;table-layout:fixed}"
        "th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}"
        "th{background:#f1f5f9}.note{background:#f8fafc;border:1px solid #cbd5e1;padding:12px}"
        "code{font-family:ui-monospace,monospace;overflow-wrap:anywhere}"
        "@media print{body{margin:0;max-width:none;padding:0}table{font-size:.8rem}tr{break-inside:avoid}thead{display:table-header-group}h2,h3{break-after:avoid}}"
        "</style></head><body>",
        "<h1>HIRS Ultra — Matriz de Currículo, Questionário e Curadoria</h1>",
        f'<p class="note">{e(matrix["abstention_statement"])}</p>',
        f'<p><strong>Esquema:</strong> <code>{e(matrix["schema"])}</code></p>',
        f'<p><strong>SHA-256 canônico:</strong> <code>{e(matrix["matrix_sha256"])}</code></p>',
        f'<p><strong>Campos pessoais estruturalmente excluídos:</strong> {e(", ".join(matrix["private_fields_excluded"]))}</p>',
        f'<p>{e(matrix["linkage_policy"])}</p>',
        "<h2>Resumo descritivo</h2>",
        table(["Contagem", "Valor"], [[label, s[key]] for key, label in summary_labels]),
        "<h2>Fontes e procedência</h2>",
        table(
            ["Catálogo", "Papel", "Versão declarada", "Edição", "SHA-256 do conteúdo sem campos pessoais"],
            [[x["catalog_file"], x["role"], x["declared_version"], x["declared_release"], x["sanitized_canonical_sha256"]]
             for x in matrix["source_catalogs"]],
        ),
        "<h2>Estrutura</h2>",
    ]
    for group in matrix["structure"]:
        parts.append(f'<h3>{e(group["source_catalog"])} — {e(group["kind"])} ({e(group["entry_count"])})</h3>')
        parts.append(table(
            ["Campo", "Presente", "Ausente", "Tipos JSON"],
            [[f["field"], f["present_count"], f["missing_count"], ", ".join(f["json_types"]) or NOT_DECLARED]
             for f in group["fields"]],
        ))

    parts.append("<h2>Estados declarados na curadoria</h2>")
    parts.append(table(
        ["Campo", "Estado declarado", "Candidatos"],
        [[field, state, count]
         for field, states in s["curation_declared_status_counts"].items()
         for state, count in states.items()],
    ))
    parts.append("<h2>Referências por catálogo de destino</h2>")
    parts.append(table(
        ["Catálogo", "Registros indexados", "Referências", "Encontradas", "Não encontradas", "Entradas vinculadas", "Situação"],
        [[t["catalog_file"], t["indexed_records"], t["reference_count"], t["resolved_reference_count"],
          t["unresolved_reference_count"], t["entries_with_resolved_link"], t["link_status"]]
         for t in matrix["targets"]],
    ))

    parts.append("<h2>Entradas e referências cruzadas declaradas</h2>")
    entry_rows = []
    for entry in matrix["entries"]:
        f = entry["fields"]
        if entry["kind"] == "curriculum":
            content = (
                f'Prática: {f["practice"]} Exercício: {f["exercise"]} Entrega: {f["deliverable"]}'
            )
        elif entry["kind"] == "questionnaire":
            content = f'Versão: {f["version"]}. Instrução: {f["instruction"]}'
        elif entry["kind"] == "questionnaire_item":
            content = f'Figuras: {e_plain(f["shapes"])}. Opções: {e_plain(f["options"])}.'
        else:
            content = "; ".join(f"{field}: {f[field]}" for field in CURATION_STATUS_FIELDS)
            content += f'. Fonte: {f["source"]}. Fonte dos direitos: {f["rights_source"]}. Nota: {f["note"]}'
        links = []
        for target in matrix["targets"]:
            path = target["catalog_file"]
            refs = entry["cross_references"][path]
            if not isinstance(refs, list):
                links.append(f"{path}: {NOT_DECLARED}")
                continue
            descriptions = []
            for r in refs:
                details = []
                for m in r["matches"]:
                    detail = [str(m["collection"])]
                    for key in ("version", "kind", "label", "status", "canonical_id", "relation", "parent"):
                        if key in m and m[key] != NOT_DECLARED:
                            detail.append(f"{key}={m[key]}")
                    details.append(", ".join(detail))
                suffix = f' [{"; ".join(details)}]' if details else ""
                if "ontology_relations" in r:
                    rels = r["ontology_relations"]
                    if rels:
                        suffix += " relações: " + ", ".join(
                            f'{x["from_id"]} —{x["predicate"]}→ {x["to_id"]}' for x in rels
                        )
                    else:
                        suffix += f" relações: {NOT_DECLARED}"
                descriptions.append(f'{r["source_field"]}: {r["reference_id"]} ({r["status"]}){suffix}')
            links.append(f"{path}: " + " | ".join(descriptions))
        entry_rows.append(
            "<tr>"
            f'<td>{e(entry["entry"])}<br>{e(f.get("name", f.get("id", NOT_DECLARED)))}</td>'
            f"<td>{e(content)}</td>"
            "<td><ul>" + "".join(f"<li>{e(link)}</li>" for link in links) + "</ul></td>"
            "</tr>"
        )
    parts.append(
        '<table><thead><tr><th scope="col">Entrada</th><th scope="col">Conteúdo declarado</th>'
        '<th scope="col">Referências cruzadas</th></tr></thead><tbody>'
        + "".join(entry_rows) + "</tbody></table>"
    )
    parts.append("<h2>Entradas sem vínculo declarado</h2>")
    if matrix["unlinked_entries"]["entries"]:
        parts.append(table(
            ["Entrada", "Vínculo"],
            [[x, NOT_DECLARED] for x in matrix["unlinked_entries"]["entries"]],
        ))
    else:
        parts.append("<p>Nenhuma entrada sem vínculo declarado.</p>")
    parts.append("<h2>Referências declaradas não encontradas</h2>")
    if matrix["unresolved_references"]:
        parts.append(table(
            ["Entrada", "Campo", "Identificador", "Destinos"],
            [[u["entry"], u["source_field"], u["reference_id"], ", ".join(u["target_catalogs"]) or NOT_DECLARED]
             for u in matrix["unresolved_references"]],
        ))
    else:
        parts.append("<p>Nenhuma referência declarada deixou de ser encontrada.</p>")
    if s["duplicate_ids"]:
        parts.append("<h2>Identificadores duplicados</h2>")
        parts.append(table(
            ["Tipo", "Identificador", "Ocorrências"],
            [[d["kind"], d["id"], d["count"]] for d in s["duplicate_ids"]],
        ))
    parts.append(f'<p class="note">{e(matrix["abstention_statement"])}</p></body></html>\n')
    return "".join(parts)


def e_plain(value: Any) -> str:
    if isinstance(value, list):
        return ", ".join(str(v) for v in value)
    return str(value)



def _has_private_key(value: Any) -> bool:
    if isinstance(value, dict):
        return any(is_private_key(str(k)) or _has_private_key(v) for k, v in value.items())
    if isinstance(value, list):
        return any(_has_private_key(v) for v in value)
    return False


def verify_matrix_payload(payload: Any, catalog_dir: Path | None = None) -> dict[str, Any]:
    """Verifica offline uma matriz curriculum-matrix/v1 (paridade com WebCrypto).

    Confere esquema, versão, digest matrix_sha256, abstenção e exclusão de campos
    pessoais. Com catalog_dir, também regenera a matriz a partir dos catálogos e
    compara o digest (detecta matriz íntegra, porém gerada de outros catálogos).
    """
    errors: list[str] = []
    if not isinstance(payload, dict):
        return {
            "schema": "hirs-ultra.catalog.curriculum-matrix-verification/v1",
            "valid": False,
            "errors": ["Payload raiz deve ser um objeto JSON."],
        }
    if payload.get("schema") != SCHEMA_ID:
        errors.append(f"Esquema inesperado: {payload.get('schema')!r}.")
    if payload.get("version") != SCHEMA_VERSION:
        errors.append(f"Versão inesperada: {payload.get('version')!r}.")
    declared = payload.get("matrix_sha256")
    declared_ok = isinstance(declared, str) and re.fullmatch(r"[0-9a-f]{64}", declared) is not None
    if not declared_ok:
        errors.append("Campo 'matrix_sha256' ausente ou inválido.")
    base = {k: v for k, v in payload.items() if k != "matrix_sha256"}
    recomputed = sha256_canonical(base)
    hash_match = declared_ok and recomputed == declared
    if declared_ok and not hash_match:
        errors.append(f"Digest matrix_sha256 divergente: declarado={declared}, recalculado={recomputed}.")
    private_keys_present = _has_private_key(payload)
    if private_keys_present:
        errors.append("Chaves privadas proibidas (narrative/alias) detectadas na matriz.")
    priv = payload.get("private_fields_excluded")
    privacy_ok = (
        isinstance(priv, list)
        and all(field in priv for field in PRIVATE_FIELDS_EXCLUDED)
        and not private_keys_present
    )
    if not privacy_ok:
        errors.append("Exclusão declarada de campos privados (narrative/alias) ausente ou incompleta.")
    abst = payload.get("abstention_statement")
    abstention_present = isinstance(abst, str) and bool(abst.strip())
    if not abstention_present:
        errors.append("Declaração de abstenção científica ausente.")
    entries = payload.get("entries")
    summary = payload.get("summary")
    structure_ok = isinstance(entries, list) and isinstance(summary, dict)
    if not isinstance(entries, list):
        errors.append("Lista 'entries' ausente ou inválida.")
    if not isinstance(summary, dict):
        errors.append("Objeto 'summary' ausente ou inválido.")
    result: dict[str, Any] = {
        "schema": "hirs-ultra.catalog.curriculum-matrix-verification/v1",
        "version": "1.0.0",
        "detected_schema": payload.get("schema") if isinstance(payload.get("schema"), str) else "",
        "declared_matrix_sha256": declared if isinstance(declared, str) else "",
        "recomputed_matrix_sha256": recomputed,
        "hash_match": hash_match,
        "abstention_present": abstention_present,
        "privacy_ok": privacy_ok,
        "structure_ok": structure_ok,
    }
    if catalog_dir is not None:
        primary, targets = load_inputs(catalog_dir)
        current = build_matrix(primary, targets)["matrix_sha256"]
        matches_current = declared_ok and declared == current
        result["current_catalogs_matrix_sha256"] = current
        result["matches_current_catalogs"] = matches_current
        if not matches_current:
            errors.append(
                f"A matriz não corresponde aos catálogos atuais: declarado={declared}, atual={current}."
            )
    result["valid"] = len(errors) == 0
    result["descriptive_only"] = True
    result["private_fields_excluded"] = list(PRIVATE_FIELDS_EXCLUDED)
    result["abstention_statement"] = (
        "Verificação offline estritamente descritiva do digest SHA-256 canônico de curriculum-matrix/v1. "
        "Não constitui escore, índice, norma, tendência, ranking ou inferência conjunta, causal ou clínica."
    )
    result["errors"] = errors
    return result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Gera ou verifica a matriz determinística e descritiva de currículo, questionário e curadoria."
        )
    )
    parser.add_argument("--catalog-dir", default=str(ROOT / "catalog"))
    parser.add_argument("--output-json", default=None, help="Grava o JSON canônico em UTF-8.")
    parser.add_argument("--output-csv", default=None)
    parser.add_argument("--output-html", default=None)
    parser.add_argument("--verify", default=None, metavar="ARQUIVO", help="Verifica offline uma matriz curriculum-matrix/v1.")
    parser.add_argument(
        "--expect-current-catalogs",
        action="store_true",
        help="Com --verify, exige que a matriz corresponda aos catálogos atuais.",
    )
    args = parser.parse_args(argv)

    if args.expect_current_catalogs and not args.verify:
        print("Erro: --expect-current-catalogs exige --verify.", file=sys.stderr)
        return 2
    if args.verify:
        if args.output_json or args.output_csv or args.output_html:
            print("Erro: --verify não pode ser combinado com opções de saída.", file=sys.stderr)
            return 2
        try:
            data = json.loads(
                Path(args.verify).read_text(encoding="utf-8"),
                object_pairs_hook=_pairs,
                parse_constant=_bad_constant,
            )
        except (OSError, ValueError, UnicodeError) as exc:
            print(f"Erro: {exc}", file=sys.stderr)
            return 2
        try:
            result = verify_matrix_payload(
                data, Path(args.catalog_dir) if args.expect_current_catalogs else None
            )
        except (OSError, ValueError, UnicodeError) as exc:
            print(f"Erro: {exc}", file=sys.stderr)
            return 2
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result["valid"] else 1
    catalog_dir = Path(args.catalog_dir)

    try:
        outputs = [
            Path(p) for p in (args.output_json, args.output_csv, args.output_html) if p
        ]
        resolved = [p.resolve() for p in outputs]
        inputs = {
            (catalog_dir / n).resolve()
            for n in [*PRIMARY_FILES, *target_files(catalog_dir)]
        }
        if len(set(resolved)) != len(resolved):
            raise ValueError("Os arquivos de saída devem ser distintos.")
        if any(p in inputs for p in resolved):
            raise ValueError("Um arquivo de saída não pode sobrescrever um catálogo de entrada.")
        for out in outputs:
            for inp in inputs:
                if out.exists() and inp.exists() and out.samefile(inp):
                    raise ValueError("Um arquivo de saída não pode sobrescrever um catálogo de entrada.")

        primary, targets = load_inputs(catalog_dir)
        matrix = build_matrix(primary, targets)
        rendered = [
            (args.output_json, lambda: canonical_json(matrix) + "\n", "\n"),
            (args.output_csv, lambda: render_csv(matrix), ""),
            (args.output_html, lambda: render_html(matrix), "\n"),
        ]
        contents = [(path, fn(), newline) for path, fn, newline in rendered if path]
        for path, content, newline in contents:
            with Path(path).open("w", encoding="utf-8", newline=newline) as handle:
                handle.write(content)
        if not contents:
            print(canonical_json(matrix))
    except (OSError, ValueError, UnicodeError) as exc:
        print(f"Erro: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
