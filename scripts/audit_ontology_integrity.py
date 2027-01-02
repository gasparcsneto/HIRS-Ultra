#!/usr/bin/env python3
"""Auditor determinístico de integridade estrutural e deduplicação da ontologia HIRS.

Inspeciona de forma exclusivamente descritiva e reprodutível:
- catalog/ontology.json (nós versionados (id, version), relações versionadas,
  fontes, colisões lexicais normalizadas);
- catalog/ontology-scientific-classes.json (alinhamento de classificação científica);
- catalog/ontology-observation-guides.json (completude de guias de observação de indicadores).

Não infere equivalência conceitual, não funde nós automaticamente, não gera
escores psicométricos e não fabrica referências, indicadores ou protocolos.
"""
from __future__ import annotations

import argparse
import hashlib
import re
from datetime import date
import html
import json
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

SCHEMA_ID = "hirs-ultra.analysis.ontology-integrity-audit/v1"
SCHEMA_VERSION = "1.1.0"

# Lista versionada de pendências intencionais de operacionalização decididas pelo proprietário
# (Lote Accelerated 30).
PENDING_OPERATIONALIZATIONS_FILE = "intentional-pending-operationalizations.json"
PENDING_OPERATIONALIZATIONS_SCHEMA = "hirs-ultra.catalog.intentional-pending-operationalizations/v1"
PENDING_STATUS_INTENTIONAL = "pendência intencional registrada"
PENDING_STATUS_UNREVIEWED = "não revisado"
DEFAULT_CATALOG_DIR = Path(__file__).resolve().parent.parent / "catalog"
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

ABSTENTION_STATEMENT = (
    "Abstenção explícita de inferência conceitual ou clínica: esta auditoria "
    "relata exclusivamente contagens inteiras, integridade referencial do grafo "
    "versionado, colisões lexicais normalizadas e completude estrutural de "
    "metadados nos catálogos locais da ontologia. Sobreposições lexicais são "
    "observações descritivas que exigem revisão humana especializada; nenhum "
    "escore, índice, equivalência semântica ou diagnóstico é inferido."
)

REQUIRED_GUIDE_FIELDS = ("method", "context", "window", "limitation")


def _is_valid_iso_date(raw: Any) -> bool:
    if not isinstance(raw, str) or not ISO_DATE_RE.match(raw.strip()):
        return False
    try:
        date.fromisoformat(raw.strip())
        return True
    except ValueError:
        return False


def load_pending_operationalizations(catalog_dir: Path) -> tuple[dict[str, Any] | None, bool]:
    """Lê a lista versionada de pendências intencionais, se existir no diretório de catálogos."""
    path = Path(catalog_dir) / PENDING_OPERATIONALIZATIONS_FILE
    if not path.is_file():
        return None, False
    try:
        data = _load_json(path)
    except (ValueError, OSError):
        return {"__invalid__": True}, True
    return data, True


def _canonical_json_bytes(obj: Any) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def normalize_lexical_key(value: str) -> str:
    """Normalização determinística NFKD sem diacríticos, minúsculas e espaços colapsados."""
    nfkd = unicodedata.normalize("NFKD", value)
    stripped = "".join(ch for ch in nfkd if not unicodedata.combining(ch))
    return " ".join(stripped.casefold().split())


def _load_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, dict):
        raise ValueError(f"Arquivo JSON deve conter um objeto raiz: {path}")
    return data


def audit_ontology_integrity(
    ontology: dict[str, Any],
    scientific_classes: dict[str, Any] | None = None,
    observation_guides: dict[str, Any] | None = None,
    pending_operationalizations: dict[str, Any] | None = None,
    pending_operationalizations_present: bool | None = None,
) -> dict[str, Any]:
    """Executa auditoria determinística de estrutura, referências e deduplicação."""
    nodes = ontology.get("nodes", [])
    relations = ontology.get("relations", [])
    sources = ontology.get("sources", [])
    if not isinstance(nodes, list) or not isinstance(relations, list) or not isinstance(sources, list):
        raise ValueError("ontology.json deve conter listas 'nodes', 'relations' e 'sources'.")

    # 1. Nós versionados: chaves (id, version) duplicadas, histórico de versões e colisões lexicais
    versioned_key_counts: Counter[tuple[str, int]] = Counter()
    versions_by_id: dict[str, list[int]] = defaultdict(list)
    norm_id_groups: dict[str, list[str]] = defaultdict(list)
    norm_label_by_kind: dict[tuple[str, str], list[str]] = defaultdict(list)
    kind_counts: Counter[str] = Counter()
    status_counts: Counter[str] = Counter()
    latest_node_map: dict[str, dict[str, Any]] = {}
    versioned_node_set: set[tuple[str, int]] = set()
    missing_label_ids: list[str] = []
    missing_kind_ids: list[str] = []

    for idx, node in enumerate(nodes):
        if not isinstance(node, dict):
            raise ValueError(f"nodes[{idx}] não é objeto JSON.")
        nid = str(node.get("id", "")).strip()
        ver_raw = node.get("version", 1)
        ver = int(ver_raw) if isinstance(ver_raw, int) and not isinstance(ver_raw, bool) else 1
        kind = str(node.get("kind", "")).strip()
        label = str(node.get("label", "")).strip()
        status = str(node.get("status", "")).strip()

        versioned_key_counts[(nid, ver)] += 1
        if nid:
            versioned_node_set.add((nid, ver))
            versions_by_id[nid].append(ver)
            prev = latest_node_map.get(nid)
            if prev is None or ver >= int(prev.get("version", 1)):
                latest_node_map[nid] = node
            norm_id_groups[normalize_lexical_key(nid)].append(nid)
        if kind:
            kind_counts[kind] += 1
        else:
            missing_kind_ids.append(nid or f"nodes[{idx}]")
        if status:
            status_counts[status] += 1
        if label:
            norm_label_by_kind[(kind, normalize_lexical_key(label))].append(nid)
        else:
            missing_label_ids.append(nid or f"nodes[{idx}]")

    duplicate_versioned_node_keys = sorted(
        (
            {"id": nid, "version": ver, "count": count}
            for (nid, ver), count in versioned_key_counts.items()
            if count > 1 or not nid
        ),
        key=lambda item: (item["id"], item["version"]),
    )
    multi_version_node_ids = sorted(
        (
            {"id": nid, "versions": sorted(set(vers))}
            for nid, vers in versions_by_id.items()
            if len(set(vers)) > 1
        ),
        key=lambda item: item["id"],
    )
    normalized_id_collisions = sorted(
        (
            {"normalized_id": norm, "node_ids": sorted(set(ids))}
            for norm, ids in norm_id_groups.items()
            if len(set(ids)) > 1
        ),
        key=lambda item: item["normalized_id"],
    )
    normalized_label_collisions = sorted(
        (
            {"kind": kind, "normalized_label": norm_lbl, "node_ids": sorted(set(ids))}
            for (kind, norm_lbl), ids in norm_label_by_kind.items()
            if len(set(ids)) > 1
        ),
        key=lambda item: (item["kind"], item["normalized_label"]),
    )

    # 2. Fontes: IDs duplicados e referências pendentes
    source_id_counts: Counter[str] = Counter()
    for src in sources:
        if isinstance(src, dict):
            sid = str(src.get("id", "")).strip()
            source_id_counts[sid] += 1
    known_source_ids = {sid for sid in source_id_counts if sid}
    duplicate_source_ids = sorted(sid for sid, count in source_id_counts.items() if count > 1 or not sid)

    dangling_node_source_refs: list[dict[str, Any]] = []
    for node in nodes:
        if not isinstance(node, dict):
            continue
        nid = str(node.get("id", "")).strip()
        ver = int(node.get("version", 1))
        for sid in node.get("source_ids", []) or []:
            if sid not in known_source_ids:
                dangling_node_source_refs.append({"node_id": nid, "version": ver, "source_id": str(sid)})
    dangling_node_source_refs.sort(key=lambda r: (r["node_id"], r["version"], r["source_id"]))

    # 3. Relações versionadas: integridade referencial, auto-laços, arestas duplicadas e fontes pendentes
    dangling_from_edges: list[dict[str, Any]] = []
    dangling_to_edges: list[dict[str, Any]] = []
    self_loop_edges: list[dict[str, Any]] = []
    edge_counts: Counter[tuple[str, int, str, str, int]] = Counter()
    predicate_counts: Counter[str] = Counter()
    dangling_relation_source_refs: list[dict[str, Any]] = []

    for rel in relations:
        if not isinstance(rel, dict):
            continue
        f_obj = rel.get("from") or {}
        t_obj = rel.get("to") or {}
        from_id = str(f_obj.get("id", "")).strip()
        from_ver = int(f_obj.get("version", 1))
        to_id = str(t_obj.get("id", "")).strip()
        to_ver = int(t_obj.get("version", 1))
        predicate = str(rel.get("predicate", "")).strip()
        predicate_counts[predicate] += 1
        if (from_id, from_ver) not in versioned_node_set:
            dangling_from_edges.append(
                {"from_id": from_id, "from_version": from_ver, "predicate": predicate, "to_id": to_id, "to_version": to_ver}
            )
        if (to_id, to_ver) not in versioned_node_set:
            dangling_to_edges.append(
                {"from_id": from_id, "from_version": from_ver, "predicate": predicate, "to_id": to_id, "to_version": to_ver}
            )
        if from_id and from_id == to_id and from_ver == to_ver:
            self_loop_edges.append({"node_id": from_id, "version": from_ver, "predicate": predicate})
        edge_counts[(from_id, from_ver, predicate, to_id, to_ver)] += 1
        for sid in rel.get("source_ids", []) or []:
            if sid not in known_source_ids:
                dangling_relation_source_refs.append(
                    {
                        "from_id": from_id,
                        "from_version": from_ver,
                        "predicate": predicate,
                        "to_id": to_id,
                        "to_version": to_ver,
                        "source_id": str(sid),
                    }
                )

    duplicate_edges = sorted(
        (
            {
                "from_id": f,
                "from_version": fv,
                "predicate": p,
                "to_id": t,
                "to_version": tv,
                "count": c,
            }
            for (f, fv, p, t, tv), c in edge_counts.items()
            if c > 1
        ),
        key=lambda e: (e["from_id"], e["from_version"], e["predicate"], e["to_id"], e["to_version"]),
    )
    dangling_from_edges.sort(
        key=lambda e: (e["from_id"], e["from_version"], e["predicate"], e["to_id"], e["to_version"])
    )
    dangling_to_edges.sort(
        key=lambda e: (e["from_id"], e["from_version"], e["predicate"], e["to_id"], e["to_version"])
    )
    self_loop_edges.sort(key=lambda e: (e["node_id"], e["version"], e["predicate"]))
    dangling_relation_source_refs.sort(
        key=lambda e: (
            e["from_id"],
            e["from_version"],
            e["predicate"],
            e["to_id"],
            e["to_version"],
            e["source_id"],
        )
    )

    # 4. Indicadores (na versão mais recente de cada ID): operacionalização e guias de observação
    indicator_ids = sorted(nid for nid, n in latest_node_map.items() if n.get("kind") == "indicador")
    indicators_without_operationalization = sorted(
        nid for nid in indicator_ids if not str(latest_node_map[nid].get("operationalization", "")).strip()
    )

    # 4b. Pendências intencionais registradas (decisão humana versionada).
    # Um indicador sem operacionalização só é "pendência intencional registrada" quando seu ID
    # consta da lista. Se ele passar a ter operacionalização, deixa de ser pendente e aparece em
    # unmatched_entries, sem ser contado como intencional.
    if pending_operationalizations is None and pending_operationalizations_present is None:
        pending_operationalizations, pending_operationalizations_present = load_pending_operationalizations(
            DEFAULT_CATALOG_DIR
        )
    pending_errors: list[str] = []
    pending_entries: dict[str, str] = {}
    pending_decision: dict[str, Any] = {
        "file": PENDING_OPERATIONALIZATIONS_FILE,
        "present": bool(pending_operationalizations_present),
        "schema": None,
        "decision_note": None,
        "decided_on": None,
    }
    if pending_operationalizations_present:
        raw = pending_operationalizations
        if not isinstance(raw, dict) or raw.get("__invalid__"):
            pending_errors.append(f"{PENDING_OPERATIONALIZATIONS_FILE}: JSON inválido ou esperado objeto JSON.")
        else:
            pending_decision["schema"] = raw.get("schema")
            pending_decision["decision_note"] = raw.get("decision_note")
            pending_decision["decided_on"] = raw.get("decided_on")
            if raw.get("schema") != PENDING_OPERATIONALIZATIONS_SCHEMA:
                pending_errors.append(
                    f"{PENDING_OPERATIONALIZATIONS_FILE}: esquema inesperado "
                    f"(esperado '{PENDING_OPERATIONALIZATIONS_SCHEMA}')."
                )
            if not _is_valid_iso_date(raw.get("decided_on")):
                pending_errors.append(
                    f"{PENDING_OPERATIONALIZATIONS_FILE}: decided_on inválido (esperado YYYY-MM-DD)."
                )
            entries = raw.get("entries")
            if not isinstance(entries, list):
                pending_errors.append(f"{PENDING_OPERATIONALIZATIONS_FILE}: entries deve ser lista.")
            else:
                for eidx, entry in enumerate(entries):
                    if not isinstance(entry, dict):
                        pending_errors.append(
                            f"{PENDING_OPERATIONALIZATIONS_FILE} entries[{eidx}]: entrada não é objeto JSON."
                        )
                        continue
                    iid = str(entry.get("indicator_id", "")).strip()
                    reason = str(entry.get("reason", "")).strip()
                    if not iid or not reason:
                        pending_errors.append(
                            f"{PENDING_OPERATIONALIZATIONS_FILE} entries[{eidx}]: exige indicator_id e reason."
                        )
                        continue
                    if iid in pending_entries:
                        pending_errors.append(
                            f"{PENDING_OPERATIONALIZATIONS_FILE} entries[{eidx}]: indicador repetido '{iid}'."
                        )
                        continue
                    pending_entries[iid] = reason

    pending_with_status: list[dict[str, Any]] = []
    intentional_pending: list[dict[str, Any]] = []
    unreviewed_pending: list[dict[str, Any]] = []
    for nid in indicators_without_operationalization:
        if nid in pending_entries:
            item = {
                "indicator_id": nid,
                "review_status": PENDING_STATUS_INTENTIONAL,
                "reason": pending_entries[nid],
                "decision_note": pending_decision["decision_note"],
                "decided_on": pending_decision["decided_on"],
            }
            intentional_pending.append(item)
        else:
            item = {"indicator_id": nid, "review_status": PENDING_STATUS_UNREVIEWED}
            unreviewed_pending.append(item)
        pending_with_status.append(item)
    unmatched_pending = sorted(set(pending_entries) - set(indicators_without_operationalization))

    guides_audit: dict[str, Any] = {
        "provided": observation_guides is not None,
        "total_guides": 0,
        "indicators_with_complete_guide": 0,
        "indicators_without_guide_count": 0,
        "indicators_with_incomplete_guide_count": 0,
        "orphan_guide_ids_count": 0,
        "indicators_without_guide_sample": [],
        "indicators_with_incomplete_guide": [],
        "orphan_guide_ids": [],
    }
    if observation_guides is not None:
        guide_map = observation_guides.get("indicators", {})
        if not isinstance(guide_map, dict):
            raise ValueError("ontology-observation-guides.json deve conter objeto 'indicators'.")
        guides_audit["total_guides"] = len(guide_map)
        missing_guides: list[str] = []
        incomplete_guides: list[dict[str, Any]] = []
        complete_count = 0
        for nid in indicator_ids:
            g = guide_map.get(nid)
            if not isinstance(g, dict):
                missing_guides.append(nid)
                continue
            missing_fields = [k for k in REQUIRED_GUIDE_FIELDS if not str(g.get(k, "")).strip()]
            if missing_fields:
                incomplete_guides.append({"node_id": nid, "missing_fields": missing_fields})
            else:
                complete_count += 1
        orphan_guides = sorted(gid for gid in guide_map if gid not in latest_node_map)
        guides_audit.update(
            {
                "indicators_with_complete_guide": complete_count,
                "indicators_without_guide_count": len(missing_guides),
                "indicators_with_incomplete_guide_count": len(incomplete_guides),
                "orphan_guide_ids_count": len(orphan_guides),
                "indicators_without_guide_sample": missing_guides[:25],
                "indicators_with_incomplete_guide": incomplete_guides,
                "orphan_guide_ids": orphan_guides,
            }
        )

    # 5. Alinhamento com classes científicas
    classes_audit: dict[str, Any] = {
        "provided": scientific_classes is not None,
        "total_classified_nodes": 0,
        "nodes_without_class_count": 0,
        "orphan_class_entries_count": 0,
        "unknown_class_labels_count": 0,
        "nodes_without_class": [],
        "orphan_class_entries": [],
        "unknown_class_labels": [],
    }
    if scientific_classes is not None:
        cls_labels = set((scientific_classes.get("labels") or {}).keys())
        cls_nodes = scientific_classes.get("nodes", {})
        if not isinstance(cls_nodes, dict):
            raise ValueError("ontology-scientific-classes.json deve conter objeto 'nodes'.")
        missing_cls = sorted(nid for nid in latest_node_map if nid not in cls_nodes)
        orphan_cls = sorted(cid for cid in cls_nodes if cid not in latest_node_map)
        unknown_cls = sorted(
            (
                {"node_id": cid, "class": str(entry.get("class", ""))}
                for cid, entry in cls_nodes.items()
                if isinstance(entry, dict) and cls_labels and str(entry.get("class", "")) not in cls_labels
            ),
            key=lambda item: item["node_id"],
        )
        classes_audit.update(
            {
                "total_classified_nodes": len(cls_nodes),
                "nodes_without_class_count": len(missing_cls),
                "orphan_class_entries_count": len(orphan_cls),
                "unknown_class_labels_count": len(unknown_cls),
                "nodes_without_class": missing_cls,
                "orphan_class_entries": orphan_cls,
                "unknown_class_labels": unknown_cls,
            }
        )

    structural_errors: list[str] = []
    if duplicate_versioned_node_keys:
        structural_errors.append(
            f"{len(duplicate_versioned_node_keys)} chave(s) versionada(s) (id, version) duplicada(s) ou vazia(s)."
        )
    if duplicate_source_ids:
        structural_errors.append(f"{len(duplicate_source_ids)} ID(s) de fonte duplicado(s) ou vazio(s).")
    if dangling_from_edges or dangling_to_edges:
        structural_errors.append(
            f"Integridade referencial de relações: {len(dangling_from_edges)} origem(ns) e {len(dangling_to_edges)} destino(s) inexistentes."
        )
    if self_loop_edges:
        structural_errors.append(f"{len(self_loop_edges)} auto-laço(s) detectado(s) em relações.")
    if duplicate_edges:
        structural_errors.append(f"{len(duplicate_edges)} aresta(s) versionada(s) duplicada(s) detectada(s).")
    if dangling_node_source_refs or dangling_relation_source_refs:
        structural_errors.append(
            f"Referências de fonte pendentes: {len(dangling_node_source_refs)} em nós e {len(dangling_relation_source_refs)} em relações."
        )
    if classes_audit["orphan_class_entries_count"] > 0 or classes_audit["unknown_class_labels_count"] > 0:
        structural_errors.append("Inconsistência em ontology-scientific-classes.json (órfãos ou classes desconhecidas).")
    if guides_audit["orphan_guide_ids_count"] > 0 or guides_audit["indicators_with_incomplete_guide_count"] > 0:
        structural_errors.append("Inconsistência em ontology-observation-guides.json (órfãos ou campos obrigatórios vazios).")
    structural_errors.extend(pending_errors)

    payload: dict[str, Any] = {
        "schema": SCHEMA_ID,
        "version": SCHEMA_VERSION,
        "ontology_release": str(ontology.get("release", "")),
        "ontology_schema_version": str(ontology.get("schema_version", "")),
        "abstention_statement": ABSTENTION_STATEMENT,
        "summary": {
            "total_node_entries": len(nodes),
            "unique_node_ids": len(latest_node_map),
            "multi_version_node_ids_count": len(multi_version_node_ids),
            "total_relations": len(relations),
            "total_sources": len(sources),
            "total_indicators": len(indicator_ids),
            "duplicate_versioned_node_keys_count": len(duplicate_versioned_node_keys),
            "normalized_id_collisions_count": len(normalized_id_collisions),
            "normalized_label_collisions_count": len(normalized_label_collisions),
            "dangling_edges_count": len(dangling_from_edges) + len(dangling_to_edges),
            "self_loop_edges_count": len(self_loop_edges),
            "duplicate_edges_count": len(duplicate_edges),
            "dangling_source_refs_count": len(dangling_node_source_refs) + len(dangling_relation_source_refs),
            "indicators_without_operationalization_count": len(indicators_without_operationalization),
            "intentional_pending_operationalizations_count": len(intentional_pending),
            "unreviewed_indicators_without_operationalization_count": len(unreviewed_pending),
            "structural_integrity_valid": len(structural_errors) == 0,
            "structural_errors_count": len(structural_errors),
        },
        "counts_by_kind": dict(sorted(kind_counts.items())),
        "counts_by_status": dict(sorted(status_counts.items())),
        "counts_by_predicate": dict(sorted(predicate_counts.items())),
        "deduplication": {
            "duplicate_versioned_node_keys": duplicate_versioned_node_keys,
            "multi_version_node_ids": multi_version_node_ids,
            "duplicate_source_ids": duplicate_source_ids,
            "normalized_id_collisions": normalized_id_collisions,
            "normalized_label_collisions_within_kind": normalized_label_collisions,
        },
        "graph_integrity": {
            "missing_label_ids": sorted(missing_label_ids),
            "missing_kind_ids": sorted(missing_kind_ids),
            "dangling_from_edges": dangling_from_edges,
            "dangling_to_edges": dangling_to_edges,
            "self_loop_edges": self_loop_edges,
            "duplicate_edges": duplicate_edges,
            "dangling_node_source_refs": dangling_node_source_refs,
            "dangling_relation_source_refs": dangling_relation_source_refs,
        },
        "indicator_completeness": {
            "total_indicators": len(indicator_ids),
            "indicators_without_operationalization_count": len(indicators_without_operationalization),
            "indicators_without_operationalization_sample": indicators_without_operationalization[:25],
            "indicators_without_operationalization_with_review_status": pending_with_status[:25],
            "intentional_pending_operationalizations_count": len(intentional_pending),
            "intentional_pending_operationalizations": intentional_pending,
            "unreviewed_indicators_without_operationalization_count": len(unreviewed_pending),
            "unreviewed_indicators_without_operationalization": unreviewed_pending,
            "intentional_pending_operationalizations_registry": {
                **pending_decision,
                "entries_count": len(pending_entries),
                "unmatched_entries": unmatched_pending,
            },
        },
        "scientific_classes_alignment": classes_audit,
        "observation_guides_alignment": guides_audit,
        "structural_errors": structural_errors,
    }
    payload["audit_sha256"] = _sha256_hex(_canonical_json_bytes(payload))
    return payload


def render_html_report(report: dict[str, Any]) -> str:
    esc = html.escape
    s = report["summary"]
    status_txt = (
        "Íntegro (0 erros estruturais)"
        if s["structural_integrity_valid"]
        else f"Inconsistências ({s['structural_errors_count']})"
    )
    kind_rows = "".join(
        f"<tr><td><code>{esc(k)}</code></td><td>{v}</td></tr>"
        for k, v in report["counts_by_kind"].items()
    )
    pred_rows = "".join(
        f"<tr><td><code>{esc(k)}</code></td><td>{v}</td></tr>"
        for k, v in report["counts_by_predicate"].items()
    )
    err_items = (
        "".join(f"<li>{esc(e)}</li>" for e in report["structural_errors"])
        or "<li>Nenhum erro estrutural detectado.</li>"
    )
    cls = report["scientific_classes_alignment"]
    guides = report["observation_guides_alignment"]
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Auditoria de Integridade Estrutural e Deduplicação da Ontologia HIRS</title>
<style>
body {{ font-family: system-ui, -apple-system, sans-serif; margin: 1.5rem; color: #1a202c; line-height: 1.5; }}
h1, h2 {{ color: #102a43; }}
.grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.75rem; margin: 1rem 0; }}
.card {{ border: 1px solid #cbd5e0; border-radius: 6px; padding: 0.75rem; background: #f8fafc; }}
table {{ border-collapse: collapse; width: 100%; margin: 0.75rem 0; }}
th, td {{ border: 1px solid #cbd5e0; padding: 0.45rem 0.6rem; text-align: left; }}
th {{ background: #edf2f7; }}
code {{ font-family: ui-monospace, SFMono-Regular, monospace; word-break: break-all; }}
.abstention {{ border-left: 4px solid #2b6cb0; background: #ebf8ff; padding: 0.75rem 1rem; margin: 1rem 0; }}
</style>
</head>
<body>
<h1>Auditoria de Integridade Estrutural e Deduplicação da Ontologia HIRS</h1>
<p><strong>Esquema:</strong> <code>{esc(report['schema'])}</code> | <strong>Edição da ontologia:</strong> <code>{esc(report['ontology_release'])}</code> | <strong>Estado:</strong> {esc(status_txt)}</p>
<p><strong>audit_sha256:</strong> <code>{esc(report['audit_sha256'])}</code></p>
<div class="abstention">{esc(report['abstention_statement'])}</div>
<div class="grid">
  <div class="card"><div>Nós únicos / entradas versionadas</div><strong>{s['unique_node_ids']} / {s['total_node_entries']}</strong></div>
  <div class="card"><div>IDs com múltiplas versões</div><strong>{s['multi_version_node_ids_count']}</strong></div>
  <div class="card"><div>Relações</div><strong>{s['total_relations']}</strong></div>
  <div class="card"><div>Fontes</div><strong>{s['total_sources']}</strong></div>
  <div class="card"><div>Indicadores</div><strong>{s['total_indicators']}</strong></div>
  <div class="card"><div>Chaves (id, version) duplicadas</div><strong>{s['duplicate_versioned_node_keys_count']}</strong></div>
  <div class="card"><div>Colisões lexicais (rótulo/tipo)</div><strong>{s['normalized_label_collisions_count']}</strong></div>
  <div class="card"><div>Arestas pendentes / duplicadas</div><strong>{s['dangling_edges_count']} / {s['duplicate_edges_count']}</strong></div>
  <div class="card"><div>Guias completos / sem guia</div><strong>{guides['indicators_with_complete_guide']} / {guides['indicators_without_guide_count']}</strong></div>
  <div class="card"><div>Nós sem classe científica</div><strong>{cls['nodes_without_class_count']}</strong></div>
  <div class="card"><div>Indicadores sem operacionalização (intencionais / não revisados)</div><strong>{s['indicators_without_operationalization_count']} ({s['intentional_pending_operationalizations_count']} / {s['unreviewed_indicators_without_operationalization_count']})</strong></div>
</div>
<h2>Erros estruturais</h2>
<ul>{err_items}</ul>
<h2>Contagens por tipo de nó</h2>
<table><thead><tr><th>Tipo</th><th>Quantidade</th></tr></thead><tbody>{kind_rows}</tbody></table>
<h2>Contagens por predicado</h2>
<table><thead><tr><th>Predicado</th><th>Quantidade</th></tr></thead><tbody>{pred_rows}</tbody></table>
</body>
</html>
"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Auditoria determinística de integridade estrutural e deduplicação da ontologia HIRS."
    )
    parser.add_argument("--ontology", type=Path, default=Path("catalog/ontology.json"))
    parser.add_argument("--classes", type=Path, default=Path("catalog/ontology-scientific-classes.json"))
    parser.add_argument("--guides", type=Path, default=Path("catalog/ontology-observation-guides.json"))
    parser.add_argument("--no-classes", action="store_true", help="Omitir verificação de classes científicas.")
    parser.add_argument("--no-guides", action="store_true", help="Omitir verificação de guias de observação.")
    parser.add_argument("--json", action="store_true", help="Imprimir relatório JSON completo em stdout.")
    parser.add_argument("--html-report", type=Path, help="Gravar relatório HTML autocontido.")
    args = parser.parse_args(argv)

    ont = _load_json(args.ontology)
    cls = None if args.no_classes or not args.classes.exists() else _load_json(args.classes)
    guides = None if args.no_guides or not args.guides.exists() else _load_json(args.guides)

    report = audit_ontology_integrity(ont, scientific_classes=cls, observation_guides=guides)
    if args.html_report:
        args.html_report.write_text(render_html_report(report), encoding="utf-8")

    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        s = report["summary"]
        print(
            f"Ontologia {report['ontology_release']}: {s['unique_node_ids']} nós únicos "
            f"({s['total_node_entries']} entradas versionadas), "
            f"{s['total_relations']} relações, {s['total_indicators']} indicadores, "
            f"erros_estruturais={s['structural_errors_count']}, "
            f"colisoes_rotulo={s['normalized_label_collisions_count']}, "
        f"sem_operacionalizacao={s['indicators_without_operationalization_count']} "
        f"(intencionais={s['intentional_pending_operationalizations_count']}, "
        f"nao_revisados={s['unreviewed_indicators_without_operationalization_count']}), "
            f"audit_sha256={report['audit_sha256']}"
        )
    return 0 if report["summary"]["structural_integrity_valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
