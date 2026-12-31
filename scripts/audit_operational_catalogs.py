#!/usr/bin/env python3
"""Auditoria determinística estrutural e referencial dos catálogos operacionais do HIRS Ultra.

Cobre de forma 100% offline e reproduzível os 14 catálogos operacionais restantes:
- Família SKAE: skae-instruments.json, skae-lineage.json, skae-expansion.json, skae-ota.json
- Família de estímulos e variantes HMAA: hmaa-binary-stimuli.json, hmaa-guide-family.json,
  hmaa-prior-list-intrusion.json, hmaa-simple-cue.json, hmaa-spatial-reordering.json,
  hmaa-verbal-interference.json, hmaa-visual-structure.json
- Apoio operacional e curadoria: curriculum.json, curation.json, questionnaire.json

Princípios preservados:
- Dados estritamente sintéticos e catálogos versionados locais; zero rede externa.
- Saídas estritamente descritivas (contagens inteiras, referências cruzadas e SHA-256).
- Abstenção explícita de inferência conceitual, conjunta ou clínica.
- Nenhuma modificação automática de conteúdo editorial dos catálogos.
- Exclusão estrutural de personal_entries.narrative e personal_profile.alias.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import html
import io
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

OPERATIONAL_CATALOG_AUDIT_SCHEMA = "hirs-ultra.analysis.operational-catalogs-audit/v1"
OPERATIONAL_CATALOG_ABSTENTION = (
    "Auditoria determinística estritamente descritiva de integridade estrutural e referencial "
    "dos 14 catálogos operacionais do HIRS Ultra (família SKAE, família de estímulos/variantes "
    "HMAA, currículo, curadoria e questionário). Registra exclusivamente contagens inteiras, "
    "referências cruzadas e digests SHA-256 canônicos; não produz escores psicométricos, "
    "índices de qualidade, rankings, fusões editoriais automáticas ou inferência clínica."
)

OPERATIONAL_CATALOG_SPECS: tuple[tuple[str, str], ...] = (
    ("skae-instruments.json", "skae"),
    ("skae-lineage.json", "skae"),
    ("skae-expansion.json", "skae"),
    ("skae-ota.json", "skae"),
    ("hmaa-binary-stimuli.json", "hmaa_stimuli"),
    ("hmaa-guide-family.json", "hmaa_stimuli"),
    ("hmaa-prior-list-intrusion.json", "hmaa_stimuli"),
    ("hmaa-simple-cue.json", "hmaa_stimuli"),
    ("hmaa-spatial-reordering.json", "hmaa_stimuli"),
    ("hmaa-verbal-interference.json", "hmaa_stimuli"),
    ("hmaa-visual-structure.json", "hmaa_stimuli"),
    ("curriculum.json", "operational_support"),
    ("curation.json", "operational_support"),
    ("questionnaire.json", "operational_support"),
)


def _canonical_json_bytes(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _file_sha256(path: Path) -> str:
    return _sha256_hex(path.read_bytes())


def _load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def _extract_ontology_info(catalog_dir: Path) -> tuple[str | None, set[str]]:
    ont_path = catalog_dir / "ontology.json"
    if not ont_path.exists():
        return None, set()
    ont = _load_json(ont_path)
    release = str(ont.get("release", "")).strip() or None if isinstance(ont, dict) else None
    node_ids: set[str] = set()
    if isinstance(ont, dict) and isinstance(ont.get("nodes"), list):
        for node in ont["nodes"]:
            if isinstance(node, dict) and isinstance(node.get("id"), str) and node["id"].strip():
                node_ids.add(node["id"].strip())
    return release, node_ids


def _extract_known_indicators(catalog_dir: Path, ontology_nodes: set[str]) -> set[str]:
    known = set(ontology_nodes)
    dpe_path = catalog_dir / "dpe-indicator-fields.json"
    if dpe_path.exists():
        raw = _load_json(dpe_path)
        if isinstance(raw, dict):
            indicators = raw.get("indicators")
            if isinstance(indicators, dict):
                known.update(k.strip() for k in indicators if isinstance(k, str) and k.strip())
            elif isinstance(indicators, list):
                for item in indicators:
                    if isinstance(item, dict) and isinstance(item.get("id"), str) and item["id"].strip():
                        known.add(item["id"].strip())
    hmaa_path = catalog_dir / "hmaa-protocols.json"
    if hmaa_path.exists():
        raw = _load_json(hmaa_path)
        if isinstance(raw, dict) and isinstance(raw.get("activities"), list):
            for act in raw["activities"]:
                if isinstance(act, dict):
                    for key in ("indicator", "id"):
                        val = act.get(key)
                        if isinstance(val, str) and val.strip():
                            known.add(val.strip())
    return known


def _audit_candidate_list(
    filename: str,
    raw: Any,
    ontology_nodes: set[str],
    structural_errors: list[dict[str, Any]],
) -> dict[str, Any]:
    if not isinstance(raw, dict) or not isinstance(raw.get("candidates"), list):
        structural_errors.append({
            "catalog": filename,
            "code": "invalid_candidates_root",
            "message": f"{filename} deve ser objeto JSON com lista 'candidates'.",
        })
        return {
            "version": None,
            "candidates_total": 0,
            "duplicate_ids": [],
            "status_counts": {},
            "dangling_ontology_refs": [],
        }

    version = str(raw.get("version", "")).strip() or None
    candidates = raw["candidates"]
    seen_ids: Counter[str] = Counter()
    status_counts: Counter[str] = Counter()
    dangling_refs: set[str] = set()

    for idx, item in enumerate(candidates):
        if not isinstance(item, dict):
            structural_errors.append({
                "catalog": filename,
                "code": "invalid_candidate_entry",
                "index": idx,
                "message": f"Entrada #{idx} em {filename} não é objeto JSON.",
            })
            continue
        cid = item.get("id")
        if not isinstance(cid, str) or not cid.strip():
            structural_errors.append({
                "catalog": filename,
                "code": "missing_candidate_id",
                "index": idx,
                "message": f"Entrada #{idx} em {filename} sem 'id' não vazio.",
            })
        else:
            seen_ids[cid.strip()] += 1
        status = item.get("status")
        if isinstance(status, str) and status.strip():
            status_counts[status.strip()] += 1
        construct_ids = item.get("construct_ids")
        if isinstance(construct_ids, list) and ontology_nodes:
            for ref in construct_ids:
                if isinstance(ref, str) and ref.strip() and ref.strip() not in ontology_nodes:
                    dangling_refs.add(ref.strip())

    duplicates = sorted(k for k, v in seen_ids.items() if v > 1)
    return {
        "version": version,
        "candidates_total": len(candidates),
        "duplicate_ids": duplicates,
        "status_counts": dict(sorted(status_counts.items())),
        "dangling_ontology_refs": sorted(dangling_refs),
    }


def _audit_skae_lineage(
    raw: Any,
    structural_errors: list[dict[str, Any]],
) -> dict[str, Any]:
    if not isinstance(raw, dict) or not isinstance(raw.get("identities"), dict) or not isinstance(raw.get("records"), dict):
        structural_errors.append({
            "catalog": "skae-lineage.json",
            "code": "invalid_lineage_root",
            "message": "skae-lineage.json deve ser objeto JSON com dicionários 'identities' e 'records'.",
        })
        return {
            "version": None,
            "identities_total": 0,
            "records_total": 0,
            "dangling_identity_refs": [],
        }

    identities = raw["identities"]
    records = raw["records"]
    identity_keys = set(identities.keys())
    dangling_identity_refs: set[str] = set()

    for rec_id, rec in records.items():
        if not isinstance(rec, dict):
            structural_errors.append({
                "catalog": "skae-lineage.json",
                "code": "invalid_lineage_record",
                "record_id": str(rec_id),
                "message": f"Registro '{rec_id}' em skae-lineage.json não é objeto JSON.",
            })
            continue
        target_id = rec.get("identity_id") or rec.get("identity")
        if isinstance(target_id, str) and target_id.strip() and target_id.strip() not in identity_keys:
            dangling_identity_refs.add(f"{rec_id}->{target_id.strip()}")

    return {
        "version": str(raw.get("version", "")).strip() or None,
        "identities_total": len(identities),
        "records_total": len(records),
        "dangling_identity_refs": sorted(dangling_identity_refs),
    }


def _audit_hmaa_stimuli(
    catalog_dir: Path,
    ontology_nodes: set[str],
    known_indicators: set[str],
    structural_errors: list[dict[str, Any]],
) -> dict[str, Any]:
    # 1. hmaa-binary-stimuli.json
    binary_tasks_total = 0
    binary_dangling_indicators: set[str] = set()
    bin_path = catalog_dir / "hmaa-binary-stimuli.json"
    if bin_path.exists():
        raw = _load_json(bin_path)
        if isinstance(raw, dict):
            binary_tasks_total = len(raw)
            for task_key, task_obj in raw.items():
                if not isinstance(task_obj, dict):
                    structural_errors.append({
                        "catalog": "hmaa-binary-stimuli.json",
                        "code": "invalid_binary_task",
                        "task": str(task_key),
                        "message": f"Tarefa '{task_key}' em hmaa-binary-stimuli.json não é objeto JSON.",
                    })
                    continue
                ind = task_obj.get("indicator")
                if isinstance(ind, str) and ind.strip() and known_indicators and ind.strip() not in known_indicators:
                    binary_dangling_indicators.add(ind.strip())
        else:
            structural_errors.append({
                "catalog": "hmaa-binary-stimuli.json",
                "code": "invalid_root",
                "message": "hmaa-binary-stimuli.json deve ser objeto JSON.",
            })

    # 2. hmaa-guide-family.json
    guide_variants_total = 0
    guide_duplicate_ids: list[str] = []
    guide_dangling_ontology_refs: set[str] = set()
    guide_version: str | None = None
    guide_path = catalog_dir / "hmaa-guide-family.json"
    if guide_path.exists():
        raw = _load_json(guide_path)
        if isinstance(raw, dict) and isinstance(raw.get("variants"), list):
            guide_version = str(raw.get("version", "")).strip() or None
            variants = raw["variants"]
            guide_variants_total = len(variants)
            seen_vids: Counter[str] = Counter()
            for idx, v in enumerate(variants):
                if not isinstance(v, dict):
                    structural_errors.append({
                        "catalog": "hmaa-guide-family.json",
                        "code": "invalid_variant",
                        "index": idx,
                        "message": f"Variante #{idx} em hmaa-guide-family.json não é objeto JSON.",
                    })
                    continue
                vid = v.get("id")
                if not isinstance(vid, str) or not vid.strip():
                    structural_errors.append({
                        "catalog": "hmaa-guide-family.json",
                        "code": "missing_variant_id",
                        "index": idx,
                        "message": f"Variante #{idx} em hmaa-guide-family.json sem 'id'.",
                    })
                else:
                    seen_vids[vid.strip()] += 1
                for ref_key in ("indicator", "characteristic"):
                    ref_val = v.get(ref_key)
                    if isinstance(ref_val, str) and ref_val.strip() and ontology_nodes and ref_val.strip() not in ontology_nodes:
                        guide_dangling_ontology_refs.add(ref_val.strip())
            guide_duplicate_ids = sorted(k for k, c in seen_vids.items() if c > 1)
        else:
            structural_errors.append({
                "catalog": "hmaa-guide-family.json",
                "code": "invalid_root",
                "message": "hmaa-guide-family.json deve ser objeto JSON com lista 'variants'.",
            })

    # 3. Single-protocol stimulus catalogs
    single_catalogs: dict[str, dict[str, Any]] = {}
    single_dangling_indicators: set[str] = set()
    for fname in (
        "hmaa-prior-list-intrusion.json",
        "hmaa-simple-cue.json",
        "hmaa-spatial-reordering.json",
        "hmaa-verbal-interference.json",
    ):
        fpath = catalog_dir / fname
        if not fpath.exists():
            continue
        raw = _load_json(fpath)
        if not isinstance(raw, dict):
            structural_errors.append({
                "catalog": fname,
                "code": "invalid_root",
                "message": f"{fname} deve ser objeto JSON.",
            })
            continue
        ind = raw.get("indicator")
        ind_str = ind.strip() if isinstance(ind, str) and ind.strip() else None
        if ind_str and known_indicators and ind_str not in known_indicators:
            single_dangling_indicators.add(ind_str)
        trials_val = raw.get("trials")
        trials_count = len(trials_val) if isinstance(trials_val, list) else (int(trials_val) if isinstance(trials_val, int) else 0)
        banks_val = raw.get("banks")
        banks_count = len(banks_val) if isinstance(banks_val, list) else 0
        single_catalogs[fname] = {
            "version": str(raw.get("version", "")).strip() or None,
            "indicator": ind_str,
            "trials_count": trials_count,
            "banks_count": banks_count,
        }

    # 4. hmaa-visual-structure.json
    visual_items_total = 0
    vis_path = catalog_dir / "hmaa-visual-structure.json"
    if vis_path.exists():
        raw = _load_json(vis_path)
        if isinstance(raw, list):
            visual_items_total = len(raw)
        else:
            structural_errors.append({
                "catalog": "hmaa-visual-structure.json",
                "code": "invalid_root",
                "message": "hmaa-visual-structure.json deve ser lista JSON.",
            })

    return {
        "binary_tasks_total": binary_tasks_total,
        "binary_dangling_indicators": sorted(binary_dangling_indicators),
        "guide_family_version": guide_version,
        "guide_variants_total": guide_variants_total,
        "guide_duplicate_ids": guide_duplicate_ids,
        "guide_dangling_ontology_refs": sorted(guide_dangling_ontology_refs),
        "single_protocol_catalogs": single_catalogs,
        "single_dangling_indicators": sorted(single_dangling_indicators),
        "visual_structure_items_total": visual_items_total,
    }


def _audit_operational_support(
    catalog_dir: Path,
    ontology_nodes: set[str],
    structural_errors: list[dict[str, Any]],
) -> dict[str, Any]:
    # 1. curriculum.json
    curriculum_total = 0
    curriculum_duplicates: list[str] = []
    cur_path = catalog_dir / "curriculum.json"
    if cur_path.exists():
        raw = _load_json(cur_path)
        if isinstance(raw, list):
            curriculum_total = len(raw)
            seen_names: Counter[str] = Counter()
            for idx, entry in enumerate(raw):
                if not isinstance(entry, dict) or not isinstance(entry.get("name"), str) or not entry["name"].strip():
                    structural_errors.append({
                        "catalog": "curriculum.json",
                        "code": "invalid_curriculum_entry",
                        "index": idx,
                        "message": f"Entrada #{idx} em curriculum.json sem 'name' não vazio.",
                    })
                else:
                    seen_names[entry["name"].strip()] += 1
            curriculum_duplicates = sorted(k for k, v in seen_names.items() if v > 1)
        else:
            structural_errors.append({
                "catalog": "curriculum.json",
                "code": "invalid_root",
                "message": "curriculum.json deve ser lista JSON.",
            })

    # 2. curation.json
    curation_res = {
        "version": None,
        "candidates_total": 0,
        "duplicate_ids": [],
        "status_counts": {},
        "dangling_ontology_refs": [],
    }
    curation_path = catalog_dir / "curation.json"
    if curation_path.exists():
        curation_res = _audit_candidate_list("curation.json", _load_json(curation_path), ontology_nodes, structural_errors)

    # 3. questionnaire.json
    q_id: str | None = None
    q_version: str | None = None
    q_items_total = 0
    q_duplicate_ids: list[str] = []
    q_path = catalog_dir / "questionnaire.json"
    if q_path.exists():
        raw = _load_json(q_path)
        if isinstance(raw, dict) and isinstance(raw.get("items"), list):
            q_id = str(raw.get("id", "")).strip() or None
            q_version = str(raw.get("version", "")).strip() or None
            items = raw["items"]
            q_items_total = len(items)
            seen_qids: Counter[str] = Counter()
            for idx, item in enumerate(items):
                if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not item["id"].strip():
                    structural_errors.append({
                        "catalog": "questionnaire.json",
                        "code": "invalid_questionnaire_item",
                        "index": idx,
                        "message": f"Item #{idx} em questionnaire.json sem 'id' não vazio.",
                    })
                else:
                    seen_qids[item["id"].strip()] += 1
            q_duplicate_ids = sorted(k for k, v in seen_qids.items() if v > 1)
        else:
            structural_errors.append({
                "catalog": "questionnaire.json",
                "code": "invalid_root",
                "message": "questionnaire.json deve ser objeto JSON com lista 'items'.",
            })

    return {
        "curriculum": {
            "entries_total": curriculum_total,
            "duplicate_names": curriculum_duplicates,
        },
        "curation": curation_res,
        "questionnaire": {
            "id": q_id,
            "version": q_version,
            "items_total": q_items_total,
            "duplicate_ids": q_duplicate_ids,
        },
    }


def audit_operational_catalogs(catalog_dir: Path) -> dict[str, Any]:
    """Executa a auditoria determinística completa dos 14 catálogos operacionais."""
    cat_dir = catalog_dir.resolve()
    ontology_release, ontology_nodes = _extract_ontology_info(cat_dir)
    known_indicators = _extract_known_indicators(cat_dir, ontology_nodes)

    structural_errors: list[dict[str, Any]] = []
    catalog_files: list[dict[str, Any]] = []

    for fname, family in OPERATIONAL_CATALOG_SPECS:
        fpath = cat_dir / fname
        present = fpath.exists()
        if not present:
            structural_errors.append({
                "catalog": fname,
                "code": "missing_catalog_file",
                "message": f"Catálogo operacional ausente: {fname}.",
            })
        catalog_files.append({
            "file": fname,
            "family": family,
            "present": present,
            "sha256": _file_sha256(fpath) if present else None,
        })

    # SKAE family
    skae_instruments = (
        _audit_candidate_list("skae-instruments.json", _load_json(cat_dir / "skae-instruments.json"), ontology_nodes, structural_errors)
        if (cat_dir / "skae-instruments.json").exists()
        else {"version": None, "candidates_total": 0, "duplicate_ids": [], "status_counts": {}, "dangling_ontology_refs": []}
    )
    skae_expansion = (
        _audit_candidate_list("skae-expansion.json", _load_json(cat_dir / "skae-expansion.json"), ontology_nodes, structural_errors)
        if (cat_dir / "skae-expansion.json").exists()
        else {"version": None, "candidates_total": 0, "duplicate_ids": [], "status_counts": {}, "dangling_ontology_refs": []}
    )
    skae_ota = (
        _audit_candidate_list("skae-ota.json", _load_json(cat_dir / "skae-ota.json"), ontology_nodes, structural_errors)
        if (cat_dir / "skae-ota.json").exists()
        else {"version": None, "candidates_total": 0, "duplicate_ids": [], "status_counts": {}, "dangling_ontology_refs": []}
    )
    skae_lineage = (
        _audit_skae_lineage(_load_json(cat_dir / "skae-lineage.json"), structural_errors)
        if (cat_dir / "skae-lineage.json").exists()
        else {"version": None, "identities_total": 0, "records_total": 0, "dangling_identity_refs": []}
    )

    hmaa_stimuli = _audit_hmaa_stimuli(cat_dir, ontology_nodes, known_indicators, structural_errors)
    operational_support = _audit_operational_support(cat_dir, ontology_nodes, structural_errors)

    all_dangling_ontology = sorted(
        set(skae_instruments["dangling_ontology_refs"])
        | set(skae_expansion["dangling_ontology_refs"])
        | set(skae_ota["dangling_ontology_refs"])
        | set(hmaa_stimuli["guide_dangling_ontology_refs"])
        | set(operational_support["curation"]["dangling_ontology_refs"])
    )
    all_dangling_indicators = sorted(
        set(hmaa_stimuli["binary_dangling_indicators"])
        | set(hmaa_stimuli["single_dangling_indicators"])
    )
    duplicate_ids_count = (
        len(skae_instruments["duplicate_ids"])
        + len(skae_expansion["duplicate_ids"])
        + len(skae_ota["duplicate_ids"])
        + len(hmaa_stimuli["guide_duplicate_ids"])
        + len(operational_support["curriculum"]["duplicate_names"])
        + len(operational_support["curation"]["duplicate_ids"])
        + len(operational_support["questionnaire"]["duplicate_ids"])
    )

    skae_candidates_total = (
        skae_instruments["candidates_total"]
        + skae_expansion["candidates_total"]
        + skae_ota["candidates_total"]
    )
    catalogs_present_total = sum(1 for c in catalog_files if c["present"])

    summary = {
        "catalogs_audited_total": len(OPERATIONAL_CATALOG_SPECS),
        "catalogs_present_total": catalogs_present_total,
        "ontology_release": ontology_release,
        "ontology_nodes_indexed": len(ontology_nodes),
        "skae_candidates_total": skae_candidates_total,
        "skae_lineage_identities_total": skae_lineage["identities_total"],
        "skae_lineage_records_total": skae_lineage["records_total"],
        "hmaa_binary_tasks_total": hmaa_stimuli["binary_tasks_total"],
        "hmaa_guide_variants_total": hmaa_stimuli["guide_variants_total"],
        "hmaa_visual_structure_items_total": hmaa_stimuli["visual_structure_items_total"],
        "curation_candidates_total": operational_support["curation"]["candidates_total"],
        "curriculum_entries_total": operational_support["curriculum"]["entries_total"],
        "questionnaire_items_total": operational_support["questionnaire"]["items_total"],
        "dangling_ontology_refs_count": len(all_dangling_ontology),
        "dangling_indicator_refs_count": len(all_dangling_indicators),
        "dangling_lineage_refs_count": len(skae_lineage["dangling_identity_refs"]),
        "duplicate_ids_count": duplicate_ids_count,
        "structural_errors_count": len(structural_errors),
        "structural_integrity_valid": len(structural_errors) == 0 and duplicate_ids_count == 0,
    }

    payload: dict[str, Any] = {
        "schema": OPERATIONAL_CATALOG_AUDIT_SCHEMA,
        "version": "1.0.0",
        "abstention_statement": OPERATIONAL_CATALOG_ABSTENTION,
        "private_fields_excluded": ["personal_entries.narrative", "personal_profile.alias"],
        "catalog_files": catalog_files,
        "summary": summary,
        "skae_audit": {
            "skae_instruments": skae_instruments,
            "skae_expansion": skae_expansion,
            "skae_ota": skae_ota,
            "skae_lineage": skae_lineage,
        },
        "hmaa_stimuli_audit": hmaa_stimuli,
        "operational_support_audit": operational_support,
        "dangling_ontology_refs": all_dangling_ontology,
        "dangling_indicator_refs": all_dangling_indicators,
        "structural_errors": structural_errors,
    }
    payload["audit_sha256"] = _sha256_hex(_canonical_json_bytes(payload))
    return payload


def render_operational_catalogs_html(report: dict[str, Any]) -> str:
    esc = html.escape
    s = report["summary"]
    rows = "".join(
        f"<tr><td>{esc(str(f['file']))}</td><td>{esc(str(f['family']))}</td>"
        f"<td>{'Sim' if f['present'] else 'Não'}</td>"
        f"<td><code>{esc(str(f['sha256'] or '-'))}</code></td></tr>"
        for f in report.get("catalog_files", [])
    )
    return (
        "<!DOCTYPE html><html lang='pt-BR'><head><meta charset='utf-8'>"
        "<title>Auditoria de Catálogos Operacionais — HIRS Ultra</title>"
        "<style>body{font-family:system-ui,sans-serif;max-width:960px;margin:1.5rem auto;padding:0 1rem;color:#111}"
        "table{width:100%;border-collapse:collapse;margin:1rem 0;font-size:.9rem}"
        "th,td{border:1px solid #ccc;padding:.45rem .6rem;text-align:left;word-break:break-word}"
        "th{background:#f3f4f6}.box{border:1px solid #bbb;background:#f9fafb;padding:.75rem 1rem;margin:1rem 0}"
        "code{font-size:.82rem}</style></head><body>"
        "<h1>Auditoria Determinística dos Catálogos Operacionais — HIRS Ultra</h1>"
        f"<p><strong>Esquema:</strong> <code>{esc(str(report.get('schema', '')))}</code> · "
        f"<strong>SHA-256 canônico:</strong> <code>{esc(str(report.get('audit_sha256', '')))}</code></p>"
        f"<div class='box'><strong>Abstenção científica:</strong> {esc(str(report.get('abstention_statement', '')))}</div>"
        "<h2>Resumo descritivo</h2><table><tbody>"
        f"<tr><th>Catálogos auditados / presentes</th><td>{s['catalogs_audited_total']} / {s['catalogs_present_total']}</td></tr>"
        f"<tr><th>Candidatos SKAE (instrumentos + expansão + OTA)</th><td>{s['skae_candidates_total']}</td></tr>"
        f"<tr><th>Linhagem SKAE (identidades / registros)</th><td>{s['skae_lineage_identities_total']} / {s['skae_lineage_records_total']}</td></tr>"
        f"<tr><th>Tarefas HMAA binárias / variantes de guia / estrutura visual</th><td>{s['hmaa_binary_tasks_total']} / {s['hmaa_guide_variants_total']} / {s['hmaa_visual_structure_items_total']}</td></tr>"
        f"<tr><th>Curadoria / Currículo / Questionário</th><td>{s['curation_candidates_total']} / {s['curriculum_entries_total']} / {s['questionnaire_items_total']}</td></tr>"
        f"<tr><th>Nós da ontologia indexados</th><td>{s['ontology_nodes_indexed']}</td></tr>"
        f"<tr><th>Referências ontológicas pendentes / indicadores / linhagem</th><td>{s['dangling_ontology_refs_count']} / {s['dangling_indicator_refs_count']} / {s['dangling_lineage_refs_count']}</td></tr>"
        f"<tr><th>IDs duplicados / erros estruturais</th><td>{s['duplicate_ids_count']} / {s['structural_errors_count']}</td></tr>"
        f"<tr><th>Integridade estrutural válida</th><td>{'Sim' if s['structural_integrity_valid'] else 'Não'}</td></tr>"
        "</tbody></table>"
        "<h2>Proveniência por arquivo</h2>"
        "<table><thead><tr><th>Arquivo</th><th>Família</th><th>Presente</th><th>SHA-256</th></tr></thead>"
        f"<tbody>{rows}</tbody></table></body></html>"
    )


def render_operational_catalogs_csv(report: dict[str, Any]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(["file", "family", "present", "sha256"])
    for f in report.get("catalog_files", []):
        writer.writerow([f["file"], f["family"], "true" if f["present"] else "false", f["sha256"] or ""])
    return buf.getvalue()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Auditoria determinística dos 14 catálogos operacionais do HIRS Ultra."
    )
    parser.add_argument(
        "--catalog-dir",
        type=Path,
        default=REPO_ROOT / "catalog",
        help="Diretório de catálogos (padrão: catalog/).",
    )
    parser.add_argument("--output-json", type=Path, default=None, help="Grava o relatório JSON canônico.")
    parser.add_argument("--output-html", type=Path, default=None, help="Grava o relatório HTML imprimível.")
    parser.add_argument("--output-csv", type=Path, default=None, help="Grava a tabela de proveniência em CSV.")
    parser.add_argument(
        "--check",
        action="store_true",
        help="Retorna código de saída 1 se houver erros estruturais ou IDs duplicados.",
    )
    args = parser.parse_args(argv)

    report = audit_operational_catalogs(args.catalog_dir)
    if args.output_json:
        args.output_json.parent.mkdir(parents=True, exist_ok=True)
        args.output_json.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.output_html:
        args.output_html.parent.mkdir(parents=True, exist_ok=True)
        args.output_html.write_text(render_operational_catalogs_html(report), encoding="utf-8")
    if args.output_csv:
        args.output_csv.parent.mkdir(parents=True, exist_ok=True)
        args.output_csv.write_text(render_operational_catalogs_csv(report), encoding="utf-8")

    s = report["summary"]
    print(
        f"operational-catalogs-audit/v1 | catalogs={s['catalogs_present_total']}/{s['catalogs_audited_total']} | "
        f"skae_candidates={s['skae_candidates_total']} | lineage={s['skae_lineage_identities_total']}/{s['skae_lineage_records_total']} | "
        f"hmaa_binary={s['hmaa_binary_tasks_total']} | hmaa_guides={s['hmaa_guide_variants_total']} | "
        f"curation={s['curation_candidates_total']} | dangling_ont={s['dangling_ontology_refs_count']} | "
        f"dangling_ind={s['dangling_indicator_refs_count']} | dups={s['duplicate_ids_count']} | "
        f"errors={s['structural_errors_count']} | sha256={report['audit_sha256']}"
    )
    if args.check and not s["structural_integrity_valid"]:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
