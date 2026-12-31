#!/usr/bin/env python3
"""Auditoria determinística de estrutura de protocolos, instrumentos e indicadores.

100% offline, biblioteca padrão Python, estritamente descritiva:
- Valida integridade estrutural e referencial entre catalog/registry.json,
  catalog/hmaa-protocols.json, catalog/dpe-indicator-fields.json, catalog/modules.json,
  catalog/questionnaire.json, catalog/ontology.json e catalog/ontology-observation-guides.json.
- NUNCA inventa protocolos, indicadores, escores psicométricos, conversões normativas,
  rankings ou diagnósticos.

Uso:
  python3 scripts/audit_protocols_and_indicators.py [--catalog-dir catalog] [--json] [--html-report out.html]
"""
from __future__ import annotations

import argparse
import hashlib
import html
import json
from collections import Counter
from pathlib import Path
from typing import Any

SCHEMA = "hirs-ultra.analysis.protocol-indicator-audit/v1"
VERSION = "1.0.0"
ABSTENTION_STATEMENT = (
    "Auditoria estritamente descritiva de integridade estrutural e referencial de protocolos, "
    "instrumentos e indicadores catalogados. Não gera escores, índices compostos, confiabilidade, "
    "conversões normativas, tendências, rankings ou inferência clínica."
)
PRIVATE_FIELDS_EXCLUDED = [
    "personal_entries.narrative",
    "personal_profile.alias",
]

ALLOWED_SATEPSI_STATUS = {"nao_consultado", "favoravel", "desfavoravel", "nao_se_aplica", "pendente"}
ALLOWED_BR_VALIDATION_STATUS = {"em_revisao", "validado", "nao_validado", "pendente", "nao_se_aplica"}
ALLOWED_ADMIN_STATUS = {"bloqueado", "autorizado_pesquisa", "restrito", "livre_uso", "em_revisao"}


def _canonical_json_bytes(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def audit_protocols_and_indicators(catalog_dir: Path) -> dict[str, Any]:
    ontology_path = catalog_dir / "ontology.json"
    guides_path = catalog_dir / "ontology-observation-guides.json"
    registry_path = catalog_dir / "registry.json"
    hmaa_path = catalog_dir / "hmaa-protocols.json"
    dpe_path = catalog_dir / "dpe-indicator-fields.json"
    modules_path = catalog_dir / "modules.json"
    questionnaire_path = catalog_dir / "questionnaire.json"

    structural_errors: list[str] = []

    ontology = _load_json(ontology_path) if ontology_path.is_file() else {"nodes": []}
    all_node_ids: set[str] = set()
    indicator_node_ids: set[str] = set()
    for node in ontology.get("nodes", []) or []:
        nid = str(node.get("id", "")).strip()
        if nid:
            all_node_ids.add(nid)
            if node.get("kind") == "indicador":
                indicator_node_ids.add(nid)

    guides_raw = _load_json(guides_path) if guides_path.is_file() else {}
    guide_indicator_ids: set[str] = set()
    if isinstance(guides_raw, dict):
        guide_list = guides_raw.get("guides", []) or []
        if isinstance(guide_list, list):
            for g in guide_list:
                if isinstance(g, dict) and g.get("indicator_id"):
                    guide_indicator_ids.add(str(g["indicator_id"]).strip())
        elif isinstance(guides_raw.get("guides"), dict):
            guide_indicator_ids.update(str(k).strip() for k in guides_raw["guides"].keys())
        else:
            for k in guides_raw.keys():
                if k not in ("version", "schema", "schema_version"):
                    guide_indicator_ids.add(str(k).strip())

    # 1. Registry (instruments)
    registry = _load_json(registry_path) if registry_path.is_file() else {"instruments": []}
    instruments = registry.get("instruments", []) or []
    seen_inst_keys: set[tuple[str, str]] = set()
    duplicate_inst_keys: list[dict[str, str]] = []
    dangling_construct_refs: list[dict[str, str]] = []
    missing_inst_fields: list[dict[str, Any]] = []
    admin_status_counts: Counter[str] = Counter()
    satepsi_status_counts: Counter[str] = Counter()
    br_val_status_counts: Counter[str] = Counter()

    for idx, inst in enumerate(instruments):
        iid = str(inst.get("id", "")).strip()
        ver = str(inst.get("version", "")).strip()
        name = str(inst.get("name", "")).strip()
        key = (iid, ver)
        if key in seen_inst_keys:
            duplicate_inst_keys.append({"id": iid, "version": ver})
            structural_errors.append(f"registry.json: chave duplicada ({iid}, {ver}).")
        seen_inst_keys.add(key)

        missing = [f for f in ("id", "version", "name", "license", "language") if not str(inst.get(f, "")).strip()]
        if missing:
            missing_inst_fields.append({"index": idx, "id": iid, "missing": missing})
            structural_errors.append(f"registry.json[{idx}] ({iid or 'sem-id'}): campos ausentes {', '.join(missing)}.")

        for cid in inst.get("construct_ids", []) or []:
            cid_s = str(cid).strip()
            if cid_s and cid_s not in all_node_ids:
                dangling_construct_refs.append({"instrument_id": iid, "construct_id": cid_s})
                structural_errors.append(
                    f"registry.json instrumento '{iid}': construct_id '{cid_s}' não existe em catalog/ontology.json."
                )

        admin_st = str((inst.get("administration") or {}).get("status", "")).strip()
        satepsi_st = str((inst.get("satepsi") or {}).get("status", "")).strip()
        br_st = str((inst.get("brazilian_validation") or {}).get("status", "")).strip()
        admin_status_counts[admin_st or "ausente"] += 1
        satepsi_status_counts[satepsi_st or "ausente"] += 1
        br_val_status_counts[br_st or "ausente"] += 1

    # 2. HMAA Protocols
    hmaa = _load_json(hmaa_path) if hmaa_path.is_file() else {"activities": []}
    activities = hmaa.get("activities", []) or []
    seen_proto_ids: set[str] = set()
    duplicate_proto_ids: list[str] = []
    dangling_proto_atlas_nodes: list[dict[str, str]] = []
    invalid_proto_entries: list[dict[str, Any]] = []
    proto_method_counts: Counter[str] = Counter()
    proto_eligibility_counts: Counter[str] = Counter()
    proto_execution_mode_counts: Counter[str] = Counter()

    for idx, act in enumerate(activities):
        aid = str(act.get("id", "")).strip()
        if aid in seen_proto_ids:
            duplicate_proto_ids.append(aid)
            structural_errors.append(f"hmaa-protocols.json: id duplicado '{aid}'.")
        if aid:
            seen_proto_ids.add(aid)

        issues: list[str] = []
        for req in ("id", "title", "route", "instruction", "method", "scope"):
            if not str(act.get(req, "")).strip():
                issues.append(f"{req} vazio")
        if not isinstance(act.get("minutes"), (int, float)) or act["minutes"] <= 0:
            issues.append("minutes deve ser > 0")
        if not isinstance(act.get("level"), int) or act["level"] < 1:
            issues.append("level deve ser inteiro >= 1")
        if not isinstance(act.get("effort"), int) or act["effort"] < 1:
            issues.append("effort deve ser inteiro >= 1")

        proto = act.get("protocol") or {}
        atlas_node = str(proto.get("atlas_node", "")).strip()
        if not atlas_node:
            issues.append("protocol.atlas_node vazio")
        elif atlas_node not in all_node_ids:
            dangling_proto_atlas_nodes.append({"activity_id": aid, "atlas_node": atlas_node})
            structural_errors.append(
                f"hmaa-protocols.json atividade '{aid}': atlas_node '{atlas_node}' não existe em catalog/ontology.json."
            )
        for preq in ("purpose", "completion", "limitation", "consent"):
            if not str(proto.get(preq, "")).strip():
                issues.append(f"protocol.{preq} vazio")

        if issues:
            invalid_proto_entries.append({"index": idx, "id": aid, "issues": issues})
            structural_errors.append(f"hmaa-protocols.json[{idx}] ({aid or 'sem-id'}): {', '.join(issues)}.")

        proto_method_counts[str(act.get("method", "ausente")).strip() or "ausente"] += 1
        proto_eligibility_counts[str(act.get("eligibility", "ausente")).strip() or "ausente"] += 1
        exec_mode = str((proto.get("execution") or {}).get("mode", "ausente")).strip() or "ausente"
        proto_execution_mode_counts[exec_mode] += 1

    # 3. DPE indicator fields
    dpe = _load_json(dpe_path) if dpe_path.is_file() else {"fields": {}}
    dpe_fields = dpe.get("fields", {}) or {}
    dangling_dpe_indicators: list[dict[str, str]] = []
    dpe_indicators_without_guide: list[str] = []
    dpe_version = str(dpe.get("extractor_version", "")).strip()
    if not dpe_version:
        structural_errors.append("dpe-indicator-fields.json: extractor_version ausente.")
    for field_name, ind_id in sorted(dpe_fields.items()):
        ind_s = str(ind_id).strip()
        if ind_s not in indicator_node_ids:
            dangling_dpe_indicators.append({"field": field_name, "indicator_id": ind_s})
            structural_errors.append(
                f"dpe-indicator-fields.json campo '{field_name}': indicador '{ind_s}' não encontrado como kind='indicador' na ontologia."
            )
        if guide_indicator_ids and ind_s not in guide_indicator_ids:
            dpe_indicators_without_guide.append(ind_s)

    # 4. Modules
    modules = _load_json(modules_path) if modules_path.is_file() else []
    seen_module_ids: set[str] = set()
    duplicate_module_ids: list[str] = []
    invalid_modules: list[dict[str, Any]] = []
    module_stage_counts: Counter[str] = Counter()
    for idx, mod in enumerate(modules if isinstance(modules, list) else []):
        mid = str(mod.get("id", "")).strip()
        if mid in seen_module_ids:
            duplicate_module_ids.append(mid)
            structural_errors.append(f"modules.json: id duplicado '{mid}'.")
        if mid:
            seen_module_ids.add(mid)
        missing = [f for f in ("id", "name", "stage", "scope") if not str(mod.get(f, "")).strip()]
        if missing:
            invalid_modules.append({"index": idx, "id": mid, "missing": missing})
            structural_errors.append(f"modules.json[{idx}]: campos ausentes {', '.join(missing)}.")
        module_stage_counts[str(mod.get("stage", "ausente")).strip() or "ausente"] += 1

    # 5. Questionnaire (synthetic task)
    questionnaire = _load_json(questionnaire_path) if questionnaire_path.is_file() else {"items": []}
    q_items = questionnaire.get("items", []) or []
    seen_q_ids: set[str] = set()
    duplicate_q_ids: list[str] = []
    invalid_q_items: list[dict[str, Any]] = []
    if not str(questionnaire.get("id", "")).strip() or not str(questionnaire.get("instruction", "")).strip():
        structural_errors.append("questionnaire.json: id ou instruction ausente.")
    for idx, item in enumerate(q_items):
        qid = str(item.get("id", "")).strip()
        if qid in seen_q_ids:
            duplicate_q_ids.append(qid)
            structural_errors.append(f"questionnaire.json: item id duplicado '{qid}'.")
        if qid:
            seen_q_ids.add(qid)
        opts = item.get("options") or []
        shapes = item.get("shapes") or []
        if not qid or not isinstance(opts, list) or len(opts) < 2 or not isinstance(shapes, list) or not shapes:
            invalid_q_items.append({"index": idx, "id": qid})
            structural_errors.append(f"questionnaire.json item[{idx}] ({qid or 'sem-id'}): estrutura incompleta.")

    payload: dict[str, Any] = {
        "schema": SCHEMA,
        "version": VERSION,
        "abstention_statement": ABSTENTION_STATEMENT,
        "private_fields_excluded": list(PRIVATE_FIELDS_EXCLUDED),
        "summary": {
            "ontology_nodes_indexed": len(all_node_ids),
            "ontology_indicators_indexed": len(indicator_node_ids),
            "registry_instruments_total": len(instruments),
            "registry_dangling_construct_refs_count": len(dangling_construct_refs),
            "hmaa_protocols_version": str(hmaa.get("version", "")).strip(),
            "hmaa_activities_total": len(activities),
            "hmaa_dangling_atlas_nodes_count": len(dangling_proto_atlas_nodes),
            "dpe_extractor_version": dpe_version,
            "dpe_indicator_fields_total": len(dpe_fields),
            "dpe_dangling_indicators_count": len(dangling_dpe_indicators),
            "modules_total": len(modules) if isinstance(modules, list) else 0,
            "questionnaire_items_total": len(q_items),
            "structural_integrity_valid": len(structural_errors) == 0,
            "structural_errors_count": len(structural_errors),
        },
        "registry_audit": {
            "duplicate_keys": duplicate_inst_keys,
            "missing_fields": missing_inst_fields,
            "dangling_construct_refs": dangling_construct_refs,
            "counts_by_administration_status": dict(sorted(admin_status_counts.items())),
            "counts_by_satepsi_status": dict(sorted(satepsi_status_counts.items())),
            "counts_by_brazilian_validation_status": dict(sorted(br_val_status_counts.items())),
        },
        "hmaa_protocols_audit": {
            "duplicate_ids": sorted(set(duplicate_proto_ids)),
            "invalid_entries": invalid_proto_entries,
            "dangling_atlas_nodes": dangling_proto_atlas_nodes,
            "counts_by_method": dict(sorted(proto_method_counts.items())),
            "counts_by_eligibility": dict(sorted(proto_eligibility_counts.items())),
            "counts_by_execution_mode": dict(sorted(proto_execution_mode_counts.items())),
        },
        "dpe_indicators_audit": {
            "dangling_indicators": dangling_dpe_indicators,
            "indicators_without_observation_guide": sorted(set(dpe_indicators_without_guide)),
        },
        "modules_audit": {
            "duplicate_ids": sorted(set(duplicate_module_ids)),
            "invalid_entries": invalid_modules,
            "counts_by_stage": dict(sorted(module_stage_counts.items())),
        },
        "questionnaire_audit": {
            "id": str(questionnaire.get("id", "")).strip(),
            "version": str(questionnaire.get("version", "")).strip(),
            "duplicate_item_ids": sorted(set(duplicate_q_ids)),
            "invalid_items": invalid_q_items,
        },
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
    method_rows = "".join(
        f"<tr><td><code>{esc(k)}</code></td><td>{v}</td></tr>"
        for k, v in report["hmaa_protocols_audit"]["counts_by_method"].items()
    )
    err_items = (
        "".join(f"<li>{esc(e)}</li>" for e in report["structural_errors"])
        or "<li>Nenhum erro estrutural detectado.</li>"
    )
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Auditoria de Protocolos, Instrumentos e Indicadores — HIRS Ultra</title>
<style>
  body {{ font-family: system-ui, -apple-system, sans-serif; margin: 1.5rem; color: #1b2430; background: #fff; line-height: 1.5; }}
  h1, h2 {{ color: #102a43; }}
  .box {{ border: 1px solid #d9e2ec; border-radius: 8px; padding: 1rem; margin: 1rem 0; background: #f8fafc; }}
  .ok {{ color: #166534; font-weight: 600; }}
  .fail {{ color: #991b1b; font-weight: 600; }}
  table {{ border-collapse: collapse; width: 100%; margin: 0.75rem 0; font-size: 0.92rem; }}
  th, td {{ border: 1px solid #d9e2ec; padding: 0.45rem 0.6rem; text-align: left; vertical-align: top; word-break: break-word; }}
  th {{ background: #f0f4f8; }}
  code {{ font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.88em; }}
</style>
</head>
<body>
<h1>Auditoria Determinística de Protocolos, Instrumentos e Indicadores (HIRS Ultra)</h1>
<div class="box">
  <p><strong>Esquema:</strong> <code>{esc(report['schema'])}</code> (v{esc(report['version'])})</p>
  <p><strong>Estado estrutural:</strong> <span class="{'ok' if s['structural_integrity_valid'] else 'fail'}">{esc(status_txt)}</span></p>
  <p><strong>SHA-256 canônico:</strong> <code>{esc(report['audit_sha256'])}</code></p>
  <p><strong>Abstenção científica:</strong> {esc(report['abstention_statement'])}</p>
  <p><strong>Campos privados excluídos:</strong> <code>{esc(', '.join(report['private_fields_excluded']))}</code></p>
</div>
<h2>Resumo descritivo</h2>
<table>
  <thead><tr><th>Catálogo / dimensão</th><th>Contagem</th></tr></thead>
  <tbody>
    <tr><td>Nós / indicadores indexados na ontologia</td><td>{s['ontology_nodes_indexed']} / {s['ontology_indicators_indexed']}</td></tr>
    <tr><td>Instrumentos em <code>catalog/registry.json</code></td><td>{s['registry_instruments_total']} (constructos pendentes: {s['registry_dangling_construct_refs_count']})</td></tr>
    <tr><td>Protocolos HMAA (v{esc(s['hmaa_protocols_version'])})</td><td>{s['hmaa_activities_total']} (nós atlas pendentes: {s['hmaa_dangling_atlas_nodes_count']})</td></tr>
    <tr><td>Campos indicadores DPE (v{esc(s['dpe_extractor_version'])})</td><td>{s['dpe_indicator_fields_total']} (indicadores pendentes: {s['dpe_dangling_indicators_count']})</td></tr>
    <tr><td>Módulos em <code>catalog/modules.json</code></td><td>{s['modules_total']}</td></tr>
    <tr><td>Itens na tarefa sintética (<code>catalog/questionnaire.json</code>)</td><td>{s['questionnaire_items_total']}</td></tr>
  </tbody>
</table>
<h2>Protocolos HMAA por método</h2>
<table>
  <thead><tr><th>Método</th><th>Atividades</th></tr></thead>
  <tbody>{method_rows}</tbody>
</table>
<h2>Erros estruturais</h2>
<ul>{err_items}</ul>
</body>
</html>
"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Auditoria determinística de estrutura de protocolos, instrumentos e indicadores."
    )
    parser.add_argument(
        "--catalog-dir",
        type=Path,
        default=Path("catalog"),
        help="Diretório de catálogos versionados (padrão: catalog).",
    )
    parser.add_argument("--json", action="store_true", help="Imprime o relatório completo em JSON.")
    parser.add_argument("--html-report", type=Path, default=None, help="Grava relatório HTML autocontido.")
    args = parser.parse_args(argv)

    report = audit_protocols_and_indicators(args.catalog_dir)
    if args.html_report is not None:
        args.html_report.parent.mkdir(parents=True, exist_ok=True)
        args.html_report.write_text(render_html_report(report), encoding="utf-8")

    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        s = report["summary"]
        print(
            f"Auditoria de protocolos e indicadores ({report['schema']}): "
            f"válida={s['structural_integrity_valid']} | erros={s['structural_errors_count']} | "
            f"instrumentos={s['registry_instruments_total']} | protocolos={s['hmaa_activities_total']} | "
            f"dpe={s['dpe_indicator_fields_total']} | sha256={report['audit_sha256']}"
        )
    return 0 if report["summary"]["structural_integrity_valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
