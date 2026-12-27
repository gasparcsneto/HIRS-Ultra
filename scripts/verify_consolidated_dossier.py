#!/usr/bin/env python3
"""Verificador offline independente de integridade SHA-256 e diff estrutural do Dossiê Consolidado (HIVO).

Utiliza exclusivamente a biblioteca padrão do Python 3 (zero dependências externas) e reproduz
byte a byte a serialização JSON canônica do servidor Rust (serde_json::to_vec) para recalcular
domain_sha256 e master_sha256 de snapshots exportados do dossiê consolidado do HIRS Ultra.

Uso:
  python3 scripts/verify_consolidated_dossier.py dossie.json
  python3 scripts/verify_consolidated_dossier.py dossie.json --json
  python3 scripts/verify_consolidated_dossier.py snapshot_a.json --diff snapshot_b.json
  python3 scripts/verify_consolidated_dossier.py snapshot_a.json --diff snapshot_b.json --json

Códigos de saída:
  0 — integridade criptográfica e salvaguardas de privacidade válidas (em --diff, ambos válidos)
  1 — divergência de hash SHA-256, duplicidade estrutural ou violação de salvaguarda de privacidade
  2 — erro de uso, arquivo inexistente, JSON malformado ou esquema inválido
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path
from typing import Any

API_SCHEMA = "hirs-ultra.evidence.consolidated-dossier/v1"
UI_BUNDLE_SCHEMA = "hirs-ultra.analysis.consolidated-dossier/v1"
CLI_OUTPUT_SCHEMA = "hirs-ultra.cli.consolidated-dossier-verification/v1"

ABSTENTION_TEXT = (
    "Verificação criptográfica offline e comparação estritamente descritiva de manifestos "
    "de domínio, contagens das 12 tabelas SQLCipher e higiene referencial para fins exclusivos "
    "de auditoria e reprodutibilidade. Mantém abstenção explícita de inferência conjunta entre "
    "métodos e nunca representa escore composto, índice global, confiabilidade, ranking ou diagnóstico."
)


class SnapshotValidationError(ValueError):
    """Erro estrutural ou de esquema no JSON do snapshot do dossiê consolidado."""


def _require_dict(value: Any, field_name: str) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise SnapshotValidationError(f"Campo '{field_name}' deve ser um objeto JSON.")
    return value


def _require_list(value: Any, field_name: str) -> list[Any]:
    if not isinstance(value, list):
        raise SnapshotValidationError(f"Campo '{field_name}' deve ser uma lista JSON.")
    return value


def _require_str(value: Any, field_name: str) -> str:
    if not isinstance(value, str):
        raise SnapshotValidationError(f"Campo '{field_name}' deve ser uma string.")
    return value


def _require_opt_str(value: Any, field_name: str) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise SnapshotValidationError(f"Campo '{field_name}' deve ser string ou null.")
    return value


def _require_non_neg_int(value: Any, field_name: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise SnapshotValidationError(f"Campo '{field_name}' deve ser inteiro não negativo.")
    return value


def _require_bool(value: Any, field_name: str) -> bool:
    if not isinstance(value, bool):
        raise SnapshotValidationError(f"Campo '{field_name}' deve ser booleano.")
    return value


def _require_str_list(value: Any, field_name: str) -> list[str]:
    items = _require_list(value, field_name)
    out: list[str] = []
    for idx, item in enumerate(items):
        out.append(_require_str(item, f"{field_name}[{idx}]"))
    return out


def canonical_json_bytes(payload: dict[str, Any]) -> bytes:
    """Serializa payload exatamente como serde_json::to_vec em Rust (UTF-8 compacto, ordem preservada)."""
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def sha256_hex(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def compute_domain_sha256(domain: dict[str, Any]) -> str:
    """Recalcula domain_sha256 seguindo exatamente a ordem de campos de ConsolidatedDomainHashPayload."""
    payload = {
        "domain_key": domain["domain_key"],
        "phase_code": domain["phase_code"],
        "label": domain["label"],
        "section_anchor": domain["section_anchor"],
        "tables": domain["tables"],
        "record_count": domain["record_count"],
        "evidence_link_count": domain["evidence_link_count"],
        "revoked_or_inactive_count": domain["revoked_or_inactive_count"],
        "earliest_recorded_at": domain["earliest_recorded_at"],
        "latest_recorded_at": domain["latest_recorded_at"],
        "has_records": domain["has_records"],
        "redacted_fields": domain["redacted_fields"],
        "source_audit_sha256": domain["source_audit_sha256"],
    }
    return sha256_hex(canonical_json_bytes(payload))


def compute_master_sha256(
    recomputed_domains: list[tuple[str, str]],
    table_counts: list[dict[str, Any]],
    integrity_hygiene: dict[str, Any],
) -> str:
    """Recalcula master_sha256 seguindo exatamente a ordem de campos de ConsolidatedMasterHashPayload."""
    payload = {
        "schema": API_SCHEMA,
        "domains": [
            {"domain_key": key, "domain_sha256": digest}
            for key, digest in recomputed_domains
        ],
        "table_counts": [
            {"table_name": tc["table_name"], "row_count": tc["row_count"]}
            for tc in table_counts
        ],
        "integrity_hygiene": {
            "active_consent_events": integrity_hygiene["active_consent_events"],
            "revoked_consent_events": integrity_hygiene["revoked_consent_events"],
            "evidence_links_total": integrity_hygiene["evidence_links_total"],
            "orphan_evidence_links_count": integrity_hygiene["orphan_evidence_links_count"],
            "personal_entries_narrative_exposed": integrity_hygiene["personal_entries_narrative_exposed"],
            "personal_profile_alias_exposed": integrity_hygiene["personal_profile_alias_exposed"],
        },
    }
    return sha256_hex(canonical_json_bytes(payload))


def parse_snapshot(raw: Any) -> dict[str, Any]:
    """Valida e normaliza um snapshot de dossiê consolidado (API v1 ou pacote exportado pela UI v1)."""
    obj = _require_dict(raw, "root")
    schema = _require_str(obj.get("schema"), "schema")
    provenance = obj.get("provenance")
    if provenance is not None:
        provenance = _require_dict(provenance, "provenance")

    if schema == API_SCHEMA:
        pass
    elif schema == UI_BUNDLE_SCHEMA:
        if provenance is not None and provenance.get("source_schema") is not None:
            source_schema = _require_str(provenance.get("source_schema"), "provenance.source_schema")
            if source_schema != API_SCHEMA:
                raise SnapshotValidationError(
                    f"provenance.source_schema inválido: '{source_schema}' (esperado '{API_SCHEMA}')."
                )
    else:
        raise SnapshotValidationError(
            f"Esquema não suportado: '{schema}'. Esperado '{API_SCHEMA}' ou '{UI_BUNDLE_SCHEMA}'."
        )

    master_raw = obj.get("master_sha256")
    if master_raw is None and provenance is not None:
        master_raw = provenance.get("master_sha256")
    if not isinstance(master_raw, str) or not master_raw.strip():
        raise SnapshotValidationError("Campo obrigatório 'master_sha256' ausente ou vazio.")
    claimed_master_sha256 = master_raw.strip()

    generated_at_raw = obj.get("generated_at")
    if generated_at_raw is None and provenance is not None:
        generated_at_raw = provenance.get("generated_at")
    generated_at = _require_opt_str(generated_at_raw, "generated_at")

    hygiene_raw = _require_dict(obj.get("integrity_hygiene"), "integrity_hygiene")
    integrity_hygiene = {
        "active_consent_events": _require_non_neg_int(
            hygiene_raw.get("active_consent_events"), "integrity_hygiene.active_consent_events"
        ),
        "revoked_consent_events": _require_non_neg_int(
            hygiene_raw.get("revoked_consent_events"), "integrity_hygiene.revoked_consent_events"
        ),
        "evidence_links_total": _require_non_neg_int(
            hygiene_raw.get("evidence_links_total"), "integrity_hygiene.evidence_links_total"
        ),
        "orphan_evidence_links_count": _require_non_neg_int(
            hygiene_raw.get("orphan_evidence_links_count"),
            "integrity_hygiene.orphan_evidence_links_count",
        ),
        "personal_entries_narrative_exposed": _require_bool(
            hygiene_raw.get("personal_entries_narrative_exposed"),
            "integrity_hygiene.personal_entries_narrative_exposed",
        ),
        "personal_profile_alias_exposed": _require_bool(
            hygiene_raw.get("personal_profile_alias_exposed"),
            "integrity_hygiene.personal_profile_alias_exposed",
        ),
    }

    table_counts_raw = _require_list(obj.get("table_counts"), "table_counts")
    table_counts: list[dict[str, Any]] = []
    for idx, entry in enumerate(table_counts_raw):
        tc = _require_dict(entry, f"table_counts[{idx}]")
        table_counts.append(
            {
                "table_name": _require_str(tc.get("table_name"), f"table_counts[{idx}].table_name"),
                "row_count": _require_non_neg_int(tc.get("row_count"), f"table_counts[{idx}].row_count"),
            }
        )

    domains_raw = _require_list(obj.get("domains"), "domains")
    domains: list[dict[str, Any]] = []
    for idx, entry in enumerate(domains_raw):
        d = _require_dict(entry, f"domains[{idx}]")
        domains.append(
            {
                "domain_key": _require_str(d.get("domain_key"), f"domains[{idx}].domain_key"),
                "phase_code": _require_str(d.get("phase_code"), f"domains[{idx}].phase_code"),
                "label": _require_str(d.get("label"), f"domains[{idx}].label"),
                "section_anchor": _require_str(
                    d.get("section_anchor"), f"domains[{idx}].section_anchor"
                ),
                "tables": _require_str_list(d.get("tables"), f"domains[{idx}].tables"),
                "record_count": _require_non_neg_int(
                    d.get("record_count"), f"domains[{idx}].record_count"
                ),
                "evidence_link_count": _require_non_neg_int(
                    d.get("evidence_link_count"), f"domains[{idx}].evidence_link_count"
                ),
                "revoked_or_inactive_count": _require_non_neg_int(
                    d.get("revoked_or_inactive_count"), f"domains[{idx}].revoked_or_inactive_count"
                ),
                "earliest_recorded_at": _require_opt_str(
                    d.get("earliest_recorded_at"), f"domains[{idx}].earliest_recorded_at"
                ),
                "latest_recorded_at": _require_opt_str(
                    d.get("latest_recorded_at"), f"domains[{idx}].latest_recorded_at"
                ),
                "has_records": _require_bool(d.get("has_records"), f"domains[{idx}].has_records"),
                "redacted_fields": _require_str_list(
                    d.get("redacted_fields"), f"domains[{idx}].redacted_fields"
                ),
                "source_audit_sha256": _require_opt_str(
                    d.get("source_audit_sha256"), f"domains[{idx}].source_audit_sha256"
                ),
                "domain_sha256": _require_str(
                    d.get("domain_sha256"), f"domains[{idx}].domain_sha256"
                ),
            }
        )

    return {
        "schema": schema,
        "generated_at": generated_at,
        "claimed_master_sha256": claimed_master_sha256,
        "table_counts": table_counts,
        "integrity_hygiene": integrity_hygiene,
        "domains": domains,
    }


def verify_snapshot(raw: Any) -> dict[str, Any]:
    """Recalcula todos os hashes SHA-256 de um snapshot e verifica integridade e privacidade."""
    snap = parse_snapshot(raw)

    seen_domains: set[str] = set()
    duplicate_domain_keys: list[str] = []
    recomputed_pairs: list[tuple[str, str]] = []
    domain_checks: list[dict[str, Any]] = []

    for d in snap["domains"]:
        key = d["domain_key"]
        if key in seen_domains:
            duplicate_domain_keys.append(key)
        else:
            seen_domains.add(key)

        recomputed = compute_domain_sha256(d)
        valid = recomputed == d["domain_sha256"]
        recomputed_pairs.append((key, recomputed))
        domain_checks.append(
            {
                "domain_key": key,
                "phase_code": d["phase_code"],
                "label": d["label"],
                "claimed_domain_sha256": d["domain_sha256"],
                "recomputed_domain_sha256": recomputed,
                "domain_sha256_valid": valid,
                "source_audit_sha256": d["source_audit_sha256"],
                "record_count": d["record_count"],
                "evidence_link_count": d["evidence_link_count"],
                "revoked_or_inactive_count": d["revoked_or_inactive_count"],
            }
        )

    seen_tables: set[str] = set()
    duplicate_table_names: list[str] = []
    for tc in snap["table_counts"]:
        tname = tc["table_name"]
        if tname in seen_tables:
            duplicate_table_names.append(tname)
        else:
            seen_tables.add(tname)

    recomputed_master = compute_master_sha256(
        recomputed_pairs, snap["table_counts"], snap["integrity_hygiene"]
    )
    all_domain_hashes_valid = (
        len(snap["domains"]) > 0
        and len(duplicate_domain_keys) == 0
        and all(item["domain_sha256_valid"] for item in domain_checks)
    )
    master_sha256_valid = recomputed_master == snap["claimed_master_sha256"]
    hygiene = snap["integrity_hygiene"]
    privacy_guards_intact = (
        hygiene["personal_entries_narrative_exposed"] is False
        and hygiene["personal_profile_alias_exposed"] is False
    )
    self_integrity_valid = (
        all_domain_hashes_valid
        and master_sha256_valid
        and privacy_guards_intact
        and len(duplicate_domain_keys) == 0
        and len(duplicate_table_names) == 0
    )

    return {
        "schema": CLI_OUTPUT_SCHEMA,
        "snapshot_schema": snap["schema"],
        "snapshot_generated_at": snap["generated_at"],
        "claimed_master_sha256": snap["claimed_master_sha256"],
        "recomputed_master_sha256": recomputed_master,
        "master_sha256_valid": master_sha256_valid,
        "all_domain_hashes_valid": all_domain_hashes_valid,
        "privacy_guards_intact": privacy_guards_intact,
        "self_integrity_valid": self_integrity_valid,
        "duplicate_domain_keys": duplicate_domain_keys,
        "duplicate_table_names": duplicate_table_names,
        "domain_count": len(snap["domains"]),
        "table_count": len(snap["table_counts"]),
        "domains": domain_checks,
        "table_counts": snap["table_counts"],
        "integrity_hygiene": hygiene,
        "abstention": ABSTENTION_TEXT,
    }


def compare_snapshots(raw_a: Any, raw_b: Any) -> dict[str, Any]:
    """Verifica ambos os snapshots offline e calcula deltas descritivos B - A."""
    ver_a = verify_snapshot(raw_a)
    ver_b = verify_snapshot(raw_b)

    domains_a: dict[str, dict[str, Any]] = {}
    for d in ver_a["domains"]:
        domains_a.setdefault(d["domain_key"], d)
    domains_b: dict[str, dict[str, Any]] = {}
    for d in ver_b["domains"]:
        domains_b.setdefault(d["domain_key"], d)

    all_domain_keys = sorted(set(domains_a.keys()) | set(domains_b.keys()))
    domain_diffs: list[dict[str, Any]] = []
    domains_unchanged = 0
    domains_modified = 0
    domains_added = 0
    domains_removed = 0

    for key in all_domain_keys:
        da = domains_a.get(key)
        db = domains_b.get(key)
        if da is not None and db is not None:
            rec_delta = db["record_count"] - da["record_count"]
            link_delta = db["evidence_link_count"] - da["evidence_link_count"]
            rev_delta = db["revoked_or_inactive_count"] - da["revoked_or_inactive_count"]
            audit_changed = da["source_audit_sha256"] != db["source_audit_sha256"]
            sha_matches = (
                da["recomputed_domain_sha256"] == db["recomputed_domain_sha256"]
                and da["domain_sha256_valid"]
                and db["domain_sha256_valid"]
            )
            if sha_matches and rec_delta == 0 and link_delta == 0 and rev_delta == 0 and not audit_changed:
                status = "unchanged"
                domains_unchanged += 1
            else:
                status = "modified"
                domains_modified += 1
            domain_diffs.append(
                {
                    "domain_key": key,
                    "phase_code": db["phase_code"],
                    "label": db["label"],
                    "status": status,
                    "domain_sha256_a": da["recomputed_domain_sha256"],
                    "domain_sha256_b": db["recomputed_domain_sha256"],
                    "domain_sha256_valid_a": da["domain_sha256_valid"],
                    "domain_sha256_valid_b": db["domain_sha256_valid"],
                    "source_audit_sha256_changed": audit_changed,
                    "record_count_a": da["record_count"],
                    "record_count_b": db["record_count"],
                    "record_count_delta": rec_delta,
                    "evidence_link_count_a": da["evidence_link_count"],
                    "evidence_link_count_b": db["evidence_link_count"],
                    "evidence_link_count_delta": link_delta,
                    "revoked_or_inactive_count_a": da["revoked_or_inactive_count"],
                    "revoked_or_inactive_count_b": db["revoked_or_inactive_count"],
                    "revoked_or_inactive_count_delta": rev_delta,
                }
            )
        elif db is not None:
            domains_added += 1
            domain_diffs.append(
                {
                    "domain_key": key,
                    "phase_code": db["phase_code"],
                    "label": db["label"],
                    "status": "added",
                    "domain_sha256_a": None,
                    "domain_sha256_b": db["recomputed_domain_sha256"],
                    "domain_sha256_valid_a": None,
                    "domain_sha256_valid_b": db["domain_sha256_valid"],
                    "source_audit_sha256_changed": db["source_audit_sha256"] is not None,
                    "record_count_a": None,
                    "record_count_b": db["record_count"],
                    "record_count_delta": db["record_count"],
                    "evidence_link_count_a": None,
                    "evidence_link_count_b": db["evidence_link_count"],
                    "evidence_link_count_delta": db["evidence_link_count"],
                    "revoked_or_inactive_count_a": None,
                    "revoked_or_inactive_count_b": db["revoked_or_inactive_count"],
                    "revoked_or_inactive_count_delta": db["revoked_or_inactive_count"],
                }
            )
        else:
            assert da is not None
            domains_removed += 1
            domain_diffs.append(
                {
                    "domain_key": key,
                    "phase_code": da["phase_code"],
                    "label": da["label"],
                    "status": "removed",
                    "domain_sha256_a": da["recomputed_domain_sha256"],
                    "domain_sha256_b": None,
                    "domain_sha256_valid_a": da["domain_sha256_valid"],
                    "domain_sha256_valid_b": None,
                    "source_audit_sha256_changed": da["source_audit_sha256"] is not None,
                    "record_count_a": da["record_count"],
                    "record_count_b": None,
                    "record_count_delta": -da["record_count"],
                    "evidence_link_count_a": da["evidence_link_count"],
                    "evidence_link_count_b": None,
                    "evidence_link_count_delta": -da["evidence_link_count"],
                    "revoked_or_inactive_count_a": da["revoked_or_inactive_count"],
                    "revoked_or_inactive_count_b": None,
                    "revoked_or_inactive_count_delta": -da["revoked_or_inactive_count"],
                }
            )

    tables_a = {t["table_name"]: t["row_count"] for t in ver_a["table_counts"]}
    tables_b = {t["table_name"]: t["row_count"] for t in ver_b["table_counts"]}
    all_tables = sorted(set(tables_a.keys()) | set(tables_b.keys()))
    table_diffs: list[dict[str, Any]] = []
    tables_unchanged = 0
    tables_modified = 0
    for tname in all_tables:
        ra = tables_a.get(tname)
        rb = tables_b.get(tname)
        delta = (rb or 0) - (ra or 0)
        changed = ra != rb
        if changed:
            tables_modified += 1
        else:
            tables_unchanged += 1
        table_diffs.append(
            {
                "table_name": tname,
                "row_count_a": ra,
                "row_count_b": rb,
                "row_delta": delta,
                "changed": changed,
            }
        )

    ha = ver_a["integrity_hygiene"]
    hb = ver_b["integrity_hygiene"]
    hygiene_diff = {
        "active_consent_events_delta": hb["active_consent_events"] - ha["active_consent_events"],
        "revoked_consent_events_delta": hb["revoked_consent_events"] - ha["revoked_consent_events"],
        "evidence_links_total_delta": hb["evidence_links_total"] - ha["evidence_links_total"],
        "orphan_evidence_links_delta": hb["orphan_evidence_links_count"] - ha["orphan_evidence_links_count"],
        "privacy_guards_intact_a": ver_a["privacy_guards_intact"],
        "privacy_guards_intact_b": ver_b["privacy_guards_intact"],
        "changed": (
            ha["active_consent_events"] != hb["active_consent_events"]
            or ha["revoked_consent_events"] != hb["revoked_consent_events"]
            or ha["evidence_links_total"] != hb["evidence_links_total"]
            or ha["orphan_evidence_links_count"] != hb["orphan_evidence_links_count"]
            or ver_a["privacy_guards_intact"] != ver_b["privacy_guards_intact"]
        ),
    }

    master_sha256_identical = (
        ver_a["self_integrity_valid"]
        and ver_b["self_integrity_valid"]
        and ver_a["recomputed_master_sha256"] == ver_b["recomputed_master_sha256"]
    )

    return {
        "schema": CLI_OUTPUT_SCHEMA,
        "both_self_integrity_valid": ver_a["self_integrity_valid"] and ver_b["self_integrity_valid"],
        "master_sha256_identical": master_sha256_identical,
        "snapshot_a": {
            "snapshot_schema": ver_a["snapshot_schema"],
            "snapshot_generated_at": ver_a["snapshot_generated_at"],
            "claimed_master_sha256": ver_a["claimed_master_sha256"],
            "recomputed_master_sha256": ver_a["recomputed_master_sha256"],
            "self_integrity_valid": ver_a["self_integrity_valid"],
            "privacy_guards_intact": ver_a["privacy_guards_intact"],
            "domain_count": ver_a["domain_count"],
            "table_count": ver_a["table_count"],
        },
        "snapshot_b": {
            "snapshot_schema": ver_b["snapshot_schema"],
            "snapshot_generated_at": ver_b["snapshot_generated_at"],
            "claimed_master_sha256": ver_b["claimed_master_sha256"],
            "recomputed_master_sha256": ver_b["recomputed_master_sha256"],
            "self_integrity_valid": ver_b["self_integrity_valid"],
            "privacy_guards_intact": ver_b["privacy_guards_intact"],
            "domain_count": ver_b["domain_count"],
            "table_count": ver_b["table_count"],
        },
        "domains_unchanged_count": domains_unchanged,
        "domains_modified_count": domains_modified,
        "domains_added_count": domains_added,
        "domains_removed_count": domains_removed,
        "tables_unchanged_count": tables_unchanged,
        "tables_modified_count": tables_modified,
        "domain_diffs": domain_diffs,
        "table_diffs": table_diffs,
        "hygiene_diff": hygiene_diff,
        "abstention": ABSTENTION_TEXT,
    }


def _fmt_delta(value: int) -> str:
    return f"+{value}" if value > 0 else str(value)


def _format_human_single(result: dict[str, Any], path_label: str) -> str:
    status = "VÁLIDO (SHA-256 íntegro)" if result["self_integrity_valid"] else "DIVERGENTE / ADULTERADO"
    lines = [
        f"HIRS Ultra — Verificador Offline do Dossiê Consolidado (HIVO)",
        f"Arquivo: {path_label}",
        f"Situação: {status}",
        f"Esquema: {result['snapshot_schema']}",
        f"SHA-256 mestre declarado : {result['claimed_master_sha256']}",
        f"SHA-256 mestre recalculado: {result['recomputed_master_sha256']} ({'válido' if result['master_sha256_valid'] else 'DIVERGENTE'})",
        f"Domínios verificados: {result['domain_count']} ({'todos válidos' if result['all_domain_hashes_valid'] else 'com divergência'})",
        f"Tabelas inventariadas: {result['table_count']}",
        f"Salvaguardas de privacidade (narrative/alias): {'íntegras' if result['privacy_guards_intact'] else 'VIOLADAS'}",
    ]
    if result["duplicate_domain_keys"]:
        lines.append(f"Domínios duplicados: {', '.join(result['duplicate_domain_keys'])}")
    if result["duplicate_table_names"]:
        lines.append(f"Tabelas duplicadas: {', '.join(result['duplicate_table_names'])}")
    bad_domains = [d for d in result["domains"] if not d["domain_sha256_valid"]]
    if bad_domains:
        lines.append("Domínios com divergência de SHA-256:")
        for d in bad_domains:
            lines.append(
                f"  - [{d['phase_code']}] {d['domain_key']}: declarado={d['claimed_domain_sha256'][:12]}… recalculado={d['recomputed_domain_sha256'][:12]}…"
            )
    lines.append(f"Nota de abstenção: {result['abstention']}")
    return "\n".join(lines)


def _format_human_diff(result: dict[str, Any], path_a: str, path_b: str) -> str:
    status = "AMBOS VÁLIDOS" if result["both_self_integrity_valid"] else "INTEGRIDADE COMPROMETIDA"
    match = "IDÊNTICOS" if result["master_sha256_identical"] else "DIFERENTES"
    lines = [
        "HIRS Ultra — Comparação Offline de Snapshots do Dossiê Consolidado (HIVO)",
        f"Snapshot A: {path_a} ({'válido' if result['snapshot_a']['self_integrity_valid'] else 'INVÁLIDO'})",
        f"Snapshot B: {path_b} ({'válido' if result['snapshot_b']['self_integrity_valid'] else 'INVÁLIDO'})",
        f"Integridade: {status} | SHA-256 mestre: {match}",
        f"  A: {result['snapshot_a']['recomputed_master_sha256']}",
        f"  B: {result['snapshot_b']['recomputed_master_sha256']}",
        (
            f"Domínios (B - A): {result['domains_unchanged_count']} inalterados, "
            f"{result['domains_modified_count']} alterados, "
            f"{result['domains_added_count']} adicionados, "
            f"{result['domains_removed_count']} removidos"
        ),
        (
            f"Tabelas SQLCipher (B - A): {result['tables_unchanged_count']} inalteradas, "
            f"{result['tables_modified_count']} alteradas"
        ),
    ]
    changed_domains = [d for d in result["domain_diffs"] if d["status"] != "unchanged"]
    if changed_domains:
        lines.append("Diferenças descritivas por domínio:")
        for d in changed_domains:
            lines.append(
                f"  - [{d['phase_code']}] {d['domain_key']} ({d['status']}): "
                f"Δregistros={_fmt_delta(d['record_count_delta'])}, "
                f"Δvínculos={_fmt_delta(d['evidence_link_count_delta'])}, "
                f"Δrev/inat={_fmt_delta(d['revoked_or_inactive_count_delta'])}"
            )
    changed_tables = [t for t in result["table_diffs"] if t["changed"]]
    if changed_tables:
        lines.append("Diferenças descritivas por tabela:")
        for t in changed_tables:
            lines.append(
                f"  - {t['table_name']}: A={t['row_count_a']} -> B={t['row_count_b']} (Δ={_fmt_delta(t['row_delta'])})"
            )
    lines.append(f"Nota de abstenção: {result['abstention']}")
    return "\n".join(lines)


def _load_json_file(path: Path) -> Any:
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as exc:
        raise SnapshotValidationError(f"Não foi possível ler '{path}': {exc}") from exc
    try:
        return json.loads(text)
    except json.JSONDecodeError as exc:
        raise SnapshotValidationError(f"JSON inválido em '{path}': {exc}") from exc


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Verificador offline independente de integridade SHA-256 e diff estrutural "
            "para snapshots do dossiê consolidado do HIRS Ultra."
        )
    )
    parser.add_argument("snapshot", type=Path, help="Caminho para o arquivo JSON do dossiê consolidado.")
    parser.add_argument(
        "--diff",
        type=Path,
        default=None,
        metavar="OTHER_SNAPSHOT",
        help="Compara o snapshot principal (A) com um segundo snapshot (B) completamente offline.",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emite resultado estruturado em JSON (esquema hirs-ultra.cli.consolidated-dossier-verification/v1).",
    )
    args = parser.parse_args(argv)

    try:
        raw_a = _load_json_file(args.snapshot)
        if args.diff is not None:
            raw_b = _load_json_file(args.diff)
            result = compare_snapshots(raw_a, raw_b)
            ok = result["both_self_integrity_valid"]
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_diff(result, str(args.snapshot), str(args.diff)))
            return 0 if ok else 1

        result = verify_snapshot(raw_a)
        ok = result["self_integrity_valid"]
        if args.json:
            print(json.dumps(result, ensure_ascii=False, indent=2))
        else:
            print(_format_human_single(result, str(args.snapshot)))
        return 0 if ok else 1
    except SnapshotValidationError as exc:
        if args.json:
            print(
                json.dumps(
                    {
                        "schema": CLI_OUTPUT_SCHEMA,
                        "error": str(exc),
                    },
                    ensure_ascii=False,
                    indent=2,
                ),
                file=sys.stderr,
            )
        else:
            print(f"Erro de validação: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
