#!/usr/bin/env python3
"""Auditoria composta determinística de governança de catálogos do HIRS Ultra.

Executa de forma 100% offline e reproduzível os três auditores determinísticos de
catálogos científicos (ontologia, referências científicas e protocolos/indicadores),
encadeia seus digests na cadeia de custódia criptográfica HIAG e reconcilia sua
proveniência e cobertura cruzada via motor HIRP.

Princípios preservados:
- Dados estritamente sintéticos e catálogos versionados locais; zero rede externa.
- Saídas estritamente descritivas (contagens, integridade estrutural e hashes SHA-256).
- Abstenção explícita de inferência conceitual, conjunta ou clínica.
- Exclusão estrutural de personal_entries.narrative e personal_profile.alias.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import sys
import tempfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from scripts.audit_ontology_integrity import (
    _load_json as _load_ontology_json,
    audit_ontology_integrity,
)
from scripts.audit_protocols_and_indicators import audit_protocols_and_indicators
from scripts.audit_scientific_references import audit_scientific_references
from scripts.verify_consolidated_dossier import (
    audit_custody_batch,
    reconcile_artifacts,
    verify_catalog_audit,
)

CATALOG_GOVERNANCE_SUMMARY_SCHEMA = "hirs-ultra.analysis.catalog-governance-summary/v1"
CATALOG_GOVERNANCE_ABSTENTION = (
    "Resumo composto estritamente descritivo da governança determinística de catálogos "
    "científicos (ontologia, referências, protocolos e indicadores), com cadeia de custódia "
    "HIAG e reconciliação cruzada HIRP. Não produz escores psicométricos, índices de "
    "qualidade, rankings, fusão automática de conceitos ou inferência clínica."
)


def _canonical_json_bytes(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def run_catalog_governance_audit(
    catalog_dir: Path,
    write_bundle_dir: Path | None = None,
) -> dict[str, Any]:
    """Executa os 3 auditores de catálogo, gera cadeia HIAG e reconcilia via HIRP."""
    cat_dir = catalog_dir.resolve()
    ontology_raw = _load_ontology_json(cat_dir / "ontology.json")
    guides_path = cat_dir / "ontology-observation-guides.json"
    classes_path = cat_dir / "scientific-classes.json"
    guides_raw = _load_ontology_json(guides_path) if guides_path.exists() else None
    classes_raw = _load_ontology_json(classes_path) if classes_path.exists() else None

    ontology_audit = audit_ontology_integrity(
        ontology_raw,
        observation_guides=guides_raw,
        scientific_classes=classes_raw,
    )
    reference_audit = audit_scientific_references(cat_dir)
    protocol_audit = audit_protocols_and_indicators(cat_dir)

    ver_ontology = verify_catalog_audit(ontology_audit)
    ver_reference = verify_catalog_audit(reference_audit)
    ver_protocol = verify_catalog_audit(protocol_audit)

    def _build_custody_and_reconcile(out_dir: Path) -> tuple[dict[str, Any], dict[str, Any]]:
        out_dir.mkdir(parents=True, exist_ok=True)
        ont_path = out_dir / "ontology-integrity-audit.json"
        ref_path = out_dir / "scientific-reference-audit.json"
        prot_path = out_dir / "protocol-indicator-audit.json"
        ont_path.write_text(json.dumps(ontology_audit, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        ref_path.write_text(json.dumps(reference_audit, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        prot_path.write_text(json.dumps(protocol_audit, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

        ledger = audit_custody_batch([ont_path, ref_path, prot_path])
        ledger_path = out_dir / "catalog-custody-ledger.json"
        ledger_path.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

        reconciliation = reconcile_artifacts(
            [
                (ont_path.name, ontology_audit),
                (ref_path.name, reference_audit),
                (prot_path.name, protocol_audit),
                (ledger_path.name, ledger),
            ]
        )
        rec_path = out_dir / "catalog-provenance-reconciliation.json"
        rec_path.write_text(json.dumps(reconciliation, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return ledger, reconciliation

    if write_bundle_dir is not None:
        ledger, reconciliation = _build_custody_and_reconcile(write_bundle_dir.resolve())
    else:
        with tempfile.TemporaryDirectory(prefix="hirs-catalog-gov-") as tmp:
            ledger, reconciliation = _build_custody_and_reconcile(Path(tmp))

    audits_meta = [
        {
            "artifact_kind": "ontology_integrity_audit",
            "schema": ontology_audit["schema"],
            "audit_sha256": ver_ontology["recomputed_audit_sha256"],
            "verification_valid": ver_ontology["catalog_audit_valid"],
            "structural_integrity_valid": ver_ontology["structural_integrity_valid"],
            "structural_errors_count": ver_ontology["structural_errors_count"],
        },
        {
            "artifact_kind": "scientific_reference_audit",
            "schema": reference_audit["schema"],
            "audit_sha256": ver_reference["recomputed_audit_sha256"],
            "verification_valid": ver_reference["catalog_audit_valid"],
            "structural_integrity_valid": ver_reference["structural_integrity_valid"],
            "structural_errors_count": ver_reference["structural_errors_count"],
        },
        {
            "artifact_kind": "protocol_indicator_audit",
            "schema": protocol_audit["schema"],
            "audit_sha256": ver_protocol["recomputed_audit_sha256"],
            "verification_valid": ver_protocol["catalog_audit_valid"],
            "structural_integrity_valid": ver_protocol["structural_integrity_valid"],
            "structural_errors_count": ver_protocol["structural_errors_count"],
        },
    ]

    all_audits_valid = all(a["verification_valid"] and a["structural_integrity_valid"] for a in audits_meta)
    custody_valid = bool(ledger["summary"]["all_artifacts_valid"])
    reconciliation_valid = bool(reconciliation["reconciliation_valid"])
    governance_valid = all_audits_valid and custody_valid and reconciliation_valid

    payload: dict[str, Any] = {
        "schema": CATALOG_GOVERNANCE_SUMMARY_SCHEMA,
        "version": "1.0.0",
        "abstention_statement": CATALOG_GOVERNANCE_ABSTENTION,
        "private_fields_excluded": [
            "personal_entries.narrative",
            "personal_profile.alias",
        ],
        "summary": {
            "audits_executed": len(audits_meta),
            "all_audits_valid": all_audits_valid,
            "custody_ledger_valid": custody_valid,
            "custody_ledger_entries": int(ledger["summary"]["total_artifacts"]),
            "reconciliation_valid": reconciliation_valid,
            "reconciliation_coverage_checks_total": len(reconciliation["coverage_checks"]),
            "reconciliation_coverage_checks_consistent": sum(
                1 for c in reconciliation["coverage_checks"] if c["consistent"]
            ),
            "ontology_unique_nodes": int(ontology_audit["summary"]["unique_node_ids"]),
            "ontology_total_indicators": int(ontology_audit["summary"]["total_indicators"]),
            "ontology_total_sources": int(ontology_audit["summary"]["total_sources"]),
            "reference_catalog_entries": int(reference_audit["summary"]["catalog_source_entries_total"]),
            "reference_shared_normalized_locators": int(
                reference_audit["summary"]["shared_normalized_locators_count"]
            ),
            "protocol_hmaa_activities": int(protocol_audit["summary"]["hmaa_activities_total"]),
            "protocol_dpe_indicator_fields": int(protocol_audit["summary"]["dpe_indicator_fields_total"]),
            "governance_valid": governance_valid,
        },
        "audits": audits_meta,
        "custody_ledger_sha256": ledger["ledger_sha256"],
        "reconciliation_sha256": reconciliation["reconciliation_sha256"],
        "cross_checks": reconciliation["coverage_checks"],
        "errors": list(reconciliation["errors"]),
    }
    payload["summary_sha256"] = _sha256_hex(_canonical_json_bytes(payload))

    if write_bundle_dir is not None:
        summary_path = write_bundle_dir.resolve() / "catalog-governance-summary.json"
        summary_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    return payload


def render_html_report(report: dict[str, Any]) -> str:
    esc = html.escape
    s = report["summary"]
    status = "ÍNTEGRO" if s["governance_valid"] else "COM DIVERGÊNCIAS"
    audit_rows = "".join(
        f"<tr><td><code>{esc(a['artifact_kind'])}</code></td>"
        f"<td><code>{esc(a['schema'])}</code></td>"
        f"<td>{'OK' if a['verification_valid'] and a['structural_integrity_valid'] else 'FALHA'}</td>"
        f"<td>{a['structural_errors_count']}</td>"
        f"<td><code>{esc(a['audit_sha256'][:16])}…</code></td></tr>"
        for a in report["audits"]
    )
    check_rows = "".join(
        f"<tr><td><code>{esc(c['check_id'])}</code></td>"
        f"<td>{esc(c['status'])}</td>"
        f"<td>{esc(c['detail'])}</td></tr>"
        for c in report["cross_checks"]
    )
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Governança Determinística de Catálogos — HIRS Ultra</title>
<style>
body {{ font-family: system-ui, -apple-system, sans-serif; margin: 1.5rem; color: #111827; background: #ffffff; }}
h1, h2 {{ color: #0f172a; }}
.meta, .notice {{ background: #f8fafc; border: 1px solid #cbd5e1; padding: 0.75rem 1rem; border-radius: 6px; margin-bottom: 1rem; }}
table {{ border-collapse: collapse; width: 100%; margin: 1rem 0; font-size: 0.92rem; }}
th, td {{ border: 1px solid #cbd5e1; padding: 0.5rem; text-align: left; word-break: break-word; }}
th {{ background: #f1f5f9; }}
code {{ font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.88em; }}
</style>
</head>
<body>
<h1>Governança Determinística de Catálogos Científicos — HIRS Ultra</h1>
<div class="notice"><strong>Abstenção científica explícita:</strong> {esc(report['abstention_statement'])}</div>
<div class="meta">
  <p><strong>Estado composto:</strong> {esc(status)}</p>
  <p><strong>Esquema:</strong> <code>{esc(report['schema'])}</code></p>
  <p><strong>summary_sha256:</strong> <code>{esc(report['summary_sha256'])}</code></p>
  <p><strong>custody_ledger_sha256 (HIAG):</strong> <code>{esc(report['custody_ledger_sha256'])}</code></p>
  <p><strong>reconciliation_sha256 (HIRP):</strong> <code>{esc(report['reconciliation_sha256'])}</code></p>
</div>
<h2>Auditorias executadas ({s['audits_executed']})</h2>
<table>
<thead><tr><th>Tipo</th><th>Esquema</th><th>Estado</th><th>Erros estruturais</th><th>audit_sha256</th></tr></thead>
<tbody>{audit_rows}</tbody>
</table>
<h2>Checagens cruzadas HIRP</h2>
<table>
<thead><tr><th>Checagem</th><th>Estado</th><th>Detalhe descritivo</th></tr></thead>
<tbody>{check_rows}</tbody>
</table>
</body>
</html>
"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Executa governança determinística composta de catálogos HIRS Ultra (ontologia + referências + protocolos + HIAG + HIRP)."
    )
    parser.add_argument(
        "--catalog-dir",
        type=Path,
        default=REPO_ROOT / "catalog",
        help="Diretório de catálogos versionados (padrão: catalog/).",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emite o resumo composto em JSON canônico no stdout.",
    )
    parser.add_argument(
        "--html-report",
        type=Path,
        default=None,
        help="Caminho opcional para gravar relatório HTML autocontido.",
    )
    parser.add_argument(
        "--write-bundle-dir",
        type=Path,
        default=None,
        help="Diretório opcional para materializar os 3 JSONs de auditoria, cadeia HIAG, reconciliação HIRP e resumo.",
    )
    args = parser.parse_args(argv)

    report = run_catalog_governance_audit(args.catalog_dir, write_bundle_dir=args.write_bundle_dir)
    if args.html_report is not None:
        args.html_report.parent.mkdir(parents=True, exist_ok=True)
        args.html_report.write_text(render_html_report(report), encoding="utf-8")

    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        s = report["summary"]
        print(
            f"Governança de catálogos HIRS Ultra: {'ÍNTEGRO' if s['governance_valid'] else 'COM DIVERGÊNCIAS'} | "
            f"nós={s['ontology_unique_nodes']} indicadores={s['ontology_total_indicators']} "
            f"fontes={s['ontology_total_sources']} atividades_hmaa={s['protocol_hmaa_activities']} | "
            f"HIAG={report['custody_ledger_sha256'][:12]}… HIRP={report['reconciliation_sha256'][:12]}…"
        )
    return 0 if report["summary"]["governance_valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
