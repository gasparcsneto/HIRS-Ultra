#!/usr/bin/env python3
"""Auditoria determinística de consistência e deduplicação de referências científicas.

100% offline, biblioteca padrão Python, estritamente descritiva:
- Valida formato estrutural de fontes e referências nos catálogos versionados do HIRS Ultra
  (catalog/sources/*.json, catalog/ontology.json, catalog/registry.json, catalog/reading.json,
  catalog/sire.json).
- Detecta IDs duplicados, metadados divergentes para o mesmo ID entre catalog/sources/*.json e
  catalog/ontology.json, localizadores/DOIs normalizados compartilhados por múltiplos IDs e
  lacunas de referência cruzada.
- NUNCA inventa referências, NUNCA consulta rede externa, NUNCA funde IDs automaticamente e
  NUNCA infere qualidade científica, equivalência bibliográfica ou pontuação.

Uso:
  python3 scripts/audit_scientific_references.py [--catalog-dir catalog] [--json] [--html-report out.html]
"""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

SCHEMA = "hirs-ultra.analysis.scientific-reference-audit/v1"
VERSION = "1.2.0"
ABSTENTION_STATEMENT = (
    "Auditoria estritamente descritiva de formato, deduplicação lexical/normalizada e "
    "integridade referencial sobre metadados de referências científicas catalogadas. "
    "Não inventa referências, não consulta serviços externos, não funde registros "
    "automaticamente e abstém-se de qualquer julgamento de qualidade científica, "
    "escore, ranking ou inferência clínica."
)
PRIVATE_FIELDS_EXCLUDED = [
    "personal_entries.narrative",
    "personal_profile.alias",
]

DOI_PATTERN = re.compile(r"^10\.\d{4,9}/\S+$")
DOI_URL_RE = re.compile(r'https?://(?:dx\.)?doi\.org/(10\.\d{4,9}/[^\s"\'<>]+)', re.IGNORECASE)
URL_RE = re.compile(r'https?://[^\s"\'<>]+', re.IGNORECASE)
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

# Lista versionada de compartilhamentos intencionais decididos pelo proprietário (Lote Accelerated 29).
INTENTIONAL_SHARED_LOCATORS_FILE = "intentional-shared-locators.json"
INTENTIONAL_SHARED_LOCATORS_SCHEMA = "hirs-ultra.catalog.intentional-shared-locators/v1"
REVIEW_STATUS_INTENTIONAL = "compartilhamento intencional registrado"
REVIEW_STATUS_UNREVIEWED = "não revisado"

# Lista versionada de fontes sem referência registradas como contexto intencional (Lote Accelerated 30).
INTENTIONAL_UNUSED_SOURCES_FILE = "intentional-unused-sources.json"
INTENTIONAL_UNUSED_SOURCES_SCHEMA = "hirs-ultra.catalog.intentional-unused-sources/v1"
UNUSED_STATUS_INTENTIONAL = "fonte de contexto intencional registrada"
UNUSED_STATUS_UNREVIEWED = "não revisada"


def _canonical_json_bytes(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _is_valid_iso_date(raw: Any) -> bool:
    if not isinstance(raw, str) or not ISO_DATE_RE.match(raw.strip()):
        return False
    try:
        date.fromisoformat(raw.strip())
        return True
    except ValueError:
        return False


def _is_valid_http_url(raw: Any) -> bool:
    if not isinstance(raw, str):
        return False
    text = raw.strip()
    if not text or any(ch.isspace() for ch in text):
        return False
    parsed = urlparse(text)
    return parsed.scheme in ("http", "https") and bool(parsed.netloc)


def _normalize_locator(raw: str) -> str:
    text = raw.strip()
    m = DOI_URL_RE.match(text)
    if m:
        doi = unquote(m.group(1)).rstrip(".,;)/").lower()
        return f"doi:{doi}"
    parsed = urlparse(text)
    scheme = parsed.scheme.lower()
    netloc = parsed.netloc.lower()
    path = parsed.path.rstrip("/")
    norm = f"{scheme}://{netloc}{path}"
    if parsed.query:
        norm += f"?{parsed.query}"
    return norm


def _extract_doi_from_url(raw: str) -> str | None:
    m = DOI_URL_RE.match(raw.strip())
    if not m:
        return None
    return m.group(1).rstrip(".,;)")


def _load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def audit_scientific_references(
    catalog_dir: Path,
) -> dict[str, Any]:
    sources_dir = catalog_dir / "sources"
    ontology_path = catalog_dir / "ontology.json"
    registry_path = catalog_dir / "registry.json"
    reading_path = catalog_dir / "reading.json"
    sire_path = catalog_dir / "sire.json"

    structural_errors: list[str] = []

    # 1. catalog/sources/*.json
    source_files = sorted(sources_dir.glob("*.json")) if sources_dir.is_dir() else []
    catalog_sources_by_id: dict[str, list[dict[str, Any]]] = defaultdict(list)
    total_source_file_entries = 0
    invalid_source_file_entries: list[dict[str, Any]] = []
    skipped_non_list_source_files: list[str] = []

    for sf in source_files:
        raw = _load_json(sf)
        if not isinstance(raw, list):
            # Alguns arquivos históricos (ex.: hio-0.8-legacy-onet-history.json) podem ser objetos
            skipped_non_list_source_files.append(sf.name)
            continue
        for idx, entry in enumerate(raw):
            total_source_file_entries += 1
            if not isinstance(entry, dict):
                invalid_source_file_entries.append(
                    {"file": sf.name, "index": idx, "reason": "entrada não é objeto JSON"}
                )
                structural_errors.append(f"{sf.name}[{idx}]: entrada não é objeto JSON.")
                continue
            sid = str(entry.get("id", "")).strip()
            citation = str(entry.get("citation", "")).strip()
            locator = str(entry.get("locator", "")).strip()
            accessed_on = str(entry.get("accessed_on", "")).strip()
            issues: list[str] = []
            if not sid:
                issues.append("id vazio")
            if not citation:
                issues.append("citation vazio")
            if not _is_valid_http_url(locator):
                issues.append("locator inválido (esperado URL http/https)")
            else:
                doi = _extract_doi_from_url(locator)
                if "doi.org/" in locator.lower() and (doi is None or not DOI_PATTERN.match(doi)):
                    issues.append("DOI malformado em locator")
            if not _is_valid_iso_date(accessed_on):
                issues.append("accessed_on inválido (esperado YYYY-MM-DD)")
            if issues:
                invalid_source_file_entries.append(
                    {"file": sf.name, "index": idx, "id": sid, "issues": issues}
                )
                structural_errors.append(f"{sf.name}[{idx}] ({sid or 'sem-id'}): {', '.join(issues)}.")
            if sid:
                catalog_sources_by_id[sid].append(
                    {
                        "file": sf.name,
                        "id": sid,
                        "citation": citation,
                        "locator": locator,
                        "accessed_on": accessed_on,
                    }
                )

    duplicate_source_ids_across_files: list[dict[str, Any]] = []
    conflicting_source_ids_across_files: list[dict[str, Any]] = []
    for sid in sorted(catalog_sources_by_id):
        entries = catalog_sources_by_id[sid]
        if len(entries) > 1:
            files = sorted(e["file"] for e in entries)
            duplicate_source_ids_across_files.append(
                {"id": sid, "count": len(entries), "files": files}
            )
            distinct_locators = sorted({e["locator"] for e in entries})
            distinct_citations = sorted({e["citation"] for e in entries})
            if len(distinct_locators) > 1 or len(distinct_citations) > 1:
                conflicting_source_ids_across_files.append(
                    {
                        "id": sid,
                        "files": files,
                        "distinct_locators_count": len(distinct_locators),
                        "distinct_citations_count": len(distinct_citations),
                    }
                )
                structural_errors.append(
                    f"Fonte '{sid}' possui metadados divergentes entre arquivos em catalog/sources/: {', '.join(files)}."
                )

    # 2. catalog/ontology.json
    ontology = _load_json(ontology_path) if ontology_path.is_file() else {"sources": [], "nodes": [], "relations": []}
    onto_sources = ontology.get("sources", []) or []
    onto_sources_by_id: dict[str, dict[str, Any]] = {}
    invalid_ontology_sources: list[dict[str, Any]] = []
    duplicate_ontology_source_ids: list[str] = []

    for idx, entry in enumerate(onto_sources):
        sid = str(entry.get("id", "")).strip()
        citation = str(entry.get("citation", "")).strip()
        locator = str(entry.get("locator", "")).strip()
        accessed_on = str(entry.get("accessed_on", "")).strip()
        issues = []
        if not sid:
            issues.append("id vazio")
        if not citation:
            issues.append("citation vazio")
        if not _is_valid_http_url(locator):
            issues.append("locator inválido")
        else:
            doi = _extract_doi_from_url(locator)
            if "doi.org/" in locator.lower() and (doi is None or not DOI_PATTERN.match(doi)):
                issues.append("DOI malformado em locator")
        if not _is_valid_iso_date(accessed_on):
            issues.append("accessed_on inválido")
        if issues:
            invalid_ontology_sources.append({"index": idx, "id": sid, "issues": issues})
            structural_errors.append(f"ontology.json sources[{idx}] ({sid or 'sem-id'}): {', '.join(issues)}.")
        if sid:
            if sid in onto_sources_by_id:
                duplicate_ontology_source_ids.append(sid)
                structural_errors.append(f"ontology.json contém source id duplicado: '{sid}'.")
            else:
                onto_sources_by_id[sid] = {
                    "id": sid,
                    "citation": citation,
                    "locator": locator,
                    "accessed_on": accessed_on,
                }

    referenced_in_ontology: set[str] = set()
    for node in ontology.get("nodes", []) or []:
        for sid in node.get("source_ids", []) or []:
            referenced_in_ontology.add(str(sid))
    for rel in ontology.get("relations", []) or []:
        for sid in rel.get("source_ids", []) or []:
            referenced_in_ontology.add(str(sid))

    unused_ontology_source_ids = sorted(set(onto_sources_by_id) - referenced_in_ontology)

    # Cross-alignment between catalog/sources/*.json and catalog/ontology.json
    unlinked_catalog_source_ids = sorted(set(catalog_sources_by_id) - set(onto_sources_by_id))
    ontology_only_source_ids = sorted(set(onto_sources_by_id) - set(catalog_sources_by_id))
    cross_catalog_metadata_conflicts: list[dict[str, Any]] = []
    for sid in sorted(set(catalog_sources_by_id) & set(onto_sources_by_id)):
        onto_rec = onto_sources_by_id[sid]
        cat_locators = {e["locator"] for e in catalog_sources_by_id[sid]}
        cat_citations = {e["citation"] for e in catalog_sources_by_id[sid]}
        if onto_rec["locator"] not in cat_locators or onto_rec["citation"] not in cat_citations:
            cross_catalog_metadata_conflicts.append(
                {
                    "id": sid,
                    "ontology_locator": onto_rec["locator"],
                    "catalog_locators": sorted(cat_locators),
                    "locator_mismatch": onto_rec["locator"] not in cat_locators,
                    "citation_mismatch": onto_rec["citation"] not in cat_citations,
                }
            )
            structural_errors.append(
                f"Metadados de '{sid}' divergem entre catalog/sources/ e catalog/ontology.json."
            )

    # Normalized locator/DOI deduplication across ontology sources (observação descritiva, sem fusão)
    norm_locator_to_ids: dict[str, set[str]] = defaultdict(set)
    for sid, rec in onto_sources_by_id.items():
        if _is_valid_http_url(rec["locator"]):
            norm_locator_to_ids[_normalize_locator(rec["locator"])].add(sid)

    shared_normalized_locators = sorted(
        (
            {
                "normalized_locator": norm,
                "source_ids": sorted(sids),
                "count": len(sids),
            }
            for norm, sids in norm_locator_to_ids.items()
            if len(sids) > 1
        ),
        key=lambda item: (-item["count"], item["normalized_locator"]),
    )

    # 2b. Compartilhamentos intencionais registrados (decisão humana versionada).
    # Um localizador compartilhado só é "intencional registrado" quando existe entrada na lista
    # com o mesmo localizador normalizado e exatamente o mesmo conjunto de IDs. Qualquer ID novo
    # que passe a compartilhar o localizador volta a aparecer como "não revisado".
    intentional_path = catalog_dir / INTENTIONAL_SHARED_LOCATORS_FILE
    intentional_entries: dict[str, dict[str, Any]] = {}
    intentional_decision: dict[str, Any] = {
        "file": INTENTIONAL_SHARED_LOCATORS_FILE,
        "present": intentional_path.is_file(),
        "schema": None,
        "decision_note": None,
        "decided_on": None,
    }
    if intentional_path.is_file():
        try:
            intentional_raw = _load_json(intentional_path)
        except (ValueError, OSError):
            intentional_raw = None
            structural_errors.append(f"{INTENTIONAL_SHARED_LOCATORS_FILE}: JSON inválido.")
        if intentional_raw is not None:
            if not isinstance(intentional_raw, dict):
                structural_errors.append(f"{INTENTIONAL_SHARED_LOCATORS_FILE}: esperado objeto JSON.")
            else:
                intentional_decision["schema"] = intentional_raw.get("schema")
                intentional_decision["decision_note"] = intentional_raw.get("decision_note")
                intentional_decision["decided_on"] = intentional_raw.get("decided_on")
                if intentional_raw.get("schema") != INTENTIONAL_SHARED_LOCATORS_SCHEMA:
                    structural_errors.append(
                        f"{INTENTIONAL_SHARED_LOCATORS_FILE}: esquema inesperado "
                        f"(esperado '{INTENTIONAL_SHARED_LOCATORS_SCHEMA}')."
                    )
                if not _is_valid_iso_date(intentional_raw.get("decided_on")):
                    structural_errors.append(
                        f"{INTENTIONAL_SHARED_LOCATORS_FILE}: decided_on inválido (esperado YYYY-MM-DD)."
                    )
                entries = intentional_raw.get("entries")
                if not isinstance(entries, list):
                    structural_errors.append(f"{INTENTIONAL_SHARED_LOCATORS_FILE}: entries deve ser lista.")
                else:
                    for eidx, entry in enumerate(entries):
                        if not isinstance(entry, dict):
                            structural_errors.append(
                                f"{INTENTIONAL_SHARED_LOCATORS_FILE} entries[{eidx}]: entrada não é objeto JSON."
                            )
                            continue
                        norm = str(entry.get("normalized_locator", "")).strip()
                        sids = entry.get("source_ids")
                        reason = str(entry.get("reason", "")).strip()
                        if not norm or not isinstance(sids, list) or len(sids) < 2 or not all(
                            isinstance(s, str) and s.strip() for s in sids
                        ) or not reason:
                            structural_errors.append(
                                f"{INTENTIONAL_SHARED_LOCATORS_FILE} entries[{eidx}]: exige normalized_locator, "
                                "ao menos dois source_ids e reason."
                            )
                            continue
                        if norm in intentional_entries:
                            structural_errors.append(
                                f"{INTENTIONAL_SHARED_LOCATORS_FILE} entries[{eidx}]: localizador repetido '{norm}'."
                            )
                            continue
                        intentional_entries[norm] = {
                            "source_ids": sorted({s.strip() for s in sids}),
                            "reason": reason,
                        }

    intentional_shared: list[dict[str, Any]] = []
    unreviewed_shared: list[dict[str, Any]] = []
    matched_intentional: set[str] = set()
    for item in shared_normalized_locators:
        recorded = intentional_entries.get(item["normalized_locator"])
        if recorded is not None and recorded["source_ids"] == item["source_ids"]:
            matched_intentional.add(item["normalized_locator"])
            intentional_shared.append(
                {
                    **item,
                    "review_status": REVIEW_STATUS_INTENTIONAL,
                    "reason": recorded["reason"],
                    "decision_note": intentional_decision["decision_note"],
                    "decided_on": intentional_decision["decided_on"],
                }
            )
        else:
            unreviewed_shared.append({**item, "review_status": REVIEW_STATUS_UNREVIEWED})
    unmatched_intentional = sorted(set(intentional_entries) - matched_intentional)

    # 2c. Fontes sem referência registradas como contexto intencional (decisão humana versionada).
    # Uma fonte sem referência só é "contexto intencional registrado" quando seu ID consta da lista.
    # Uma fonte registrada que passe a ser citada deixa de ser sem referência e aparece em
    # unmatched_entries, sem ser contada como intencional.
    unused_path = catalog_dir / INTENTIONAL_UNUSED_SOURCES_FILE
    unused_entries: dict[str, str] = {}
    unused_decision: dict[str, Any] = {
        "file": INTENTIONAL_UNUSED_SOURCES_FILE,
        "present": unused_path.is_file(),
        "schema": None,
        "decision_note": None,
        "decided_on": None,
    }
    if unused_path.is_file():
        try:
            unused_raw = _load_json(unused_path)
        except (ValueError, OSError):
            unused_raw = None
            structural_errors.append(f"{INTENTIONAL_UNUSED_SOURCES_FILE}: JSON inválido.")
        if unused_raw is not None:
            if not isinstance(unused_raw, dict):
                structural_errors.append(f"{INTENTIONAL_UNUSED_SOURCES_FILE}: esperado objeto JSON.")
            else:
                unused_decision["schema"] = unused_raw.get("schema")
                unused_decision["decision_note"] = unused_raw.get("decision_note")
                unused_decision["decided_on"] = unused_raw.get("decided_on")
                if unused_raw.get("schema") != INTENTIONAL_UNUSED_SOURCES_SCHEMA:
                    structural_errors.append(
                        f"{INTENTIONAL_UNUSED_SOURCES_FILE}: esquema inesperado "
                        f"(esperado '{INTENTIONAL_UNUSED_SOURCES_SCHEMA}')."
                    )
                if not _is_valid_iso_date(unused_raw.get("decided_on")):
                    structural_errors.append(
                        f"{INTENTIONAL_UNUSED_SOURCES_FILE}: decided_on inválido (esperado YYYY-MM-DD)."
                    )
                entries = unused_raw.get("entries")
                if not isinstance(entries, list):
                    structural_errors.append(f"{INTENTIONAL_UNUSED_SOURCES_FILE}: entries deve ser lista.")
                else:
                    for eidx, entry in enumerate(entries):
                        if not isinstance(entry, dict):
                            structural_errors.append(
                                f"{INTENTIONAL_UNUSED_SOURCES_FILE} entries[{eidx}]: entrada não é objeto JSON."
                            )
                            continue
                        sid = str(entry.get("source_id", "")).strip()
                        reason = str(entry.get("reason", "")).strip()
                        if not sid or not reason:
                            structural_errors.append(
                                f"{INTENTIONAL_UNUSED_SOURCES_FILE} entries[{eidx}]: exige source_id e reason."
                            )
                            continue
                        if sid in unused_entries:
                            structural_errors.append(
                                f"{INTENTIONAL_UNUSED_SOURCES_FILE} entries[{eidx}]: fonte repetida '{sid}'."
                            )
                            continue
                        unused_entries[sid] = reason

    unused_with_status: list[dict[str, Any]] = []
    intentional_unused: list[dict[str, Any]] = []
    unreviewed_unused: list[dict[str, Any]] = []
    for sid in unused_ontology_source_ids:
        if sid in unused_entries:
            item = {
                "source_id": sid,
                "review_status": UNUSED_STATUS_INTENTIONAL,
                "reason": unused_entries[sid],
                "decision_note": unused_decision["decision_note"],
                "decided_on": unused_decision["decided_on"],
            }
            intentional_unused.append(item)
        else:
            item = {"source_id": sid, "review_status": UNUSED_STATUS_UNREVIEWED}
            unreviewed_unused.append(item)
        unused_with_status.append(item)
    unmatched_unused = sorted(set(unused_entries) - set(unused_ontology_source_ids))
    shared_with_status = sorted(
        intentional_shared + unreviewed_shared,
        key=lambda item: (-item["count"], item["normalized_locator"]),
    )

    # 3. catalog/registry.json (sources and brazilian_validation.evidence)
    registry = _load_json(registry_path) if registry_path.is_file() else {"instruments": []}
    reg_instruments = registry.get("instruments", []) or []
    invalid_registry_sources: list[dict[str, Any]] = []
    registry_evidence_urls_count = 0
    registry_evidence_dois_count = 0
    for inst in reg_instruments:
        iid = str(inst.get("id", "")).strip()
        src = inst.get("source")
        if src is not None and str(src).strip() and not _is_valid_http_url(src):
            invalid_registry_sources.append({"instrument_id": iid, "field": "source", "value": str(src)})
            structural_errors.append(f"registry.json instrumento '{iid}': source inválido.")
        bv = inst.get("brazilian_validation") or {}
        for ev in bv.get("evidence", []) or []:
            ev_text = str(ev)
            urls = URL_RE.findall(ev_text)
            registry_evidence_urls_count += len(urls)
            for u in urls:
                if "doi.org/" in u.lower():
                    registry_evidence_dois_count += 1
        satepsi = inst.get("satepsi") or {}
        s_src = satepsi.get("source")
        if s_src is not None and str(s_src).strip() and not _is_valid_http_url(s_src):
            invalid_registry_sources.append({"instrument_id": iid, "field": "satepsi.source", "value": str(s_src)})
            structural_errors.append(f"registry.json instrumento '{iid}': satepsi.source inválido.")

    # 4. catalog/reading.json
    reading = _load_json(reading_path) if reading_path.is_file() else []
    invalid_reading_entries: list[dict[str, Any]] = []
    reading_urls: dict[str, int] = defaultdict(int)
    for idx, item in enumerate(reading if isinstance(reading, list) else []):
        title = str(item.get("title", "")).strip() if isinstance(item, dict) else ""
        url = str(item.get("url", "")).strip() if isinstance(item, dict) else ""
        purpose = str(item.get("purpose", "")).strip() if isinstance(item, dict) else ""
        issues = []
        if not title:
            issues.append("title vazio")
        if not _is_valid_http_url(url):
            issues.append("url inválida")
        else:
            reading_urls[_normalize_locator(url)] += 1
        if not purpose:
            issues.append("purpose vazio")
        if issues:
            invalid_reading_entries.append({"index": idx, "title": title, "issues": issues})
            structural_errors.append(f"reading.json[{idx}]: {', '.join(issues)}.")

    duplicate_reading_urls = sorted(u for u, c in reading_urls.items() if c > 1)

    # 5. catalog/sire.json
    sire = _load_json(sire_path) if sire_path.is_file() else {"dossiers": []}
    sire_dossiers = sire.get("dossiers", []) or []
    sire_references_count = 0
    invalid_sire_references: list[dict[str, Any]] = []
    sire_field_sources_count = 0
    for dos in sire_dossiers:
        did = str(dos.get("id", "")).strip()
        for ridx, ref in enumerate(dos.get("references", []) or []):
            sire_references_count += 1
            r_title = str(ref.get("title", "")).strip()
            r_url = ref.get("url")
            r_doi = ref.get("doi")
            issues = []
            if not r_title:
                issues.append("title vazio")
            if r_url is not None and str(r_url).strip() and not _is_valid_http_url(r_url):
                issues.append("url inválida")
            if r_doi is not None and str(r_doi).strip() and not DOI_PATTERN.match(str(r_doi).strip()):
                issues.append("doi malformado")
            if issues:
                invalid_sire_references.append({"dossier_id": did, "index": ridx, "issues": issues})
                structural_errors.append(f"sire.json dossiê '{did}' ref[{ridx}]: {', '.join(issues)}.")
        for fname, fobj in (dos.get("fields") or {}).items():
            if isinstance(fobj, dict):
                fsrc = fobj.get("source")
                if fsrc is not None and str(fsrc).strip():
                    sire_field_sources_count += 1
                    if not _is_valid_http_url(fsrc):
                        invalid_sire_references.append(
                            {"dossier_id": did, "field": fname, "issues": ["source URL inválida"]}
                        )
                        structural_errors.append(f"sire.json dossiê '{did}' campo '{fname}': source inválido.")

    payload: dict[str, Any] = {
        "schema": SCHEMA,
        "version": VERSION,
        "abstention_statement": ABSTENTION_STATEMENT,
        "private_fields_excluded": list(PRIVATE_FIELDS_EXCLUDED),
        "summary": {
            "source_files_scanned": len(source_files),
            "source_files_non_list_skipped": len(skipped_non_list_source_files),
            "catalog_source_entries_total": total_source_file_entries,
            "catalog_unique_source_ids": len(catalog_sources_by_id),
            "ontology_sources_total": len(onto_sources),
            "ontology_unique_source_ids": len(onto_sources_by_id),
            "ontology_referenced_source_ids": len(referenced_in_ontology),
            "unused_ontology_source_ids_count": len(unused_ontology_source_ids),
            "intentional_unused_ontology_source_ids_count": len(intentional_unused),
            "unreviewed_unused_ontology_source_ids_count": len(unreviewed_unused),
            "duplicate_source_ids_across_files_count": len(duplicate_source_ids_across_files),
            "conflicting_source_ids_across_files_count": len(conflicting_source_ids_across_files),
            "cross_catalog_metadata_conflicts_count": len(cross_catalog_metadata_conflicts),
            "shared_normalized_locators_count": len(shared_normalized_locators),
            "intentional_shared_normalized_locators_count": len(intentional_shared),
            "unreviewed_shared_normalized_locators_count": len(unreviewed_shared),
            "unlinked_catalog_source_ids_count": len(unlinked_catalog_source_ids),
            "ontology_only_source_ids_count": len(ontology_only_source_ids),
            "registry_instruments_audited": len(reg_instruments),
            "registry_evidence_urls_count": registry_evidence_urls_count,
            "registry_evidence_dois_count": registry_evidence_dois_count,
            "reading_entries_audited": len(reading) if isinstance(reading, list) else 0,
            "sire_dossiers_audited": len(sire_dossiers),
            "sire_references_audited": sire_references_count,
            "sire_field_sources_audited": sire_field_sources_count,
            "structural_integrity_valid": len(structural_errors) == 0,
            "structural_errors_count": len(structural_errors),
        },
        "catalog_sources_audit": {
            "skipped_non_list_files": skipped_non_list_source_files,
            "invalid_entries": invalid_source_file_entries,
            "duplicate_ids_across_files": duplicate_source_ids_across_files,
            "conflicting_ids_across_files": conflicting_source_ids_across_files,
        },
        "ontology_sources_audit": {
            "invalid_entries": invalid_ontology_sources,
            "duplicate_source_ids": sorted(set(duplicate_ontology_source_ids)),
            "unused_source_ids_count": len(unused_ontology_source_ids),
            "unused_source_ids_sample": unused_ontology_source_ids[:25],
            "unused_sources_with_review_status": unused_with_status[:25],
            "intentional_unused_source_ids_count": len(intentional_unused),
            "intentional_unused_sources": intentional_unused,
            "unreviewed_unused_source_ids_count": len(unreviewed_unused),
            "unreviewed_unused_source_ids": unreviewed_unused,
            "intentional_unused_sources_registry": {
                **unused_decision,
                "entries_count": len(unused_entries),
                "unmatched_entries": unmatched_unused,
            },
            "shared_normalized_locators_count": len(shared_normalized_locators),
            "shared_normalized_locators_sample": shared_with_status[:25],
            "intentional_shared_normalized_locators_count": len(intentional_shared),
            "intentional_shared_normalized_locators": intentional_shared,
            "unreviewed_shared_normalized_locators_count": len(unreviewed_shared),
            "unreviewed_shared_normalized_locators": unreviewed_shared,
            "intentional_shared_locators_registry": {
                **intentional_decision,
                "entries_count": len(intentional_entries),
                "unmatched_entries": unmatched_intentional,
            },
        },
        "cross_catalog_alignment": {
            "unlinked_catalog_source_ids_count": len(unlinked_catalog_source_ids),
            "unlinked_catalog_source_ids_sample": unlinked_catalog_source_ids[:25],
            "ontology_only_source_ids_count": len(ontology_only_source_ids),
            "ontology_only_source_ids_sample": ontology_only_source_ids[:25],
            "metadata_conflicts": cross_catalog_metadata_conflicts,
        },
        "auxiliary_catalogs_audit": {
            "invalid_registry_sources": invalid_registry_sources,
            "invalid_reading_entries": invalid_reading_entries,
            "duplicate_reading_urls": duplicate_reading_urls,
            "invalid_sire_references": invalid_sire_references,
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
    shared_rows = "".join(
        f"<tr><td><code>{esc(item['normalized_locator'])}</code></td>"
        f"<td>{item['count']}</td>"
        f"<td>{', '.join('<code>' + esc(sid) + '</code>' for sid in item['source_ids'])}</td>"
        f"<td>{esc(item['review_status'])}</td></tr>"
        for item in report["ontology_sources_audit"]["shared_normalized_locators_sample"]
    ) or "<tr><td colspan='4'>Nenhum localizador normalizado compartilhado por múltiplos IDs.</td></tr>"
    err_items = (
        "".join(f"<li>{esc(e)}</li>" for e in report["structural_errors"])
        or "<li>Nenhum erro estrutural detectado.</li>"
    )
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Auditoria de Referências Científicas — HIRS Ultra</title>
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
<h1>Auditoria Determinística de Referências Científicas (HIRS Ultra)</h1>
<div class="box">
  <p><strong>Esquema:</strong> <code>{esc(report['schema'])}</code> (v{esc(report['version'])})</p>
  <p><strong>Estado estrutural:</strong> <span class="{'ok' if s['structural_integrity_valid'] else 'fail'}">{esc(status_txt)}</span></p>
  <p><strong>SHA-256 canônico:</strong> <code>{esc(report['audit_sha256'])}</code></p>
  <p><strong>Abstenção científica:</strong> {esc(report['abstention_statement'])}</p>
  <p><strong>Campos privados excluídos:</strong> <code>{esc(', '.join(report['private_fields_excluded']))}</code></p>
</div>
<h2>Resumo descritivo</h2>
<table>
  <thead><tr><th>Indicador descritivo</th><th>Contagem</th></tr></thead>
  <tbody>
    <tr><td>Arquivos em <code>catalog/sources/*.json</code></td><td>{s['source_files_scanned']} ({s['catalog_source_entries_total']} entradas; {s['catalog_unique_source_ids']} IDs únicos)</td></tr>
    <tr><td>Fontes em <code>catalog/ontology.json</code></td><td>{s['ontology_sources_total']} ({s['ontology_unique_source_ids']} IDs únicos; {s['ontology_referenced_source_ids']} referenciados)</td></tr>
    <tr><td>Instrumentos em <code>catalog/registry.json</code></td><td>{s['registry_instruments_audited']} ({s['registry_evidence_urls_count']} URLs, {s['registry_evidence_dois_count']} DOIs em evidências)</td></tr>
    <tr><td>Leituras em <code>catalog/reading.json</code></td><td>{s['reading_entries_audited']}</td></tr>
    <tr><td>Dossiês SIRE / referências / fontes de campo</td><td>{s['sire_dossiers_audited']} / {s['sire_references_audited']} / {s['sire_field_sources_audited']}</td></tr>
    <tr><td>Localizadores normalizados compartilhados (observação descritiva)</td><td>{s['shared_normalized_locators_count']}</td></tr>
    <tr><td>Compartilhamentos intencionais registrados</td><td>{s['intentional_shared_normalized_locators_count']}</td></tr>
    <tr><td>Compartilhamentos não revisados</td><td>{s['unreviewed_shared_normalized_locators_count']}</td></tr>
    <tr><td>Fontes da ontologia sem referência</td><td>{s['unused_ontology_source_ids_count']}</td></tr>
    <tr><td>Fontes sem referência registradas como contexto intencional</td><td>{s['intentional_unused_ontology_source_ids_count']}</td></tr>
    <tr><td>Fontes sem referência não revisadas</td><td>{s['unreviewed_unused_ontology_source_ids_count']}</td></tr>
    <tr><td>Conflitos de metadados entre catálogos</td><td>{s['cross_catalog_metadata_conflicts_count']}</td></tr>
  </tbody>
</table>
<h2>Amostra de localizadores normalizados compartilhados (revisão humana)</h2>
<table>
  <thead><tr><th>Localizador normalizado</th><th>Qtd. IDs</th><th>IDs de fonte</th><th>Situação da revisão</th></tr></thead>
  <tbody>{shared_rows}</tbody>
</table>
<h2>Erros estruturais</h2>
<ul>{err_items}</ul>
</body>
</html>
"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Auditoria determinística de formato, deduplicação e consistência de referências científicas."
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

    report = audit_scientific_references(args.catalog_dir)
    if args.html_report is not None:
        args.html_report.parent.mkdir(parents=True, exist_ok=True)
        args.html_report.write_text(render_html_report(report), encoding="utf-8")

    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        s = report["summary"]
        print(
            f"Auditoria de referências ({report['schema']}): "
            f"válida={s['structural_integrity_valid']} | erros={s['structural_errors_count']} | "
            f"fontes_ontologia={s['ontology_unique_source_ids']} | "
            f"localizadores_compartilhados={s['shared_normalized_locators_count']} | "
            f"intencionais_registrados={s['intentional_shared_normalized_locators_count']} | "
            f"nao_revisados={s['unreviewed_shared_normalized_locators_count']} | "
            f"fontes_sem_referencia={s['unused_ontology_source_ids_count']} | "
            f"sem_referencia_nao_revisadas={s['unreviewed_unused_ontology_source_ids_count']} | "
            f"sha256={report['audit_sha256']}"
        )
    return 0 if report["summary"]["structural_integrity_valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
