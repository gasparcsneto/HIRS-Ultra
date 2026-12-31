#!/usr/bin/env python3
"""Matriz determinística das famílias de estímulos e variantes HMAA.

Deriva exclusivamente dos catálogos existentes catalog/hmaa-binary-stimuli.json,
catalog/hmaa-guide-family.json, catalog/hmaa-prior-list-intrusion.json,
catalog/hmaa-simple-cue.json, catalog/hmaa-spatial-reordering.json,
catalog/hmaa-verbal-interference.json e catalog/hmaa-visual-structure.json, e dos
vínculos que esses arquivos declaram com catalog/hmaa-protocols.json e
catalog/ontology.json. Saídas estritamente descritivas: contagens inteiras,
dimensões de parâmetros declaradas, cobertura de variantes, referências cruzadas
estruturais e digests SHA-256. Não constitui escore, índice, norma, ranking,
diagnóstico ou inferência.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import html
import io
import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_ID = "hirs-ultra.catalog.hmaa-family-matrix/v1"
SCHEMA_VERSION = "1.0.0"

FAMILY_FILES: tuple[str, ...] = (
    "hmaa-binary-stimuli.json",
    "hmaa-guide-family.json",
    "hmaa-prior-list-intrusion.json",
    "hmaa-simple-cue.json",
    "hmaa-spatial-reordering.json",
    "hmaa-verbal-interference.json",
    "hmaa-visual-structure.json",
)
PROTOCOLS_FILE = "hmaa-protocols.json"
ONTOLOGY_FILE = "ontology.json"

PRIVATE_FIELDS_EXCLUDED = [
    "personal_entries.narrative",
    "personal_profile.alias",
]
# Chaves de conteúdo pessoal que nunca são copiadas para a matriz (exclusão estrutural).
PRIVATE_KEYS = frozenset({"narrative", "alias", "personal_entries", "personal_profile"})

ABSTENTION_STATEMENT = (
    "Matriz estritamente descritiva gerada de forma determinística a partir dos sete catálogos "
    "de famílias de estímulos e variantes HMAA existentes e de seus vínculos declarados com "
    "catalog/hmaa-protocols.json e catalog/ontology.json. Contém apenas contagens inteiras, "
    "dimensões de parâmetros declaradas, cobertura de variantes, referências cruzadas estruturais "
    "e digests SHA-256; não constitui escore, índice, norma, estimativa de precisão ou "
    "confiabilidade, tendência, ranking, diagnóstico ou inferência clínica."
)

LINK_EXPERIMENT_KEY = "chave_da_tarefa_igual_a_protocol.execution.experiment"
LINK_VARIANT_ID = "id_da_variante_igual_a_activities[].id"
LINK_INDICATOR_ATLAS = "indicator_igual_a_protocol.atlas_node"
LINK_NONE_DECLARED = "nenhum_vinculo_declarado_no_catalogo"


def canonical_json(payload: Any) -> str:
    return json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def sha256_canonical(payload: Any) -> str:
    return hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def strip_private(value: Any) -> Any:
    """Remove estruturalmente chaves de conteúdo pessoal de qualquer valor copiado."""
    if isinstance(value, dict):
        return {k: strip_private(v) for k, v in value.items() if k not in PRIVATE_KEYS}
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


def load_latest_nodes(ontology: dict[str, Any]) -> dict[str, dict[str, Any]]:
    latest: dict[str, dict[str, Any]] = {}
    for node in ontology.get("nodes", []):
        node_id = node["id"]
        prev = latest.get(node_id)
        if prev is None or int(node.get("version", 0)) > int(prev.get("version", 0)):
            latest[node_id] = node
    return latest


def build_ontology_index(ontology: dict[str, Any]) -> dict[str, Any]:
    latest = load_latest_nodes(ontology)
    parents_of: dict[str, set[str]] = defaultdict(set)
    for rel in ontology.get("relations", []):
        src = rel.get("from", {}).get("id")
        dst = rel.get("to", {}).get("id")
        if src and dst and rel.get("predicate") == "parte_de":
            parents_of[src].add(dst)

    def macrodominios_of(node_id: str) -> list[str]:
        visited: set[str] = set()
        stack = [node_id]
        while stack:
            cur = stack.pop()
            if cur in visited:
                continue
            visited.add(cur)
            stack.extend(sorted(parents_of.get(cur, ())))
        return sorted(n for n in visited if latest.get(n, {}).get("kind") == "macrodominio")

    return {
        "latest": latest,
        "macrodominios_of": macrodominios_of,
        "source_ids": {s["id"] for s in ontology.get("sources", []) if isinstance(s, dict) and "id" in s},
    }


class ProtocolIndex:
    def __init__(self, protocols_catalog: dict[str, Any]) -> None:
        self.by_id: dict[str, dict[str, Any]] = {}
        self.by_experiment: dict[str, list[str]] = defaultdict(list)
        self.by_atlas: dict[str, list[str]] = defaultdict(list)
        self.experiment_protocols: list[str] = []
        for act in protocols_catalog.get("activities", []):
            self.by_id[act["id"]] = act
            protocol = act.get("protocol") or {}
            execution = protocol.get("execution") or {}
            experiment = execution.get("experiment")
            if isinstance(experiment, str) and experiment:
                self.by_experiment[experiment].append(act["id"])
            if execution.get("mode") == "experimento":
                self.experiment_protocols.append(act["id"])
            atlas = protocol.get("atlas_node")
            if isinstance(atlas, str) and atlas:
                self.by_atlas[atlas].append(act["id"])

    def protocol_ref(self, protocol_id: str, ont: dict[str, Any]) -> dict[str, Any]:
        act = self.by_id[protocol_id]
        protocol = act.get("protocol") or {}
        execution = protocol.get("execution") or {}
        scope = str(act.get("scope") or "")
        atlas = str(protocol.get("atlas_node") or "")
        latest = ont["latest"]
        macros = sorted(set(ont["macrodominios_of"](scope)) | set(ont["macrodominios_of"](atlas)))
        return {
            "protocol_id": protocol_id,
            "level": int(act.get("level", 0)),
            "method": str(act.get("method") or ""),
            "execution_mode": str(execution.get("mode") or ""),
            "experiment": execution.get("experiment"),
            "eligibility": str(act.get("eligibility") or ""),
            "scope_id": scope,
            "scope_in_ontology": scope in latest,
            "atlas_node_id": atlas,
            "atlas_node_in_ontology": atlas in latest,
            "macrodominio_ids": macros,
        }


def node_ref(node_id: str | None, ont: dict[str, Any]) -> dict[str, Any] | None:
    if not node_id:
        return None
    node = ont["latest"].get(node_id)
    return {
        "id": node_id,
        "in_ontology": node is not None,
        "kind": node.get("kind") if node else None,
        "version": int(node.get("version", 0)) if node else None,
        "macrodominio_ids": ont["macrodominios_of"](node_id) if node else [],
    }


def parameter_dimensions(objects: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Dimensões de parâmetros declaradas: cada chave presente, com tipo e presença."""
    names = sorted({k for obj in objects for k in obj if k not in PRIVATE_KEYS})
    dims = []
    for name in names:
        present = [obj[name] for obj in objects if name in obj]
        dims.append({
            "name": name,
            "json_types": sorted({json_type(v) for v in present}),
            "present_in_units": len(present),
            "units_total": len(objects),
            "distinct_scalar_values": (
                len({canonical_json(v) for v in present})
                if all(not isinstance(v, (list, dict)) for v in present)
                else None
            ),
        })
    return dims


def counter_dict(values: Any) -> dict[str, int]:
    return {str(k): v for k, v in sorted(Counter(values).items(), key=lambda kv: str(kv[0]))}


def _declared_version(raw: Any) -> str | None:
    if isinstance(raw, dict) and "version" in raw:
        return str(raw["version"])
    return None


def _root_type(raw: Any) -> str:
    return json_type(raw)


# ---------------------------------------------------------------------------
# Famílias
# ---------------------------------------------------------------------------

def _binary_family(raw: Any, protocols: ProtocolIndex, ont: dict[str, Any]) -> dict[str, Any]:
    tasks = raw if isinstance(raw, dict) else {}
    units: list[dict[str, Any]] = []
    for key in sorted(tasks):
        task = tasks[key]
        if not isinstance(task, dict):
            continue
        task = strip_private(task)
        trials = task.get("trials") if isinstance(task.get("trials"), list) else []
        labels = task.get("labels") if isinstance(task.get("labels"), list) else []
        conditions = sorted({tr.get("condition") for tr in trials if isinstance(tr, dict) and "condition" in tr}, key=str)
        indicator = task.get("indicator") if isinstance(task.get("indicator"), str) else None
        linked = sorted(protocols.by_experiment.get(key, []))
        refs = [protocols.protocol_ref(pid, ont) for pid in linked]
        units.append({
            "unit_id": key,
            "unit_kind": "tarefa_binaria",
            "declared_indicator": node_ref(indicator, ont),
            "parameter_keys": sorted(k for k in task if k not in PRIVATE_KEYS),
            "labels": [str(x) for x in labels],
            "label_count": len(labels),
            "trial_count": len(trials),
            "condition_values": [str(c) for c in conditions],
            "condition_count": len(conditions),
            "trials_by_condition": counter_dict(tr.get("condition") for tr in trials if isinstance(tr, dict)),
            "trials_by_expected": counter_dict(tr.get("expected") for tr in trials if isinstance(tr, dict)),
            "labels_match_condition_count": len(labels) == len(conditions),
            "trial_field_keys": sorted({k for tr in trials if isinstance(tr, dict) for k in tr if k not in PRIVATE_KEYS}),
            "timing_parameters_ms": {
                k: int(task[k]) for k in sorted(task) if k.endswith("_ms") and isinstance(task[k], int) and not isinstance(task[k], bool)
            },
            "protocol_link_basis": LINK_EXPERIMENT_KEY if linked else LINK_NONE_DECLARED,
            "linked_protocols": refs,
            "indicator_equals_linked_protocol_atlas_node": (
                all(r["atlas_node_id"] == indicator for r in refs) if refs and indicator else None
            ),
        })
    task_objects = [strip_private(t) for t in tasks.values() if isinstance(t, dict)]
    linked_protocols = sorted({r["protocol_id"] for u in units for r in u["linked_protocols"]})
    indicators = [u["declared_indicator"]["id"] for u in units if u["declared_indicator"]]
    return {
        "unit_kind": "tarefa_binaria",
        "units": units,
        "parameter_dimensions": parameter_dimensions(task_objects),
        "coverage": {
            "unit_count": len(units),
            "trial_count_total": sum(u["trial_count"] for u in units),
            "units_by_trial_count": counter_dict(u["trial_count"] for u in units),
            "units_by_label_count": counter_dict(u["label_count"] for u in units),
            "units_by_condition_count": counter_dict(u["condition_count"] for u in units),
            "units_with_labels_matching_condition_count": sum(u["labels_match_condition_count"] for u in units),
            "trial_field_key_sets": counter_dict("+".join(u["trial_field_keys"]) for u in units for _ in [0]),
            "distinct_declared_indicators": len(set(indicators)),
            "declared_indicators_in_ontology": sum(1 for u in units if u["declared_indicator"] and u["declared_indicator"]["in_ontology"]),
            "declared_indicators_missing_in_ontology": sorted(
                u["declared_indicator"]["id"] for u in units if u["declared_indicator"] and not u["declared_indicator"]["in_ontology"]
            ),
        },
        "cross_references": {
            "protocol_link_basis": LINK_EXPERIMENT_KEY,
            "linked_protocol_ids": linked_protocols,
            "units_with_linked_protocol": sum(1 for u in units if u["linked_protocols"]),
            "units_without_linked_protocol": sorted(u["unit_id"] for u in units if not u["linked_protocols"]),
            "units_with_indicator_equal_to_linked_protocol_atlas_node": sum(
                1 for u in units if u["indicator_equals_linked_protocol_atlas_node"] is True
            ),
        },
        "_task_objects_for_trial_keys": task_objects,
    }


def _guide_family(raw: Any, protocols: ProtocolIndex, ont: dict[str, Any]) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    variants = raw.get("variants") if isinstance(raw.get("variants"), list) else []
    steps = [str(s) for s in raw.get("steps", [])] if isinstance(raw.get("steps"), list) else []
    units: list[dict[str, Any]] = []
    variant_objects: list[dict[str, Any]] = []
    for idx, variant in enumerate(variants):
        if not isinstance(variant, dict):
            continue
        variant = strip_private(variant)
        variant_objects.append(variant)
        vid = str(variant.get("id") or f"variante_sem_id_{idx}")
        indicator = variant.get("indicator")
        indicator_id = indicator.get("id") if isinstance(indicator, dict) else (indicator if isinstance(indicator, str) else None)
        characteristic = variant.get("characteristic")
        characteristic_id = (
            characteristic.get("id") if isinstance(characteristic, dict) else (characteristic if isinstance(characteristic, str) else None)
        )
        scope = str(variant.get("scope") or "")
        source = variant.get("source") if isinstance(variant.get("source"), str) else None
        template = variant.get("template") if isinstance(variant.get("template"), dict) else {}
        template_id = template.get("id") if isinstance(template.get("id"), str) else None
        linked = [vid] if vid in protocols.by_id else []
        refs = [protocols.protocol_ref(pid, ont) for pid in linked]
        protocol_steps = None
        if linked:
            execution = (protocols.by_id[vid].get("protocol") or {}).get("execution") or {}
            protocol_steps = [str(s.get("id")) for s in execution.get("steps") or [] if isinstance(s, dict)]
        prompts = variant.get("prompts") if isinstance(variant.get("prompts"), list) else []
        units.append({
            "unit_id": vid,
            "unit_kind": "variante_de_roteiro",
            "edition": str(variant.get("edition") or ""),
            "method": str(variant.get("method") or ""),
            "template_id": template_id,
            "template_edition": str(template.get("edition") or "") if template else "",
            "template_is_protocol_id": (template_id in protocols.by_id) if template_id else None,
            "scope_id": scope,
            "scope_node": node_ref(scope, ont),
            "declared_indicator": node_ref(indicator_id, ont),
            "declared_indicator_version": indicator.get("version") if isinstance(indicator, dict) else None,
            "characteristic": node_ref(characteristic_id, ont),
            "characteristic_version": characteristic.get("version") if isinstance(characteristic, dict) else None,
            "source_id": source,
            "source_in_ontology_sources": (source in ont["source_ids"]) if source else None,
            "prompt_count": len(prompts),
            "parameter_keys": sorted(k for k in variant if k not in PRIVATE_KEYS),
            "protocol_link_basis": LINK_VARIANT_ID if linked else LINK_NONE_DECLARED,
            "linked_protocols": refs,
            "scope_equals_linked_protocol_scope": (refs[0]["scope_id"] == scope) if refs else None,
            "method_equals_linked_protocol_method": (refs[0]["method"] == str(variant.get("method") or "")) if refs else None,
            "indicator_equals_linked_protocol_atlas_node": (refs[0]["atlas_node_id"] == indicator_id) if refs else None,
            "family_steps_equal_linked_protocol_step_ids": (protocol_steps == steps) if protocol_steps is not None else None,
        })
    ids = Counter(u["unit_id"] for u in units)
    linked_protocols = sorted({r["protocol_id"] for u in units for r in u["linked_protocols"]})
    return {
        "unit_kind": "variante_de_roteiro",
        "family_name": str(raw.get("family") or ""),
        "family_steps": steps,
        "units": units,
        "parameter_dimensions": parameter_dimensions(variant_objects),
        "coverage": {
            "unit_count": len(units),
            "duplicate_unit_ids": sorted(k for k, c in ids.items() if c > 1),
            "units_by_method": counter_dict(u["method"] for u in units),
            "units_by_edition": counter_dict(u["edition"] for u in units),
            "units_by_template": counter_dict(u["template_id"] for u in units),
            "units_by_prompt_count": counter_dict(u["prompt_count"] for u in units),
            "distinct_templates": len({u["template_id"] for u in units if u["template_id"]}),
            "distinct_scopes": len({u["scope_id"] for u in units if u["scope_id"]}),
            "distinct_indicators": len({u["declared_indicator"]["id"] for u in units if u["declared_indicator"]}),
            "distinct_characteristics": len({u["characteristic"]["id"] for u in units if u["characteristic"]}),
            "distinct_sources": len({u["source_id"] for u in units if u["source_id"]}),
            "characteristics_by_kind": counter_dict(u["characteristic"]["kind"] for u in units if u["characteristic"]),
            "templates_that_are_protocol_ids": len({u["template_id"] for u in units if u["template_is_protocol_id"]}),
        },
        "cross_references": {
            "protocol_link_basis": LINK_VARIANT_ID,
            "linked_protocol_ids": linked_protocols,
            "units_with_linked_protocol": sum(1 for u in units if u["linked_protocols"]),
            "units_without_linked_protocol": sorted(u["unit_id"] for u in units if not u["linked_protocols"]),
            "units_with_scope_equal_to_linked_protocol_scope": sum(1 for u in units if u["scope_equals_linked_protocol_scope"] is True),
            "units_with_method_equal_to_linked_protocol_method": sum(1 for u in units if u["method_equals_linked_protocol_method"] is True),
            "units_with_indicator_equal_to_linked_protocol_atlas_node": sum(
                1 for u in units if u["indicator_equals_linked_protocol_atlas_node"] is True
            ),
            "units_with_family_steps_equal_to_linked_protocol_step_ids": sum(
                1 for u in units if u["family_steps_equal_linked_protocol_step_ids"] is True
            ),
            "indicators_missing_in_ontology": sorted(
                {u["declared_indicator"]["id"] for u in units if u["declared_indicator"] and not u["declared_indicator"]["in_ontology"]}
            ),
            "characteristics_missing_in_ontology": sorted(
                {u["characteristic"]["id"] for u in units if u["characteristic"] and not u["characteristic"]["in_ontology"]}
            ),
            "scopes_missing_in_ontology": sorted(
                {u["scope_id"] for u in units if u["scope_id"] and not (u["scope_node"] and u["scope_node"]["in_ontology"])}
            ),
            "sources_missing_in_ontology_sources": sorted(
                {u["source_id"] for u in units if u["source_id"] and u["source_in_ontology_sources"] is False}
            ),
        },
    }


def _single_family(
    raw: Any,
    family_id: str,
    protocols: ProtocolIndex,
    ont: dict[str, Any],
) -> dict[str, Any]:
    """Famílias de protocolo único: objeto (prior-list, simple-cue, spatial, verbal) ou lista (visual-structure)."""
    if isinstance(raw, list):
        items = [strip_private(i) for i in raw if isinstance(i, dict)]
        units = []
        for idx, item in enumerate(items):
            units.append({
                "unit_id": f"{family_id}#{idx:03d}",
                "unit_kind": "item_de_estimulo",
                "position": idx,
                "declared_fields": {k: item[k] for k in sorted(item) if not isinstance(item[k], (list, dict))},
                "parameter_keys": sorted(item),
            })
        field_values = {
            k: counter_dict(i.get(k) for i in items)
            for k in sorted({k for i in items for k in i})
        }
        combos = Counter(canonical_json({k: i[k] for k in sorted(i)}) for i in items)
        return {
            "unit_kind": "item_de_estimulo",
            "units": units,
            "parameter_dimensions": parameter_dimensions(items),
            "coverage": {
                "unit_count": len(units),
                "values_by_field": field_values,
                "distinct_field_combinations": len(combos),
                "duplicate_field_combinations": sum(c - 1 for c in combos.values() if c > 1),
            },
            "declared_indicator": None,
            "cross_references": {
                "protocol_link_basis": LINK_NONE_DECLARED,
                "linked_protocol_ids": [],
                "units_with_linked_protocol": 0,
                "note": (
                    "O catálogo é uma lista sem campo de indicador ou de protocolo; nenhum vínculo "
                    "com catalog/hmaa-protocols.json é declarado nos próprios catálogos."
                ),
            },
        }

    obj = strip_private(raw) if isinstance(raw, dict) else {}
    indicator = obj.get("indicator") if isinstance(obj.get("indicator"), str) else None
    linked = sorted(protocols.by_atlas.get(indicator, [])) if indicator else []
    refs = [protocols.protocol_ref(pid, ont) for pid in linked]

    collections: dict[str, Any] = {}
    for key in sorted(obj):
        value = obj[key]
        if isinstance(value, list):
            entry: dict[str, Any] = {"length": len(value)}
            if value and all(isinstance(v, list) for v in value):
                entry["inner_lengths"] = counter_dict(len(v) for v in value)
                flat = [canonical_json(x) for v in value for x in v]
                entry["inner_items_total"] = len(flat)
                entry["inner_items_distinct"] = len(set(flat))
            elif value and all(isinstance(v, dict) for v in value):
                entry["item_field_key_sets"] = counter_dict("+".join(sorted(v)) for v in value)
                for field in ("condition", "pair"):
                    if any(field in v for v in value):
                        entry[f"items_by_{field}"] = counter_dict(v.get(field) for v in value)
                        entry[f"distinct_{field}_values"] = len({canonical_json(v.get(field)) for v in value})
            else:
                entry["distinct_values"] = len({canonical_json(v) for v in value})
            collections[key] = entry
        elif isinstance(value, dict):
            collections[key] = {"length": len(value), "keys": sorted(value)}

    trials_declared = obj.get("trials")
    unit = {
        "unit_id": family_id,
        "unit_kind": "catalogo_de_protocolo_unico",
        "declared_indicator": node_ref(indicator, ont),
        "declared_indicator_revision": obj.get("indicator_revision"),
        "parameter_keys": sorted(obj),
        "scalar_parameters": {k: obj[k] for k in sorted(obj) if not isinstance(obj[k], (list, dict))},
        "collections": collections,
        "protocol_link_basis": LINK_INDICATOR_ATLAS if linked else LINK_NONE_DECLARED,
        "linked_protocols": refs,
    }
    return {
        "unit_kind": "catalogo_de_protocolo_unico",
        "units": [unit],
        "parameter_dimensions": parameter_dimensions([obj]),
        "coverage": {
            "unit_count": 1,
            "declared_trials": trials_declared if isinstance(trials_declared, int) and not isinstance(trials_declared, bool) else (
                len(trials_declared) if isinstance(trials_declared, list) else None
            ),
            "declared_trials_form": json_type(trials_declared) if "trials" in obj else None,
            "collections": sorted(collections),
        },
        "declared_indicator": node_ref(indicator, ont),
        "cross_references": {
            "protocol_link_basis": LINK_INDICATOR_ATLAS if indicator else LINK_NONE_DECLARED,
            "linked_protocol_ids": linked,
            "units_with_linked_protocol": 1 if linked else 0,
            "indicator_in_ontology": (indicator in ont["latest"]) if indicator else None,
        },
    }


def build_matrix(
    family_catalogs: dict[str, Any],
    protocols_catalog: dict[str, Any],
    ontology: dict[str, Any],
    *,
    source_digests: dict[str, str] | None = None,
    familia: str | None = None,
) -> dict[str, Any]:
    ont = build_ontology_index(ontology)
    protocols = ProtocolIndex(protocols_catalog)
    source_digests = source_digests or {}

    families: list[dict[str, Any]] = []
    for fname in FAMILY_FILES:
        family_id = fname[: -len(".json")]
        if familia and familia not in (family_id, fname):
            continue
        raw = family_catalogs.get(fname)
        if fname == "hmaa-binary-stimuli.json":
            body = _binary_family(raw, protocols, ont)
            task_objects = body.pop("_task_objects_for_trial_keys")
            body["coverage"]["trial_field_key_sets"] = counter_dict(
                "+".join(sorted(k for k in tr if k not in PRIVATE_KEYS))
                for t in task_objects
                for tr in (t.get("trials") or [])
                if isinstance(tr, dict)
            )
        elif fname == "hmaa-guide-family.json":
            body = _guide_family(raw, protocols, ont)
        else:
            body = _single_family(raw, family_id, protocols, ont)
        families.append({
            "family_id": family_id,
            "catalog_file": f"catalog/{fname}",
            "present": raw is not None,
            "root_type": _root_type(raw) if raw is not None else None,
            "declared_version": _declared_version(raw),
            "source_sha256": source_digests.get(fname),
            **body,
        })

    linked_all = sorted({pid for f in families for pid in f["cross_references"]["linked_protocol_ids"]})
    experiment_protocols = sorted(protocols.experiment_protocols)
    linked_experiment = sorted(pid for pid in experiment_protocols if pid in set(linked_all))
    unlinked_experiment = [
        {
            "protocol_id": pid,
            "experiment": (protocols.by_id[pid].get("protocol") or {}).get("execution", {}).get("experiment"),
        }
        for pid in experiment_protocols
        if pid not in set(linked_all)
    ]

    base_payload: dict[str, Any] = {
        "schema": SCHEMA_ID,
        "version": SCHEMA_VERSION,
        "catalog_versions": {
            "hmaa_protocols_version": str(protocols_catalog.get("version") or ""),
            "ontology_release": str(ontology.get("release") or ""),
            "ontology_schema_version": str(ontology.get("schema_version") or ""),
        },
        "source_catalogs": [
            {
                "catalog_file": f"catalog/{fname}",
                "present": family_catalogs.get(fname) is not None,
                "source_sha256": source_digests.get(fname),
            }
            for fname in FAMILY_FILES
        ],
        "filters": {"familia": familia},
        "summary": {
            "family_count": len(families),
            "unit_count_total": sum(len(f["units"]) for f in families),
            "units_by_family": {f["family_id"]: len(f["units"]) for f in families},
            "protocols_total": len(protocols.by_id),
            "linked_protocols_total": len(linked_all),
            "linked_protocols_by_family": {
                f["family_id"]: len(f["cross_references"]["linked_protocol_ids"]) for f in families
            },
            "experiment_protocols_total": len(experiment_protocols),
            "experiment_protocols_linked_by_declared_fields": len(linked_experiment),
            "experiment_protocols_without_declared_family_link": unlinked_experiment,
            "families_without_declared_protocol_link": sorted(
                f["family_id"] for f in families if not f["cross_references"]["linked_protocol_ids"]
            ),
        },
        "families": families,
        "private_fields_excluded": PRIVATE_FIELDS_EXCLUDED,
        "abstention_statement": ABSTENTION_STATEMENT,
    }
    return {**base_payload, "matrix_sha256": sha256_canonical(base_payload)}


def load_inputs(catalog_dir: Path) -> tuple[dict[str, Any], dict[str, str], dict[str, Any], dict[str, Any]]:
    catalogs: dict[str, Any] = {}
    digests: dict[str, str] = {}
    for fname in FAMILY_FILES:
        path = catalog_dir / fname
        if path.exists():
            data = path.read_bytes()
            catalogs[fname] = json.loads(data.decode("utf-8"))
            digests[fname] = sha256_bytes(data)
        else:
            catalogs[fname] = None
    protocols = json.loads((catalog_dir / PROTOCOLS_FILE).read_text(encoding="utf-8"))
    ontology = json.loads((catalog_dir / ONTOLOGY_FILE).read_text(encoding="utf-8"))
    return catalogs, digests, protocols, ontology


# ---------------------------------------------------------------------------
# Exportações
# ---------------------------------------------------------------------------

CSV_COLUMNS = [
    "family_id",
    "unit_id",
    "unit_kind",
    "declared_indicator_id",
    "declared_indicator_in_ontology",
    "parameter_key_count",
    "item_or_trial_count",
    "condition_or_label_count",
    "protocol_link_basis",
    "linked_protocol_ids",
    "linked_protocol_count",
]


def _unit_item_count(unit: dict[str, Any]) -> str:
    if "trial_count" in unit:
        return str(unit["trial_count"])
    if "prompt_count" in unit:
        return str(unit["prompt_count"])
    collections = unit.get("collections")
    if isinstance(collections, dict):
        for key in ("trials", "banks", "waits_ms"):
            if key in collections:
                return str(collections[key]["length"])
    return ""


def render_csv(matrix: dict[str, Any]) -> str:
    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf, lineterminator="\r\n")
    writer.writerow(CSV_COLUMNS)
    for family in matrix["families"]:
        for unit in family["units"]:
            indicator = unit.get("declared_indicator") or {}
            linked = [r["protocol_id"] for r in unit.get("linked_protocols", [])]
            cond = unit.get("condition_count", unit.get("label_count", ""))
            writer.writerow([
                family["family_id"],
                unit["unit_id"],
                unit["unit_kind"],
                indicator.get("id", "") if indicator else "",
                "" if not indicator else str(bool(indicator.get("in_ontology"))).lower(),
                len(unit.get("parameter_keys", [])),
                _unit_item_count(unit),
                cond,
                unit.get("protocol_link_basis", family["cross_references"]["protocol_link_basis"]),
                " ".join(linked),
                len(linked),
            ])
    return buf.getvalue()


def render_html(matrix: dict[str, Any]) -> str:
    esc = html.escape
    s = matrix["summary"]
    fam_rows = "".join(
        "<tr>"
        f"<td>{esc(f['family_id'])}</td>"
        f"<td>{esc(str(f['root_type']))}</td>"
        f"<td>{esc(str(f['declared_version'] or '—'))}</td>"
        f"<td>{len(f['units'])}</td>"
        f"<td>{len(f['parameter_dimensions'])}</td>"
        f"<td>{esc(f['cross_references']['protocol_link_basis'])}</td>"
        f"<td>{len(f['cross_references']['linked_protocol_ids'])}</td>"
        f"<td><code>{esc(str(f['source_sha256'] or ''))}</code></td>"
        "</tr>"
        for f in matrix["families"]
    )
    dim_sections = []
    for f in matrix["families"]:
        rows = "".join(
            f"<tr><td>{esc(d['name'])}</td><td>{esc(', '.join(d['json_types']))}</td>"
            f"<td>{d['present_in_units']}</td><td>{d['units_total']}</td>"
            f"<td>{'—' if d['distinct_scalar_values'] is None else d['distinct_scalar_values']}</td></tr>"
            for d in f["parameter_dimensions"]
        )
        dim_sections.append(
            f"<h3>{esc(f['family_id'])}</h3>"
            "<table><thead><tr><th>Parâmetro declarado</th><th>Tipos JSON</th><th>Presente em unidades</th>"
            "<th>Unidades</th><th>Valores escalares distintos</th></tr></thead>"
            f"<tbody>{rows}</tbody></table>"
        )
    unlinked_rows = "".join(
        f"<tr><td>{esc(u['protocol_id'])}</td><td>{esc(str(u['experiment'] or ''))}</td></tr>"
        for u in s["experiment_protocols_without_declared_family_link"]
    )
    return (
        "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">"
        "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
        "<title>HIRS Ultra — Matriz das Famílias de Estímulos e Variantes HMAA</title>"
        "<style>"
        "body{font-family:system-ui,-apple-system,sans-serif;max-width:1040px;margin:24px auto;padding:0 16px;color:#0f172a;line-height:1.5}"
        "h1,h2,h3{color:#0f172a}table{width:100%;border-collapse:collapse;margin:16px 0;font-size:.9rem}"
        "th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f1f5f9}"
        ".note{background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:6px;margin:12px 0}"
        "code{font-family:ui-monospace,monospace;font-size:.85rem;word-break:break-all}"
        "@media print{body{margin:0;max-width:none}table{font-size:.8rem}}"
        "</style></head><body>"
        "<h1>HIRS Ultra — Matriz das Famílias de Estímulos e Variantes HMAA</h1>"
        f"<p class=\"note\">{esc(matrix['abstention_statement'])}</p>"
        f"<p><strong>Esquema:</strong> <code>{esc(matrix['schema'])}</code> · "
        f"<strong>SHA-256 canônico:</strong> <code>{esc(matrix['matrix_sha256'])}</code></p>"
        f"<p><strong>Campos pessoais estruturalmente excluídos:</strong> {esc(', '.join(matrix['private_fields_excluded']))}</p>"
        "<h2>Resumo descritivo</h2><ul>"
        f"<li>Famílias: <strong>{s['family_count']}</strong></li>"
        f"<li>Unidades (tarefas, variantes, itens ou catálogos): <strong>{s['unit_count_total']}</strong></li>"
        f"<li>Protocolos no catálogo HMAA: <strong>{s['protocols_total']}</strong></li>"
        f"<li>Protocolos vinculados por campos declarados: <strong>{s['linked_protocols_total']}</strong></li>"
        f"<li>Protocolos de experimento: <strong>{s['experiment_protocols_total']}</strong>; "
        f"vinculados por campos declarados: <strong>{s['experiment_protocols_linked_by_declared_fields']}</strong></li>"
        "</ul>"
        "<h2>Famílias</h2>"
        "<table><thead><tr><th>Família</th><th>Raiz JSON</th><th>Versão declarada</th><th>Unidades</th>"
        "<th>Dimensões de parâmetros</th><th>Base do vínculo com protocolos</th><th>Protocolos vinculados</th>"
        "<th>SHA-256 do arquivo</th></tr></thead>"
        f"<tbody>{fam_rows}</tbody></table>"
        "<h2>Dimensões de parâmetros por família</h2>"
        + "".join(dim_sections)
        + "<h2>Protocolos de experimento sem vínculo declarado nos catálogos de famílias</h2>"
        "<table><thead><tr><th>Protocolo</th><th>Experimento declarado</th></tr></thead>"
        f"<tbody>{unlinked_rows}</tbody></table>"
        "</body></html>"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Gera matriz determinística das famílias de estímulos e variantes HMAA."
    )
    parser.add_argument("--catalog-dir", default=str(ROOT / "catalog"))
    parser.add_argument("--familia", default=None, help="Restringe a matriz a uma família (nome do arquivo sem .json).")
    parser.add_argument("--output-json", default=None)
    parser.add_argument("--output-csv", default=None)
    parser.add_argument("--output-html", default=None)
    args = parser.parse_args(argv)

    catalogs, digests, protocols, ontology = load_inputs(Path(args.catalog_dir))
    matrix = build_matrix(catalogs, protocols, ontology, source_digests=digests, familia=args.familia)

    if args.output_json:
        Path(args.output_json).write_text(
            json.dumps(matrix, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
    if args.output_csv:
        Path(args.output_csv).write_text(render_csv(matrix), encoding="utf-8", newline="")
    if args.output_html:
        Path(args.output_html).write_text(render_html(matrix), encoding="utf-8")
    if not (args.output_json or args.output_csv or args.output_html):
        print(json.dumps(matrix["summary"], ensure_ascii=False, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
