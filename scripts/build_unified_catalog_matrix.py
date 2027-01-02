#!/usr/bin/env python3
"""Gerador determinístico da matriz cruzada unificada de catálogos do HIRS Ultra.

Compõe exclusivamente as três matrizes determinísticas já existentes no repositório:
- Matriz de protocolos HMAA por indicadores (scripts/build_protocol_indicator_matrix.py)
- Matriz de linhagem documental e instrumentos SKAE (scripts/build_skae_lineage_matrix.py)
- Matriz das famílias de estímulos e variantes HMAA (scripts/build_hmaa_family_matrix.py)

Princípios preservados:
- Dados estritamente sintéticos e saídas estritamente descritivas (contagens inteiras,
  referências estruturais existentes e digests SHA-256 canônicos).
- Zero invenção científica: não cria protocolos, instrumentos, construtos, escores,
  índices, normas, confiabilidade, rankings, recomendações ou diagnósticos.
- Zero exposição de PII: exclui estruturalmente personal_entries.narrative e
  personal_profile.alias.
- Paridade byte-a-byte de digest SHA-256 (JSON canônico com chaves ordenadas) entre
  CLI Python e verificação WebCrypto offline em #analise?secao=auditoria-catalogos.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import html
import io
import json
import sys
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from scripts import (
    build_curriculum_matrix,
    build_hmaa_family_matrix,
    build_protocol_indicator_matrix,
    build_skae_lineage_matrix,
)

SCHEMA_ID = "hirs-ultra.catalog.unified-matrix-summary/v1"
SCHEMA_VERSION = "1.0.0"
# Lote Accelerated 13: versão nova e versionada que acrescenta a matriz de currículo,
# questionário e curadoria (curriculum-matrix/v1) como quarta matriz componente.
# O esquema v1 continua sendo gerado por padrão, byte a byte idêntico, e verificável.
SCHEMA_ID_V2 = "hirs-ultra.catalog.unified-matrix-summary/v2"
SCHEMA_VERSION_V2 = "2.0.0"
# Lote Accelerated 31: versão nova e versionada que cruza a matriz de currículo,
# questionário e curadoria (curriculum-matrix/v1) com os nós da ontologia usando
# exclusivamente os vínculos estruturais já declarados (linkage_policy).
# As entradas sem vínculo permanecem marcadas como "não declarado".
# Os esquemas v1 e v2 continuam sendo gerados de forma byte a byte idêntica.
SCHEMA_ID_V3 = "hirs-ultra.catalog.unified-matrix-summary/v3"
SCHEMA_VERSION_V3 = "3.0.0"
UNLINKED_STATUS = "não declarado"
CURRICULUM_MATRIX_ID = "curriculum_questionnaire_curation"

PRIVATE_FIELDS_EXCLUDED = [
    "personal_entries.narrative",
    "personal_profile.alias",
]
FORBIDDEN_KEYS = {
    "personal_entries.narrative",
    "personal_profile.alias",
    "narrative",
    "alias",
    "personal_entries",
    "personal_profile",
}

ABSTENTION_STATEMENT = (
    "Índice cruzado unificado estritamente descritivo derivado exclusivamente das matrizes "
    "determinísticas existentes (protocolos-indicadores HMAA, linhagem documental SKAE e "
    "famílias de estímulos HMAA). Não constitui escore, índice psicométrico, norma, "
    "estimativa de precisão ou confiabilidade, tendência, ranking, recomendação de instrumento "
    "ou inferência clínica. Abstenção explícita de inferência conjunta ou clínica."
)

ABSTENTION_STATEMENT_V2 = (
    "Índice cruzado unificado estritamente descritivo derivado exclusivamente das matrizes "
    "determinísticas existentes (protocolos-indicadores HMAA, linhagem documental SKAE, "
    "famílias de estímulos HMAA e matriz de currículo, questionário e curadoria). Registra "
    "apenas digests SHA-256 das matrizes componentes e contagens inteiras declaradas por elas. "
    "Não constitui escore, índice psicométrico, norma, estimativa de precisão ou confiabilidade, "
    "tendência, ranking, recomendação de instrumento ou inferência clínica. Abstenção explícita "
    "de inferência conjunta ou clínica."
)

ABSTENTION_STATEMENT_V3 = (
    "Índice cruzado unificado estritamente descritivo derivado exclusivamente das matrizes "
    "determinísticas existentes (protocolos-indicadores HMAA, linhagem documental SKAE, "
    "famílias de estímulos HMAA e matriz de currículo, questionário e curadoria). O cruzamento "
    "da matriz de currículo com os nós da ontologia usa exclusivamente os campos estruturais de "
    "identificador e de referência já declarados (conforme linkage_policy); entradas sem vínculo "
    "permanecem registradas como 'não declarado', sem inferência. Não constitui escore, índice "
    "psicométrico, norma, estimativa de precisão ou confiabilidade, tendência, ranking, "
    "recomendação de instrumento ou inferência clínica. Abstenção explícita de inferência "
    "conjunta ou clínica."
)

CURRICULUM_ONTOLOGY_COUNT_KEYS = (
    "entries_total",
    "entries_with_declared_links",
    "entries_without_declared_links",
    "entries_with_ontology_links",
    "entries_with_non_ontology_links_only",
    "ontology_references_total",
    "resolved_ontology_references",
    "unresolved_ontology_references",
    "distinct_ontology_nodes_linked",
    "nodes_also_in_construct_crosswalk",
    "nodes_only_in_curriculum_matrix",
)

CURRICULUM_COUNT_KEYS = (
    "entries_total",
    "curriculum_entries",
    "questionnaires",
    "questionnaire_items",
    "curation_candidates",
    "entries_with_declared_links",
    "entries_without_declared_links",
    "resolved_references",
    "unresolved_references",
)


def canonical_json(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def sha256_canonical(payload: Any) -> str:
    return hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


def _has_forbidden_key(obj: Any) -> bool:
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in FORBIDDEN_KEYS or _has_forbidden_key(v):
                return True
    elif isinstance(obj, list):
        return any(_has_forbidden_key(item) for item in obj)
    return False


def _is_sha256_hex64(value: Any) -> bool:
    return (
        isinstance(value, str)
        and len(value) == 64
        and all(c in "0123456789abcdefABCDEF" for c in value)
    )


def _load_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def build_unified_summary(
    root: Path = ROOT_DIR,
    *,
    coverage: str | None = None,
    query: str | None = None,
) -> tuple[dict[str, Any], dict[str, dict[str, Any]]]:
    """Constrói o resumo unificado e retorna (summary_payload, component_matrices)."""
    catalog_dir = root / "catalog"
    ontology = _load_json(catalog_dir / "ontology.json")
    protocols_catalog = _load_json(catalog_dir / "hmaa-protocols.json")

    prot_matrix = build_protocol_indicator_matrix.build_matrix(protocols_catalog, ontology)
    skae_matrix = build_skae_lineage_matrix.build_matrix(root)
    family_catalogs, source_digests, hmaa_protocols_raw, hmaa_ontology_raw = (
        build_hmaa_family_matrix.load_inputs(catalog_dir)
    )
    hmaa_matrix = build_hmaa_family_matrix.build_matrix(
        family_catalogs,
        hmaa_protocols_raw,
        hmaa_ontology_raw,
        source_digests=source_digests,
    )

    # Índice da ontologia (revisão mais recente de cada nó)
    ont_idx = build_protocol_indicator_matrix.build_ontology_index(ontology)
    latest_nodes: dict[str, dict[str, Any]] = ont_idx["latest"]
    macro_by_node: dict[str, list[str]] = ont_idx["macro_by_node"]

    # Contagens por nó ontológico a partir das matrizes existentes
    protocols_by_node: dict[str, set[str]] = {}
    for row in prot_matrix.get("protocols", []):
        pid = str(row.get("protocol_id") or "")
        for key in ("scope_id", "atlas_node_id"):
            nid = str(row.get(key) or "")
            if nid:
                protocols_by_node.setdefault(nid, set()).add(pid)
        for ind_id in row.get("existing_indicator_ids", []) or []:
            if ind_id:
                protocols_by_node.setdefault(str(ind_id), set()).add(pid)

    skae_records_by_node: dict[str, set[str]] = {}
    skae_families_by_node: dict[str, set[str]] = {}
    for rec in skae_matrix.get("registros", []):
        rid = str(rec.get("id") or "")
        cid = str(rec.get("canonical_id") or "")
        for cid_node in rec.get("construct_ids", []) or []:
            nid = str(cid_node)
            if nid:
                skae_records_by_node.setdefault(nid, set()).add(rid)
                if cid:
                    skae_families_by_node.setdefault(nid, set()).add(cid)

    hmaa_families_by_node: dict[str, set[str]] = {}
    for fam in hmaa_matrix.get("families", []):
        fid = str(fam.get("family_id") or "")
        decl = fam.get("declared_indicator")
        if isinstance(decl, dict) and decl.get("id"):
            hmaa_families_by_node.setdefault(str(decl["id"]), set()).add(fid)
        for unit in fam.get("units", []) or []:
            u_decl = unit.get("declared_indicator")
            if isinstance(u_decl, dict) and u_decl.get("id"):
                hmaa_families_by_node.setdefault(str(u_decl["id"]), set()).add(fid)

    all_node_ids = sorted(
        set(protocols_by_node.keys())
        | set(skae_records_by_node.keys())
        | set(hmaa_families_by_node.keys())
    )

    q = (query or "").strip().lower()
    crosswalk: list[dict[str, Any]] = []
    for nid in all_node_ids:
        p_ids = sorted(protocols_by_node.get(nid, set()))
        s_ids = sorted(skae_records_by_node.get(nid, set()))
        sf_ids = sorted(skae_families_by_node.get(nid, set()))
        hf_ids = sorted(hmaa_families_by_node.get(nid, set()))

        has_p = len(p_ids) > 0
        has_s = len(s_ids) > 0
        if has_p and has_s:
            cov_cat = "protocolo_e_skae"
        elif has_p:
            cov_cat = "apenas_protocolo"
        elif has_s:
            cov_cat = "apenas_skae"
        else:
            cov_cat = "apenas_familia_hmaa"

        if coverage and cov_cat != coverage:
            continue

        meta = latest_nodes.get(nid, {})
        label = str(meta.get("label") or nid)
        kind = str(meta.get("kind") or "desconhecido")
        macros = macro_by_node.get(nid, [])
        primary_macro = macros[0] if macros else "sem_macrodominio"
        primary_macro_label = str(latest_nodes.get(primary_macro, {}).get("label") or primary_macro)

        if q:
            hay = " ".join([nid, label, kind, primary_macro, primary_macro_label, cov_cat]).lower()
            if q not in hay:
                continue

        crosswalk.append({
            "node_id": nid,
            "label": label,
            "kind": kind,
            "macrodominio_id": primary_macro,
            "macrodominio_label": primary_macro_label,
            "coverage_category": cov_cat,
            "protocol_count": len(p_ids),
            "skae_record_count": len(s_ids),
            "skae_canonical_family_count": len(sf_ids),
            "hmaa_stimulus_family_count": len(hf_ids),
            "hmaa_stimulus_families": hf_ids,
        })

    nodes_both = sum(1 for r in crosswalk if r["coverage_category"] == "protocolo_e_skae")
    nodes_prot_only = sum(1 for r in crosswalk if r["coverage_category"] == "apenas_protocolo")
    nodes_skae_only = sum(1 for r in crosswalk if r["coverage_category"] == "apenas_skae")
    nodes_hmaa_stim = sum(1 for r in crosswalk if r["hmaa_stimulus_family_count"] > 0)

    matrices_meta = [
        {
            "matrix_id": "protocol_indicator",
            "schema": str(prot_matrix["schema"]),
            "matrix_sha256": str(prot_matrix["matrix_sha256"]),
            "total_items": int(prot_matrix["summary"]["total_protocols"]),
            "total_families": int(prot_matrix["summary"]["total_families"]),
        },
        {
            "matrix_id": "skae_lineage",
            "schema": str(skae_matrix["schema"]),
            "matrix_sha256": str(skae_matrix["matrix_sha256"]),
            "total_items": int(skae_matrix["resumo"]["total_registros_catalogo"]),
            "total_families": int(skae_matrix["resumo"]["familias_canonicas_catalogo"]),
        },
        {
            "matrix_id": "hmaa_families",
            "schema": str(hmaa_matrix["schema"]),
            "matrix_sha256": str(hmaa_matrix["matrix_sha256"]),
            "total_items": int(hmaa_matrix["summary"]["unit_count_total"]),
            "total_families": int(hmaa_matrix["summary"]["family_count"]),
        },
    ]

    structural_errors: list[str] = []
    for m in matrices_meta:
        if not _is_sha256_hex64(m["matrix_sha256"]):
            structural_errors.append(f"Digest inválido para matriz componente '{m['matrix_id']}'.")

    base_payload: dict[str, Any] = {
        "schema": SCHEMA_ID,
        "version": SCHEMA_VERSION,
        "synthetic_data_only": True,
        "catalog_versions": {
            "ontology_release": str(ontology.get("release") or ""),
            "ontology_schema_version": str(ontology.get("schema_version") or ""),
            "hmaa_protocols_version": str(protocols_catalog.get("version") or ""),
        },
        "filters": {
            "coverage": coverage,
            "query": query,
        },
        "matrices": matrices_meta,
        "summary": {
            "matrices_total": len(matrices_meta),
            "protocol_count": int(prot_matrix["summary"]["total_protocols"]),
            "protocol_family_count": int(prot_matrix["summary"]["total_families"]),
            "skae_records_total": int(skae_matrix["resumo"]["total_registros_catalogo"]),
            "skae_canonical_families_total": int(skae_matrix["resumo"]["familias_canonicas_catalogo"]),
            "hmaa_stimulus_families_total": int(hmaa_matrix["summary"]["family_count"]),
            "hmaa_stimulus_units_total": int(hmaa_matrix["summary"]["unit_count_total"]),
            "hmaa_linked_protocols_total": int(hmaa_matrix["summary"]["linked_protocols_total"]),
            "ontology_nodes_in_crosswalk": len(crosswalk),
            "nodes_with_protocol_and_skae": nodes_both,
            "nodes_protocol_only": nodes_prot_only,
            "nodes_skae_only": nodes_skae_only,
            "nodes_with_hmaa_stimulus_link": nodes_hmaa_stim,
            "structural_integrity_valid": len(structural_errors) == 0,
            "structural_errors_count": len(structural_errors),
        },
        "construct_crosswalk": crosswalk,
        "errors": structural_errors,
        "private_fields_excluded": list(PRIVATE_FIELDS_EXCLUDED),
        "abstention_statement": ABSTENTION_STATEMENT,
    }
    summary_sha256 = sha256_canonical(base_payload)
    full_payload = {**base_payload, "summary_sha256": summary_sha256}
    return full_payload, {
        "protocol_indicator": prot_matrix,
        "skae_lineage": skae_matrix,
        "hmaa_families": hmaa_matrix,
    }


def build_curriculum_component(root: Path = ROOT_DIR) -> tuple[dict[str, Any], dict[str, Any]]:
    """Gera a matriz de currículo e sua referência descritiva para o resumo unificado v2."""
    primary, targets = build_curriculum_matrix.load_inputs(root / "catalog")
    matrix = build_curriculum_matrix.build_matrix(primary, targets)
    summary = matrix.get("summary") if isinstance(matrix.get("summary"), dict) else {}
    counts = {key: int(summary.get(key, 0)) for key in CURRICULUM_COUNT_KEYS}
    component = {
        "matrix_id": CURRICULUM_MATRIX_ID,
        "schema": str(matrix["schema"]),
        "matrix_sha256": str(matrix["matrix_sha256"]),
        "total_items": counts["entries_total"],
        "declared_counts": counts,
    }
    return component, matrix


def build_unified_summary_v2(
    root: Path = ROOT_DIR,
    *,
    coverage: str | None = None,
    query: str | None = None,
) -> tuple[dict[str, Any], dict[str, dict[str, Any]]]:
    """Constrói o resumo unificado v2 (v1 + matriz de currículo como componente).

    O cruzamento por nó ontológico (construct_crosswalk) e os filtros permanecem os mesmos
    do v1; a matriz de currículo entra apenas como referência de digest e contagens declaradas.
    """
    v1, components = build_unified_summary(root, coverage=coverage, query=query)
    component, curriculum_matrix = build_curriculum_component(root)

    base_payload = {k: v for k, v in v1.items() if k != "summary_sha256"}
    base_payload["schema"] = SCHEMA_ID_V2
    base_payload["version"] = SCHEMA_VERSION_V2
    base_payload["abstention_statement"] = ABSTENTION_STATEMENT_V2
    matrices = [dict(m) for m in base_payload["matrices"]] + [component]
    base_payload["matrices"] = matrices

    errors = list(base_payload.get("errors", []))
    if not _is_sha256_hex64(component["matrix_sha256"]):
        errors.append(f"Digest inválido para matriz componente '{CURRICULUM_MATRIX_ID}'.")
    base_payload["errors"] = errors

    summary = dict(base_payload["summary"])
    summary["matrices_total"] = len(matrices)
    summary["structural_integrity_valid"] = len(errors) == 0
    summary["structural_errors_count"] = len(errors)
    summary["curriculum_matrix_counts"] = dict(component["declared_counts"])
    base_payload["summary"] = summary

    full_payload = {**base_payload, "summary_sha256": sha256_canonical(base_payload)}
    return full_payload, {**components, CURRICULUM_MATRIX_ID: curriculum_matrix}


def build_curriculum_ontology_crosswalk(
    curriculum_matrix: dict[str, Any],
    ontology: dict[str, Any],
    construct_crosswalk: list[dict[str, Any]],
) -> dict[str, Any]:
    """Cruza curriculum-matrix/v1 com nós da ontologia usando apenas vínculos estruturais declarados."""
    ont_idx = build_protocol_indicator_matrix.build_ontology_index(ontology)
    latest_nodes: dict[str, dict[str, Any]] = ont_idx["latest"]
    macro_by_node: dict[str, list[str]] = ont_idx["macro_by_node"]
    crosswalk_by_node = {
        str(row["node_id"]): str(row["coverage_category"])
        for row in construct_crosswalk
        if isinstance(row, dict) and row.get("node_id")
    }

    node_entries: dict[str, set[str]] = {}
    node_ref_fields: dict[str, set[str]] = {}
    entries_out: list[dict[str, Any]] = []
    unlinked_entry_ids: list[str] = []

    entries_with_declared_links = 0
    entries_without_declared_links = 0
    entries_with_ontology_links = 0
    entries_with_non_ontology_links_only = 0
    ontology_references_total = 0
    resolved_ontology_references = 0
    unresolved_ontology_references = 0

    for raw_entry in curriculum_matrix.get("entries", []):
        entry_id = str(raw_entry.get("entry") or "")
        source_catalog = str(raw_entry.get("source_catalog") or "")
        kind = str(raw_entry.get("kind") or "")
        link_status = str(raw_entry.get("link_status") or UNLINKED_STATUS)

        if link_status != "declarado":
            entries_without_declared_links += 1
            unlinked_entry_ids.append(entry_id)
            entries_out.append({
                "entry": entry_id,
                "source_catalog": source_catalog,
                "kind": kind,
                "link_status": UNLINKED_STATUS,
                "ontology_link_status": UNLINKED_STATUS,
                "linked_catalogs": UNLINKED_STATUS,
                "ontology_node_ids": UNLINKED_STATUS,
                "ontology_reference_count": 0,
                "unresolved_ontology_reference_count": 0,
            })
            continue

        entries_with_declared_links += 1
        linked_catalogs_raw = raw_entry.get("linked_catalogs")
        linked_catalogs = (
            [str(c) for c in linked_catalogs_raw]
            if isinstance(linked_catalogs_raw, list)
            else []
        )
        cross_refs = raw_entry.get("cross_references")
        ont_refs = (
            cross_refs.get("catalog/ontology.json")
            if isinstance(cross_refs, dict)
            else None
        )

        resolved_nodes: set[str] = set()
        entry_ref_count = 0
        entry_unresolved_count = 0

        if isinstance(ont_refs, list) and len(ont_refs) > 0:
            entries_with_ontology_links += 1
            for ref in ont_refs:
                if not isinstance(ref, dict):
                    continue
                entry_ref_count += 1
                ontology_references_total += 1
                ref_id = str(ref.get("reference_id") or "")
                src_field = str(ref.get("source_field") or "")
                if ref.get("status") == "encontrado" and ref_id:
                    resolved_ontology_references += 1
                    resolved_nodes.add(ref_id)
                    node_entries.setdefault(ref_id, set()).add(entry_id)
                    if src_field:
                        node_ref_fields.setdefault(ref_id, set()).add(src_field)
                else:
                    entry_unresolved_count += 1
                    unresolved_ontology_references += 1

            entries_out.append({
                "entry": entry_id,
                "source_catalog": source_catalog,
                "kind": kind,
                "link_status": "declarado",
                "ontology_link_status": "declarado",
                "linked_catalogs": linked_catalogs,
                "ontology_node_ids": sorted(resolved_nodes),
                "ontology_reference_count": entry_ref_count,
                "unresolved_ontology_reference_count": entry_unresolved_count,
            })
        else:
            entries_with_non_ontology_links_only += 1
            entries_out.append({
                "entry": entry_id,
                "source_catalog": source_catalog,
                "kind": kind,
                "link_status": "declarado",
                "ontology_link_status": UNLINKED_STATUS,
                "linked_catalogs": linked_catalogs,
                "ontology_node_ids": [],
                "ontology_reference_count": 0,
                "unresolved_ontology_reference_count": 0,
            })

    nodes_out: list[dict[str, Any]] = []
    nodes_also_in_crosswalk = 0
    nodes_only_in_curriculum = 0
    for nid in sorted(node_entries.keys()):
        meta = latest_nodes.get(nid, {})
        label = str(meta.get("label") or nid)
        kind = str(meta.get("kind") or "desconhecido")
        macros = macro_by_node.get(nid, [])
        primary_macro = macros[0] if macros else "sem_macrodominio"
        primary_macro_label = str(latest_nodes.get(primary_macro, {}).get("label") or primary_macro)
        in_cw = nid in crosswalk_by_node
        if in_cw:
            nodes_also_in_crosswalk += 1
        else:
            nodes_only_in_curriculum += 1
        linked_entries = sorted(node_entries[nid])
        nodes_out.append({
            "node_id": nid,
            "label": label,
            "kind": kind,
            "macrodominio_id": primary_macro,
            "macrodominio_label": primary_macro_label,
            "in_construct_crosswalk": in_cw,
            "construct_crosswalk_coverage": crosswalk_by_node.get(nid, UNLINKED_STATUS),
            "curriculum_entry_count": len(linked_entries),
            "curriculum_entries": linked_entries,
            "reference_fields": sorted(node_ref_fields.get(nid, set())),
        })

    crosswalk_summary = {
        "entries_total": len(entries_out),
        "entries_with_declared_links": entries_with_declared_links,
        "entries_without_declared_links": entries_without_declared_links,
        "entries_with_ontology_links": entries_with_ontology_links,
        "entries_with_non_ontology_links_only": entries_with_non_ontology_links_only,
        "ontology_references_total": ontology_references_total,
        "resolved_ontology_references": resolved_ontology_references,
        "unresolved_ontology_references": unresolved_ontology_references,
        "distinct_ontology_nodes_linked": len(nodes_out),
        "nodes_also_in_construct_crosswalk": nodes_also_in_crosswalk,
        "nodes_only_in_curriculum_matrix": nodes_only_in_curriculum,
        "unlinked_entries_status": UNLINKED_STATUS,
    }
    return {
        "linkage_policy": str(curriculum_matrix.get("linkage_policy") or ""),
        "source_matrix_id": CURRICULUM_MATRIX_ID,
        "source_matrix_schema": str(curriculum_matrix.get("schema") or ""),
        "source_matrix_sha256": str(curriculum_matrix.get("matrix_sha256") or ""),
        "summary": crosswalk_summary,
        "nodes": nodes_out,
        "entries": entries_out,
        "unlinked_entries": {
            "status": UNLINKED_STATUS,
            "count": len(unlinked_entry_ids),
            "entries": unlinked_entry_ids,
        },
    }


def build_unified_summary_v3(
    root: Path = ROOT_DIR,
    *,
    coverage: str | None = None,
    query: str | None = None,
) -> tuple[dict[str, Any], dict[str, dict[str, Any]]]:
    """Constrói o resumo unificado v3 (v2 + cruzamento estrutural currículo ↔ ontologia).

    Usa exclusivamente os vínculos estruturais declarados na matriz de currículo
    (linkage_policy); as entradas sem vínculo permanecem como "não declarado".
    """
    v2, components = build_unified_summary_v2(root, coverage=coverage, query=query)
    ontology = _load_json(root / "catalog" / "ontology.json")
    curriculum_matrix = components[CURRICULUM_MATRIX_ID]
    curriculum_crosswalk = build_curriculum_ontology_crosswalk(
        curriculum_matrix,
        ontology,
        v2["construct_crosswalk"],
    )

    base_payload = {k: v for k, v in v2.items() if k != "summary_sha256"}
    base_payload["schema"] = SCHEMA_ID_V3
    base_payload["version"] = SCHEMA_VERSION_V3
    base_payload["abstention_statement"] = ABSTENTION_STATEMENT_V3
    base_payload["curriculum_ontology_crosswalk"] = curriculum_crosswalk

    summary = dict(base_payload["summary"])
    summary["curriculum_ontology_crosswalk_counts"] = {
        key: int(curriculum_crosswalk["summary"][key])
        for key in CURRICULUM_ONTOLOGY_COUNT_KEYS
    }
    base_payload["summary"] = summary

    full_payload = {**base_payload, "summary_sha256": sha256_canonical(base_payload)}
    return full_payload, components


def verify_unified_summary_payload(payload: Any) -> dict[str, Any]:
    """Verifica offline um resumo unified-matrix-summary/v1 (paridade com WebCrypto)."""
    errors: list[str] = []
    if not isinstance(payload, dict):
        return {"valid": False, "errors": ["Payload raiz deve ser um objeto JSON."]}
    schema = payload.get("schema")
    if schema not in (SCHEMA_ID, SCHEMA_ID_V2, SCHEMA_ID_V3):
        errors.append(f"Esquema inesperado: {schema!r}.")
    is_v2 = schema == SCHEMA_ID_V2
    is_v3 = schema == SCHEMA_ID_V3
    if is_v2 and payload.get("version") != SCHEMA_VERSION_V2:
        errors.append(f"Versão inesperada para {SCHEMA_ID_V2}: {payload.get('version')!r}.")
    if is_v3 and payload.get("version") != SCHEMA_VERSION_V3:
        errors.append(f"Versão inesperada para {SCHEMA_ID_V3}: {payload.get('version')!r}.")
    declared = payload.get("summary_sha256")
    if not _is_sha256_hex64(declared):
        errors.append("Campo 'summary_sha256' ausente ou inválido.")
        recomputed = ""
        hash_match = False
    else:
        without_hash = {k: v for k, v in payload.items() if k != "summary_sha256"}
        recomputed = sha256_canonical(without_hash)
        hash_match = recomputed == declared
        if not hash_match:
            errors.append(f"Digest summary_sha256 divergente: declarado={declared}, recalculado={recomputed}.")

    if _has_forbidden_key(payload):
        errors.append("Chaves privadas proibidas (narrative/alias) detectadas no payload.")

    priv = payload.get("private_fields_excluded")
    if not (
        isinstance(priv, list)
        and "personal_entries.narrative" in priv
        and "personal_profile.alias" in priv
    ):
        errors.append("Lista 'private_fields_excluded' incompleta.")

    abst = payload.get("abstention_statement")
    if not isinstance(abst, str) or not abst.strip():
        errors.append("Declaração de abstenção científica ausente.")

    matrices = payload.get("matrices")
    if not isinstance(matrices, list) or len(matrices) == 0:
        errors.append("Lista 'matrices' ausente ou vazia.")
    else:
        for idx, m in enumerate(matrices):
            if not isinstance(m, dict) or not _is_sha256_hex64(m.get("matrix_sha256")):
                errors.append(f"Matriz componente matrices[{idx}] sem 'matrix_sha256' válido.")
        curriculum_component_sha = ""
        if is_v2 or is_v3:
            curriculum_refs = [
                m for m in matrices if isinstance(m, dict) and m.get("matrix_id") == CURRICULUM_MATRIX_ID
            ]
            ver_label = "v3" if is_v3 else "v2"
            if len(curriculum_refs) != 1:
                errors.append(
                    f"Resumo {ver_label} deve referenciar exatamente 1 matriz componente '{CURRICULUM_MATRIX_ID}'."
                )
            elif curriculum_refs[0].get("schema") != build_curriculum_matrix.SCHEMA_ID:
                errors.append(
                    f"Matriz componente '{CURRICULUM_MATRIX_ID}' com esquema inesperado: "
                    f"{curriculum_refs[0].get('schema')!r}."
                )
            else:
                curriculum_component_sha = str(curriculum_refs[0].get("matrix_sha256") or "")

        if is_v3:
            coc = payload.get("curriculum_ontology_crosswalk")
            if not isinstance(coc, dict):
                errors.append("Objeto 'curriculum_ontology_crosswalk' ausente ou inválido no resumo v3.")
            else:
                if not isinstance(coc.get("linkage_policy"), str) or not coc["linkage_policy"].strip():
                    errors.append("Política 'linkage_policy' ausente em 'curriculum_ontology_crosswalk'.")
                if coc.get("source_matrix_id") != CURRICULUM_MATRIX_ID:
                    errors.append(
                        f"Campo 'source_matrix_id' inesperado em 'curriculum_ontology_crosswalk': "
                        f"{coc.get('source_matrix_id')!r}."
                    )
                if coc.get("source_matrix_schema") != build_curriculum_matrix.SCHEMA_ID:
                    errors.append(
                        f"Campo 'source_matrix_schema' inesperado em 'curriculum_ontology_crosswalk': "
                        f"{coc.get('source_matrix_schema')!r}."
                    )
                src_sha = coc.get("source_matrix_sha256")
                if not _is_sha256_hex64(src_sha):
                    errors.append("Digest 'source_matrix_sha256' inválido em 'curriculum_ontology_crosswalk'.")
                elif curriculum_component_sha and src_sha != curriculum_component_sha:
                    errors.append(
                        "Digest 'source_matrix_sha256' em 'curriculum_ontology_crosswalk' difere da matriz componente."
                    )
                if not isinstance(coc.get("summary"), dict):
                    errors.append("Objeto 'summary' ausente em 'curriculum_ontology_crosswalk'.")
                if not isinstance(coc.get("nodes"), list):
                    errors.append("Lista 'nodes' ausente em 'curriculum_ontology_crosswalk'.")
                coc_entries = coc.get("entries")
                if not isinstance(coc_entries, list):
                    errors.append("Lista 'entries' ausente em 'curriculum_ontology_crosswalk'.")
                unlinked = coc.get("unlinked_entries")
                if not isinstance(unlinked, dict) or unlinked.get("status") != UNLINKED_STATUS or not isinstance(unlinked.get("entries"), list):
                    errors.append(
                        f"Objeto 'unlinked_entries' inválido em 'curriculum_ontology_crosswalk' "
                        f"(esperado status='{UNLINKED_STATUS}' e lista 'entries')."
                    )
                elif isinstance(coc_entries, list):
                    by_id = {
                        str(e.get("entry")): e
                        for e in coc_entries
                        if isinstance(e, dict) and e.get("entry")
                    }
                    for uid in unlinked["entries"]:
                        rec = by_id.get(str(uid))
                        if not isinstance(rec, dict):
                            errors.append(f"Entrada sem vínculo '{uid}' ausente em 'curriculum_ontology_crosswalk.entries'.")
                        elif (
                            rec.get("link_status") != UNLINKED_STATUS
                            or rec.get("ontology_link_status") != UNLINKED_STATUS
                            or rec.get("ontology_node_ids") != UNLINKED_STATUS
                        ):
                            errors.append(
                                f"Entrada sem vínculo '{uid}' deve permanecer marcada como '{UNLINKED_STATUS}' sem inferência."
                            )

    return {
        "valid": len(errors) == 0,
        "detected_schema": schema if isinstance(schema, str) else "",
        "hash_match": hash_match,
        "declared_summary_sha256": declared if isinstance(declared, str) else "",
        "recomputed_summary_sha256": recomputed,
        "errors": errors,
    }


def render_csv(payload: dict[str, Any]) -> str:
    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf, lineterminator="\r\n")
    writer.writerow([
        "node_id",
        "label",
        "kind",
        "macrodominio_id",
        "macrodominio_label",
        "coverage_category",
        "protocol_count",
        "skae_record_count",
        "skae_canonical_family_count",
        "hmaa_stimulus_family_count",
        "hmaa_stimulus_families",
    ])
    for row in payload.get("construct_crosswalk", []):
        writer.writerow([
            row["node_id"],
            row["label"],
            row["kind"],
            row["macrodominio_id"],
            row["macrodominio_label"],
            row["coverage_category"],
            row["protocol_count"],
            row["skae_record_count"],
            row["skae_canonical_family_count"],
            row["hmaa_stimulus_family_count"],
            ";".join(row.get("hmaa_stimulus_families", [])),
        ])
    return buf.getvalue()


def render_html(payload: dict[str, Any]) -> str:
    esc = html.escape
    s = payload["summary"]
    cc = s.get("curriculum_matrix_counts")
    matrix_rows = "".join(
        f"<tr><td><code>{esc(m['matrix_id'])}</code></td>"
        f"<td><code>{esc(m['schema'])}</code></td>"
        f"<td>{m['total_items']}</td>"
        f"<td>{m['total_families'] if 'total_families' in m else 'não declarado'}</td>"
        f"<td><code>{esc(m['matrix_sha256'][:16])}…</code></td></tr>"
        for m in payload.get("matrices", [])
    )
    crosswalk_rows = "".join(
        f"<tr><td><code>{esc(r['node_id'])}</code></td>"
        f"<td>{esc(r['label'])}</td>"
        f"<td>{esc(r['kind'])}</td>"
        f"<td>{esc(r['macrodominio_label'])}</td>"
        f"<td><code>{esc(r['coverage_category'])}</code></td>"
        f"<td>{r['protocol_count']}</td>"
        f"<td>{r['skae_record_count']}</td>"
        f"<td>{r['hmaa_stimulus_family_count']}</td></tr>"
        for r in payload.get("construct_crosswalk", [])
    )
    return (
        "<!DOCTYPE html>\n"
        '<html lang="pt-BR">\n<head>\n'
        '<meta charset="utf-8">\n'
        "<title>Matriz Cruzada Unificada de Catálogos — HIRS Ultra</title>\n"
        "</head>\n<body>\n"
        "<h1>Matriz Cruzada Unificada de Catálogos — HIRS Ultra</h1>\n"
        f"<p><strong>Esquema:</strong> <code>{esc(payload['schema'])}</code> (v{esc(payload['version'])})</p>\n"
        f"<p><strong>Digest SHA-256 canônico:</strong> <code>{esc(payload['summary_sha256'])}</code></p>\n"
        f"<p><strong>Abstenção científica:</strong> {esc(payload['abstention_statement'])}</p>\n"
        "<h2>Resumo descritivo</h2>\n<ul>\n"
        f"<li>Protocolos HMAA: {s['protocol_count']} ({s['protocol_family_count']} famílias)</li>\n"
        f"<li>Registros SKAE: {s['skae_records_total']} ({s['skae_canonical_families_total']} famílias canônicas)</li>\n"
        f"<li>Famílias de estímulos HMAA: {s['hmaa_stimulus_families_total']} ({s['hmaa_stimulus_units_total']} unidades)</li>\n"
        f"<li>Nós ontológicos no cruzamento: {s['ontology_nodes_in_crosswalk']} "
        f"(protocolo+SKAE: {s['nodes_with_protocol_and_skae']}, "
        f"apenas protocolo: {s['nodes_protocol_only']}, "
        f"apenas SKAE: {s['nodes_skae_only']})</li>\n"
        + (
            f"<li>Matriz de currículo, questionário e curadoria: {cc['entries_total']} entradas "
            f"({cc['curriculum_entries']} de currículo, "
            f"{cc['questionnaire_items']} itens de questionário, "
            f"{cc['curation_candidates']} candidatos de curadoria)</li>\n"
            if payload.get("schema") in (SCHEMA_ID_V2, SCHEMA_ID_V3) and isinstance(cc, dict)
            else ""
        )
        + (
            f"<li>Cruzamento estrutural currículo ↔ ontologia: "
            f"{s['curriculum_ontology_crosswalk_counts']['entries_with_declared_links']} entradas com vínculo declarado "
            f"({s['curriculum_ontology_crosswalk_counts']['entries_with_ontology_links']} ligadas à ontologia em "
            f"{s['curriculum_ontology_crosswalk_counts']['resolved_ontology_references']} referências resolvidas e "
            f"{s['curriculum_ontology_crosswalk_counts']['distinct_ontology_nodes_linked']} nós distintos), "
            f"{s['curriculum_ontology_crosswalk_counts']['entries_without_declared_links']} entradas sem vínculo "
            f"(marcadas como '{UNLINKED_STATUS}')</li>\n"
            if payload.get("schema") == SCHEMA_ID_V3 and isinstance(s.get("curriculum_ontology_crosswalk_counts"), dict)
            else ""
        )
        + "</ul>\n"
        "<h2>Matrizes componentes</h2>\n"
        "<table><thead><tr><th>Matriz</th><th>Esquema</th><th>Itens</th><th>Famílias</th><th>SHA-256</th></tr></thead>"
        f"<tbody>{matrix_rows}</tbody></table>\n"
        "<h2>Cruzamento descritivo por nó ontológico</h2>\n"
        "<table><thead><tr><th>Nó</th><th>Rótulo</th><th>Tipo</th><th>Macrodomínio</th>"
        "<th>Cobertura</th><th>Protocolos</th><th>SKAE</th><th>Famílias HMAA</th></tr></thead>"
        f"<tbody>{crosswalk_rows}</tbody></table>\n"
        "</body>\n</html>\n"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Gera ou verifica a matriz cruzada unificada de catálogos do HIRS Ultra."
    )
    parser.add_argument("--root", type=Path, default=ROOT_DIR, help="Raiz do repositório.")
    parser.add_argument(
        "--coverage",
        choices=("protocolo_e_skae", "apenas_protocolo", "apenas_skae", "apenas_familia_hmaa"),
        default=None,
        help="Filtra o cruzamento por categoria de cobertura observada.",
    )
    parser.add_argument("--query", default=None, help="Filtro textual descritivo por nó/rótulo/macrodomínio.")
    parser.add_argument("--json-out", type=Path, default=None, help="Grava o resumo JSON canônico.")
    parser.add_argument("--csv-out", type=Path, default=None, help="Grava o cruzamento em CSV UTF-8 com BOM.")
    parser.add_argument("--html-out", type=Path, default=None, help="Grava relatório HTML imprimível compatível com CSP.")
    parser.add_argument("--bundle-dir", type=Path, default=None, help="Grava as matrizes componentes e o resumo unificado.")
    parser.add_argument(
        "--verify",
        type=Path,
        default=None,
        help="Verifica offline um arquivo unified-matrix-summary/v1, /v2 ou /v3.",
    )
    parser.add_argument(
        "--include-curriculum",
        action="store_true",
        help=(
            "Gera o resumo unified-matrix-summary/v2, que inclui a matriz de currículo, "
            "questionário e curadoria como matriz componente. Sem esta opção, gera o v1 inalterado."
        ),
    )
    parser.add_argument(
        "--cross-curriculum-ontology",
        action="store_true",
        help=(
            "Gera o resumo unified-matrix-summary/v3, que cruza a matriz de currículo, "
            "questionário e curadoria com os nós da ontologia usando apenas vínculos estruturais "
            "já declarados (entradas sem vínculo ficam como 'não declarado')."
        ),
    )
    args = parser.parse_args(argv)

    if (args.include_curriculum or args.cross_curriculum_ontology) and args.verify:
        parser.error("--include-curriculum e --cross-curriculum-ontology não se aplicam a --verify (o esquema é detectado no arquivo).")

    if args.verify:
        data = _load_json(args.verify)
        result = verify_unified_summary_payload(data)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result["valid"] else 1

    if args.cross_curriculum_ontology:
        builder = build_unified_summary_v3
    elif args.include_curriculum:
        builder = build_unified_summary_v2
    else:
        builder = build_unified_summary
    summary, components = builder(args.root, coverage=args.coverage, query=args.query)

    if args.bundle_dir:
        args.bundle_dir.mkdir(parents=True, exist_ok=True)
        for name, mat in components.items():
            (args.bundle_dir / f"{name}-matrix.json").write_text(
                json.dumps(mat, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
            )
        (args.bundle_dir / "unified-matrix-summary.json").write_text(
            json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.csv_out:
        args.csv_out.parent.mkdir(parents=True, exist_ok=True)
        args.csv_out.write_text(render_csv(summary), encoding="utf-8")
    if args.html_out:
        args.html_out.parent.mkdir(parents=True, exist_ok=True)
        args.html_out.write_text(render_html(summary), encoding="utf-8")

    if not any([args.json_out, args.csv_out, args.html_out, args.bundle_dir]):
        print(json.dumps(summary["summary"], ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
