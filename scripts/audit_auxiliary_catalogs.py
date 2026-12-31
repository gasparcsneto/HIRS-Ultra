#!/usr/bin/env python3
"""Auditoria determinística estrutural e referencial dos catálogos auxiliares do HIRS Ultra.

Cobre de forma 100% offline e reproduzível os catálogos auxiliares restantes:
- catalog/ontology-scientific-classes.json (com fallback para scientific-classes.json)
- catalog/sire.json
- catalog/reading.json
- catalog/modules.json

Princípios preservados:
- Dados estritamente sintéticos e catálogos versionados locais; zero rede externa.
- Saídas estritamente descritivas (contagens, referências cruzadas e integridade estrutural).
- Abstenção explícita de inferência conceitual, conjunta ou clínica.
- Nenhuma modificação automática de conteúdo editorial dos catálogos.
- Exclusão estrutural de personal_entries.narrative e personal_profile.alias.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

AUXILIARY_CATALOG_AUDIT_SCHEMA = "hirs-ultra.analysis.auxiliary-catalog-audit/v1"
AUXILIARY_CATALOG_ABSTENTION = (
    "Auditoria determinística estritamente descritiva de integridade estrutural e referencial "
    "dos catálogos auxiliares do HIRS Ultra (ontology-scientific-classes.json, sire.json, "
    "reading.json e modules.json). Registra exclusivamente contagens inteiras, referências "
    "cruzadas e digests SHA-256 canônicos; não produz escores psicométricos, índices de "
    "qualidade, rankings, fusões editoriais automáticas ou inferência clínica."
)

VALID_SIRE_FIELD_STATUSES = frozenset({"confirmado", "pendente", "restrito"})


def _canonical_json_bytes(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _file_sha256(path: Path) -> str:
    return _sha256_hex(path.read_bytes())


def _load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def _is_valid_http_url(url: str) -> bool:
    if not isinstance(url, str):
        return False
    stripped = url.strip()
    if not stripped or stripped != url or any(ch.isspace() for ch in stripped):
        return False
    parsed = urlparse(stripped)
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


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


def _extract_registry_ids(catalog_dir: Path) -> set[str]:
    reg_path = catalog_dir / "registry.json"
    if not reg_path.exists():
        return set()
    reg = _load_json(reg_path)
    ids: set[str] = set()
    if isinstance(reg, dict) and isinstance(reg.get("instruments"), list):
        for inst in reg["instruments"]:
            if isinstance(inst, dict) and isinstance(inst.get("id"), str) and inst["id"].strip():
                ids.add(inst["id"].strip())
    return ids


def audit_auxiliary_catalogs(catalog_dir: Path) -> dict[str, Any]:
    """Executa auditoria determinística estrutural e referencial dos 4 catálogos auxiliares."""
    cat_dir = catalog_dir.resolve()
    structural_errors: list[str] = []

    ontology_release, ontology_node_ids = _extract_ontology_info(cat_dir)
    registry_ids = _extract_registry_ids(cat_dir)

    # 1. ontology-scientific-classes.json (fallback para scientific-classes.json)
    sci_path = cat_dir / "ontology-scientific-classes.json"
    if not sci_path.exists():
        fallback_sci = cat_dir / "scientific-classes.json"
        if fallback_sci.exists():
            sci_path = fallback_sci

    sci_summary: dict[str, Any] = {
        "resolved_filename": sci_path.name,
        "exists": sci_path.exists(),
        "file_sha256": None,
        "version": None,
        "ontology_release": None,
        "ontology_release_matches": None,
        "labels_count": 0,
        "nodes_total": 0,
        "matched_ontology_nodes": 0,
        "orphan_nodes_not_in_ontology": 0,
        "ontology_nodes_missing_classification": 0,
        "unknown_class_entries": 0,
        "class_counts": {},
        "basis_counts": {},
    }
    sci_findings: dict[str, list[str]] = {
        "orphan_node_ids_sample": [],
        "missing_ontology_node_ids_sample": [],
        "unknown_class_node_ids": [],
    }

    if not sci_path.exists():
        structural_errors.append(
            "Catálogo de classes científicas ausente (ontology-scientific-classes.json / scientific-classes.json)."
        )
    else:
        sci_summary["file_sha256"] = _file_sha256(sci_path)
        sci_raw = _load_json(sci_path)
        if not isinstance(sci_raw, dict):
            structural_errors.append(f"{sci_path.name}: raiz deve ser um objeto JSON.")
        else:
            version = str(sci_raw.get("version", "")).strip()
            ont_rel = str(sci_raw.get("ontology_release", "")).strip()
            sci_summary["version"] = version or None
            sci_summary["ontology_release"] = ont_rel or None
            if not version:
                structural_errors.append(f"{sci_path.name}: campo 'version' ausente ou vazio.")
            if not ont_rel:
                structural_errors.append(f"{sci_path.name}: campo 'ontology_release' ausente ou vazio.")
            if ontology_release is not None and ont_rel:
                sci_summary["ontology_release_matches"] = ont_rel == ontology_release

            labels = sci_raw.get("labels")
            valid_labels: set[str] = set()
            if not isinstance(labels, dict) or not labels:
                structural_errors.append(f"{sci_path.name}: campo 'labels' deve ser um objeto não vazio.")
            else:
                for k, v in labels.items():
                    if not isinstance(k, str) or not k.strip() or not isinstance(v, str) or not v.strip():
                        structural_errors.append(f"{sci_path.name}: rótulo inválido em 'labels' para chave '{k}'.")
                    else:
                        valid_labels.add(k)
                sci_summary["labels_count"] = len(valid_labels)

            nodes = sci_raw.get("nodes")
            if not isinstance(nodes, dict):
                structural_errors.append(f"{sci_path.name}: campo 'nodes' deve ser um objeto.")
            else:
                class_counter: Counter[str] = Counter()
                basis_counter: Counter[str] = Counter()
                unknown_class_ids: list[str] = []
                sci_node_ids = set(nodes.keys())
                sci_summary["nodes_total"] = len(sci_node_ids)

                for nid, entry in nodes.items():
                    if not isinstance(nid, str) or not nid.strip():
                        structural_errors.append(f"{sci_path.name}: identificador de nó vazio.")
                        continue
                    if not isinstance(entry, dict):
                        structural_errors.append(f"{sci_path.name}: entrada '{nid}' deve ser um objeto.")
                        continue
                    cls_name = entry.get("class")
                    basis_name = entry.get("basis")
                    revision = entry.get("revision")
                    if not isinstance(revision, int) or revision < 1:
                        structural_errors.append(f"{sci_path.name}: nó '{nid}' possui 'revision' inválido.")
                    if not isinstance(cls_name, str) or not cls_name.strip():
                        structural_errors.append(f"{sci_path.name}: nó '{nid}' sem campo 'class' válido.")
                    else:
                        class_counter[cls_name] += 1
                        if valid_labels and cls_name not in valid_labels:
                            unknown_class_ids.append(nid)
                            structural_errors.append(
                                f"{sci_path.name}: nó '{nid}' referencia classe não declarada '{cls_name}'."
                            )
                    if not isinstance(basis_name, str) or not basis_name.strip():
                        structural_errors.append(f"{sci_path.name}: nó '{nid}' sem campo 'basis' válido.")
                    else:
                        basis_counter[basis_name] += 1

                sci_summary["unknown_class_entries"] = len(unknown_class_ids)
                sci_findings["unknown_class_node_ids"] = sorted(unknown_class_ids)
                sci_summary["class_counts"] = dict(sorted(class_counter.items()))
                sci_summary["basis_counts"] = dict(sorted(basis_counter.items()))

                if ontology_node_ids:
                    matched = sci_node_ids & ontology_node_ids
                    orphans = sorted(sci_node_ids - ontology_node_ids)
                    missing = sorted(ontology_node_ids - sci_node_ids)
                    sci_summary["matched_ontology_nodes"] = len(matched)
                    sci_summary["orphan_nodes_not_in_ontology"] = len(orphans)
                    sci_summary["ontology_nodes_missing_classification"] = len(missing)
                    sci_findings["orphan_node_ids_sample"] = orphans[:25]
                    sci_findings["missing_ontology_node_ids_sample"] = missing[:25]

    # 2. sire.json
    sire_path = cat_dir / "sire.json"
    sire_summary: dict[str, Any] = {
        "resolved_filename": sire_path.name,
        "exists": sire_path.exists(),
        "file_sha256": None,
        "version": None,
        "reviewed_on": None,
        "dossiers_total": 0,
        "unique_dossier_ids": 0,
        "duplicate_dossier_ids": 0,
        "references_total": 0,
        "invalid_reference_urls": 0,
        "fields_total": 0,
        "field_status_counts": {},
        "registry_instruments_total": len(registry_ids),
        "dossiers_matched_registry": 0,
        "dossiers_not_in_registry": 0,
        "registry_instruments_without_sire_dossier": 0,
    }
    sire_findings: dict[str, list[str]] = {
        "duplicate_dossier_ids": [],
        "dossiers_not_in_registry": [],
        "registry_instruments_without_sire_dossier": [],
    }

    if not sire_path.exists():
        structural_errors.append("Catálogo sire.json ausente.")
    else:
        sire_summary["file_sha256"] = _file_sha256(sire_path)
        sire_raw = _load_json(sire_path)
        if not isinstance(sire_raw, dict):
            structural_errors.append("sire.json: raiz deve ser um objeto JSON.")
        else:
            s_ver = str(sire_raw.get("version", "")).strip()
            s_rev = str(sire_raw.get("reviewed_on", "")).strip()
            sire_summary["version"] = s_ver or None
            sire_summary["reviewed_on"] = s_rev or None
            if not s_ver:
                structural_errors.append("sire.json: campo 'version' ausente ou vazio.")
            if not s_rev:
                structural_errors.append("sire.json: campo 'reviewed_on' ausente ou vazio.")

            dossiers = sire_raw.get("dossiers")
            if not isinstance(dossiers, list):
                structural_errors.append("sire.json: campo 'dossiers' deve ser uma lista.")
            else:
                sire_summary["dossiers_total"] = len(dossiers)
                seen_ids: Counter[str] = Counter()
                status_counts: Counter[str] = Counter()
                refs_total = 0
                invalid_urls = 0
                fields_total = 0

                for idx, dossier in enumerate(dossiers):
                    if not isinstance(dossier, dict):
                        structural_errors.append(f"sire.json: dossiê[{idx}] deve ser um objeto.")
                        continue
                    did = str(dossier.get("id", "")).strip()
                    edition = str(dossier.get("edition", "")).strip()
                    if not did:
                        structural_errors.append(f"sire.json: dossiê[{idx}] sem 'id' válido.")
                    else:
                        seen_ids[did] += 1
                    if not edition:
                        structural_errors.append(f"sire.json: dossiê '{did or idx}' sem 'edition' válido.")

                    refs = dossier.get("references")
                    if not isinstance(refs, list):
                        structural_errors.append(f"sire.json: dossiê '{did or idx}' sem lista 'references'.")
                    else:
                        for r_idx, ref in enumerate(refs):
                            refs_total += 1
                            if not isinstance(ref, dict):
                                structural_errors.append(f"sire.json: dossiê '{did}' referência[{r_idx}] inválida.")
                                continue
                            if not str(ref.get("title", "")).strip():
                                structural_errors.append(f"sire.json: dossiê '{did}' referência[{r_idx}] sem 'title'.")
                            url = ref.get("url")
                            if url is not None and str(url).strip() and not _is_valid_http_url(str(url)):
                                invalid_urls += 1
                                structural_errors.append(
                                    f"sire.json: dossiê '{did}' referência[{r_idx}] possui URL inválida."
                                )

                    fields = dossier.get("fields")
                    if not isinstance(fields, dict) or not fields:
                        structural_errors.append(f"sire.json: dossiê '{did or idx}' sem objeto 'fields' válido.")
                    else:
                        for fkey, fval in fields.items():
                            fields_total += 1
                            if not isinstance(fval, dict):
                                structural_errors.append(f"sire.json: dossiê '{did}' campo '{fkey}' deve ser objeto.")
                                continue
                            fstatus = str(fval.get("status", "")).strip()
                            if fstatus not in VALID_SIRE_FIELD_STATUSES:
                                structural_errors.append(
                                    f"sire.json: dossiê '{did}' campo '{fkey}' com status inválido '{fstatus}'."
                                )
                            else:
                                status_counts[fstatus] += 1
                            if not str(fval.get("detail", "")).strip():
                                structural_errors.append(
                                    f"sire.json: dossiê '{did}' campo '{fkey}' sem 'detail' preenchido."
                                )

                dup_ids = sorted(did for did, count in seen_ids.items() if count > 1)
                if dup_ids:
                    structural_errors.append(f"sire.json: IDs de dossiê duplicados: {', '.join(dup_ids)}.")
                sire_ids = set(seen_ids.keys())
                sire_summary["unique_dossier_ids"] = len(sire_ids)
                sire_summary["duplicate_dossier_ids"] = len(dup_ids)
                sire_summary["references_total"] = refs_total
                sire_summary["invalid_reference_urls"] = invalid_urls
                sire_summary["fields_total"] = fields_total
                sire_summary["field_status_counts"] = dict(sorted(status_counts.items()))
                sire_findings["duplicate_dossier_ids"] = dup_ids

                if registry_ids:
                    matched_reg = sire_ids & registry_ids
                    extra_sire = sorted(sire_ids - registry_ids)
                    missing_sire = sorted(registry_ids - sire_ids)
                    sire_summary["dossiers_matched_registry"] = len(matched_reg)
                    sire_summary["dossiers_not_in_registry"] = len(extra_sire)
                    sire_summary["registry_instruments_without_sire_dossier"] = len(missing_sire)
                    sire_findings["dossiers_not_in_registry"] = extra_sire
                    sire_findings["registry_instruments_without_sire_dossier"] = missing_sire

    # 3. reading.json
    reading_path = cat_dir / "reading.json"
    reading_summary: dict[str, Any] = {
        "resolved_filename": reading_path.name,
        "exists": reading_path.exists(),
        "file_sha256": None,
        "entries_total": 0,
        "unique_urls": 0,
        "duplicate_urls": 0,
        "invalid_urls": 0,
    }
    reading_findings: dict[str, list[str]] = {
        "duplicate_urls": [],
    }

    if not reading_path.exists():
        structural_errors.append("Catálogo reading.json ausente.")
    else:
        reading_summary["file_sha256"] = _file_sha256(reading_path)
        reading_raw = _load_json(reading_path)
        if not isinstance(reading_raw, list):
            structural_errors.append("reading.json: raiz deve ser uma lista JSON.")
        else:
            reading_summary["entries_total"] = len(reading_raw)
            url_counts: Counter[str] = Counter()
            invalid_urls = 0
            for idx, item in enumerate(reading_raw):
                if not isinstance(item, dict):
                    structural_errors.append(f"reading.json: item[{idx}] deve ser um objeto.")
                    continue
                title = str(item.get("title", "")).strip()
                url = item.get("url")
                purpose = str(item.get("purpose", "")).strip()
                if not title:
                    structural_errors.append(f"reading.json: item[{idx}] sem 'title'.")
                if not purpose:
                    structural_errors.append(f"reading.json: item[{idx}] sem 'purpose'.")
                if not isinstance(url, str) or not _is_valid_http_url(url):
                    invalid_urls += 1
                    structural_errors.append(f"reading.json: item[{idx}] possui 'url' inválida.")
                else:
                    url_counts[url] += 1
            dup_urls = sorted(u for u, c in url_counts.items() if c > 1)
            reading_summary["unique_urls"] = len(url_counts)
            reading_summary["duplicate_urls"] = len(dup_urls)
            reading_summary["invalid_urls"] = invalid_urls
            reading_findings["duplicate_urls"] = dup_urls

    # 4. modules.json
    modules_path = cat_dir / "modules.json"
    modules_summary: dict[str, Any] = {
        "resolved_filename": modules_path.name,
        "exists": modules_path.exists(),
        "file_sha256": None,
        "modules_total": 0,
        "unique_module_ids": 0,
        "duplicate_module_ids": 0,
        "stage_counts": {},
    }
    modules_findings: dict[str, list[str]] = {
        "duplicate_module_ids": [],
    }

    if not modules_path.exists():
        structural_errors.append("Catálogo modules.json ausente.")
    else:
        modules_summary["file_sha256"] = _file_sha256(modules_path)
        modules_raw = _load_json(modules_path)
        if not isinstance(modules_raw, list):
            structural_errors.append("modules.json: raiz deve ser uma lista JSON.")
        else:
            modules_summary["modules_total"] = len(modules_raw)
            mod_ids: Counter[str] = Counter()
            stage_counts: Counter[str] = Counter()
            for idx, mod in enumerate(modules_raw):
                if not isinstance(mod, dict):
                    structural_errors.append(f"modules.json: módulo[{idx}] deve ser um objeto.")
                    continue
                mid = str(mod.get("id", "")).strip()
                mname = str(mod.get("name", "")).strip()
                mstage = str(mod.get("stage", "")).strip()
                mscope = str(mod.get("scope", "")).strip()
                if not mid:
                    structural_errors.append(f"modules.json: módulo[{idx}] sem 'id'.")
                else:
                    mod_ids[mid] += 1
                if not mname:
                    structural_errors.append(f"modules.json: módulo '{mid or idx}' sem 'name'.")
                if not mstage:
                    structural_errors.append(f"modules.json: módulo '{mid or idx}' sem 'stage'.")
                else:
                    stage_counts[mstage] += 1
                if not mscope:
                    structural_errors.append(f"modules.json: módulo '{mid or idx}' sem 'scope'.")
            dup_mids = sorted(m for m, c in mod_ids.items() if c > 1)
            if dup_mids:
                structural_errors.append(f"modules.json: IDs de módulo duplicados: {', '.join(dup_mids)}.")
            modules_summary["unique_module_ids"] = len(mod_ids)
            modules_summary["duplicate_module_ids"] = len(dup_mids)
            modules_summary["stage_counts"] = dict(sorted(stage_counts.items()))
            modules_findings["duplicate_module_ids"] = dup_mids

    structural_integrity_valid = len(structural_errors) == 0

    payload: dict[str, Any] = {
        "schema": AUXILIARY_CATALOG_AUDIT_SCHEMA,
        "version": "1.0.0",
        "abstention_statement": AUXILIARY_CATALOG_ABSTENTION,
        "private_fields_excluded": [
            "personal_entries.narrative",
            "personal_profile.alias",
        ],
        "summary": {
            "catalogs_audited": 4,
            "ontology_nodes_indexed": len(ontology_node_ids),
            "scientific_classes_nodes_total": sci_summary["nodes_total"],
            "scientific_classes_matched_ontology_nodes": sci_summary["matched_ontology_nodes"],
            "scientific_classes_orphan_nodes": sci_summary["orphan_nodes_not_in_ontology"],
            "scientific_classes_missing_from_ontology": sci_summary["ontology_nodes_missing_classification"],
            "sire_dossiers_total": sire_summary["dossiers_total"],
            "sire_unique_ids": sire_summary["unique_dossier_ids"],
            "sire_registry_instruments_total": sire_summary["registry_instruments_total"],
            "sire_dossiers_matched_registry": sire_summary["dossiers_matched_registry"],
            "reading_entries_total": reading_summary["entries_total"],
            "reading_duplicate_urls": reading_summary["duplicate_urls"],
            "modules_total": modules_summary["modules_total"],
            "modules_unique_ids": modules_summary["unique_module_ids"],
            "structural_errors_count": len(structural_errors),
            "structural_integrity_valid": structural_integrity_valid,
        },
        "catalogs": {
            "scientific_classes": sci_summary,
            "sire": sire_summary,
            "reading": reading_summary,
            "modules": modules_summary,
        },
        "findings": {
            "scientific_classes": sci_findings,
            "sire": sire_findings,
            "reading": reading_findings,
            "modules": modules_findings,
        },
        "structural_errors": structural_errors,
    }
    payload["audit_sha256"] = _sha256_hex(_canonical_json_bytes(payload))
    return payload


def render_html_report(report: dict[str, Any]) -> str:
    esc = html.escape
    s = report["summary"]
    status = "ÍNTEGRO" if s["structural_integrity_valid"] else "COM INCONSISTÊNCIAS"
    rows = "\n".join(
        f"<tr><td><code>{esc(str(k))}</code></td><td>{esc(str(v))}</td></tr>"
        for k, v in s.items()
    )
    errs = (
        "\n".join(f"<li>{esc(e)}</li>" for e in report["structural_errors"])
        if report["structural_errors"]
        else "<li>Nenhum erro estrutural detectado.</li>"
    )
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Auditoria Determinística de Catálogos Auxiliares — HIRS Ultra</title>
<style>
body {{ font-family: system-ui, -apple-system, sans-serif; margin: 1.5rem; color: #1b2430; background: #fff; line-height: 1.5; }}
.box {{ border: 1px solid #d9e2ec; border-radius: 8px; padding: 1rem; margin: 1rem 0; background: #f8fafc; }}
.ok {{ color: #166534; font-weight: 600; }} .fail {{ color: #991b1b; font-weight: 600; }}
table {{ border-collapse: collapse; width: 100%; margin: 0.75rem 0; font-size: 0.92rem; }}
th, td {{ border: 1px solid #d9e2ec; padding: 0.45rem 0.6rem; text-align: left; word-break: break-word; }}
th {{ background: #f0f4f8; }} code {{ font-family: ui-monospace, monospace; font-size: 0.88em; word-break: break-all; }}
</style>
</head>
<body>
<h1>Auditoria Determinística de Catálogos Auxiliares (HIRS Ultra)</h1>
<div class="box">
<p><strong>Esquema:</strong> <code>{esc(report['schema'])}</code></p>
<p><strong>Integridade estrutural:</strong> <span class="{'ok' if s['structural_integrity_valid'] else 'fail'}">{status}</span></p>
<p><strong>SHA-256 canônico:</strong> <code>{esc(report['audit_sha256'])}</code></p>
<p><strong>Abstenção:</strong> {esc(report['abstention_statement'])}</p>
</div>
<h2>Resumo descritivo</h2>
<table><thead><tr><th>Métrica</th><th>Valor</th></tr></thead><tbody>{rows}</tbody></table>
<h2>Erros estruturais</h2>
<ul>{errs}</ul>
</body>
</html>
"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Auditoria determinística estrutural e referencial dos catálogos auxiliares do HIRS Ultra."
    )
    parser.add_argument(
        "--catalog-dir",
        type=Path,
        default=REPO_ROOT / "catalog",
        help="Diretório de catálogos versionados (padrão: catalog/).",
    )
    parser.add_argument("--json", action="store_true", help="Emite relatório JSON canônico no stdout.")
    parser.add_argument("--html-report", type=Path, default=None, help="Caminho opcional para relatório HTML offline.")
    args = parser.parse_args(argv)

    report = audit_auxiliary_catalogs(args.catalog_dir)
    if args.html_report is not None:
        args.html_report.parent.mkdir(parents=True, exist_ok=True)
        args.html_report.write_text(render_html_report(report), encoding="utf-8")

    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        s = report["summary"]
        print(
            f"Auditoria de catálogos auxiliares HIRS Ultra: "
            f"{'ÍNTEGRO' if s['structural_integrity_valid'] else 'COM INCONSISTÊNCIAS'} | "
            f"classes={s['scientific_classes_nodes_total']} sire={s['sire_dossiers_total']} "
            f"reading={s['reading_entries_total']} modules={s['modules_total']} | "
            f"SHA-256={report['audit_sha256'][:12]}…"
        )
    return 0 if report["summary"]["structural_integrity_valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
