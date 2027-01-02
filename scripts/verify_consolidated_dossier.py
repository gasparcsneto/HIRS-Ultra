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
  python3 scripts/verify_consolidated_dossier.py --series s1.json s2.json [s3.json ...] [--json] [--html-report serie.html]

Códigos de saída:
  0 — integridade criptográfica e salvaguardas de privacidade válidas (em --diff, ambos válidos; em --series, todos válidos)
  1 — divergência de hash SHA-256, duplicidade estrutural ou violação de salvaguarda de privacidade
  2 — erro de uso, arquivo inexistente, JSON malformado ou esquema inválido
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import sys
import zipfile
from pathlib import Path
from typing import Any

API_SCHEMA = "hirs-ultra.evidence.consolidated-dossier/v1"
UI_BUNDLE_SCHEMA = "hirs-ultra.analysis.consolidated-dossier/v1"
UI_SNAPSHOT_SCHEMA = "hirs-ultra.analysis.consolidated-dossier-snapshot/v1"
ARCHIVAL_MANIFEST_SCHEMA = "hirs-ultra.evidence.archival-dossier-manifest/v1"
ARCHIVAL_BUNDLE_SCHEMA = "hirs-ultra.analysis.archival-dossier-bundle/v1"
CLI_OUTPUT_SCHEMA = "hirs-ultra.cli.consolidated-dossier-verification/v1"
DIFF_REPORT_SCHEMA = "hirs-ultra.analysis.snapshot-diff-report/v1"
REPRODUCIBILITY_BUNDLE_SCHEMA = "hirs-ultra.analysis.reproducibility-bundle/v1"
REPRODUCIBILITY_BUNDLE_VERIFICATION_SCHEMA = "hirs-ultra.analysis.reproducibility-bundle-verification/v1"
CUSTODY_LEDGER_SCHEMA = "hirs-ultra.analysis.custody-ledger/v1"
CUSTODY_LEDGER_VERIFICATION_SCHEMA = "hirs-ultra.analysis.custody-ledger-verification/v1"
CUSTODY_LEDGER_VERSION = 1
CUSTODY_GENESIS_SHA256 = "0" * 64
COMPLIANCE_ATTESTATION_SCHEMA = "hirs-ultra.analysis.compliance-attestation/v1"
COMPLIANCE_ATTESTATION_VERIFICATION_SCHEMA = (
    "hirs-ultra.analysis.compliance-attestation-verification/v1"
)
COMPLIANCE_ATTESTATION_VERSION = "1.0.0"
COMPLIANCE_ATTESTATION_REQUIRED_INVARIANT_IDS = (
    "consent_governance_active",
    "zero_pii_exposure_contract",
    "structural_referential_integrity",
    "ontology_atlas_coverage",
    "multidomain_cryptographic_completeness",
    "non_inferential_abstention_present",
    "reproducibility_offline_verifiable",
)
COMPLIANCE_ATTESTATION_VALID_STATUSES = (
    "atendido",
    "pendente",
    "observacao_descritiva",
)
COMPLIANCE_ATTESTATION_SOURCE_DIGEST_KEYS = (
    "master_sha256",
    "manifest_sha256",
    "governance_sha256",
    "structural_integrity_sha256",
    "atlas_coverage_sha256",
)
COMPLIANCE_ATTESTATION_PRIVATE_FIELDS = (
    "personal_entries.narrative",
    "personal_profile.alias",
)
COMPLIANCE_ATTESTATION_ABSTENTION_TEXT = (
    "Verificação offline estritamente descritiva do Atestado de Conformidade Científica (HIAT). "
    "Confere exclusivamente contagens inteiras, exclusão estrutural de PII e integridade SHA-256 "
    "canônica, mantendo abstenção explícita de inferência conjunta ou clínica e nunca implicando "
    "nota, percentual de conformidade, escore psicométrico, confiabilidade, tendência ou diagnóstico."
)

ATLAS_DOMAIN_COVERAGE_SCHEMA = "hirs-ultra.evidence.atlas-domain-coverage/v1"
ATLAS_COVERAGE_VERIFICATION_SCHEMA = "hirs-ultra.analysis.atlas-coverage-verification/v1"
PROVENANCE_RECONCILIATION_SCHEMA = "hirs-ultra.analysis.provenance-reconciliation/v1"
PROVENANCE_RECONCILIATION_VERSION = "1.0.0"
PROVENANCE_RECONCILIATION_ANCHOR_KEYS = (
    "master_sha256",
    "manifest_sha256",
    "governance_sha256",
    "structural_integrity_sha256",
    "atlas_coverage_sha256",
    "attestation_sha256",
)
ATLAS_COVERAGE_ABSTENTION_TEXT = (
    "Verificação offline estritamente descritiva do Mapa de Cobertura Ontológica Atlas ↔ 12 domínios (HIAC). "
    "Confere exclusivamente contagens inteiras de perspectivas, nós e vínculos, exclusão estrutural de PII e "
    "integridade SHA-256 canônica, mantendo abstenção explícita de inferência conjunta ou clínica e nunca "
    "representando intensidade de traço, confiabilidade psicométrica, índice composto, ranking ou diagnóstico."
)

CONSENT_GOVERNANCE_SCHEMA = "hirs-ultra.evidence.consent-governance-audit/v1"
CONSENT_GOVERNANCE_VERIFICATION_SCHEMA = "hirs-ultra.analysis.consent-governance-verification/v1"
CONSENT_GOVERNANCE_ABSTENTION_TEXT = (
    "Verificação offline estritamente descritiva da Trilha de Governança de Consentimento (HICG). "
    "Confere exclusivamente contagens inteiras de eventos, escopos e versões, exclusão estrutural de PII e "
    "integridade SHA-256 canônica, mantendo abstenção explícita de inferência conjunta ou clínica e nunca "
    "implicando certificação jurídica, escore de confiança, ranking ou diagnóstico."
)

STRUCTURAL_INTEGRITY_SCHEMA = "hirs-ultra.evidence.structural-integrity-audit/v1"
ONTOLOGY_INTEGRITY_AUDIT_SCHEMA = "hirs-ultra.analysis.ontology-integrity-audit/v1"
SCIENTIFIC_REFERENCE_AUDIT_SCHEMA = "hirs-ultra.analysis.scientific-reference-audit/v1"
PROTOCOL_INDICATOR_AUDIT_SCHEMA = "hirs-ultra.analysis.protocol-indicator-audit/v1"
AUXILIARY_CATALOG_AUDIT_SCHEMA = "hirs-ultra.analysis.auxiliary-catalog-audit/v1"
OPERATIONAL_CATALOG_AUDIT_SCHEMA = "hirs-ultra.analysis.operational-catalogs-audit/v1"
CATALOG_GOVERNANCE_SUMMARY_SCHEMA = "hirs-ultra.analysis.catalog-governance-summary/v1"
CATALOG_AUDIT_SCHEMA_TO_KIND: dict[str, str] = {
    ONTOLOGY_INTEGRITY_AUDIT_SCHEMA: "ontology_integrity_audit",
    SCIENTIFIC_REFERENCE_AUDIT_SCHEMA: "scientific_reference_audit",
    PROTOCOL_INDICATOR_AUDIT_SCHEMA: "protocol_indicator_audit",
    AUXILIARY_CATALOG_AUDIT_SCHEMA: "auxiliary_catalog_audit",
    OPERATIONAL_CATALOG_AUDIT_SCHEMA: "operational_catalog_audit",
    CATALOG_GOVERNANCE_SUMMARY_SCHEMA: "catalog_governance_summary",
}
STRUCTURAL_INTEGRITY_VERIFICATION_SCHEMA = "hirs-ultra.analysis.structural-integrity-verification/v1"
STRUCTURAL_INTEGRITY_ABSTENTION_TEXT = (
    "Verificação offline estritamente descritiva da Auditoria de Integridade Estrutural (HISI). "
    "Confere exclusivamente contagens inteiras de tabelas, checagens e achados técnicos, exclusão estrutural "
    "de PII e integridade SHA-256 canônica, mantendo abstenção explícita de inferência conjunta ou clínica e "
    "nunca implicando confiabilidade psicométrica, validade clínica, índice composto, ranking ou diagnóstico."
)
PROVENANCE_RECONCILIATION_ABSTENTION_TEXT = (
    "Reconciliação determinística offline estritamente descritiva de proveniência criptográfica (SHA-256), "
    "contagens de cobertura e inclusão em cadeia de custódia entre artefatos HIRS Ultra. Mantém abstenção "
    "explícita de inferência conjunta ou clínica e nunca produz escore psicométrico, índice composto, "
    "confiabilidade, tendência longitudinal, progressão clínica, ranking ou diagnóstico."
)
CUSTODY_ABSTENTION_TEXT = (
    "Livro-razão criptográfico estritamente descritivo de cadeia de custódia para auditoria "
    "e reprodutibilidade offline de artefatos HIRS Ultra. Registra exclusivamente hashes "
    "SHA-256 encadeados, esquemas declarados e status de verificação estrutural, mantendo "
    "abstenção explícita de inferência conjunta ou clínica e nunca representando escore "
    "composto, tendência, progressão clínica, confiabilidade, ranking ou diagnóstico."
)
ZIP_FIXED_DATETIME = (2026, 1, 1, 0, 0, 0)
ZIP_REQUIRED_CONTENT_FILES = (
    "README.txt",
    "bundle.json",
    "consolidated_dossier.json",
    "manifest.json",
    "verification_report.html",
)
ZIP_REQUIRED_ALL_FILES = (
    "README.txt",
    "SHA256SUMS.txt",
    "bundle.json",
    "consolidated_dossier.json",
    "manifest.json",
    "verification_report.html",
)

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


def _require_int(value: Any, field_name: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise SnapshotValidationError(f"Campo '{field_name}' deve ser um inteiro não negativo.")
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


def compute_manifest_sha256(
    *,
    version: str,
    total_domains: int,
    populated_domains: int,
    empty_domains: int,
    total_tables: int,
    master_sha256: str,
    component_digests: list[dict[str, Any]],
    table_counts: list[dict[str, Any]],
    recomputed_domains: list[tuple[str, str]],
    privacy_guarantees: dict[str, Any],
) -> str:
    """Recalcula manifest_sha256 seguindo exatamente a ordem de campos de ArchivalManifestHashPayload."""
    payload = {
        "schema": ARCHIVAL_MANIFEST_SCHEMA,
        "version": version,
        "total_domains": total_domains,
        "populated_domains": populated_domains,
        "empty_domains": empty_domains,
        "total_tables": total_tables,
        "master_sha256": master_sha256,
        "component_digests": [
            {
                "component_key": cd["component_key"],
                "phase_code": cd["phase_code"],
                "sha256": cd["sha256"],
            }
            for cd in component_digests
        ],
        "table_counts": [
            {"table_name": tc["table_name"], "row_count": tc["row_count"]}
            for tc in table_counts
        ],
        "domains": [
            {"domain_key": key, "domain_sha256": digest}
            for key, digest in recomputed_domains
        ],
        "privacy_guarantees": {
            "personal_entries_narrative_read": privacy_guarantees["personal_entries_narrative_read"],
            "personal_profile_alias_read": privacy_guarantees["personal_profile_alias_read"],
            "redacted_fields": privacy_guarantees["redacted_fields"],
        },
    }
    return sha256_hex(canonical_json_bytes(payload))


def parse_snapshot(raw: Any) -> dict[str, Any]:
    """Valida e normaliza um snapshot de dossiê consolidado ou manifesto arquivável (API v1 ou UI v1)."""
    root_obj = _require_dict(raw, "root")
    schema = _require_str(root_obj.get("schema"), "schema")
    is_archival = False
    obj = root_obj

    if schema == API_SCHEMA:
        pass
    elif schema in (UI_BUNDLE_SCHEMA, UI_SNAPSHOT_SCHEMA):
        nested = root_obj.get("dossier") if root_obj.get("dossier") is not None else root_obj.get("snapshot")
        if nested is not None and isinstance(nested, dict):
            obj = _require_dict(nested, "dossier")
        provenance_check = root_obj.get("provenance")
        if provenance_check is not None:
            provenance_check = _require_dict(provenance_check, "provenance")
            if provenance_check.get("source_schema") is not None:
                source_schema = _require_str(
                    provenance_check.get("source_schema"), "provenance.source_schema"
                )
                if source_schema != API_SCHEMA:
                    raise SnapshotValidationError(
                        f"provenance.source_schema inválido: '{source_schema}' (esperado '{API_SCHEMA}')."
                    )
    elif schema == ARCHIVAL_MANIFEST_SCHEMA:
        is_archival = True
    elif schema == ARCHIVAL_BUNDLE_SCHEMA:
        is_archival = True
        manifest_inner = root_obj.get("manifest")
        if manifest_inner is not None:
            obj = _require_dict(manifest_inner, "manifest")
            inner_schema = _require_str(obj.get("schema"), "manifest.schema")
            if inner_schema != ARCHIVAL_MANIFEST_SCHEMA:
                raise SnapshotValidationError(
                    f"manifest.schema inválido: '{inner_schema}' (esperado '{ARCHIVAL_MANIFEST_SCHEMA}')."
                )
    else:
        raise SnapshotValidationError(
            f"Esquema não suportado: '{schema}'. Esperado '{API_SCHEMA}', '{UI_BUNDLE_SCHEMA}', "
            f"'{ARCHIVAL_MANIFEST_SCHEMA}' ou '{ARCHIVAL_BUNDLE_SCHEMA}'."
        )

    provenance = obj.get("provenance")
    if provenance is not None:
        provenance = _require_dict(provenance, "provenance")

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

    archival_meta: dict[str, Any] | None = None
    if is_archival:
        version = _require_str(obj.get("version"), "version")
        total_domains = _require_non_neg_int(obj.get("total_domains"), "total_domains")
        populated_domains = _require_non_neg_int(obj.get("populated_domains"), "populated_domains")
        empty_domains = _require_non_neg_int(obj.get("empty_domains"), "empty_domains")
        total_tables = _require_non_neg_int(obj.get("total_tables"), "total_tables")
        claimed_manifest_sha256 = _require_str(obj.get("manifest_sha256"), "manifest_sha256").strip()
        if not claimed_manifest_sha256:
            raise SnapshotValidationError("Campo obrigatório 'manifest_sha256' ausente ou vazio.")

        comp_raw = _require_list(obj.get("component_digests"), "component_digests")
        component_digests: list[dict[str, Any]] = []
        for idx, entry in enumerate(comp_raw):
            cd = _require_dict(entry, f"component_digests[{idx}]")
            component_digests.append(
                {
                    "component_key": _require_str(
                        cd.get("component_key"), f"component_digests[{idx}].component_key"
                    ),
                    "phase_code": _require_str(
                        cd.get("phase_code"), f"component_digests[{idx}].phase_code"
                    ),
                    "sha256": _require_str(cd.get("sha256"), f"component_digests[{idx}].sha256"),
                }
            )

        pg_raw = _require_dict(obj.get("privacy_guarantees"), "privacy_guarantees")
        privacy_guarantees = {
            "personal_entries_narrative_read": _require_bool(
                pg_raw.get("personal_entries_narrative_read"),
                "privacy_guarantees.personal_entries_narrative_read",
            ),
            "personal_profile_alias_read": _require_bool(
                pg_raw.get("personal_profile_alias_read"),
                "privacy_guarantees.personal_profile_alias_read",
            ),
            "redacted_fields": _require_str_list(
                pg_raw.get("redacted_fields"), "privacy_guarantees.redacted_fields"
            ),
        }

        archival_meta = {
            "version": version,
            "total_domains": total_domains,
            "populated_domains": populated_domains,
            "empty_domains": empty_domains,
            "total_tables": total_tables,
            "claimed_manifest_sha256": claimed_manifest_sha256,
            "component_digests": component_digests,
            "privacy_guarantees": privacy_guarantees,
        }

    return {
        "schema": schema,
        "generated_at": generated_at,
        "claimed_master_sha256": claimed_master_sha256,
        "table_counts": table_counts,
        "integrity_hygiene": integrity_hygiene,
        "domains": domains,
        "is_archival_manifest": is_archival,
        "archival_meta": archival_meta,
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
    archival_meta = snap["archival_meta"]
    is_archival_manifest = bool(snap["is_archival_manifest"] and archival_meta is not None)
    claimed_manifest_sha256: str | None = None
    recomputed_manifest_sha256: str | None = None
    manifest_sha256_valid: bool | None = None
    component_digests_valid: bool | None = None
    component_digests_out: list[dict[str, Any]] | None = None
    privacy_guarantees_out: dict[str, Any] | None = None
    privacy_guarantees_valid: bool | None = None

    if is_archival_manifest and archival_meta is not None:
        claimed_manifest_sha256 = archival_meta["claimed_manifest_sha256"]
        recomputed_manifest_sha256 = compute_manifest_sha256(
            version=archival_meta["version"],
            total_domains=archival_meta["total_domains"],
            populated_domains=archival_meta["populated_domains"],
            empty_domains=archival_meta["empty_domains"],
            total_tables=archival_meta["total_tables"],
            master_sha256=recomputed_master,
            component_digests=archival_meta["component_digests"],
            table_counts=snap["table_counts"],
            recomputed_domains=recomputed_pairs,
            privacy_guarantees=archival_meta["privacy_guarantees"],
        )
        manifest_sha256_valid = recomputed_manifest_sha256 == claimed_manifest_sha256

        domain_source_map = {d["domain_key"]: d["source_audit_sha256"] for d in domain_checks}
        expected_components = {
            "consolidated_dossier_master": ("HICP", recomputed_master),
            "hicg_governance": ("HICG", domain_source_map.get("governanca-consentimento")),
            "hisi_structural_integrity": ("HISI", domain_source_map.get("integridade-estrutural")),
            "hiac_atlas_coverage": ("HIAC", domain_source_map.get("cobertura-atlas-dominios")),
        }
        seen_components: set[str] = set()
        component_digests_out = []
        all_comp_ok = True
        for cd in archival_meta["component_digests"]:
            ckey = cd["component_key"]
            expected = expected_components.get(ckey)
            is_dup = ckey in seen_components
            seen_components.add(ckey)
            comp_ok = (
                not is_dup
                and expected is not None
                and cd["phase_code"] == expected[0]
                and expected[1] is not None
                and cd["sha256"] == expected[1]
            )
            if not comp_ok:
                all_comp_ok = False
            component_digests_out.append(
                {
                    "component_key": ckey,
                    "phase_code": cd["phase_code"],
                    "sha256": cd["sha256"],
                    "valid": comp_ok,
                }
            )
        if set(expected_components.keys()) != seen_components:
            all_comp_ok = False
        component_digests_valid = all_comp_ok

        pg = archival_meta["privacy_guarantees"]
        privacy_guarantees_out = pg
        redacted_set = set(pg["redacted_fields"])
        privacy_guarantees_valid = (
            pg["personal_entries_narrative_read"] is False
            and pg["personal_profile_alias_read"] is False
            and "personal_entries.narrative" in redacted_set
            and "personal_profile.alias" in redacted_set
        )
        privacy_guards_intact = privacy_guards_intact and privacy_guarantees_valid

    self_integrity_valid = (
        all_domain_hashes_valid
        and master_sha256_valid
        and privacy_guards_intact
        and len(duplicate_domain_keys) == 0
        and len(duplicate_table_names) == 0
        and (manifest_sha256_valid is not False)
        and (component_digests_valid is not False)
        and (privacy_guarantees_valid is not False)
    )

    out: dict[str, Any] = {
        "schema": CLI_OUTPUT_SCHEMA,
        "snapshot_schema": snap["schema"],
        "snapshot_generated_at": snap["generated_at"],
        "is_archival_manifest": is_archival_manifest,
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
    if is_archival_manifest:
        out.update(
            {
                "claimed_manifest_sha256": claimed_manifest_sha256,
                "recomputed_manifest_sha256": recomputed_manifest_sha256,
                "manifest_sha256_valid": manifest_sha256_valid,
                "component_digests_valid": component_digests_valid,
                "component_digests": component_digests_out,
                "privacy_guarantees": privacy_guarantees_out,
                "privacy_guarantees_valid": privacy_guarantees_valid,
            }
        )
    return out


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
                    "total_items_a": da["record_count"],
                    "total_items_b": db["record_count"],
                    "delta_items": rec_delta,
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
                    "total_items_a": None,
                    "total_items_b": db["record_count"],
                    "delta_items": db["record_count"],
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
                    "total_items_a": da["record_count"],
                    "total_items_b": None,
                    "delta_items": -da["record_count"],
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
                "delta": delta,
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

    comp_a = {c["component_key"]: c for c in (ver_a.get("component_digests") or [])}
    comp_b = {c["component_key"]: c for c in (ver_b.get("component_digests") or [])}
    all_comp_keys = sorted(set(comp_a.keys()) | set(comp_b.keys()))
    component_digests_diffs: list[dict[str, Any]] = []
    components_unchanged = 0
    components_modified = 0
    components_added = 0
    components_removed = 0
    for ckey in all_comp_keys:
        ca = comp_a.get(ckey)
        cb = comp_b.get(ckey)
        if ca is not None and cb is not None:
            same = ca["sha256"] == cb["sha256"] and bool(ca["valid"]) and bool(cb["valid"])
            cstatus = "unchanged" if same else "modified"
            if same:
                components_unchanged += 1
            else:
                components_modified += 1
            component_digests_diffs.append(
                {
                    "component_key": ckey,
                    "phase_code": cb["phase_code"],
                    "status": cstatus,
                    "sha256_a": ca["sha256"],
                    "sha256_b": cb["sha256"],
                    "valid_a": bool(ca["valid"]),
                    "valid_b": bool(cb["valid"]),
                }
            )
        elif cb is not None:
            components_added += 1
            component_digests_diffs.append(
                {
                    "component_key": ckey,
                    "phase_code": cb["phase_code"],
                    "status": "added",
                    "sha256_a": None,
                    "sha256_b": cb["sha256"],
                    "valid_a": None,
                    "valid_b": bool(cb["valid"]),
                }
            )
        else:
            assert ca is not None
            components_removed += 1
            component_digests_diffs.append(
                {
                    "component_key": ckey,
                    "phase_code": ca["phase_code"],
                    "status": "removed",
                    "sha256_a": ca["sha256"],
                    "sha256_b": None,
                    "valid_a": bool(ca["valid"]),
                    "valid_b": None,
                }
            )

    master_sha256_identical = (
        ver_a["self_integrity_valid"]
        and ver_b["self_integrity_valid"]
        and ver_a["recomputed_master_sha256"] == ver_b["recomputed_master_sha256"]
    )
    manifest_sha256_identical: bool | None = None
    if ver_a.get("is_archival_manifest") and ver_b.get("is_archival_manifest"):
        manifest_sha256_identical = (
            ver_a["self_integrity_valid"]
            and ver_b["self_integrity_valid"]
            and ver_a.get("recomputed_manifest_sha256") == ver_b.get("recomputed_manifest_sha256")
        )

    return {
        "schema": DIFF_REPORT_SCHEMA,
        "descriptive_only": True,
        "both_self_integrity_valid": ver_a["self_integrity_valid"] and ver_b["self_integrity_valid"],
        "master_sha256_identical": master_sha256_identical,
        "manifest_sha256_identical": manifest_sha256_identical,
        "snapshot_a": {
            "schema": ver_a["snapshot_schema"],
            "snapshot_schema": ver_a["snapshot_schema"],
            "snapshot_generated_at": ver_a["snapshot_generated_at"],
            "is_archival_manifest": ver_a["is_archival_manifest"],
            "master_sha256": ver_a["recomputed_master_sha256"],
            "claimed_master_sha256": ver_a["claimed_master_sha256"],
            "recomputed_master_sha256": ver_a["recomputed_master_sha256"],
            "manifest_sha256": ver_a.get("recomputed_manifest_sha256"),
            "manifest_sha256_valid": ver_a.get("manifest_sha256_valid"),
            "integrity_verified": ver_a["self_integrity_valid"],
            "self_integrity_valid": ver_a["self_integrity_valid"],
            "privacy_guards_intact": ver_a["privacy_guards_intact"],
            "domain_count": ver_a["domain_count"],
            "table_count": ver_a["table_count"],
        },
        "snapshot_b": {
            "schema": ver_b["snapshot_schema"],
            "snapshot_schema": ver_b["snapshot_schema"],
            "snapshot_generated_at": ver_b["snapshot_generated_at"],
            "is_archival_manifest": ver_b["is_archival_manifest"],
            "master_sha256": ver_b["recomputed_master_sha256"],
            "claimed_master_sha256": ver_b["claimed_master_sha256"],
            "recomputed_master_sha256": ver_b["recomputed_master_sha256"],
            "manifest_sha256": ver_b.get("recomputed_manifest_sha256"),
            "manifest_sha256_valid": ver_b.get("manifest_sha256_valid"),
            "integrity_verified": ver_b["self_integrity_valid"],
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
        "components_unchanged_count": components_unchanged,
        "components_modified_count": components_modified,
        "components_added_count": components_added,
        "components_removed_count": components_removed,
        "domain_diffs": domain_diffs,
        "table_diffs": table_diffs,
        "component_digests_diffs": component_digests_diffs,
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
    if result.get("is_archival_manifest"):
        lines.append(f"Manifesto SHA-256 declarado : {result['claimed_manifest_sha256']}")
        lines.append(
            f"Manifesto SHA-256 recalculado: {result['recomputed_manifest_sha256']} "
            f"({'válido' if result['manifest_sha256_valid'] else 'DIVERGENTE'})"
        )
        lines.append(
            f"Digests de componentes: {len(result.get('component_digests') or [])} "
            f"({'todos válidos' if result['component_digests_valid'] else 'COM DIVERGÊNCIA'})"
        )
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


def render_html_report(result: dict[str, Any], source_label: str) -> str:
    """Gera relatório arquivável imprimível autocontido em HTML (zero recursos externos, zero scripts)."""
    esc = lambda s: html.escape(str(s), quote=True)
    status_label = "VÁLIDO (integridade SHA-256 confirmada)" if result["self_integrity_valid"] else "DIVERGENTE / ADULTERADO"
    status_class = "ok" if result["self_integrity_valid"] else "bad"

    manifest_rows = ""
    if result.get("is_archival_manifest"):
        manifest_rows = (
            f"<tr><th>Manifesto SHA-256 declarado</th><td><code>{esc(result.get('claimed_manifest_sha256') or '—')}</code></td></tr>"
            f"<tr><th>Manifesto SHA-256 recalculado</th><td><code>{esc(result.get('recomputed_manifest_sha256') or '—')}</code> "
            f"({'válido' if result.get('manifest_sha256_valid') else 'DIVERGENTE'})</td></tr>"
        )

    component_section = ""
    if result.get("is_archival_manifest") and result.get("component_digests"):
        comp_trs = "".join(
            "<tr>"
            f"<td><code>{esc(c['component_key'])}</code></td>"
            f"<td>{esc(c['phase_code'])}</td>"
            f"<td><code>{esc(c['sha256'])}</code></td>"
            f"<td>{'Válido' if c['valid'] else 'Divergente'}</td>"
            "</tr>"
            for c in result["component_digests"]
        )
        component_section = (
            "<section>"
            "<h2>Digests de componentes</h2>"
            "<table><thead><tr><th>Componente</th><th>Fase</th><th>SHA-256</th><th>Situação</th></tr></thead>"
            f"<tbody>{comp_trs}</tbody></table>"
            "</section>"
        )

    domain_trs = "".join(
        "<tr>"
        f"<td>{esc(d['phase_code'])}</td>"
        f"<td><code>{esc(d['domain_key'])}</code><div class=\"sub\">{esc(d['label'])}</div></td>"
        f"<td>{esc(d['record_count'])}</td>"
        f"<td>{esc(d['evidence_link_count'])}</td>"
        f"<td><code>{esc(d['recomputed_domain_sha256'])}</code></td>"
        f"<td>{'Válido' if d['domain_sha256_valid'] else 'Divergente'}</td>"
        "</tr>"
        for d in result["domains"]
    )

    table_trs = "".join(
        "<tr>"
        f"<td><code>{esc(t['table_name'])}</code></td>"
        f"<td>{esc(t['row_count'])}</td>"
        "</tr>"
        for t in result["table_counts"]
    )

    hygiene = result["integrity_hygiene"]
    privacy_status = "Íntegras (narrative e alias nunca lidos ou expostos)" if result["privacy_guards_intact"] else "VIOLADAS"

    return (
        "<!DOCTYPE html>\n"
        "<html lang=\"pt-BR\">\n"
        "<head>\n"
        "<meta charset=\"utf-8\">\n"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
        "<title>HIRS Ultra — Relatório Arquivável Verificável Offline</title>\n"
        "<style>\n"
        "body{font-family:system-ui,-apple-system,Segoe UI,Roboto,DejaVu Sans,sans-serif;color:#111827;background:#ffffff;margin:24px;line-height:1.45;}\n"
        "h1,h2{color:#0f172a;margin:0 0 8px 0;}\n"
        "h2{margin-top:20px;font-size:1.1rem;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}\n"
        ".badge{display:inline-block;padding:4px 10px;border-radius:4px;font-weight:600;font-size:0.9rem;}\n"
        ".badge.ok{background:#dcfce7;color:#166534;border:1px solid #86efac;}\n"
        ".badge.bad{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;}\n"
        "table{width:100%;border-collapse:collapse;margin-top:8px;font-size:0.86rem;}\n"
        "th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;word-break:break-word;}\n"
        "th{background:#f8fafc;}\n"
        "code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.8rem;word-break:break-all;}\n"
        ".sub{color:#475569;font-size:0.8rem;}\n"
        ".abstention{margin-top:20px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:0.86rem;}\n"
        "@media print{body{margin:12mm;} section{break-inside:avoid;}}\n"
        "</style>\n"
        "</head>\n"
        "<body>\n"
        "<header>"
        "<h1>HIRS Ultra — Relatório Arquivável Descritivo Offline</h1>"
        f"<p><span class=\"badge {status_class}\">{esc(status_label)}</span></p>"
        "</header>"
        "<section>"
        "<h2>Resumo de verificação criptográfica</h2>"
        "<table><tbody>"
        f"<tr><th>Arquivo verificado</th><td><code>{esc(source_label)}</code></td></tr>"
        f"<tr><th>Esquema</th><td><code>{esc(result['snapshot_schema'])}</code></td></tr>"
        f"<tr><th>Gerado em</th><td>{esc(result.get('snapshot_generated_at') or '—')}</td></tr>"
        f"{manifest_rows}"
        f"<tr><th>Master SHA-256 declarado</th><td><code>{esc(result['claimed_master_sha256'])}</code></td></tr>"
        f"<tr><th>Master SHA-256 recalculado</th><td><code>{esc(result['recomputed_master_sha256'])}</code> "
        f"({'válido' if result['master_sha256_valid'] else 'DIVERGENTE'})</td></tr>"
        f"<tr><th>Domínios verificados</th><td>{esc(result['domain_count'])}</td></tr>"
        f"<tr><th>Tabelas SQLCipher</th><td>{esc(result['table_count'])}</td></tr>"
        f"<tr><th>Salvaguardas de privacidade</th><td>{esc(privacy_status)}</td></tr>"
        f"<tr><th>Eventos de consentimento (ativos / revogados)</th><td>{esc(hygiene['active_consent_events'])} / {esc(hygiene['revoked_consent_events'])}</td></tr>"
        f"<tr><th>Vínculos de evidência (total / órfãos)</th><td>{esc(hygiene['evidence_links_total'])} / {esc(hygiene['orphan_evidence_links_count'])}</td></tr>"
        "</tbody></table>"
        "</section>"
        f"{component_section}"
        "<section>"
        f"<h2>Domínios consolidados ({esc(result['domain_count'])})</h2>"
        "<table><thead><tr><th>Fase</th><th>Domínio</th><th>Registros</th><th>Vínculos</th><th>SHA-256 recalculado</th><th>Situação</th></tr></thead>"
        f"<tbody>{domain_trs}</tbody></table>"
        "</section>"
        "<section>"
        f"<h2>Contagens das tabelas SQLCipher ({esc(result['table_count'])})</h2>"
        "<table><thead><tr><th>Tabela</th><th>Linhas</th></tr></thead>"
        f"<tbody>{table_trs}</tbody></table>"
        "</section>"
        f"<section class=\"abstention\"><strong>Abstenção científica explícita:</strong> {esc(result['abstention'])}</section>"
        "</body>\n"
        "</html>\n"
    )


def render_diff_html_report(result: dict[str, Any], label_a: str, label_b: str) -> str:
    """Gera relatório descritivo imprimível autocontido de diff A vs B em HTML (zero scripts, zero recursos externos)."""
    esc = lambda s: html.escape(str(s), quote=True)
    both_ok = bool(result["both_self_integrity_valid"])
    status_label = (
        "AMBOS OS SNAPSHOTS ÍNTEGROS (SHA-256 VERIFICADO)"
        if both_ok
        else "ATENÇÃO: INTEGRIDADE COMPROMETIDA EM PELO MENOS UM SNAPSHOT"
    )
    status_class = "ok" if both_ok else "bad"
    snap_a = result["snapshot_a"]
    snap_b = result["snapshot_b"]

    manifest_rows = ""
    if snap_a.get("manifest_sha256") or snap_b.get("manifest_sha256"):
        manifest_rows = (
            f"<tr><th>Manifesto SHA-256</th>"
            f"<td><code>{esc(snap_a.get('manifest_sha256') or '—')}</code></td>"
            f"<td><code>{esc(snap_b.get('manifest_sha256') or '—')}</code></td></tr>"
        )

    component_section = ""
    comp_diffs = result.get("component_digests_diffs") or []
    if comp_diffs:
        comp_trs = "".join(
            "<tr>"
            f"<td><code>{esc(c['component_key'])}</code></td>"
            f"<td>{esc(c['phase_code'])}</td>"
            f"<td>{esc(c['status'])}</td>"
            f"<td><code>{esc(c.get('sha256_a') or '—')}</code></td>"
            f"<td><code>{esc(c.get('sha256_b') or '—')}</code></td>"
            "</tr>"
            for c in comp_diffs
        )
        component_section = (
            "<section>"
            f"<h2>Digests de componentes ({esc(len(comp_diffs))})</h2>"
            "<table><thead><tr><th>Componente</th><th>Fase</th><th>Situação</th><th>SHA-256 A</th><th>SHA-256 B</th></tr></thead>"
            f"<tbody>{comp_trs}</tbody></table>"
            "</section>"
        )

    domain_trs = "".join(
        "<tr>"
        f"<td>{esc(d['phase_code'])}</td>"
        f"<td><code>{esc(d['domain_key'])}</code><div class=\"sub\">{esc(d['label'])}</div></td>"
        f"<td>{esc(d['status'])}</td>"
        f"<td>{esc('—' if d['record_count_a'] is None else d['record_count_a'])}</td>"
        f"<td>{esc('—' if d['record_count_b'] is None else d['record_count_b'])}</td>"
        f"<td>{esc(_fmt_delta(d['record_count_delta']))}</td>"
        f"<td><code>{esc((d['domain_sha256_a'] or '—')[:16])}</code> → <code>{esc((d['domain_sha256_b'] or '—')[:16])}</code></td>"
        "</tr>"
        for d in result["domain_diffs"]
    )

    table_trs = "".join(
        "<tr>"
        f"<td><code>{esc(t['table_name'])}</code></td>"
        f"<td>{esc('—' if t['row_count_a'] is None else t['row_count_a'])}</td>"
        f"<td>{esc('—' if t['row_count_b'] is None else t['row_count_b'])}</td>"
        f"<td>{esc(_fmt_delta(t['row_delta']))}</td>"
        f"<td>{'Alterada' if t['changed'] else 'Inalterada'}</td>"
        "</tr>"
        for t in result["table_diffs"]
    )

    hyg = result["hygiene_diff"]

    return (
        "<!DOCTYPE html>\n"
        "<html lang=\"pt-BR\">\n"
        "<head>\n"
        "<meta charset=\"utf-8\">\n"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
        "<title>HIRS Ultra — Relatório Descritivo de Comparação de Snapshots (Offline)</title>\n"
        "<style>\n"
        "body{font-family:system-ui,-apple-system,Segoe UI,Roboto,DejaVu Sans,sans-serif;color:#111827;background:#ffffff;margin:24px;line-height:1.45;}\n"
        "h1,h2{color:#0f172a;margin:0 0 8px 0;}\n"
        "h2{margin-top:20px;font-size:1.1rem;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}\n"
        ".badge{display:inline-block;padding:4px 10px;border-radius:4px;font-weight:600;font-size:0.9rem;}\n"
        ".badge.ok{background:#dcfce7;color:#166534;border:1px solid #86efac;}\n"
        ".badge.bad{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;}\n"
        ".kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin:12px 0;}\n"
        ".kpi{border:1px solid #cbd5e1;padding:10px;border-radius:6px;background:#f8fafc;}\n"
        ".kpi strong{display:block;font-size:1.15rem;margin-top:4px;}\n"
        "table{width:100%;border-collapse:collapse;margin-top:8px;font-size:0.86rem;}\n"
        "th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;word-break:break-word;}\n"
        "th{background:#f8fafc;}\n"
        "code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.78rem;word-break:break-all;}\n"
        ".sub{color:#475569;font-size:0.8rem;}\n"
        ".abstention{margin-top:20px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:0.86rem;}\n"
        "@media print{body{margin:12mm;} section{break-inside:avoid;}}\n"
        "</style>\n"
        "</head>\n"
        "<body>\n"
        "<header>"
        "<h1>HIRS Ultra — Comparação Descritiva Offline de Snapshots (B − A)</h1>"
        f"<p><span class=\"badge {status_class}\">{esc(status_label)}</span></p>"
        "</header>"
        "<section class=\"kpis\">"
        f"<div class=\"kpi\"><span>Domínios alterados</span><strong>{esc(result['domains_modified_count'] + result['domains_added_count'] + result['domains_removed_count'])}</strong></div>"
        f"<div class=\"kpi\"><span>Domínios inalterados</span><strong>{esc(result['domains_unchanged_count'])}</strong></div>"
        f"<div class=\"kpi\"><span>Tabelas com variação</span><strong>{esc(result['tables_modified_count'])}</strong></div>"
        f"<div class=\"kpi\"><span>Master SHA-256</span><strong>{'Idênticos' if result['master_sha256_identical'] else 'Diferentes'}</strong></div>"
        "</section>"
        "<section>"
        "<h2>Metadados e integridade criptográfica (Snapshot A vs Snapshot B)</h2>"
        "<table><thead><tr><th>Campo</th><th>Snapshot A</th><th>Snapshot B</th></tr></thead><tbody>"
        f"<tr><th>Origem</th><td><code>{esc(label_a)}</code></td><td><code>{esc(label_b)}</code></td></tr>"
        f"<tr><th>Esquema</th><td><code>{esc(snap_a['snapshot_schema'])}</code></td><td><code>{esc(snap_b['snapshot_schema'])}</code></td></tr>"
        f"<tr><th>Gerado em</th><td>{esc(snap_a.get('snapshot_generated_at') or '—')}</td><td>{esc(snap_b.get('snapshot_generated_at') or '—')}</td></tr>"
        f"<tr><th>Integridade SHA-256</th><td>{'VÁLIDO' if snap_a['self_integrity_valid'] else 'INVÁLIDO'}</td><td>{'VÁLIDO' if snap_b['self_integrity_valid'] else 'INVÁLIDO'}</td></tr>"
        f"<tr><th>Salvaguardas de privacidade</th><td>{'Íntegras' if snap_a['privacy_guards_intact'] else 'VIOLADAS'}</td><td>{'Íntegras' if snap_b['privacy_guards_intact'] else 'VIOLADAS'}</td></tr>"
        f"<tr><th>Master SHA-256 recalculado</th><td><code>{esc(snap_a['recomputed_master_sha256'])}</code></td><td><code>{esc(snap_b['recomputed_master_sha256'])}</code></td></tr>"
        f"{manifest_rows}"
        "</tbody></table>"
        "</section>"
        f"{component_section}"
        "<section>"
        f"<h2>Diferenças descritivas por domínio ({esc(len(result['domain_diffs']))})</h2>"
        "<table><thead><tr><th>Fase</th><th>Domínio</th><th>Situação</th><th>Registros A</th><th>Registros B</th><th>Δ</th><th>SHA-256 (16 hex)</th></tr></thead>"
        f"<tbody>{domain_trs}</tbody></table>"
        "</section>"
        "<section>"
        f"<h2>Variação de contagens nas tabelas SQLCipher ({esc(len(result['table_diffs']))})</h2>"
        "<table><thead><tr><th>Tabela</th><th>Linhas A</th><th>Linhas B</th><th>Δ (B − A)</th><th>Situação</th></tr></thead>"
        f"<tbody>{table_trs}</tbody></table>"
        "</section>"
        "<section>"
        "<h2>Variação de higiene referencial e consentimento (B − A)</h2>"
        "<table><tbody>"
        f"<tr><th>Δ eventos de consentimento ativos</th><td>{esc(_fmt_delta(hyg['active_consent_events_delta']))}</td></tr>"
        f"<tr><th>Δ eventos de consentimento revogados</th><td>{esc(_fmt_delta(hyg['revoked_consent_events_delta']))}</td></tr>"
        f"<tr><th>Δ vínculos de evidência totais</th><td>{esc(_fmt_delta(hyg['evidence_links_total_delta']))}</td></tr>"
        f"<tr><th>Δ vínculos órfãos</th><td>{esc(_fmt_delta(hyg['orphan_evidence_links_delta']))}</td></tr>"
        "</tbody></table>"
        "</section>"
        "<section class=\"abstention\"><strong>Abstenção científica explícita:</strong> "
        f"{esc(result['abstention'])} Diferenças estruturais, de contagem ou de hash entre dois snapshots locais "
        "nunca representam evolução clínica, melhora, piora, escore psicométrico ou diagnóstico."
        "</section>"
        "</body>\n"
        "</html>\n"
    )


SERIES_AUDIT_SCHEMA = "hirs-ultra.analysis.snapshot-series-audit/v1"

SERIES_ABSTENTION_TEXT = (
    "Auditoria estritamente descritiva de uma série temporal de snapshots locais exportados: "
    "registra apenas integridade SHA-256, ordem cronológica por snapshot_generated_at, contagens "
    "de linhas das tabelas SQLCipher e diferenças estruturais entre snapshots consecutivos e entre "
    "o primeiro e o último snapshot. Não lê nem expõe personal_entries.narrative ou "
    "personal_profile.alias. Mantém abstenção explícita de inferência longitudinal clínica ou "
    "psicométrica: variações de contagem, estrutura ou hash nunca representam tendência, melhora, "
    "piora, escore, índice, ranking ou diagnóstico."
)


def _series_sort_key(generated_at: str | None, input_index: int) -> tuple[int, float, str, int]:
    """Ordena por snapshot_generated_at (cronológico) com o índice original de entrada como desempate."""
    if generated_at:
        text = generated_at.strip()
        try:
            from datetime import datetime, timezone

            parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            return (0, parsed.timestamp(), "", input_index)
        except ValueError:
            return (0, float("inf"), text, input_index)
    return (1, 0.0, "", input_index)


def audit_snapshot_series(entries: list[tuple[str, Any]]) -> dict[str, Any]:
    """Verifica cada snapshot da série de forma independente e monta a auditoria descritiva ordenada."""
    if len(entries) < 2:
        raise SnapshotValidationError(
            "A auditoria de série (--series) requer ao menos 2 caminhos de snapshots JSON."
        )

    verified: list[dict[str, Any]] = []
    for input_index, (label, raw) in enumerate(entries):
        ver = verify_snapshot(raw)
        verified.append({"input_index": input_index, "label": label, "raw": raw, "ver": ver})

    verified.sort(
        key=lambda item: _series_sort_key(item["ver"]["snapshot_generated_at"], item["input_index"])
    )

    snapshots: list[dict[str, Any]] = []
    for position, item in enumerate(verified, start=1):
        ver = item["ver"]
        snapshots.append(
            {
                "position": position,
                "input_index": item["input_index"],
                "label": item["label"],
                "snapshot_schema": ver["snapshot_schema"],
                "generated_at": ver["snapshot_generated_at"],
                "master_sha256": ver["recomputed_master_sha256"],
                "claimed_master_sha256": ver["claimed_master_sha256"],
                "manifest_sha256": ver.get("recomputed_manifest_sha256"),
                "self_integrity_valid": ver["self_integrity_valid"],
                "privacy_guards_intact": ver["privacy_guards_intact"],
                "domain_count": ver["domain_count"],
                "table_count": ver["table_count"],
                "total_table_rows": sum(int(tc["row_count"]) for tc in ver["table_counts"]),
            }
        )

    transitions: list[dict[str, Any]] = []
    duplicate_transition_count = 0
    changed_transition_count = 0
    for idx in range(len(verified) - 1):
        left = verified[idx]
        right = verified[idx + 1]
        diff = compare_snapshots(left["raw"], right["raw"])
        identical = (
            left["ver"]["recomputed_master_sha256"] == right["ver"]["recomputed_master_sha256"]
        )
        if identical:
            duplicate_transition_count += 1
        changed_domains = [
            {
                "domain_key": d["domain_key"],
                "phase_code": d["phase_code"],
                "status": d["status"],
                "record_count_delta": d["record_count_delta"],
                "evidence_link_count_delta": d["evidence_link_count_delta"],
            }
            for d in diff["domain_diffs"]
            if d["status"] != "unchanged"
        ]
        table_deltas = [
            {
                "table_name": t["table_name"],
                "row_count_from": t["row_count_a"],
                "row_count_to": t["row_count_b"],
                "row_delta": t["row_delta"],
                "changed": t["changed"],
            }
            for t in diff["table_diffs"]
        ]
        changed_table_count = sum(1 for t in table_deltas if t["changed"])
        total_row_delta = sum(int(t["row_delta"]) for t in table_deltas)
        has_change = (not identical) or len(changed_domains) > 0 or changed_table_count > 0
        if has_change:
            changed_transition_count += 1
        transitions.append(
            {
                "from_position": idx + 1,
                "to_position": idx + 2,
                "from_label": f"S{idx + 1}",
                "to_label": f"S{idx + 2}",
                "identical_master_sha256": identical,
                "both_self_integrity_valid": diff["both_self_integrity_valid"],
                "changed_domain_count": len(changed_domains),
                "changed_table_count": changed_table_count,
                "total_row_delta": total_row_delta,
                "has_structural_change": has_change,
                "changed_domains": changed_domains,
                "table_deltas": table_deltas,
            }
        )

    net_diff = compare_snapshots(verified[0]["raw"], verified[-1]["raw"])
    net_changed_domains = [
        {
            "domain_key": d["domain_key"],
            "phase_code": d["phase_code"],
            "status": d["status"],
            "record_count_first": d["record_count_a"],
            "record_count_last": d["record_count_b"],
            "record_count_delta": d["record_count_delta"],
            "evidence_link_count_delta": d["evidence_link_count_delta"],
        }
        for d in net_diff["domain_diffs"]
        if d["status"] != "unchanged"
    ]
    net_tables = [
        {
            "table_name": t["table_name"],
            "first_row_count": t["row_count_a"],
            "last_row_count": t["row_count_b"],
            "net_delta": t["row_delta"],
            "changed": t["changed"],
        }
        for t in net_diff["table_diffs"]
    ]

    valid_count = sum(1 for s in snapshots if s["self_integrity_valid"])
    return {
        "schema": SERIES_AUDIT_SCHEMA,
        "descriptive_only": True,
        "ordering": "snapshot_generated_at asc, input_index asc",
        "snapshot_count": len(snapshots),
        "valid_snapshot_count": valid_count,
        "invalid_snapshot_count": len(snapshots) - valid_count,
        "all_snapshots_valid": valid_count == len(snapshots),
        "distinct_master_sha256_count": len({s["master_sha256"] for s in snapshots}),
        "duplicate_transition_count": duplicate_transition_count,
        "changed_transition_count": changed_transition_count,
        "transition_count": len(transitions),
        "net_total_row_delta": sum(int(t["net_delta"]) for t in net_tables),
        "snapshots": snapshots,
        "transitions": transitions,
        "net_span": {
            "from_position": 1,
            "to_position": len(snapshots),
            "identical_master_sha256": (
                snapshots[0]["master_sha256"] == snapshots[-1]["master_sha256"]
            ),
            "changed_domain_count": len(net_changed_domains),
            "changed_table_count": sum(1 for t in net_tables if t["changed"]),
            "net_total_row_delta": sum(int(t["net_delta"]) for t in net_tables),
            "changed_domains": net_changed_domains,
            "table_deltas": net_tables,
        },
        "abstention": SERIES_ABSTENTION_TEXT,
    }


def _format_human_series(result: dict[str, Any]) -> str:
    lines = [
        "HIRS Ultra — Auditoria Descritiva de Série Multi-Snapshot Local (HIAS)",
        (
            f"Snapshots: {result['snapshot_count']} | válidos: {result['valid_snapshot_count']} | "
            f"inválidos: {result['invalid_snapshot_count']} | "
            f"SHA-256 mestre distintos: {result['distinct_master_sha256_count']} | "
            f"transições com hash idêntico: {result['duplicate_transition_count']}"
        ),
        "Série ordenada cronologicamente (snapshot_generated_at; índice de entrada como desempate):",
    ]
    for s in result["snapshots"]:
        lines.append(
            f"  S{s['position']} [{s['label']}] {s['generated_at'] or '—'} "
            f"{'VÁLIDO' if s['self_integrity_valid'] else 'INVÁLIDO'} "
            f"master={s['master_sha256'][:16]}… linhas={s['total_table_rows']}"
        )
    lines.append("Transições consecutivas:")
    for t in result["transitions"]:
        lines.append(
            f"  S{t['from_position']} → S{t['to_position']}: "
            f"{'hash mestre idêntico' if t['identical_master_sha256'] else 'hash mestre diferente'}; "
            f"{t['changed_domain_count']} domínios alterados; {t['changed_table_count']} tabelas alteradas; "
            f"Δ linhas {_fmt_delta(t['total_row_delta'])}"
        )
    net = result["net_span"]
    lines.append(
        f"Variação líquida S1 → S{net['to_position']}: {net['changed_domain_count']} domínios alterados, "
        f"{net['changed_table_count']} tabelas alteradas, Δ linhas {_fmt_delta(net['net_total_row_delta'])}"
    )
    for t in net["table_deltas"]:
        if t["changed"]:
            lines.append(
                f"  - {t['table_name']}: {t['first_row_count']} → {t['last_row_count']} ({_fmt_delta(t['net_delta'])})"
            )
    lines.append(f"Nota de abstenção: {result['abstention']}")
    return "\n".join(lines)


def _render_series_svg(snapshots: list[dict[str, Any]]) -> str:
    """Gráfico de barras SVG inline (descritivo) do total de linhas SQLCipher por snapshot."""
    esc = lambda s: html.escape(str(s), quote=True)
    count = max(len(snapshots), 1)
    bar_w = 48
    gap = 28
    left = 44
    top = 16
    chart_h = 140
    width = left + count * (bar_w + gap) + 12
    height = top + chart_h + 40
    max_rows = max([int(s["total_table_rows"]) for s in snapshots] + [1])
    parts = [
        f'<svg role="img" aria-label="Total descritivo de linhas SQLCipher por snapshot" '
        f'viewBox="0 0 {width} {height}" width="100%" style="max-width:{width}px;height:auto;">',
        f'<line x1="{left}" y1="{top + chart_h}" x2="{width - 8}" y2="{top + chart_h}" stroke="#64748b" stroke-width="1"/>',
    ]
    for idx, s in enumerate(snapshots):
        rows = int(s["total_table_rows"])
        h = int(round(chart_h * rows / max_rows)) if max_rows else 0
        x = left + idx * (bar_w + gap) + gap // 2
        y = top + chart_h - h
        fill = "#2563eb" if s["self_integrity_valid"] else "#b91c1c"
        parts.append(f'<rect x="{x}" y="{y}" width="{bar_w}" height="{h}" fill="{fill}"/>')
        parts.append(
            f'<text x="{x + bar_w / 2}" y="{y - 4}" text-anchor="middle" font-size="11" fill="#0f172a">{esc(rows)}</text>'
        )
        parts.append(
            f'<text x="{x + bar_w / 2}" y="{top + chart_h + 16}" text-anchor="middle" font-size="11" fill="#0f172a">S{esc(s["position"])}</text>'
        )
        parts.append(
            f'<text x="{x + bar_w / 2}" y="{top + chart_h + 30}" text-anchor="middle" font-size="9" fill="#475569">{esc(s["generated_at"] or "—")}</text>'
        )
    parts.append("</svg>")
    return "".join(parts)


def render_series_html_report(result: dict[str, Any]) -> str:
    """Relatório descritivo imprimível autocontido da série (zero scripts, zero recursos externos)."""
    esc = lambda s: html.escape(str(s), quote=True)
    all_ok = bool(result["all_snapshots_valid"])
    status_label = (
        "TODOS OS SNAPSHOTS DA SÉRIE ÍNTEGROS (SHA-256 VERIFICADO)"
        if all_ok
        else "ATENÇÃO: INTEGRIDADE COMPROMETIDA EM PELO MENOS UM SNAPSHOT DA SÉRIE"
    )
    status_class = "ok" if all_ok else "bad"

    snap_trs = "".join(
        "<tr>"
        f"<td>S{esc(s['position'])}</td>"
        f"<td><code>{esc(s['label'])}</code></td>"
        f"<td><code>{esc(s['snapshot_schema'])}</code></td>"
        f"<td>{esc(s['generated_at'] or '—')}</td>"
        f"<td>{'VÁLIDO' if s['self_integrity_valid'] else 'INVÁLIDO'}</td>"
        f"<td><code>{esc(s['master_sha256'])}</code></td>"
        f"<td><code>{esc(s['manifest_sha256'] or '—')}</code></td>"
        f"<td>{esc(s['domain_count'])}</td>"
        f"<td>{esc(s['total_table_rows'])}</td>"
        "</tr>"
        for s in result["snapshots"]
    )

    trans_trs = "".join(
        "<tr>"
        f"<td>S{esc(t['from_position'])} → S{esc(t['to_position'])}</td>"
        f"<td>{'Sim' if t['identical_master_sha256'] else 'Não'}</td>"
        f"<td>{esc(t['changed_domain_count'])}</td>"
        f"<td>{esc(t['changed_table_count'])}</td>"
        f"<td>{esc(_fmt_delta(t['total_row_delta']))}</td>"
        f"<td>{esc(', '.join(f"{d['phase_code']}:{d['domain_key']} ({d['status']})" for d in t['changed_domains']) or '—')}</td>"
        f"<td>{esc(', '.join(f"{tb['table_name']} {_fmt_delta(tb['row_delta'])}" for tb in t['table_deltas'] if tb['changed']) or '—')}</td>"
        "</tr>"
        for t in result["transitions"]
    )

    net = result["net_span"]
    net_trs = "".join(
        "<tr>"
        f"<td><code>{esc(t['table_name'])}</code></td>"
        f"<td>{esc('—' if t['first_row_count'] is None else t['first_row_count'])}</td>"
        f"<td>{esc('—' if t['last_row_count'] is None else t['last_row_count'])}</td>"
        f"<td>{esc(_fmt_delta(t['net_delta']))}</td>"
        "</tr>"
        for t in net["table_deltas"]
    )
    net_domains = esc(
        ", ".join(f"{d['phase_code']}:{d['domain_key']} ({d['status']})" for d in net["changed_domains"]) or "—"
    )

    return (
        "<!DOCTYPE html>\n"
        '<html lang="pt-BR">\n'
        "<head>\n"
        '<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        "<title>HIRS Ultra — Auditoria Descritiva de Série Multi-Snapshot (Offline)</title>\n"
        "<style>\n"
        "body{font-family:system-ui,-apple-system,Segoe UI,Roboto,DejaVu Sans,sans-serif;color:#111827;background:#ffffff;margin:24px;line-height:1.45;}\n"
        "h1,h2{color:#0f172a;margin:0 0 8px 0;}\n"
        "h2{margin-top:20px;font-size:1.1rem;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}\n"
        ".badge{display:inline-block;padding:4px 10px;border-radius:4px;font-weight:600;font-size:0.9rem;}\n"
        ".badge.ok{background:#dcfce7;color:#166534;border:1px solid #86efac;}\n"
        ".badge.bad{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;}\n"
        ".kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin:12px 0;}\n"
        ".kpi{border:1px solid #cbd5e1;padding:10px;border-radius:6px;background:#f8fafc;}\n"
        ".kpi strong{display:block;font-size:1.15rem;margin-top:4px;}\n"
        "table{width:100%;border-collapse:collapse;margin-top:8px;font-size:0.86rem;}\n"
        "th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;word-break:break-word;}\n"
        "th{background:#f8fafc;}\n"
        "code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.78rem;word-break:break-all;}\n"
        ".chart{margin-top:8px;overflow-x:auto;}\n"
        ".abstention{margin-top:20px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:0.86rem;}\n"
        "@media print{body{margin:12mm;} section{break-inside:avoid;}}\n"
        "</style>\n"
        "</head>\n"
        "<body>\n"
        "<header>"
        "<h1>HIRS Ultra — Auditoria Descritiva de Série Multi-Snapshot Local (HIAS)</h1>"
        f'<p><span class="badge {status_class}">{esc(status_label)}</span></p>'
        "</header>"
        '<section class="kpis">'
        f"<div class=\"kpi\"><span>Snapshots na série</span><strong>{esc(result['snapshot_count'])}</strong></div>"
        f"<div class=\"kpi\"><span>Integridade SHA-256</span><strong>{esc(result['valid_snapshot_count'])}/{esc(result['snapshot_count'])} válidos</strong></div>"
        f"<div class=\"kpi\"><span>Transições com mudança</span><strong>{esc(result['changed_transition_count'])}/{esc(result['transition_count'])}</strong></div>"
        f"<div class=\"kpi\"><span>Variação líquida de linhas</span><strong>{esc(_fmt_delta(result['net_total_row_delta']))}</strong></div>"
        "</section>"
        "<section>"
        f"<h2>Snapshots ordenados cronologicamente ({esc(result['snapshot_count'])})</h2>"
        "<table><thead><tr><th>Posição</th><th>Origem</th><th>Esquema</th><th>Gerado em</th><th>Integridade</th><th>Master SHA-256</th><th>Manifesto SHA-256</th><th>Domínios</th><th>Linhas</th></tr></thead>"
        f"<tbody>{snap_trs}</tbody></table>"
        "</section>"
        "<section>"
        "<h2>Total descritivo de linhas SQLCipher por snapshot</h2>"
        f'<div class="chart">{_render_series_svg(result["snapshots"])}</div>'
        "</section>"
        "<section>"
        f"<h2>Transições consecutivas ({esc(result['transition_count'])})</h2>"
        "<table><thead><tr><th>Transição</th><th>Master idêntico</th><th>Domínios alterados</th><th>Tabelas alteradas</th><th>Δ linhas</th><th>Domínios</th><th>Tabelas</th></tr></thead>"
        f"<tbody>{trans_trs}</tbody></table>"
        "</section>"
        "<section>"
        f"<h2>Variação líquida S1 → S{esc(net['to_position'])} por tabela SQLCipher</h2>"
        f"<p>Domínios alterados no intervalo: {net_domains}</p>"
        "<table><thead><tr><th>Tabela</th><th>1º snapshot</th><th>Último snapshot</th><th>Δ líquido</th></tr></thead>"
        f"<tbody>{net_trs}</tbody></table>"
        "</section>"
        '<section class="abstention"><strong>Abstenção científica explícita:</strong> '
        f"{esc(result['abstention'])}"
        "</section>"
        "</body>\n"
        "</html>\n"
    )


def _load_json_file(path: Path) -> Any:
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as exc:
        raise SnapshotValidationError(f"Não foi possível ler '{path}': {exc}") from exc
    try:
        return json.loads(text)
    except json.JSONDecodeError as exc:
        raise SnapshotValidationError(f"JSON inválido em '{path}': {exc}") from exc




# === HIAB: Pacote Portátil de Reprodutibilidade Científica (JSON & ZIP offline) ===

# Contagens de domínios aceitas na verificação cruzada do pacote HIAB: 14 (dossiê atual com o
# domínio HIAT integrado) e 13 (pacotes legados anteriores à integração da HIAT como 14º domínio).
SUPPORTED_CONSOLIDATED_DOMAIN_COUNTS = (13, 14)


def canonical_sorted_json_bytes(payload: Any) -> bytes:
    """Serializa payload em UTF-8 compacto com chaves ordenadas recursivamente (paridade byte a byte com Rust serde_json::to_value + to_vec)."""
    return json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def compute_reproducibility_bundle_sha256(bundle: dict[str, Any]) -> str:
    """Recalcula integrity.bundle_sha256 de um pacote HIAB via JSON canônico com chaves ordenadas.

    HIAR: quando o pacote embute 'compliance_attestation' (HIAT), esse campo integra o payload canônico.
    Pacotes legados (PR #59/#60) sem o campo mantêm exatamente o payload anterior de 8 campos.
    """
    payload = {
        "schema": bundle["schema"],
        "generated_at": bundle["generated_at"],
        "scope_notice": bundle["scope_notice"],
        "abstention_statement": bundle["abstention_statement"],
        "manifest": bundle["manifest"],
        "consolidated_dossier": bundle["consolidated_dossier"],
        "schema_registry": bundle["schema_registry"],
        "integrity_cross_check": bundle["integrity_cross_check"],
    }
    if "compliance_attestation" in bundle:
        payload["compliance_attestation"] = bundle["compliance_attestation"]
    return sha256_hex(canonical_sorted_json_bytes(payload))


HIAR_BUNDLE_SOURCE_DIGEST_MAP = (
    ("master_sha256", "consolidated_dossier.master_sha256"),
    ("manifest_sha256", "manifest.manifest_sha256"),
    ("governance_sha256", "hicg_governance"),
    ("structural_integrity_sha256", "hisi_structural_integrity"),
    ("atlas_coverage_sha256", "hiac_atlas_coverage"),
)


def _bundle_reference_source_digests(bundle: dict[str, Any]) -> dict[str, Any]:
    """Extrai do próprio pacote HIAB os 5 digests de origem esperados pelo atestado HIAT embutido."""
    dossier = bundle.get("consolidated_dossier")
    manifest = bundle.get("manifest")
    refs: dict[str, Any] = {
        "master_sha256": dossier.get("master_sha256") if isinstance(dossier, dict) else None,
        "manifest_sha256": manifest.get("manifest_sha256") if isinstance(manifest, dict) else None,
    }
    components: dict[str, Any] = {}
    if isinstance(manifest, dict) and isinstance(manifest.get("component_digests"), list):
        for cd in manifest["component_digests"]:
            if isinstance(cd, dict) and isinstance(cd.get("component_key"), str):
                components[cd["component_key"]] = cd.get("sha256")
    domain_sources: dict[str, Any] = {}
    if isinstance(dossier, dict) and isinstance(dossier.get("domains"), list):
        for dom in dossier["domains"]:
            if isinstance(dom, dict) and isinstance(dom.get("domain_key"), str):
                domain_sources[dom["domain_key"]] = dom.get("source_audit_sha256")
    for digest_key, component_key, domain_key in (
        ("governance_sha256", "hicg_governance", "governanca-consentimento"),
        ("structural_integrity_sha256", "hisi_structural_integrity", "integridade-estrutural"),
        ("atlas_coverage_sha256", "hiac_atlas_coverage", "cobertura-atlas-dominios"),
    ):
        value = components.get(component_key)
        if value is None:
            value = domain_sources.get(domain_key)
        refs[digest_key] = value
    return refs


def verify_bundle_compliance_attestation(bundle: dict[str, Any]) -> dict[str, Any]:
    """HIAR: verifica o atestado HIAT embutido em um pacote HIAB e a consistência cruzada dos 5 digests de origem.

    Retrocompatível: pacotes sem 'compliance_attestation' retornam compliance_attestation_present=False e
    compliance_attestation_valid=None, sem reprovar o pacote.
    """
    if "compliance_attestation" not in bundle or bundle.get("compliance_attestation") is None:
        return {
            "compliance_attestation_present": False,
            "compliance_attestation_valid": None,
            "attestation_sha256_matches": None,
            "declared_attestation_sha256": None,
            "recomputed_attestation_sha256": None,
            "source_digests_cross_match": None,
            "source_digest_checks": [],
            "total_invariants": None,
            "met_count": None,
            "pending_count": None,
            "descriptive_observation_count": None,
            "errors": [],
        }

    embedded = bundle.get("compliance_attestation")
    errors: list[str] = []
    try:
        att_ver = verify_compliance_attestation(embedded)
    except SnapshotValidationError as exc:
        return {
            "compliance_attestation_present": True,
            "compliance_attestation_valid": False,
            "attestation_sha256_matches": False,
            "declared_attestation_sha256": None,
            "recomputed_attestation_sha256": None,
            "source_digests_cross_match": False,
            "source_digest_checks": [],
            "total_invariants": None,
            "met_count": None,
            "pending_count": None,
            "descriptive_observation_count": None,
            "errors": [f"compliance_attestation embutido estruturalmente inválido: {exc}"],
        }

    errors.extend(att_ver["errors"])
    embedded_digests = embedded.get("source_digests") if isinstance(embedded, dict) else None
    if not isinstance(embedded_digests, dict):
        embedded_digests = {}
    refs = _bundle_reference_source_digests(bundle)
    checks: list[dict[str, Any]] = []
    for digest_key, reference_label in HIAR_BUNDLE_SOURCE_DIGEST_MAP:
        attested = embedded_digests.get(digest_key)
        reference = refs.get(digest_key)
        match = (
            _is_lower_sha256_hex(attested)
            and _is_lower_sha256_hex(reference)
            and attested == reference
        )
        checks.append(
            {
                "digest_key": digest_key,
                "bundle_reference": reference_label,
                "attested_sha256": attested,
                "bundle_sha256": reference,
                "match": match,
            }
        )
        if not match:
            errors.append(
                f"Digest de origem divergente: compliance_attestation.source_digests.{digest_key} "
                f"não corresponde a {reference_label} do pacote."
            )
    cross_match = all(c["match"] for c in checks) and len(checks) == 5
    valid = bool(att_ver["attestation_valid"]) and cross_match
    summary = att_ver["summary"]
    return {
        "compliance_attestation_present": True,
        "compliance_attestation_valid": valid,
        "attestation_sha256_matches": bool(att_ver["attestation_sha256_matches"]),
        "declared_attestation_sha256": att_ver["declared_attestation_sha256"],
        "recomputed_attestation_sha256": att_ver["recomputed_attestation_sha256"],
        "source_digests_cross_match": cross_match,
        "source_digest_checks": checks,
        "total_invariants": summary["total_invariants"],
        "met_count": summary["met_count"],
        "pending_count": summary["pending_count"],
        "descriptive_observation_count": summary["descriptive_observation_count"],
        "errors": errors,
    }


def verify_reproducibility_bundle(raw: Any) -> dict[str, Any]:
    """Verifica criptograficamente um pacote HIAB (bundle_sha256, manifesto, dossiê, 14 domínios — ou 13 em pacotes legados —, 12 tabelas, catálogo de esquemas e PII)."""
    bundle = _require_dict(raw, "bundle")
    schema = _require_str(bundle.get("schema"), "schema")
    if schema != REPRODUCIBILITY_BUNDLE_SCHEMA:
        raise SnapshotValidationError(
            f"Esquema de pacote inválido: '{schema}' (esperado '{REPRODUCIBILITY_BUNDLE_SCHEMA}')."
        )
    generated_at = _require_str(bundle.get("generated_at"), "generated_at")
    _require_str(bundle.get("scope_notice"), "scope_notice")
    abstention_statement = _require_str(bundle.get("abstention_statement"), "abstention_statement")
    manifest_raw = _require_dict(bundle.get("manifest"), "manifest")
    dossier_raw = _require_dict(bundle.get("consolidated_dossier"), "consolidated_dossier")
    schema_registry = _require_list(bundle.get("schema_registry"), "schema_registry")
    cross_check = _require_dict(bundle.get("integrity_cross_check"), "integrity_cross_check")
    integrity = _require_dict(bundle.get("integrity"), "integrity")

    hash_algorithm = _require_str(integrity.get("hash_algorithm"), "integrity.hash_algorithm")
    canonicalization = _require_str(integrity.get("canonicalization"), "integrity.canonicalization")
    claimed_bundle_sha = _require_str(integrity.get("bundle_sha256"), "integrity.bundle_sha256")
    claimed_manifest_sha = _require_str(integrity.get("manifest_sha256"), "integrity.manifest_sha256")
    claimed_dossier_sha = _require_str(integrity.get("dossier_sha256"), "integrity.dossier_sha256")

    recomputed_bundle_sha = compute_reproducibility_bundle_sha256(bundle)
    bundle_sha256_valid = (
        hash_algorithm == "sha256"
        and canonicalization == "rfc8785_sorted_keys_utf8"
        and recomputed_bundle_sha == claimed_bundle_sha
    )

    manifest_ver = verify_snapshot(manifest_raw)
    dossier_ver = verify_snapshot(dossier_raw)

    recomputed_manifest_sha = manifest_ver.get("recomputed_manifest_sha256") or ""
    recomputed_dossier_sha = dossier_ver["recomputed_master_sha256"]

    manifest_sha256_valid = (
        bool(manifest_ver.get("manifest_sha256_valid"))
        and claimed_manifest_sha == manifest_ver.get("claimed_manifest_sha256")
        and claimed_manifest_sha == recomputed_manifest_sha
    )
    dossier_sha256_valid = (
        bool(dossier_ver["master_sha256_valid"])
        and claimed_dossier_sha == dossier_ver["claimed_master_sha256"]
        and claimed_dossier_sha == recomputed_dossier_sha
    )

    manifest_domains = manifest_raw.get("domains", [])
    dossier_domains = dossier_raw.get("domains", [])
    domains_cross_match = (
        isinstance(manifest_domains, list)
        and isinstance(dossier_domains, list)
        and len(manifest_domains) == len(dossier_domains)
        and all(
            isinstance(m, dict)
            and isinstance(d, dict)
            and m.get("domain_key") == d.get("domain_key")
            and m.get("domain_sha256") == d.get("domain_sha256")
            for m, d in zip(manifest_domains, dossier_domains)
        )
    )
    manifest_matches_dossier = (
        manifest_ver["recomputed_master_sha256"] == recomputed_dossier_sha
        and manifest_ver["claimed_master_sha256"] == dossier_ver["claimed_master_sha256"]
        and domains_cross_match
    )

    claimed_cross_matches = _require_bool(
        cross_check.get("manifest_matches_dossier_sha256"),
        "integrity_cross_check.manifest_matches_dossier_sha256",
    )
    claimed_domain_count = _require_non_neg_int(
        cross_check.get("domain_count"), "integrity_cross_check.domain_count"
    )
    claimed_table_count = _require_non_neg_int(
        cross_check.get("table_count"), "integrity_cross_check.table_count"
    )
    claimed_registry_count = _require_non_neg_int(
        cross_check.get("schema_registry_count"), "integrity_cross_check.schema_registry_count"
    )
    private_fields_excluded = _require_str_list(
        cross_check.get("private_fields_excluded"), "integrity_cross_check.private_fields_excluded"
    )

    schema_registry_valid = (
        len(schema_registry) > 0
        and claimed_registry_count == len(schema_registry)
        and all(
            isinstance(entry, dict)
            and isinstance(entry.get("schema_id"), str)
            and bool(entry.get("schema_id"))
            and isinstance(entry.get("category"), str)
            and entry.get("pii_policy") == "zero_pii_descriptive_only"
            and isinstance(entry.get("description_pt"), str)
            for entry in schema_registry
        )
    )

    expected_private_fields = {"personal_entries.narrative", "personal_profile.alias"}
    privacy_guards_intact = (
        expected_private_fields.issubset(set(private_fields_excluded))
        and bool(manifest_ver["privacy_guards_intact"])
        and bool(dossier_ver["privacy_guards_intact"])
    )

    counts_match = (
        claimed_domain_count == dossier_ver["domain_count"] == manifest_ver["domain_count"]
        and dossier_ver["domain_count"] in SUPPORTED_CONSOLIDATED_DOMAIN_COUNTS
        and claimed_table_count == dossier_ver["table_count"] == manifest_ver["table_count"] == 12
    )
    cross_check_valid = (
        claimed_cross_matches is True
        and manifest_matches_dossier
        and counts_match
    )

    attestation_check = verify_bundle_compliance_attestation(bundle)
    attestation_ok = (
        not attestation_check["compliance_attestation_present"]
        or attestation_check["compliance_attestation_valid"] is True
    )

    bundle_valid = (
        bundle_sha256_valid
        and manifest_sha256_valid
        and dossier_sha256_valid
        and bool(manifest_ver["self_integrity_valid"])
        and bool(dossier_ver["self_integrity_valid"])
        and cross_check_valid
        and schema_registry_valid
        and privacy_guards_intact
        and attestation_ok
    )

    return {
        "schema": REPRODUCIBILITY_BUNDLE_VERIFICATION_SCHEMA,
        "bundle_schema": schema,
        "generated_at": generated_at,
        "bundle_valid": bundle_valid,
        "hash_algorithm": hash_algorithm,
        "canonicalization": canonicalization,
        "claimed_bundle_sha256": claimed_bundle_sha,
        "recomputed_bundle_sha256": recomputed_bundle_sha,
        "bundle_sha256_valid": bundle_sha256_valid,
        "claimed_manifest_sha256": claimed_manifest_sha,
        "recomputed_manifest_sha256": recomputed_manifest_sha,
        "manifest_sha256_valid": manifest_sha256_valid,
        "claimed_dossier_sha256": claimed_dossier_sha,
        "recomputed_dossier_sha256": recomputed_dossier_sha,
        "dossier_sha256_valid": dossier_sha256_valid,
        "manifest_self_integrity_valid": bool(manifest_ver["self_integrity_valid"]),
        "dossier_self_integrity_valid": bool(dossier_ver["self_integrity_valid"]),
        "all_domain_hashes_valid": bool(manifest_ver["all_domain_hashes_valid"]) and bool(dossier_ver["all_domain_hashes_valid"]),
        "manifest_matches_dossier_sha256": manifest_matches_dossier,
        "cross_check_valid": cross_check_valid,
        "schema_registry_valid": schema_registry_valid,
        "privacy_guards_intact": privacy_guards_intact,
        "domain_count": dossier_ver["domain_count"],
        "table_count": dossier_ver["table_count"],
        "schema_registry_count": len(schema_registry),
        "private_fields_excluded": private_fields_excluded,
        "domains": dossier_ver["domains"],
        "schema_registry": schema_registry,
        "abstention_statement": abstention_statement,
        "compliance_attestation_present": attestation_check["compliance_attestation_present"],
        "compliance_attestation_verification": attestation_check,
    }


def render_bundle_html_report(result: dict[str, Any], source_label: str) -> str:
    """Gera relatório HTML imprimível autocontido (zero <script>, zero links externos) para --verify-bundle e --verify-zip."""
    esc = html.escape
    zip_info = result.get("zip_verification")
    overall_ok = bool(result.get("archive_valid", result["bundle_valid"]))
    status_label = "ÍNTEGRO" if overall_ok else "ADULTERADO / INVÁLIDO"
    status_color = "#166534" if overall_ok else "#991b1b"

    checks_rows = [
        ("bundle_sha256 canônico (RFC 8785 chaves ordenadas UTF-8)", result["bundle_sha256_valid"], result["recomputed_bundle_sha256"]),
        ("manifest_sha256 (HIAE)", result["manifest_sha256_valid"], result["recomputed_manifest_sha256"]),
        ("dossier_sha256 / master_sha256 (HICP)", result["dossier_sha256_valid"], result["recomputed_dossier_sha256"]),
        (f"Verificação cruzada Manifesto ↔ Dossiê ({result['domain_count']} domínios · 12 tabelas)", result["cross_check_valid"], f"{result['domain_count']} domínios / {result['table_count']} tabelas"),
        ("Catálogo de esquemas analíticos", result["schema_registry_valid"], f"{result['schema_registry_count']} esquemas"),
        ("Exclusão de campos privados (zero PII)", result["privacy_guards_intact"], ", ".join(result["private_fields_excluded"])),
    ]
    att_check = result.get("compliance_attestation_verification")
    if isinstance(att_check, dict):
        if att_check.get("compliance_attestation_present"):
            checks_rows.append(
                (
                    "Atestado HIAT embutido (attestation_sha256 + 5 digests de origem cruzados)",
                    bool(att_check.get("compliance_attestation_valid")),
                    f"{att_check.get('recomputed_attestation_sha256') or '—'} | invariantes: "
                    f"{att_check.get('total_invariants')} (atendidos: {att_check.get('met_count')}, "
                    f"pendentes: {att_check.get('pending_count')}, observações descritivas: "
                    f"{att_check.get('descriptive_observation_count')}) | cruzamento de digests: "
                    f"{'OK' if att_check.get('source_digests_cross_match') else 'FALHA'}",
                )
            )
        else:
            checks_rows.append(
                (
                    "Atestado HIAT embutido",
                    True,
                    "ausente (pacote legado PR #59/#60 — compatibilidade retroativa, não reprova)",
                )
            )
    checks_html = "".join(
        f"<tr><td>{esc(label)}</td><td>{'OK' if ok else 'FALHA'}</td><td><code>{esc(detail)}</code></td></tr>"
        for label, ok, detail in checks_rows
    )

    domain_html = "".join(
        f"<tr><td>{esc(str(d.get('phase_code', '')))}</td>"
        f"<td><code>{esc(str(d.get('domain_key', '')))}</code></td>"
        f"<td>{'OK' if d.get('valid') else 'FALHA'}</td>"
        f"<td><code>{esc(str(d.get('recomputed_domain_sha256', '')))}</code></td></tr>"
        for d in result.get("domains", [])
    )

    registry_html = "".join(
        f"<tr><td><code>{esc(str(s.get('schema_id', '')))}</code></td>"
        f"<td>{esc(str(s.get('category', '')))}</td>"
        f"<td><code>{esc(str(s.get('canonical_hash_field') or '—'))}</code></td>"
        f"<td>{esc(str(s.get('description_pt', '')))}</td></tr>"
        for s in result.get("schema_registry", [])
    )

    zip_section = ""
    if isinstance(zip_info, dict):
        member_rows = "".join(
            f"<tr><td><code>{esc(str(m['filename']))}</code></td>"
            f"<td>{'OK' if m['valid'] else 'FALHA'}</td>"
            f"<td><code>{esc(str(m['recomputed_sha256']))}</code></td></tr>"
            for m in zip_info.get("member_checks", [])
        )
        zip_section = (
            "<section>"
            "<h2>Verificação do arquivo ZIP portátil</h2>"
            "<table><tbody>"
            f"<tr><th>Entradas obrigatórias presentes</th><td>{'OK' if zip_info['required_entries_present'] else 'FALHA'}</td></tr>"
            f"<tr><th>SHA256SUMS.txt válido</th><td>{'OK' if zip_info['sha256sums_valid'] else 'FALHA'}</td></tr>"
            f"<tr><th>manifest.json consistente com bundle.json</th><td>{'OK' if zip_info['manifest_member_matches_bundle'] else 'FALHA'}</td></tr>"
            f"<tr><th>consolidated_dossier.json consistente com bundle.json</th><td>{'OK' if zip_info['dossier_member_matches_bundle'] else 'FALHA'}</td></tr>"
            + (
                f"<tr><th>compliance_attestation.json (HIAT) consistente com bundle.json</th><td>{'OK' if zip_info.get('attestation_member_consistent') else 'FALHA'}</td></tr>"
                if "attestation_member_consistent" in zip_info
                else ""
            )
            + "</tbody></table>"
            "<table><thead><tr><th>Arquivo no ZIP</th><th>Status</th><th>SHA-256 recalculado</th></tr></thead>"
            f"<tbody>{member_rows}</tbody></table>"
            "</section>"
        )

    return "\n".join([
        "<!DOCTYPE html>",
        '<html lang="pt-BR">',
        "<head>",
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        "<title>HIRS Ultra — Relatório Offline do Pacote de Reprodutibilidade (HIAB)</title>",
        "<style>",
        "body{font-family:system-ui,-apple-system,Segoe UI,Roboto,DejaVu Sans,sans-serif;color:#111827;background:#ffffff;margin:24px;line-height:1.45;}",
        "h1,h2{color:#0f172a;margin:0 0 8px 0;}",
        "h2{margin-top:20px;font-size:1.1rem;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}",
        f".badge{{display:inline-block;padding:4px 10px;border-radius:4px;font-weight:700;color:#fff;background:{status_color};}}",
        "table{width:100%;border-collapse:collapse;margin-top:8px;font-size:0.86rem;}",
        "th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;word-break:break-word;}",
        "th{background:#f8fafc;}",
        "code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.8rem;word-break:break-all;}",
        ".sub{color:#475569;font-size:0.84rem;}",
        ".abstention{margin-top:20px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:0.86rem;}",
        "@media print{body{margin:12mm;} section{break-inside:avoid;}}",
        "</style>",
        "</head>",
        "<body>",
        "<header>",
        "<h1>HIRS Ultra — Verificação Offline do Pacote de Reprodutibilidade (HIAB)</h1>",
        f'<p><span class="badge">{esc(status_label)}</span></p>',
        f'<p class="sub">Origem: <code>{esc(source_label)}</code> | Gerado em: <code>{esc(result["generated_at"])}</code> | Esquema: <code>{esc(result["bundle_schema"])}</code></p>',
        "</header>",
        "<section>",
        "<h2>Matriz de Verificação Cruzada</h2>",
        "<table><thead><tr><th>Verificação</th><th>Status</th><th>Valor / Digest</th></tr></thead>",
        f"<tbody>{checks_html}</tbody></table>",
        "</section>",
        zip_section,
        "<section>",
        f"<h2>Domínios verificados ({esc(str(result['domain_count']))})</h2>",
        "<table><thead><tr><th>Fase</th><th>Domínio</th><th>Status</th><th>domain_sha256 recalculado</th></tr></thead>",
        f"<tbody>{domain_html}</tbody></table>",
        "</section>",
        "<section>",
        f"<h2>Catálogo de Esquemas Analíticos ({esc(str(result['schema_registry_count']))})</h2>",
        "<table><thead><tr><th>Schema ID</th><th>Categoria</th><th>Campo Hash Canônico</th><th>Descrição</th></tr></thead>",
        f"<tbody>{registry_html}</tbody></table>",
        "</section>",
        f'<section class="abstention"><strong>Abstenção científica explícita:</strong> {esc(result["abstention_statement"])}</section>',
        "</body>",
        "</html>",
        "",
    ])


def _format_human_bundle(result: dict[str, Any], source_label: str) -> str:
    zip_info = result.get("zip_verification")
    overall_ok = bool(result.get("archive_valid", result["bundle_valid"]))
    lines = [
        f"Pacote HIAB: {source_label}",
        f"Status geral: {'ÍNTEGRO' if overall_ok else 'FALHA DE INTEGRIDADE'}",
        f"bundle_sha256:   {result['recomputed_bundle_sha256']} ({'OK' if result['bundle_sha256_valid'] else 'FALHA'})",
        f"manifest_sha256: {result['recomputed_manifest_sha256']} ({'OK' if result['manifest_sha256_valid'] else 'FALHA'})",
        f"dossier_sha256:  {result['recomputed_dossier_sha256']} ({'OK' if result['dossier_sha256_valid'] else 'FALHA'})",
        f"Verificação cruzada: {'OK' if result['cross_check_valid'] else 'FALHA'} ({result['domain_count']} domínios, {result['table_count']} tabelas, {result['schema_registry_count']} esquemas)",
        f"Privacidade (zero PII): {'OK' if result['privacy_guards_intact'] else 'FALHA'}",
    ]
    att_check = result.get("compliance_attestation_verification")
    if isinstance(att_check, dict):
        if att_check.get("compliance_attestation_present"):
            lines.append(
                f"Atestado HIAT embutido: {'OK' if att_check.get('compliance_attestation_valid') else 'FALHA'} "
                f"(attestation_sha256={att_check.get('recomputed_attestation_sha256')}, "
                f"digests de origem cruzados={'OK' if att_check.get('source_digests_cross_match') else 'FALHA'})"
            )
        else:
            lines.append("Atestado HIAT embutido: ausente (pacote legado — compatível)")
    if isinstance(zip_info, dict):
        lines.append(
            f"Arquivo ZIP: {'OK' if zip_info['zip_valid'] else 'FALHA'} "
            f"(entradas={zip_info['required_entries_present']}, SHA256SUMS={zip_info['sha256sums_valid']}, "
            f"manifest={zip_info['manifest_member_matches_bundle']}, dossier={zip_info['dossier_member_matches_bundle']})"
        )
    return "\n".join(lines)


def _write_deterministic_zip_member(zf: zipfile.ZipFile, filename: str, data: bytes) -> None:
    info = zipfile.ZipInfo(filename=filename, date_time=ZIP_FIXED_DATETIME)
    info.compress_type = zipfile.ZIP_DEFLATED
    info.create_system = 3  # Unix
    info.external_attr = (0o100644 & 0xFFFF) << 16
    zf.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)


def export_reproducibility_zip(bundle_path: Path, out_zip: Path) -> tuple[bool, dict[str, Any]]:
    """Verifica o pacote JSON HIAB e gera arquivo ZIP determinístico com SHA256SUMS.txt e relatório HTML offline."""
    raw = _load_json_file(bundle_path)
    verification = verify_reproducibility_bundle(raw)
    if not verification["bundle_valid"]:
        return False, verification

    readme_text = (
        "HIRS Ultra — Pacote Portátil de Reprodutibilidade Científica (HIAB)\n"
        "===================================================================\n\n"
        "Este arquivo ZIP contém exclusivamente metadados descritivos, contagens estruturais,\n"
        "catálogo de esquemas e somas de verificação criptográficas SHA-256 (zero PII).\n\n"
        "Verificação offline (Python 3 stdlib, sem dependências externas):\n"
        "  1. Verificar o arquivo ZIP completo:\n"
        "     python3 scripts/verify_consolidated_dossier.py --verify-zip <arquivo.zip>\n"
        "  2. Verificar o bundle JSON extraído:\n"
        "     python3 scripts/verify_consolidated_dossier.py --verify-bundle bundle.json\n"
        "  3. Conferir somas de arquivo padrão:\n"
        "     sha256sum -c SHA256SUMS.txt\n\n"
        f"Abstenção científica explícita:\n{verification['abstention_statement']}\n"
    )
    bundle_bytes = (json.dumps(raw, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    manifest_bytes = (json.dumps(raw["manifest"], ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    dossier_bytes = (json.dumps(raw["consolidated_dossier"], ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    report_bytes = render_bundle_html_report(verification, bundle_path.name).encode("utf-8")
    readme_bytes = readme_text.encode("utf-8")

    content_members: dict[str, bytes] = {
        "README.txt": readme_bytes,
        "bundle.json": bundle_bytes,
        "consolidated_dossier.json": dossier_bytes,
        "manifest.json": manifest_bytes,
        "verification_report.html": report_bytes,
    }
    embedded_attestation = raw.get("compliance_attestation") if isinstance(raw, dict) else None
    if isinstance(embedded_attestation, dict):
        content_members["compliance_attestation.json"] = (
            json.dumps(embedded_attestation, ensure_ascii=False, indent=2) + "\n"
        ).encode("utf-8")
    sha_lines = [
        f"{sha256_hex(content_members[name])}  {name}"
        for name in sorted(content_members.keys())
    ]
    all_members: dict[str, bytes] = dict(content_members)
    all_members["SHA256SUMS.txt"] = ("\n".join(sha_lines) + "\n").encode("utf-8")

    try:
        out_zip.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(out_zip, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
            for name in sorted(all_members.keys()):
                _write_deterministic_zip_member(zf, name, all_members[name])
    except OSError as exc:
        raise SnapshotValidationError(f"Não foi possível gravar o arquivo ZIP em '{out_zip}': {exc}") from exc

    return True, {
        "schema": REPRODUCIBILITY_BUNDLE_VERIFICATION_SCHEMA,
        "exported_zip": str(out_zip),
        "bundle_valid": True,
        "bundle_sha256": verification["recomputed_bundle_sha256"],
        "manifest_sha256": verification["recomputed_manifest_sha256"],
        "dossier_sha256": verification["recomputed_dossier_sha256"],
        "files": sorted(all_members.keys()),
        "compliance_attestation_present": bool(
            verification.get("compliance_attestation_present")
        ),
        "compliance_attestation_verification": verification.get(
            "compliance_attestation_verification"
        ),
    }


def verify_reproducibility_zip(zip_path: Path) -> dict[str, Any]:
    """Verifica todas as entradas obrigatórias, SHA256SUMS.txt, bundle.json e consistência com manifest.json e consolidated_dossier.json."""
    try:
        zf = zipfile.ZipFile(zip_path, mode="r")
    except (OSError, zipfile.BadZipFile) as exc:
        raise SnapshotValidationError(f"Não foi possível abrir o arquivo ZIP '{zip_path}': {exc}") from exc

    with zf:
        names = set(zf.namelist())
        missing_entries = [name for name in ZIP_REQUIRED_ALL_FILES if name not in names]
        required_entries_present = len(missing_entries) == 0

        if "bundle.json" not in names:
            raise SnapshotValidationError("Arquivo ZIP não contém 'bundle.json'.")

        try:
            bundle_raw = json.loads(zf.read("bundle.json").decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise SnapshotValidationError(f"'bundle.json' malformado no ZIP: {exc}") from exc

        bundle_result = verify_reproducibility_bundle(bundle_raw)

        member_checks: list[dict[str, Any]] = []
        sha256sums_valid = False
        if "SHA256SUMS.txt" in names:
            try:
                sums_text = zf.read("SHA256SUMS.txt").decode("utf-8")
            except UnicodeDecodeError as exc:
                raise SnapshotValidationError(f"'SHA256SUMS.txt' inválido no ZIP: {exc}") from exc
            parsed_sums: dict[str, str] = {}
            parse_ok = True
            for raw_line in sums_text.splitlines():
                line = raw_line.strip()
                if not line:
                    continue
                parts = line.split("  ", 1)
                if len(parts) != 2:
                    parse_ok = False
                    break
                digest, fname = parts[0].strip(), parts[1].strip()
                parsed_sums[fname] = digest
            covered_all = all(req in parsed_sums for req in ZIP_REQUIRED_CONTENT_FILES)
            all_members_ok = parse_ok and covered_all
            for fname in sorted(parsed_sums.keys()):
                claimed = parsed_sums[fname]
                if fname not in names:
                    member_checks.append({
                        "filename": fname,
                        "claimed_sha256": claimed,
                        "recomputed_sha256": "",
                        "valid": False,
                    })
                    all_members_ok = False
                else:
                    actual = sha256_hex(zf.read(fname))
                    ok = actual == claimed
                    member_checks.append({
                        "filename": fname,
                        "claimed_sha256": claimed,
                        "recomputed_sha256": actual,
                        "valid": ok,
                    })
                    if not ok:
                        all_members_ok = False
            sha256sums_valid = all_members_ok

        manifest_member_matches_bundle = False
        if "manifest.json" in names:
            try:
                manifest_member = json.loads(zf.read("manifest.json").decode("utf-8"))
                manifest_member_matches_bundle = (
                    canonical_sorted_json_bytes(manifest_member)
                    == canonical_sorted_json_bytes(bundle_raw["manifest"])
                )
            except (UnicodeDecodeError, json.JSONDecodeError):
                manifest_member_matches_bundle = False

        dossier_member_matches_bundle = False
        if "consolidated_dossier.json" in names:
            try:
                dossier_member = json.loads(zf.read("consolidated_dossier.json").decode("utf-8"))
                dossier_member_matches_bundle = (
                    canonical_sorted_json_bytes(dossier_member)
                    == canonical_sorted_json_bytes(bundle_raw["consolidated_dossier"])
                )
            except (UnicodeDecodeError, json.JSONDecodeError):
                dossier_member_matches_bundle = False

        # HIAR: compliance_attestation.json — obrigatório quando bundle.json embute o atestado HIAT;
        # ZIPs legados (sem atestado embutido e sem o membro) permanecem válidos.
        bundle_has_attestation = (
            isinstance(bundle_raw, dict)
            and isinstance(bundle_raw.get("compliance_attestation"), dict)
        )
        attestation_member_present = "compliance_attestation.json" in names
        attestation_member_matches_bundle = False
        attestation_member_sha256_valid = False
        attestation_member_listed_in_sums = False
        if attestation_member_present:
            try:
                attestation_member = json.loads(
                    zf.read("compliance_attestation.json").decode("utf-8")
                )
                attestation_member_matches_bundle = bundle_has_attestation and (
                    canonical_sorted_json_bytes(attestation_member)
                    == canonical_sorted_json_bytes(bundle_raw["compliance_attestation"])
                )
            except (UnicodeDecodeError, json.JSONDecodeError):
                attestation_member_matches_bundle = False
            attestation_member_listed_in_sums = any(
                m["filename"] == "compliance_attestation.json" for m in member_checks
            )
            attestation_member_sha256_valid = attestation_member_listed_in_sums and all(
                m["valid"] for m in member_checks if m["filename"] == "compliance_attestation.json"
            )
        if bundle_has_attestation or attestation_member_present:
            attestation_member_consistent = (
                bundle_has_attestation
                and attestation_member_present
                and attestation_member_matches_bundle
                and attestation_member_sha256_valid
            )
        else:
            attestation_member_consistent = True

        zip_valid = (
            required_entries_present
            and sha256sums_valid
            and manifest_member_matches_bundle
            and dossier_member_matches_bundle
            and attestation_member_consistent
        )
        archive_valid = bool(bundle_result["bundle_valid"]) and zip_valid

        out = dict(bundle_result)
        out["archive_valid"] = archive_valid
        out["zip_verification"] = {
            "zip_valid": zip_valid,
            "required_entries_present": required_entries_present,
            "missing_entries": missing_entries,
            "sha256sums_valid": sha256sums_valid,
            "manifest_member_matches_bundle": manifest_member_matches_bundle,
            "dossier_member_matches_bundle": dossier_member_matches_bundle,
            "attestation_member_present": attestation_member_present,
            "attestation_member_matches_bundle": attestation_member_matches_bundle,
            "attestation_member_listed_in_sums": attestation_member_listed_in_sums,
            "attestation_member_consistent": attestation_member_consistent,
            "member_checks": member_checks,
        }
        return out


# === HIAG: Cadeia de Custódia Criptográfica & Auditoria em Lote ===

def _custody_entry_hash_payload(entry: dict[str, Any]) -> dict[str, Any]:
    """Projeção canônica de uma entrada da cadeia de custódia (exclui raw_file_sha256 para paridade WebCrypto↔CLI)."""
    return {
        "sequence_index": entry["sequence_index"],
        "artifact_label": entry["artifact_label"],
        "artifact_kind": entry["artifact_kind"],
        "detected_schema": entry["detected_schema"],
        "generated_at": entry["generated_at"],
        "canonical_sha256": entry["canonical_sha256"],
        "valid": entry["valid"],
        "prev_entry_sha256": entry["prev_entry_sha256"],
    }


def compute_custody_entry_sha256(entry: dict[str, Any]) -> str:
    """Calcula entry_sha256 via JSON compacto UTF-8 com chaves ordenadas recursivamente."""
    return sha256_hex(canonical_sorted_json_bytes(_custody_entry_hash_payload(entry)))


def _custody_ledger_hash_payload(
    schema: str,
    version: int,
    abstention_statement: str,
    summary: dict[str, Any],
    entries: list[dict[str, Any]],
) -> dict[str, Any]:
    canonical_entries = [
        {
            **_custody_entry_hash_payload(e),
            "entry_sha256": e["entry_sha256"],
        }
        for e in entries
    ]
    return {
        "schema": schema,
        "version": version,
        "abstention_statement": abstention_statement,
        "summary": {
            "total_artifacts": summary["total_artifacts"],
            "valid_artifacts": summary["valid_artifacts"],
            "invalid_artifacts": summary["invalid_artifacts"],
            "all_artifacts_valid": summary["all_artifacts_valid"],
        },
        "entries": canonical_entries,
    }


def compute_custody_ledger_sha256(ledger: dict[str, Any]) -> str:
    """Calcula ledger_sha256 de topo sobre o livro-razão de cadeia de custódia."""
    payload = _custody_ledger_hash_payload(
        ledger["schema"],
        ledger["version"],
        ledger["abstention_statement"],
        ledger["summary"],
        ledger["entries"],
    )
    return sha256_hex(canonical_sorted_json_bytes(payload))


def _is_zip_artifact(path: Path, raw_bytes: bytes) -> bool:
    return path.suffix.lower() == ".zip" or raw_bytes.startswith(b"PK\x03\x04")


def _collect_snapshot_errors(ver: dict[str, Any]) -> list[str]:
    errs: list[str] = []
    if not ver.get("master_sha256_valid", False):
        errs.append("master_sha256 inválido")
    if not ver.get("all_domain_hashes_valid", False):
        errs.append("divergência em domain_sha256")
    if not ver.get("privacy_guards_intact", False):
        errs.append("violação de salvaguarda de privacidade")
    if ver.get("duplicate_domain_keys"):
        errs.append("chaves de domínio duplicadas")
    if ver.get("duplicate_table_names"):
        errs.append("nomes de tabela duplicados")
    if ver.get("is_archival_manifest"):
        if ver.get("manifest_sha256_valid") is False:
            errs.append("manifest_sha256 inválido")
        if ver.get("component_digests_valid") is False:
            errs.append("component_digests inválido")
        if ver.get("privacy_guarantees_valid") is False:
            errs.append("privacy_guarantees inválido")
    return errs


def _collect_bundle_errors(ver: dict[str, Any]) -> list[str]:
    errs: list[str] = []
    if not ver.get("bundle_sha256_valid", False):
        errs.append("bundle_sha256 inválido")
    if not ver.get("manifest_sha256_valid", False):
        errs.append("manifest_sha256 inválido no pacote")
    if not ver.get("dossier_sha256_valid", False):
        errs.append("dossier_sha256 inválido no pacote")
    if not ver.get("manifest_self_integrity_valid", False):
        errs.append("integridade interna do manifesto inválida")
    if not ver.get("dossier_self_integrity_valid", False):
        errs.append("integridade interna do dossiê inválida")
    if not ver.get("cross_check_valid", False):
        errs.append("verificação cruzada manifesto↔dossiê falhou")
    if not ver.get("schema_registry_valid", False):
        errs.append("catálogo de esquemas inválido")
    if not ver.get("privacy_guards_intact", False):
        errs.append("violação de salvaguarda de privacidade")
    zip_info = ver.get("zip_verification")
    if isinstance(zip_info, dict):
        if not zip_info.get("all_required_files_present", False):
            errs.append("arquivos obrigatórios ausentes no ZIP")
        if not zip_info.get("sha256sums_valid", False):
            errs.append("SHA256SUMS.txt divergente no ZIP")
        if not zip_info.get("manifest_member_matches_bundle", False):
            errs.append("manifest.json diverge do bundle.json no ZIP")
        if not zip_info.get("dossier_member_matches_bundle", False):
            errs.append("consolidated_dossier.json diverge do bundle.json no ZIP")
        if zip_info.get("attestation_member_consistent") is False:
            errs.append("compliance_attestation.json ausente, não listado em SHA256SUMS.txt ou divergente do bundle.json no ZIP")
    att_check = ver.get("compliance_attestation_verification")
    if isinstance(att_check, dict) and att_check.get("compliance_attestation_present"):
        if not att_check.get("compliance_attestation_valid"):
            errs.append("compliance_attestation embutido inválido ou com digests de origem divergentes")
    return errs



# Lote Accelerated 13: matrizes de catálogo como tipos de artefato da cadeia de custódia.
UNIFIED_MATRIX_SUMMARY_SCHEMAS = (
    "hirs-ultra.catalog.unified-matrix-summary/v1",
    "hirs-ultra.catalog.unified-matrix-summary/v2",
    "hirs-ultra.catalog.unified-matrix-summary/v3",
)
CURRICULUM_MATRIX_SCHEMA = "hirs-ultra.catalog.curriculum-matrix/v1"


def _verify_catalog_matrix_for_custody(raw_json: dict[str, Any]) -> tuple[str, str, bool, list[str]] | None:
    """Classifica e verifica matrizes de catálogo para a cadeia de custódia.

    Retorna (artifact_kind, canonical_sha256, valid, errors) ou None se o esquema não for
    de uma matriz de catálogo aceita. Usa os mesmos verificadores offline dos geradores
    (digest SHA-256 canônico, abstenção, exclusão de campos privados e estrutura).
    """
    schema = raw_json.get("schema")
    if schema in UNIFIED_MATRIX_SUMMARY_SCHEMAS:
        scripts_dir = str(Path(__file__).resolve().parent)
        if scripts_dir not in sys.path:
            sys.path.insert(0, scripts_dir)
        import build_unified_catalog_matrix as unified  # noqa: E402

        ver = unified.verify_unified_summary_payload(raw_json)
        return (
            "unified_matrix_summary",
            str(ver.get("recomputed_summary_sha256") or ""),
            bool(ver["valid"]),
            [str(e) for e in ver.get("errors", [])],
        )
    if schema == CURRICULUM_MATRIX_SCHEMA:
        scripts_dir = str(Path(__file__).resolve().parent)
        if scripts_dir not in sys.path:
            sys.path.insert(0, scripts_dir)
        import build_curriculum_matrix as curriculum  # noqa: E402

        ver = curriculum.verify_matrix_payload(raw_json)
        return (
            "curriculum_matrix",
            str(ver.get("recomputed_matrix_sha256") or ""),
            bool(ver["valid"]),
            [str(e) for e in ver.get("errors", [])],
        )
    return None

def audit_custody_batch(paths: list[Path]) -> dict[str, Any]:
    """Audita em lote 1+ artefatos HIRS Ultra (HICP, HIAE, HIAB JSON ou HIAB ZIP) e gera cadeia de custódia encadeada."""
    if len(paths) < 1:
        raise SnapshotValidationError(
            "A auditoria em lote (--batch-audit) requer ao menos 1 arquivo de artefato."
        )

    collected: list[dict[str, Any]] = []
    attestation_metadata: list[dict[str, Any]] = []
    for input_index, path in enumerate(paths):
        try:
            raw_bytes = path.read_bytes()
        except OSError as exc:
            raise SnapshotValidationError(f"Não foi possível ler '{path}': {exc}") from exc

        raw_file_sha256 = sha256_hex(raw_bytes)
        artifact_label = path.name

        if _is_zip_artifact(path, raw_bytes):
            ver = verify_reproducibility_zip(path)
            artifact_kind = "reproducibility_zip"
            detected_schema = ver["bundle_schema"]
            generated_at = ver["generated_at"]
            canonical_sha256 = ver["recomputed_bundle_sha256"]
            valid = bool(ver["archive_valid"])
            errors = _collect_bundle_errors(ver)
        else:
            try:
                raw_json = json.loads(raw_bytes.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError) as exc:
                raise SnapshotValidationError(f"JSON inválido em '{path}': {exc}") from exc

            if isinstance(raw_json, dict) and raw_json.get("schema") == REPRODUCIBILITY_BUNDLE_SCHEMA:
                ver = verify_reproducibility_bundle(raw_json)
                artifact_kind = "reproducibility_bundle"
                detected_schema = ver["bundle_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_bundle_sha256"]
                valid = bool(ver["bundle_valid"])
                errors = _collect_bundle_errors(ver)
            elif isinstance(raw_json, dict) and raw_json.get("schema") == COMPLIANCE_ATTESTATION_SCHEMA:
                ver = verify_compliance_attestation(raw_json)
                artifact_kind = "compliance_attestation"
                detected_schema = ver["attestation_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_attestation_sha256"]
                valid = bool(ver["attestation_valid"])
                errors = list(ver["errors"])
            elif isinstance(raw_json, dict) and raw_json.get("schema") == ATLAS_DOMAIN_COVERAGE_SCHEMA:
                ver = verify_atlas_domain_coverage(raw_json)
                artifact_kind = "atlas_domain_coverage"
                detected_schema = ver["atlas_coverage_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_atlas_coverage_sha256"]
                valid = bool(ver["atlas_coverage_valid"])
                errors = list(ver["errors"])
            elif isinstance(raw_json, dict) and raw_json.get("schema") == CONSENT_GOVERNANCE_SCHEMA:
                ver = verify_consent_governance_audit(raw_json)
                artifact_kind = "consent_governance_audit"
                detected_schema = ver["governance_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_governance_sha256"]
                valid = bool(ver["governance_valid"])
                errors = list(ver["errors"])
            elif isinstance(raw_json, dict) and raw_json.get("schema") == STRUCTURAL_INTEGRITY_SCHEMA:
                ver = verify_structural_integrity_audit(raw_json)
                artifact_kind = "structural_integrity_audit"
                detected_schema = ver["structural_integrity_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_structural_integrity_sha256"]
                valid = bool(ver["structural_integrity_valid"])
                errors = list(ver["errors"])
            elif isinstance(raw_json, dict) and _verify_catalog_matrix_for_custody(raw_json) is not None:
                matrix_kind, matrix_sha, matrix_valid, matrix_errors = _verify_catalog_matrix_for_custody(raw_json)
                artifact_kind = matrix_kind
                detected_schema = str(raw_json.get("schema"))
                generated_at = raw_json.get("generated_at") if isinstance(raw_json.get("generated_at"), str) else None
                canonical_sha256 = matrix_sha
                valid = matrix_valid
                errors = matrix_errors
            elif isinstance(raw_json, dict) and raw_json.get("schema") in CATALOG_AUDIT_SCHEMA_TO_KIND:
                ver = verify_catalog_audit(raw_json)
                artifact_kind = CATALOG_AUDIT_SCHEMA_TO_KIND[str(raw_json.get("schema"))]
                detected_schema = ver["detected_schema"]
                generated_at = raw_json.get("generated_at") if isinstance(raw_json.get("generated_at"), str) else None
                canonical_sha256 = ver["recomputed_audit_sha256"]
                valid = bool(ver["catalog_audit_valid"])
                errors = list(ver["errors"])
            else:
                ver = verify_snapshot(raw_json)
                is_archival = bool(ver.get("is_archival_manifest"))
                artifact_kind = "archival_manifest" if is_archival else "consolidated_dossier"
                detected_schema = ver["snapshot_schema"]
                generated_at = ver["snapshot_generated_at"]
                canonical_sha256 = (
                    ver["recomputed_manifest_sha256"]
                    if is_archival
                    else ver["recomputed_master_sha256"]
                )
                valid = bool(ver["self_integrity_valid"])
                errors = _collect_snapshot_errors(ver)

        if artifact_kind in ("reproducibility_bundle", "reproducibility_zip"):
            att_check = ver.get("compliance_attestation_verification") or {}
            zip_info = ver.get("zip_verification")
            attestation_metadata.append(
                {
                    "artifact_label": artifact_label,
                    "artifact_kind": artifact_kind,
                    "compliance_attestation_present": bool(
                        att_check.get("compliance_attestation_present")
                    ),
                    "compliance_attestation_valid": att_check.get("compliance_attestation_valid"),
                    "attestation_sha256_matches": att_check.get("attestation_sha256_matches"),
                    "recomputed_attestation_sha256": att_check.get("recomputed_attestation_sha256"),
                    "source_digests_cross_match": att_check.get("source_digests_cross_match"),
                    "zip_attestation_member_consistent": (
                        zip_info.get("attestation_member_consistent")
                        if isinstance(zip_info, dict)
                        else None
                    ),
                }
            )

        collected.append(
            {
                "input_index": input_index,
                "artifact_label": artifact_label,
                "artifact_kind": artifact_kind,
                "detected_schema": detected_schema,
                "generated_at": generated_at,
                "canonical_sha256": canonical_sha256,
                "raw_file_sha256": raw_file_sha256,
                "valid": valid,
                "errors": errors,
            }
        )

    collected.sort(key=lambda item: (item["generated_at"] or "", item["input_index"]))

    entries: list[dict[str, Any]] = []
    prev_hash = CUSTODY_GENESIS_SHA256
    for idx, item in enumerate(collected):
        entry: dict[str, Any] = {
            "sequence_index": idx + 1,
            "artifact_label": item["artifact_label"],
            "artifact_kind": item["artifact_kind"],
            "detected_schema": item["detected_schema"],
            "generated_at": item["generated_at"],
            "canonical_sha256": item["canonical_sha256"],
            "raw_file_sha256": item["raw_file_sha256"],
            "valid": item["valid"],
            "errors": item["errors"],
            "prev_entry_sha256": prev_hash,
        }
        entry_sha = compute_custody_entry_sha256(entry)
        entry["entry_sha256"] = entry_sha
        entries.append(entry)
        prev_hash = entry_sha

    total_artifacts = len(entries)
    valid_artifacts = sum(1 for e in entries if e["valid"])
    invalid_artifacts = total_artifacts - valid_artifacts
    summary = {
        "total_artifacts": total_artifacts,
        "valid_artifacts": valid_artifacts,
        "invalid_artifacts": invalid_artifacts,
        "all_artifacts_valid": invalid_artifacts == 0 and total_artifacts > 0,
    }

    ledger: dict[str, Any] = {
        "schema": CUSTODY_LEDGER_SCHEMA,
        "version": CUSTODY_LEDGER_VERSION,
        "hash_algorithm": "sha256",
        "canonicalization": "rfc8785_sorted_keys_utf8",
        "genesis_sha256": CUSTODY_GENESIS_SHA256,
        "abstention_statement": CUSTODY_ABSTENTION_TEXT,
        "summary": summary,
        "entries": entries,
    }
    ledger["ledger_sha256"] = compute_custody_ledger_sha256(ledger)
    # HIAR: metadados descritivos fora do payload canônico (não alteram ledger_sha256 nem a verificação HIAG).
    ledger["compliance_attestation_metadata"] = attestation_metadata
    return ledger


class CustodyBaseLedgerTamperedError(Exception):
    """Sinaliza que o livro-razão base informado em --append-ledger falhou na verificação de integridade."""


def _audit_custody_artifact_paths(
    paths: list[Path],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Audita 1+ caminhos de artefatos HIRS Ultra e retorna (itens_coletados_ordenados, metadados_hiat)."""
    collected: list[dict[str, Any]] = []
    attestation_metadata: list[dict[str, Any]] = []
    for input_index, path in enumerate(paths):
        try:
            raw_bytes = path.read_bytes()
        except OSError as exc:
            raise SnapshotValidationError(f"Não foi possível ler '{path}': {exc}") from exc

        raw_file_sha256 = sha256_hex(raw_bytes)
        artifact_label = path.name

        if _is_zip_artifact(path, raw_bytes):
            ver = verify_reproducibility_zip(path)
            artifact_kind = "reproducibility_zip"
            detected_schema = ver["bundle_schema"]
            generated_at = ver["generated_at"]
            canonical_sha256 = ver["recomputed_bundle_sha256"]
            valid = bool(ver["archive_valid"])
            errors = _collect_bundle_errors(ver)
        else:
            try:
                raw_json = json.loads(raw_bytes.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError) as exc:
                raise SnapshotValidationError(f"JSON inválido em '{path}': {exc}") from exc

            if isinstance(raw_json, dict) and raw_json.get("schema") == REPRODUCIBILITY_BUNDLE_SCHEMA:
                ver = verify_reproducibility_bundle(raw_json)
                artifact_kind = "reproducibility_bundle"
                detected_schema = ver["bundle_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_bundle_sha256"]
                valid = bool(ver["bundle_valid"])
                errors = _collect_bundle_errors(ver)
            elif isinstance(raw_json, dict) and raw_json.get("schema") == COMPLIANCE_ATTESTATION_SCHEMA:
                ver = verify_compliance_attestation(raw_json)
                artifact_kind = "compliance_attestation"
                detected_schema = ver["attestation_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_attestation_sha256"]
                valid = bool(ver["attestation_valid"])
                errors = list(ver["errors"])
            elif isinstance(raw_json, dict) and raw_json.get("schema") == ATLAS_DOMAIN_COVERAGE_SCHEMA:
                ver = verify_atlas_domain_coverage(raw_json)
                artifact_kind = "atlas_domain_coverage"
                detected_schema = ver["atlas_coverage_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_atlas_coverage_sha256"]
                valid = bool(ver["atlas_coverage_valid"])
                errors = list(ver["errors"])
            elif isinstance(raw_json, dict) and raw_json.get("schema") == CONSENT_GOVERNANCE_SCHEMA:
                ver = verify_consent_governance_audit(raw_json)
                artifact_kind = "consent_governance_audit"
                detected_schema = ver["governance_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_governance_sha256"]
                valid = bool(ver["governance_valid"])
                errors = list(ver["errors"])
            elif isinstance(raw_json, dict) and raw_json.get("schema") == STRUCTURAL_INTEGRITY_SCHEMA:
                ver = verify_structural_integrity_audit(raw_json)
                artifact_kind = "structural_integrity_audit"
                detected_schema = ver["structural_integrity_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_structural_integrity_sha256"]
                valid = bool(ver["structural_integrity_valid"])
                errors = list(ver["errors"])
            elif isinstance(raw_json, dict) and _verify_catalog_matrix_for_custody(raw_json) is not None:
                matrix_kind, matrix_sha, matrix_valid, matrix_errors = _verify_catalog_matrix_for_custody(raw_json)
                artifact_kind = matrix_kind
                detected_schema = str(raw_json.get("schema"))
                generated_at = raw_json.get("generated_at") if isinstance(raw_json.get("generated_at"), str) else None
                canonical_sha256 = matrix_sha
                valid = matrix_valid
                errors = matrix_errors
            elif isinstance(raw_json, dict) and raw_json.get("schema") in CATALOG_AUDIT_SCHEMA_TO_KIND:
                ver = verify_catalog_audit(raw_json)
                artifact_kind = CATALOG_AUDIT_SCHEMA_TO_KIND[str(raw_json.get("schema"))]
                detected_schema = ver["detected_schema"]
                generated_at = raw_json.get("generated_at") if isinstance(raw_json.get("generated_at"), str) else None
                canonical_sha256 = ver["recomputed_audit_sha256"]
                valid = bool(ver["catalog_audit_valid"])
                errors = list(ver["errors"])
            else:
                ver = verify_snapshot(raw_json)
                is_archival = bool(ver.get("is_archival_manifest"))
                artifact_kind = "archival_manifest" if is_archival else "consolidated_dossier"
                detected_schema = ver["snapshot_schema"]
                generated_at = ver["snapshot_generated_at"]
                canonical_sha256 = (
                    ver["recomputed_manifest_sha256"]
                    if is_archival
                    else ver["recomputed_master_sha256"]
                )
                valid = bool(ver["self_integrity_valid"])
                errors = _collect_snapshot_errors(ver)

        if artifact_kind in ("reproducibility_bundle", "reproducibility_zip"):
            att_check = ver.get("compliance_attestation_verification") or {}
            zip_info = ver.get("zip_verification")
            attestation_metadata.append(
                {
                    "artifact_label": artifact_label,
                    "artifact_kind": artifact_kind,
                    "compliance_attestation_present": bool(
                        att_check.get("compliance_attestation_present")
                    ),
                    "compliance_attestation_valid": att_check.get("compliance_attestation_valid"),
                    "attestation_sha256_matches": att_check.get("attestation_sha256_matches"),
                    "recomputed_attestation_sha256": att_check.get("recomputed_attestation_sha256"),
                    "source_digests_cross_match": att_check.get("source_digests_cross_match"),
                    "zip_attestation_member_consistent": (
                        zip_info.get("attestation_member_consistent")
                        if isinstance(zip_info, dict)
                        else None
                    ),
                }
            )

        collected.append(
            {
                "input_index": input_index,
                "artifact_label": artifact_label,
                "artifact_kind": artifact_kind,
                "detected_schema": detected_schema,
                "generated_at": generated_at,
                "canonical_sha256": canonical_sha256,
                "raw_file_sha256": raw_file_sha256,
                "valid": valid,
                "errors": errors,
            }
        )

    collected.sort(key=lambda item: (item["generated_at"] or "", item["input_index"]))
    return collected, attestation_metadata


def append_custody_ledger(base_ledger_path: Path, artifact_paths: list[Path]) -> dict[str, Any]:
    """HIAL: verifica um livro-razão base HIAG/HIAL e anexa 1+ artefatos preservando gênesis e hashes anteriores."""
    if len(artifact_paths) < 1:
        raise SnapshotValidationError(
            "A extensão incremental (--append-ledger) requer o livro-razão base e ao menos 1 novo artefato."
        )

    raw_base = _load_json_file(base_ledger_path)
    base_check = verify_custody_ledger(raw_base)
    if not base_check["ledger_valid"]:
        raise CustodyBaseLedgerTamperedError(
            f"Livro-razão base '{base_ledger_path}' falhou na verificação criptográfica "
            f"(ledger_sha256_valid={base_check['ledger_sha256_valid']}, "
            f"chain_intact={base_check['chain_intact']}). "
            "Anexação abortada para preservar integridade da cadeia."
        )

    base_entries: list[dict[str, Any]] = []
    for raw_e in raw_base["entries"]:
        base_entries.append(
            {
                "sequence_index": raw_e["sequence_index"],
                "artifact_label": raw_e["artifact_label"],
                "artifact_kind": raw_e["artifact_kind"],
                "detected_schema": raw_e["detected_schema"],
                "generated_at": raw_e.get("generated_at"),
                "canonical_sha256": raw_e["canonical_sha256"],
                "raw_file_sha256": raw_e.get("raw_file_sha256"),
                "valid": bool(raw_e["valid"]),
                "errors": list(raw_e.get("errors") or []),
                "prev_entry_sha256": raw_e["prev_entry_sha256"],
                "entry_sha256": raw_e["entry_sha256"],
            }
        )

    new_collected, new_attestation_metadata = _audit_custody_artifact_paths(artifact_paths)
    prev_hash = base_entries[-1]["entry_sha256"]
    next_seq = len(base_entries) + 1

    entries = list(base_entries)
    for item in new_collected:
        entry: dict[str, Any] = {
            "sequence_index": next_seq,
            "artifact_label": item["artifact_label"],
            "artifact_kind": item["artifact_kind"],
            "detected_schema": item["detected_schema"],
            "generated_at": item["generated_at"],
            "canonical_sha256": item["canonical_sha256"],
            "raw_file_sha256": item["raw_file_sha256"],
            "valid": item["valid"],
            "errors": item["errors"],
            "prev_entry_sha256": prev_hash,
        }
        entry_sha = compute_custody_entry_sha256(entry)
        entry["entry_sha256"] = entry_sha
        entries.append(entry)
        prev_hash = entry_sha
        next_seq += 1

    total_artifacts = len(entries)
    valid_artifacts = sum(1 for e in entries if e["valid"])
    invalid_artifacts = total_artifacts - valid_artifacts
    summary = {
        "total_artifacts": total_artifacts,
        "valid_artifacts": valid_artifacts,
        "invalid_artifacts": invalid_artifacts,
        "all_artifacts_valid": invalid_artifacts == 0 and total_artifacts > 0,
    }

    existing_meta = raw_base.get("compliance_attestation_metadata")
    combined_meta = list(existing_meta) if isinstance(existing_meta, list) else []
    combined_meta.extend(new_attestation_metadata)

    ledger: dict[str, Any] = {
        "schema": CUSTODY_LEDGER_SCHEMA,
        "version": CUSTODY_LEDGER_VERSION,
        "hash_algorithm": "sha256",
        "canonicalization": "rfc8785_sorted_keys_utf8",
        "genesis_sha256": CUSTODY_GENESIS_SHA256,
        "abstention_statement": raw_base["abstention_statement"],
        "summary": summary,
        "entries": entries,
    }
    ledger["ledger_sha256"] = compute_custody_ledger_sha256(ledger)
    ledger["compliance_attestation_metadata"] = combined_meta
    return ledger


def verify_custody_ledger(raw: Any) -> dict[str, Any]:
    """Verifica offline um livro-razão de cadeia de custódia (hirs-ultra.analysis.custody-ledger/v1)."""
    obj = _require_dict(raw, "ledger")
    schema = _require_str(obj.get("schema"), "schema")
    if schema != CUSTODY_LEDGER_SCHEMA:
        raise SnapshotValidationError(
            f"Esquema de livro-razão inválido: '{schema}' (esperado '{CUSTODY_LEDGER_SCHEMA}')."
        )
    version = _require_non_neg_int(obj.get("version"), "version")
    if version != CUSTODY_LEDGER_VERSION:
        raise SnapshotValidationError(
            f"Versão de livro-razão não suportada: {version} (esperada {CUSTODY_LEDGER_VERSION})."
        )
    abstention_statement = _require_str(obj.get("abstention_statement"), "abstention_statement")
    summary = _require_dict(obj.get("summary"), "summary")
    claimed_total = _require_non_neg_int(summary.get("total_artifacts"), "summary.total_artifacts")
    claimed_valid = _require_non_neg_int(summary.get("valid_artifacts"), "summary.valid_artifacts")
    claimed_invalid = _require_non_neg_int(summary.get("invalid_artifacts"), "summary.invalid_artifacts")
    claimed_all_valid = _require_bool(summary.get("all_artifacts_valid"), "summary.all_artifacts_valid")
    claimed_ledger_sha256 = _require_str(obj.get("ledger_sha256"), "ledger_sha256")

    raw_entries = _require_list(obj.get("entries"), "entries")
    if len(raw_entries) == 0:
        raise SnapshotValidationError("Campo 'entries' deve conter ao menos 1 entrada.")

    parsed_entries: list[dict[str, Any]] = []
    for idx, item in enumerate(raw_entries):
        entry = _require_dict(item, f"entries[{idx}]")
        parsed_entries.append(
            {
                "sequence_index": _require_non_neg_int(
                    entry.get("sequence_index"), f"entries[{idx}].sequence_index"
                ),
                "artifact_label": _require_str(
                    entry.get("artifact_label"), f"entries[{idx}].artifact_label"
                ),
                "artifact_kind": _require_str(
                    entry.get("artifact_kind"), f"entries[{idx}].artifact_kind"
                ),
                "detected_schema": _require_str(
                    entry.get("detected_schema"), f"entries[{idx}].detected_schema"
                ),
                "generated_at": _require_opt_str(
                    entry.get("generated_at"), f"entries[{idx}].generated_at"
                ),
                "canonical_sha256": _require_str(
                    entry.get("canonical_sha256"), f"entries[{idx}].canonical_sha256"
                ),
                "valid": _require_bool(entry.get("valid"), f"entries[{idx}].valid"),
                "prev_entry_sha256": _require_str(
                    entry.get("prev_entry_sha256"), f"entries[{idx}].prev_entry_sha256"
                ),
                "entry_sha256": _require_str(
                    entry.get("entry_sha256"), f"entries[{idx}].entry_sha256"
                ),
            }
        )

    entry_checks: list[dict[str, Any]] = []
    all_entries_intact = True
    for idx, entry in enumerate(parsed_entries):
        expected_seq = idx + 1
        expected_prev = (
            CUSTODY_GENESIS_SHA256 if idx == 0 else parsed_entries[idx - 1]["entry_sha256"]
        )
        seq_ok = entry["sequence_index"] == expected_seq
        prev_ok = entry["prev_entry_sha256"] == expected_prev
        recomputed_entry_sha = compute_custody_entry_sha256(entry)
        entry_sha_ok = entry["entry_sha256"] == recomputed_entry_sha
        entry_intact = seq_ok and prev_ok and entry_sha_ok
        if not entry_intact:
            all_entries_intact = False
        entry_checks.append(
            {
                "sequence_index": entry["sequence_index"],
                "expected_sequence_index": expected_seq,
                "sequence_index_valid": seq_ok,
                "artifact_label": entry["artifact_label"],
                "artifact_kind": entry["artifact_kind"],
                "detected_schema": entry["detected_schema"],
                "generated_at": entry["generated_at"],
                "canonical_sha256": entry["canonical_sha256"],
                "artifact_valid": entry["valid"],
                "claimed_prev_entry_sha256": entry["prev_entry_sha256"],
                "expected_prev_entry_sha256": expected_prev,
                "prev_link_valid": prev_ok,
                "claimed_entry_sha256": entry["entry_sha256"],
                "recomputed_entry_sha256": recomputed_entry_sha,
                "entry_sha256_valid": entry_sha_ok,
                "entry_intact": entry_intact,
            }
        )

    expected_total = len(parsed_entries)
    expected_valid = sum(1 for e in parsed_entries if e["valid"])
    expected_invalid = expected_total - expected_valid
    expected_all_valid = expected_invalid == 0 and expected_total > 0

    summary_counts_valid = (
        claimed_total == expected_total
        and claimed_valid == expected_valid
        and claimed_invalid == expected_invalid
        and claimed_all_valid is expected_all_valid
    )

    recomputed_ledger_sha256 = sha256_hex(
        canonical_sorted_json_bytes(
            _custody_ledger_hash_payload(
                schema,
                version,
                abstention_statement,
                {
                    "total_artifacts": claimed_total,
                    "valid_artifacts": claimed_valid,
                    "invalid_artifacts": claimed_invalid,
                    "all_artifacts_valid": claimed_all_valid,
                },
                parsed_entries,
            )
        )
    )
    ledger_sha256_valid = claimed_ledger_sha256 == recomputed_ledger_sha256
    chain_intact = all_entries_intact and summary_counts_valid and ledger_sha256_valid
    ledger_valid = chain_intact and expected_all_valid

    return {
        "schema": CUSTODY_LEDGER_VERIFICATION_SCHEMA,
        "ledger_schema": schema,
        "version": version,
        "ledger_valid": ledger_valid,
        "chain_intact": chain_intact,
        "all_artifacts_valid": expected_all_valid,
        "summary_counts_valid": summary_counts_valid,
        "claimed_ledger_sha256": claimed_ledger_sha256,
        "recomputed_ledger_sha256": recomputed_ledger_sha256,
        "ledger_sha256_valid": ledger_sha256_valid,
        "total_artifacts": expected_total,
        "valid_artifacts": expected_valid,
        "invalid_artifacts": expected_invalid,
        "entry_checks": entry_checks,
        "abstention_statement": abstention_statement,
    }


# === HICL: Comparação Offline Descritiva de Livros-Razão de Custódia ===

CUSTODY_LEDGER_COMPARISON_SCHEMA = "hirs-ultra.analysis.custody-ledger-comparison/v1"
CUSTODY_LEDGER_COMPARISON_VERSION = 1
CUSTODY_COMPARISON_ABSTENTION_TEXT = (
    "Comparação offline estritamente descritiva entre dois livros-razão de custódia HIRS Ultra. "
    "Registra exclusivamente a validade de cada livro-razão, o prefixo compartilhado de hashes "
    "entry_sha256, a primeira divergência posicional e contagens de entradas, mantendo abstenção "
    "explícita de inferência conjunta ou clínica e nunca representando escore, similaridade, "
    "tendência, progressão clínica, confiabilidade, ranking ou diagnóstico."
)

CUSTODY_COMPARISON_RELATIONSHIP_LABELS = {
    "identical": "Livros-razão idênticos (todas as entradas com entry_sha256 coincidente)",
    "a_strict_prefix_of_b": "O lado A é prefixo estrito do lado B (B é extensão estrita de A)",
    "b_strict_prefix_of_a": "O lado B é prefixo estrito do lado A (A é extensão estrita de B)",
    "divergent": "Divergência: nenhum lado é prefixo do outro",
    "not_compared": (
        "Comparação não realizada: ao menos um livro-razão foi reprovado na verificação"
    ),
}


def _custody_comparison_side(raw: Any, source_label: str) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    check = verify_custody_ledger(raw)
    obj = raw if isinstance(raw, dict) else {}
    entries = [e for e in obj.get("entries", []) if isinstance(e, dict)]
    side = {
        "source_label": source_label,
        "ledger_valid": bool(check["ledger_valid"]),
        "chain_intact": bool(check["chain_intact"]),
        "entry_count": len(entries),
        "ledger_sha256": obj.get("ledger_sha256") if isinstance(obj.get("ledger_sha256"), str) else None,
        "reasons": _custody_verification_reasons(check),
    }
    return side, entries


def _custody_verification_reasons(check: dict[str, Any]) -> list[str]:
    reasons: list[str] = []
    for chk in check.get("entry_checks", []):
        if not chk.get("sequence_index_valid", True):
            reasons.append(f"sequence_index divergente na entrada #{chk.get('expected_sequence_index')}")
        if not chk.get("prev_link_valid", True):
            reasons.append(f"elo prev_entry_sha256 quebrado na entrada #{chk.get('expected_sequence_index')}")
        if not chk.get("entry_sha256_valid", True):
            reasons.append(f"entry_sha256 divergente na entrada #{chk.get('expected_sequence_index')}")
        if not chk.get("artifact_valid", True):
            reasons.append(f"artefato inválido na entrada #{chk.get('expected_sequence_index')}")
    if not check.get("summary_counts_valid", True):
        reasons.append("Contagens do resumo (summary) divergem das entradas listadas.")
    if not check.get("ledger_sha256_valid", True):
        reasons.append("ledger_sha256 de topo diverge do valor recalculado.")
    return reasons


def _custody_comparison_entry_ref(entries: list[dict[str, Any]], zero_based: int) -> dict[str, Any]:
    if zero_based >= len(entries):
        return {
            "present": False,
            "sequence_index": None,
            "artifact_label": None,
            "artifact_kind": None,
            "entry_sha256": None,
        }
    e = entries[zero_based]
    return {
        "present": True,
        "sequence_index": e.get("sequence_index"),
        "artifact_label": e.get("artifact_label"),
        "artifact_kind": e.get("artifact_kind"),
        "entry_sha256": e.get("entry_sha256"),
    }


def compare_custody_ledgers(
    raw_a: Any, label_a: str, raw_b: Any, label_b: str
) -> dict[str, Any]:
    """Compara descritivamente dois livros-razão de custódia após verificar ambos (HICL)."""
    side_a, entries_a = _custody_comparison_side(raw_a, label_a)
    side_b, entries_b = _custody_comparison_side(raw_b, label_b)
    both_valid = side_a["ledger_valid"] and side_b["ledger_valid"]
    result: dict[str, Any] = {
        "schema": CUSTODY_LEDGER_COMPARISON_SCHEMA,
        "version": CUSTODY_LEDGER_COMPARISON_VERSION,
        "abstention_statement": CUSTODY_COMPARISON_ABSTENTION_TEXT,
        "side_a": side_a,
        "side_b": side_b,
        "both_ledgers_valid": both_valid,
    }
    if not both_valid:
        result.update(
            {
                "comparison_performed": False,
                "shared_prefix_length": None,
                "first_divergence_index": None,
                "first_divergence": None,
                "entries_only_in_a": None,
                "entries_only_in_b": None,
                "identical": None,
                "a_is_strict_prefix_of_b": None,
                "b_is_strict_prefix_of_a": None,
                "relationship": "not_compared",
            }
        )
        return result

    prefix = 0
    while (
        prefix < len(entries_a)
        and prefix < len(entries_b)
        and entries_a[prefix].get("entry_sha256") == entries_b[prefix].get("entry_sha256")
    ):
        prefix += 1
    identical = prefix == len(entries_a) and prefix == len(entries_b)
    a_prefix_of_b = prefix == len(entries_a) and len(entries_a) < len(entries_b)
    b_prefix_of_a = prefix == len(entries_b) and len(entries_b) < len(entries_a)
    if identical:
        relationship = "identical"
    elif a_prefix_of_b:
        relationship = "a_strict_prefix_of_b"
    elif b_prefix_of_a:
        relationship = "b_strict_prefix_of_a"
    else:
        relationship = "divergent"
    divergence_index = None if identical else prefix + 1
    result.update(
        {
            "comparison_performed": True,
            "shared_prefix_length": prefix,
            "first_divergence_index": divergence_index,
            "first_divergence": (
                None
                if divergence_index is None
                else {
                    "index": divergence_index,
                    "side_a": _custody_comparison_entry_ref(entries_a, prefix),
                    "side_b": _custody_comparison_entry_ref(entries_b, prefix),
                }
            ),
            "entries_only_in_a": len(entries_a) - prefix,
            "entries_only_in_b": len(entries_b) - prefix,
            "identical": identical,
            "a_is_strict_prefix_of_b": a_prefix_of_b,
            "b_is_strict_prefix_of_a": b_prefix_of_a,
            "relationship": relationship,
        }
    )
    return result


def _format_human_custody_comparison(result: dict[str, Any]) -> str:
    lines = [
        f"Comparação Offline de Livros-Razão de Custódia HICL ({result['schema']})",
    ]
    for name, key in (("A", "side_a"), ("B", "side_b")):
        side = result[key]
        lines.append(
            f"  Lado {name}              : {'VÁLIDO' if side['ledger_valid'] else 'REPROVADO'} · "
            f"{side['source_label']} · entradas={side['entry_count']} · ledger_sha256={side['ledger_sha256']}"
        )
        for reason in side["reasons"]:
            lines.append(f"      motivo: {reason}")
    lines.append(
        f"  Relação descritiva  : {CUSTODY_COMPARISON_RELATIONSHIP_LABELS[result['relationship']]}"
    )
    if result["comparison_performed"]:
        lines.append(f"  Prefixo compartilhado: {result['shared_prefix_length']} entrada(s)")
        lines.append(
            "  Primeira divergência : "
            + (str(result["first_divergence_index"]) if result["first_divergence_index"] is not None else "nenhuma")
        )
        div = result["first_divergence"]
        if div is not None:
            for name, key in (("A", "side_a"), ("B", "side_b")):
                ref = div[key]
                if ref["present"]:
                    lines.append(
                        f"      lado {name} #{div['index']}: {ref['artifact_label']} ({ref['artifact_kind']}) "
                        f"entry={ref['entry_sha256']}"
                    )
                else:
                    lines.append(f"      lado {name} #{div['index']}: sem entrada neste índice (fim da cadeia)")
        lines.append(f"  Entradas apenas em A : {result['entries_only_in_a']}")
        lines.append(f"  Entradas apenas em B : {result['entries_only_in_b']}")
    return "\n".join(lines)


def render_custody_comparison_html_report(result: dict[str, Any]) -> str:
    """Gera relatório HTML imprimível autocontido da comparação HICL (zero recursos externos)."""
    esc = html.escape

    def side_row(name: str, side: dict[str, Any]) -> str:
        reasons = "; ".join(side["reasons"]) if side["reasons"] else "—"
        return (
            "<tr>"
            f"<td>{esc(name)}</td>"
            f"<td>{esc(side['source_label'])}</td>"
            f"<td><strong>{'VÁLIDO' if side['ledger_valid'] else 'REPROVADO'}</strong></td>"
            f"<td>{esc(str(side['entry_count']) if side['entry_count'] is not None else '—')}</td>"
            f"<td><code>{esc(side['ledger_sha256'] or '—')}</code></td>"
            f"<td>{esc(reasons)}</td>"
            "</tr>"
        )

    def ref_cell(ref: dict[str, Any]) -> str:
        if not ref["present"]:
            return "Sem entrada neste índice (fim da cadeia)"
        return (
            f"{esc(ref['artifact_label'])}<br><code>{esc(ref['artifact_kind'])}</code><br>"
            f"<code>{esc(ref['entry_sha256'])}</code>"
        )

    parts = [
        "<!DOCTYPE html>",
        '<html lang="pt-BR">',
        "<head>",
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        "<title>HIRS Ultra — Comparação Offline de Livros-Razão de Custódia (HICL)</title>",
        "<style>",
        "body{font-family:system-ui,-apple-system,Segoe UI,Roboto,DejaVu Sans,sans-serif;color:#111827;background:#ffffff;margin:24px;line-height:1.45;}",
        "h1,h2{color:#0f172a;margin:0 0 8px 0;}",
        "h2{margin-top:20px;font-size:1.1rem;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}",
        "table{width:100%;border-collapse:collapse;margin-top:8px;font-size:0.84rem;}",
        "th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;word-break:break-word;}",
        "th{background:#f8fafc;}",
        "code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.78rem;word-break:break-all;}",
        ".abstention{margin-top:20px;padding:12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:0.86rem;}",
        "@media print{body{margin:12mm;}}",
        "</style>",
        "</head>",
        "<body>",
        "<h1>Comparação Offline de Livros-Razão de Custódia (HICL)</h1>",
        f"<p>Esquema <code>{esc(result['schema'])}</code></p>",
        "<h2>Verificação prévia</h2>",
        "<table><thead><tr><th>Lado</th><th>Origem</th><th>Validade</th><th>Entradas</th><th>ledger_sha256</th><th>Motivos</th></tr></thead><tbody>",
        side_row("A", result["side_a"]),
        side_row("B", result["side_b"]),
        "</tbody></table>",
        "<h2>Fatos descritivos da comparação</h2>",
        f"<p><strong>Relação descritiva:</strong> {esc(CUSTODY_COMPARISON_RELATIONSHIP_LABELS[result['relationship']])}</p>",
    ]
    if result["comparison_performed"]:
        div_label = (
            str(result["first_divergence_index"])
            if result["first_divergence_index"] is not None
            else "Nenhuma (livros-razão idênticos)"
        )
        parts.append(
            "<table><tbody>"
            f"<tr><th>Prefixo compartilhado (entradas)</th><td>{esc(str(result['shared_prefix_length']))}</td></tr>"
            f"<tr><th>Índice da primeira divergência</th><td>{esc(div_label)}</td></tr>"
            f"<tr><th>Entradas apenas no lado A</th><td>{esc(str(result['entries_only_in_a']))}</td></tr>"
            f"<tr><th>Entradas apenas no lado B</th><td>{esc(str(result['entries_only_in_b']))}</td></tr>"
            "</tbody></table>"
        )
        div = result["first_divergence"]
        if div is not None:
            parts.append(
                "<h2>Primeira divergência</h2>"
                "<table><thead><tr><th>Índice</th><th>Lado A (rótulo, tipo, entry_sha256)</th>"
                "<th>Lado B (rótulo, tipo, entry_sha256)</th></tr></thead><tbody>"
                f"<tr><td>#{esc(str(div['index']))}</td><td>{ref_cell(div['side_a'])}</td><td>{ref_cell(div['side_b'])}</td></tr>"
                "</tbody></table>"
            )
    else:
        parts.append("<p><strong>Comparação bloqueada:</strong> ao menos um livro-razão foi reprovado na verificação.</p>")
    parts.extend(
        [
            f'<section class="abstention"><strong>Abstenção científica explícita:</strong> {esc(result["abstention_statement"])}</section>',
            "</body>",
            "</html>",
            "",
        ]
    )
    return "\n".join(parts)


def render_custody_svg(entries: list[dict[str, Any]]) -> str:
    """Gera diagrama SVG descritivo inline do encadeamento criptográfico (#1 -> #2 -> ...)."""
    if not entries:
        return ""
    node_w = 156
    node_h = 68
    gap = 34
    pad_x = 16
    pad_y = 14
    total_w = pad_x * 2 + len(entries) * node_w + max(0, len(entries) - 1) * gap
    total_h = pad_y * 2 + node_h
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total_w} {total_h}" '
        f'width="100%" height="{total_h}" role="img" aria-label="Diagrama da cadeia de custódia criptográfica">',
        '<defs><marker id="custody-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">'
        '<path d="M0,1 L7,4 L0,7 Z" fill="#475569"/></marker></defs>',
    ]
    for i, entry in enumerate(entries):
        x = pad_x + i * (node_w + gap)
        y = pad_y
        is_ok = bool(entry.get("valid", entry.get("entry_intact", False)))
        if "artifact_valid" in entry:
            is_ok = bool(entry.get("entry_intact")) and bool(entry.get("artifact_valid"))
        stroke = "#166534" if is_ok else "#991b1b"
        fill = "#f0fdf4" if is_ok else "#fef2f2"
        seq = entry.get("sequence_index", i + 1)
        label = str(entry.get("artifact_label", ""))
        short_label = label if len(label) <= 18 else label[:15] + "..."
        sha = str(entry.get("entry_sha256") or entry.get("claimed_entry_sha256") or "")[:12]
        status_txt = "OK" if is_ok else "FALHA"
        parts.append(
            f'<rect x="{x}" y="{y}" width="{node_w}" height="{node_h}" rx="8" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>'
        )
        parts.append(
            f'<text x="{x + 10}" y="{y + 20}" font-size="11" font-weight="700" fill="{stroke}">'
            f'#{html.escape(str(seq))} · {status_txt}</text>'
        )
        parts.append(
            f'<text x="{x + 10}" y="{y + 38}" font-size="10" fill="#1e293b">'
            f'{html.escape(short_label)}</text>'
        )
        parts.append(
            f'<text x="{x + 10}" y="{y + 55}" font-size="9" font-family="monospace" fill="#475569">'
            f'{html.escape(sha)}…</text>'
        )
        if i < len(entries) - 1:
            x1 = x + node_w
            x2 = x + node_w + gap - 4
            ym = y + node_h // 2
            parts.append(
                f'<line x1="{x1}" y1="{ym}" x2="{x2}" y2="{ym}" '
                f'stroke="#475569" stroke-width="1.5" marker-end="url(#custody-arrow)"/>'
            )
    parts.append("</svg>")
    return "".join(parts)


def render_custody_ledger_html_report(ledger: dict[str, Any], source_label: str) -> str:
    """Gera relatório HTML imprimível autocontido da cadeia de custódia HIAG (zero <script>, zero links externos)."""
    esc = html.escape
    summary = ledger["summary"]
    overall_ok = bool(summary["all_artifacts_valid"])
    status_label = "CADEIA ÍNTEGRA E TODOS OS ARTEFATOS VÁLIDOS" if overall_ok else "ATENÇÃO: HÁ ARTEFATO(S) INVÁLIDO(S)"
    badge_bg = "#dcfce7" if overall_ok else "#fee2e2"
    badge_fg = "#166534" if overall_ok else "#991b1b"
    svg_html = render_custody_svg(ledger["entries"])

    rows = []
    for entry in ledger["entries"]:
        st = "OK" if entry["valid"] else "FALHA"
        err_txt = "; ".join(entry.get("errors", [])) or "—"
        rows.append(
            "<tr>"
            f"<td>#{entry['sequence_index']}</td>"
            f"<td>{esc(entry['artifact_label'])}</td>"
            f"<td><code>{esc(entry['detected_schema'])}</code></td>"
            f"<td>{esc(entry['generated_at'] or '—')}</td>"
            f"<td><code>{esc(entry['canonical_sha256'])}</code></td>"
            f"<td><code>{esc(entry['prev_entry_sha256'])}</code></td>"
            f"<td><code>{esc(entry['entry_sha256'])}</code></td>"
            f"<td><strong>{st}</strong><br/><small>{esc(err_txt)}</small></td>"
            "</tr>"
        )

    return "\n".join(
        [
            "<!DOCTYPE html>",
            '<html lang="pt-BR">',
            "<head>",
            '<meta charset="utf-8" />',
            "<title>Relatório da Cadeia de Custódia Criptográfica — HIRS Ultra (HIAG)</title>",
            "<style>",
            "body{font-family:system-ui,-apple-system,sans-serif;color:#111827;margin:24px;line-height:1.45;}",
            "h1,h2{margin:0 0 8px;}",
            ".badge{display:inline-block;padding:4px 10px;border-radius:999px;font-weight:700;font-size:13px;}",
            ".notice{background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:8px;margin:14px 0;}",
            ".diagram{border:1px solid #e2e8f0;border-radius:8px;padding:10px;margin:14px 0;overflow-x:auto;}",
            "table{width:100%;border-collapse:collapse;margin:14px 0;font-size:12px;}",
            "th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere;}",
            "th{background:#f1f5f9;}",
            "code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;overflow-wrap:anywhere;}",
            "@media print{body{margin:8mm;} .notice,.diagram,table{break-inside:avoid;}}",
            "</style>",
            "</head>",
            "<body>",
            "<h1>Cadeia de Custódia Criptográfica — HIRS Ultra (HIAG)</h1>",
            f'<p><span class="badge" style="background:{badge_bg};color:{badge_fg};">{esc(status_label)}</span></p>',
            f"<p><strong>Origem:</strong> {esc(source_label)} · <strong>Esquema:</strong> <code>{esc(ledger['schema'])}</code></p>",
            f"<p><strong>ledger_sha256:</strong> <code>{esc(ledger['ledger_sha256'])}</code></p>",
            f"<p><strong>Resumo:</strong> {summary['total_artifacts']} artefatos · {summary['valid_artifacts']} válidos · {summary['invalid_artifacts']} inválidos</p>",
            f'<div class="notice"><strong>Abstenção científica explícita:</strong> {esc(ledger["abstention_statement"])}</div>',
            f'<div class="diagram">{svg_html}</div>',
            "<h2>Entradas encadeadas (SHA-256)</h2>",
            "<table><thead><tr>"
            "<th>#</th><th>Artefato</th><th>Esquema</th><th>generated_at</th>"
            "<th>canonical_sha256</th><th>prev_entry_sha256</th><th>entry_sha256</th><th>Status</th>"
            "</tr></thead><tbody>",
            *rows,
            "</tbody></table>",
            "</body>",
            "</html>",
            "",
        ]
    )


def render_custody_verification_html_report(result: dict[str, Any], source_label: str) -> str:
    """Gera relatório HTML imprimível autocontido da verificação de um livro-razão HIAG."""
    esc = html.escape
    overall_ok = bool(result["ledger_valid"])
    status_label = "LIVRO-RAZÃO ÍNTEGRO E VÁLIDO" if overall_ok else "LIVRO-RAZÃO ADULTERADO OU COM FALHA"
    badge_bg = "#dcfce7" if overall_ok else "#fee2e2"
    badge_fg = "#166534" if overall_ok else "#991b1b"
    svg_html = render_custody_svg(result["entry_checks"])

    rows = []
    for chk in result["entry_checks"]:
        st = "OK" if (chk["entry_intact"] and chk["artifact_valid"]) else "FALHA"
        rows.append(
            "<tr>"
            f"<td>#{chk['sequence_index']}</td>"
            f"<td>{esc(chk['artifact_label'])}</td>"
            f"<td><code>{esc(chk['detected_schema'])}</code></td>"
            f"<td>{'OK' if chk['prev_link_valid'] else 'QUEBRADO'}</td>"
            f"<td>{'OK' if chk['entry_sha256_valid'] else 'DIVERGENTE'}</td>"
            f"<td>{'OK' if chk['artifact_valid'] else 'INVÁLIDO'}</td>"
            f"<td><strong>{st}</strong></td>"
            "</tr>"
        )

    return "\n".join(
        [
            "<!DOCTYPE html>",
            '<html lang="pt-BR">',
            "<head>",
            '<meta charset="utf-8" />',
            "<title>Verificação de Livro-Razão de Custódia — HIRS Ultra (HIAG)</title>",
            "<style>",
            "body{font-family:system-ui,-apple-system,sans-serif;color:#111827;margin:24px;line-height:1.45;}",
            "h1,h2{margin:0 0 8px;}",
            ".badge{display:inline-block;padding:4px 10px;border-radius:999px;font-weight:700;font-size:13px;}",
            ".notice{background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:8px;margin:14px 0;}",
            ".diagram{border:1px solid #e2e8f0;border-radius:8px;padding:10px;margin:14px 0;overflow-x:auto;}",
            "table{width:100%;border-collapse:collapse;margin:14px 0;font-size:12px;}",
            "th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere;}",
            "th{background:#f1f5f9;}",
            "code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;overflow-wrap:anywhere;}",
            "@media print{body{margin:8mm;} .notice,.diagram,table{break-inside:avoid;}}",
            "</style>",
            "</head>",
            "<body>",
            "<h1>Verificação de Livro-Razão de Custódia — HIRS Ultra (HIAG)</h1>",
            f'<p><span class="badge" style="background:{badge_bg};color:{badge_fg};">{esc(status_label)}</span></p>',
            f"<p><strong>Arquivo:</strong> {esc(source_label)} · <strong>Esquema:</strong> <code>{esc(result['schema'])}</code></p>",
            f"<p><strong>ledger_sha256 declarado:</strong> <code>{esc(result['claimed_ledger_sha256'])}</code></p>",
            f"<p><strong>ledger_sha256 recalculado:</strong> <code>{esc(result['recomputed_ledger_sha256'])}</code> ({'OK' if result['ledger_sha256_valid'] else 'DIVERGENTE'})</p>",
            f'<div class="notice"><strong>Abstenção científica explícita:</strong> {esc(result["abstention_statement"])}</div>',
            f'<div class="diagram">{svg_html}</div>',
            "<h2>Verificação das entradas</h2>",
            "<table><thead><tr>"
            "<th>#</th><th>Artefato</th><th>Esquema</th><th>Link prev</th><th>entry_sha256</th><th>Artefato</th><th>Status</th>"
            "</tr></thead><tbody>",
            *rows,
            "</tbody></table>",
            "</body>",
            "</html>",
            "",
        ]
    )


def _format_human_custody_ledger(ledger: dict[str, Any]) -> str:
    s = ledger["summary"]
    lines = [
        f"Cadeia de Custódia HIAG ({ledger['schema']})",
        f"  Status geral        : {'ÍNTEGRA (todos os artefatos válidos)' if s['all_artifacts_valid'] else 'FALHA (há artefato inválido)'}",
        f"  Artefatos           : {s['total_artifacts']} total · {s['valid_artifacts']} válidos · {s['invalid_artifacts']} inválidos",
        f"  ledger_sha256       : {ledger['ledger_sha256']}",
    ]
    for e in ledger["entries"]:
        lines.append(
            f"  #{e['sequence_index']} [{ 'OK' if e['valid'] else 'FALHA' }] {e['artifact_label']} "
            f"({e['artifact_kind']}) entry={e['entry_sha256'][:12]}… prev={e['prev_entry_sha256'][:12]}…"
        )
    return "\n".join(lines)


def _format_human_custody_verification(result: dict[str, Any], source_label: str) -> str:
    lines = [
        f"Verificação de Livro-Razão HIAG: {source_label}",
        f"  Status geral        : {'VÁLIDO E ÍNTEGRO' if result['ledger_valid'] else 'FALHA DE INTEGRIDADE'}",
        f"  Encadeamento        : {'OK' if result['chain_intact'] else 'QUEBRADO'}",
        f"  ledger_sha256       : {'OK' if result['ledger_sha256_valid'] else 'DIVERGENTE'} ({result['recomputed_ledger_sha256']})",
        f"  Artefatos           : {result['total_artifacts']} total · {result['valid_artifacts']} válidos · {result['invalid_artifacts']} inválidos",
    ]
    return "\n".join(lines)


def _is_lower_sha256_hex(value: Any) -> bool:
    return (
        isinstance(value, str)
        and len(value) == 64
        and all(ch in "0123456789abcdef" for ch in value)
    )


def compute_compliance_attestation_sha256(attestation: dict[str, Any]) -> str:
    """Computa attestation_sha256 canônico (RFC 8785 sorted keys UTF-8), idêntico ao servidor Rust."""
    payload = {
        "schema": attestation["schema"],
        "version": attestation["version"],
        "generated_at": attestation["generated_at"],
        "scope_notice": attestation["scope_notice"],
        "abstention_statement": attestation["abstention_statement"],
        "source_digests": attestation["source_digests"],
        "summary": attestation["summary"],
        "invariants": attestation["invariants"],
        "private_fields_excluded": attestation["private_fields_excluded"],
    }
    return sha256_hex(canonical_sorted_json_bytes(payload))


COMPLIANCE_DOMAIN_PROJECTION_SCHEMA = (
    "hirs-ultra.evidence.compliance-attestation-domain-projection/v1"
)


def compute_compliance_domain_projection_sha256(attestation: dict[str, Any]) -> str:
    """SHA-256 da projeção descritiva não circular do domínio HIAT no dossiê consolidado (14º domínio).

    Projeta apenas invariant_id, status, required e observed_counts dos 7 invariantes, mais o resumo
    descritivo. Exclui generated_at, source_digests (que contêm o master_sha256 do dossiê) e
    attestation_sha256, evitando ciclo de hashes entre o atestado HIAT e o master_sha256 que o inclui.
    O atestado vivo já descreve a visão de 14 domínios, portanto nenhuma reescrita é necessária.
    Paridade byte a byte com Store::compliance_domain_projection no servidor Rust (chaves ordenadas).
    """
    invariants = [
        {
            "invariant_id": item["invariant_id"],
            "status": item["status"],
            "required": item["required"],
            "observed_counts": item["observed_counts"],
        }
        for item in attestation["invariants"]
    ]
    summary = attestation["summary"]
    projection = {
        "schema": COMPLIANCE_DOMAIN_PROJECTION_SCHEMA,
        "summary": {
            "total_invariants": summary["total_invariants"],
            "met_count": summary["met_count"],
            "pending_count": summary["pending_count"],
            "descriptive_observation_count": summary["descriptive_observation_count"],
            "all_required_invariants_met": summary["all_required_invariants_met"],
        },
        "invariants": invariants,
    }
    return sha256_hex(canonical_sorted_json_bytes(projection))


def verify_dossier_hiat_domain_projection(
    dossier: dict[str, Any], attestation: dict[str, Any]
) -> dict[str, Any]:
    """Confere offline se o 14º domínio (HIAT) de um dossiê consolidado corresponde à projeção do atestado.

    Dossiês legados de 13 domínios (sem o domínio HIAT) retornam hiat_domain_present=False sem reprovar.
    """
    domains = dossier.get("domains") if isinstance(dossier, dict) else None
    hiat = None
    if isinstance(domains, list):
        for dom in domains:
            if isinstance(dom, dict) and dom.get("domain_key") == "conformidade-cientifica":
                hiat = dom
                break
    if hiat is None:
        return {
            "hiat_domain_present": False,
            "hiat_domain_projection_valid": None,
            "declared_projection_sha256": None,
            "recomputed_projection_sha256": None,
        }
    recomputed = compute_compliance_domain_projection_sha256(attestation)
    declared = hiat.get("source_audit_sha256")
    summary = attestation.get("summary", {})
    valid = (
        _is_lower_sha256_hex(declared)
        and declared == recomputed
        and hiat.get("phase_code") == "HIAT"
        and hiat.get("record_count") == summary.get("total_invariants")
        and hiat.get("evidence_link_count") == summary.get("met_count")
        and hiat.get("revoked_or_inactive_count") == summary.get("pending_count")
        and declared != (attestation.get("integrity") or {}).get("attestation_sha256")
    )
    return {
        "hiat_domain_present": True,
        "hiat_domain_projection_valid": bool(valid),
        "declared_projection_sha256": declared,
        "recomputed_projection_sha256": recomputed,
    }


def verify_compliance_attestation(raw: Any) -> dict[str, Any]:
    """Verifica offline um atestado descritivo de conformidade científica (HIAT)."""
    obj = _require_dict(raw, "attestation")
    schema = _require_str(obj.get("schema"), "schema")
    if schema != COMPLIANCE_ATTESTATION_SCHEMA:
        raise SnapshotValidationError(
            f"Esquema de atestado inválido: '{schema}' (esperado '{COMPLIANCE_ATTESTATION_SCHEMA}')."
        )
    version = _require_str(obj.get("version"), "version")
    generated_at = _require_str(obj.get("generated_at"), "generated_at")
    scope_notice = _require_str(obj.get("scope_notice"), "scope_notice")
    abstention_statement = _require_str(
        obj.get("abstention_statement"), "abstention_statement"
    )
    source_digests = _require_dict(obj.get("source_digests"), "source_digests")
    summary = _require_dict(obj.get("summary"), "summary")
    invariants_raw = obj.get("invariants")
    if not isinstance(invariants_raw, list):
        raise SnapshotValidationError("Campo 'invariants' deve ser uma lista.")
    private_fields_raw = obj.get("private_fields_excluded")
    if not isinstance(private_fields_raw, list) or not all(
        isinstance(f, str) for f in private_fields_raw
    ):
        raise SnapshotValidationError(
            "Campo 'private_fields_excluded' deve ser uma lista de strings."
        )
    integrity = _require_dict(obj.get("integrity"), "integrity")
    hash_algorithm = _require_str(
        integrity.get("hash_algorithm"), "integrity.hash_algorithm"
    )
    canonicalization = _require_str(
        integrity.get("canonicalization"), "integrity.canonicalization"
    )
    declared_sha = _require_str(
        integrity.get("attestation_sha256"), "integrity.attestation_sha256"
    )

    errors: list[str] = []
    if version != COMPLIANCE_ATTESTATION_VERSION:
        errors.append(
            f"Versão de atestado inesperada: '{version}' (esperado '{COMPLIANCE_ATTESTATION_VERSION}')."
        )
    if hash_algorithm != "sha256":
        errors.append(f"Algoritmo de hash inválido: '{hash_algorithm}'.")
    if canonicalization != "rfc8785_sorted_keys_utf8":
        errors.append(f"Canonicalização inválida: '{canonicalization}'.")
    if not scope_notice.strip():
        errors.append("Campo 'scope_notice' vazio.")
    if not abstention_statement.strip():
        errors.append("Campo 'abstention_statement' vazio.")

    source_digests_valid = True
    for key in COMPLIANCE_ATTESTATION_SOURCE_DIGEST_KEYS:
        val = source_digests.get(key)
        if not _is_lower_sha256_hex(val):
            source_digests_valid = False
            errors.append(f"Digest de origem inválido ou ausente: 'source_digests.{key}'.")

    private_fields_excluded_valid = all(
        field in private_fields_raw for field in COMPLIANCE_ATTESTATION_PRIVATE_FIELDS
    )
    if not private_fields_excluded_valid:
        errors.append(
            "Lista 'private_fields_excluded' deve declarar 'personal_entries.narrative' e 'personal_profile.alias'."
        )

    parsed_invariants: list[dict[str, Any]] = []
    seen_ids: list[str] = []
    for idx, item in enumerate(invariants_raw):
        inv = _require_dict(item, f"invariants[{idx}]")
        inv_id = _require_str(inv.get("invariant_id"), f"invariants[{idx}].invariant_id")
        title_pt = _require_str(inv.get("title_pt"), f"invariants[{idx}].title_pt")
        status = _require_str(inv.get("status"), f"invariants[{idx}].status")
        required = inv.get("required")
        if not isinstance(required, bool):
            raise SnapshotValidationError(
                f"Campo 'invariants[{idx}].required' deve ser booleano."
            )
        evidence_summary_pt = _require_str(
            inv.get("evidence_summary_pt"), f"invariants[{idx}].evidence_summary_pt"
        )
        observed_counts = _require_dict(
            inv.get("observed_counts"), f"invariants[{idx}].observed_counts"
        )
        for ck, cv in observed_counts.items():
            if not isinstance(ck, str) or isinstance(cv, bool) or not isinstance(cv, int) or cv < 0:
                raise SnapshotValidationError(
                    f"Contagem inválida em 'invariants[{idx}].observed_counts.{ck}'."
                )
        if status not in COMPLIANCE_ATTESTATION_VALID_STATUSES:
            errors.append(
                f"Estado inválido '{status}' no invariante '{inv_id}'."
            )
        seen_ids.append(inv_id)
        parsed_invariants.append(
            {
                "invariant_id": inv_id,
                "title_pt": title_pt,
                "status": status,
                "required": required,
                "evidence_summary_pt": evidence_summary_pt,
                "observed_counts": observed_counts,
            }
        )

    all_required_invariant_ids_present = (
        len(seen_ids) == len(COMPLIANCE_ATTESTATION_REQUIRED_INVARIANT_IDS)
        and len(set(seen_ids)) == len(COMPLIANCE_ATTESTATION_REQUIRED_INVARIANT_IDS)
        and all(req_id in seen_ids for req_id in COMPLIANCE_ATTESTATION_REQUIRED_INVARIANT_IDS)
    )
    if not all_required_invariant_ids_present:
        errors.append(
            "Conjunto de 7 invariant_ids obrigatórios incompleto ou duplicado."
        )

    declared_total = _require_non_neg_int(
        summary.get("total_invariants"), "summary.total_invariants"
    )
    declared_met = _require_non_neg_int(summary.get("met_count"), "summary.met_count")
    declared_pending = _require_non_neg_int(
        summary.get("pending_count"), "summary.pending_count"
    )
    declared_obs = _require_non_neg_int(
        summary.get("descriptive_observation_count"),
        "summary.descriptive_observation_count",
    )
    declared_all_req = summary.get("all_required_invariants_met")
    if not isinstance(declared_all_req, bool):
        raise SnapshotValidationError(
            "Campo 'summary.all_required_invariants_met' deve ser booleano."
        )

    expected_total = len(parsed_invariants)
    expected_met = sum(1 for i in parsed_invariants if i["status"] == "atendido")
    expected_pending = sum(1 for i in parsed_invariants if i["status"] == "pendente")
    expected_obs = sum(
        1 for i in parsed_invariants if i["status"] == "observacao_descritiva"
    )
    expected_all_req = all(
        i["status"] == "atendido" for i in parsed_invariants if i["required"]
    )

    summary_consistent = (
        declared_total == expected_total
        and declared_met == expected_met
        and declared_pending == expected_pending
        and declared_obs == expected_obs
        and declared_all_req == expected_all_req
    )
    if not summary_consistent:
        errors.append(
            f"Resumo inconsistente: declarado(total={declared_total}, atendido={declared_met}, "
            f"pendente={declared_pending}, obs={declared_obs}, all_req={declared_all_req}) vs "
            f"observado(total={expected_total}, atendido={expected_met}, pendente={expected_pending}, "
            f"obs={expected_obs}, all_req={expected_all_req})."
        )

    recomputed_sha = compute_compliance_attestation_sha256(obj)
    attestation_sha256_matches = recomputed_sha == declared_sha
    if not attestation_sha256_matches:
        errors.append(
            f"Divergência de attestation_sha256: declarado={declared_sha} vs recalculado={recomputed_sha}."
        )

    attestation_valid = (
        attestation_sha256_matches
        and summary_consistent
        and all_required_invariant_ids_present
        and private_fields_excluded_valid
        and source_digests_valid
        and len(errors) == 0
    )

    return {
        "schema": COMPLIANCE_ATTESTATION_VERIFICATION_SCHEMA,
        "attestation_schema": schema,
        "attestation_version": version,
        "generated_at": generated_at,
        "attestation_valid": attestation_valid,
        "attestation_sha256_matches": attestation_sha256_matches,
        "declared_attestation_sha256": declared_sha,
        "recomputed_attestation_sha256": recomputed_sha,
        "summary_consistent": summary_consistent,
        "all_required_invariant_ids_present": all_required_invariant_ids_present,
        "private_fields_excluded_valid": private_fields_excluded_valid,
        "source_digests_valid": source_digests_valid,
        "summary": {
            "total_invariants": expected_total,
            "met_count": expected_met,
            "pending_count": expected_pending,
            "descriptive_observation_count": expected_obs,
            "all_required_invariants_met": expected_all_req,
        },
        "source_digests": {
            key: source_digests.get(key) for key in COMPLIANCE_ATTESTATION_SOURCE_DIGEST_KEYS
        },
        "invariants": parsed_invariants,
        "private_fields_excluded": list(private_fields_raw),
        "errors": errors,
        "abstention_statement": COMPLIANCE_ATTESTATION_ABSTENTION_TEXT,
    }


def render_attestation_svg(invariants: list[dict[str, Any]]) -> str:
    """Gera barra SVG descritiva inline dos 7 invariantes (sem escore, sem percentual, zero script)."""
    width = 700
    height = 76
    count = max(len(invariants), 1)
    pad = 12
    gap = 6
    cell_w = (width - 2 * pad - gap * (count - 1)) / count
    color_map = {
        "atendido": "#166534",
        "observacao_descritiva": "#1d4ed8",
        "pendente": "#991b1b",
    }
    short_map = {
        "atendido": "ATEND.",
        "observacao_descritiva": "OBS.",
        "pendente": "PEND.",
    }
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'role="img" aria-label="Barra descritiva de estado dos 7 invariantes de conformidade científica" '
        f'style="width:100%;max-width:700px;height:auto;display:block;border:1px solid #d1d5db;border-radius:6px;background:#f8fafc;">'
    ]
    for idx, inv in enumerate(invariants):
        x = pad + idx * (cell_w + gap)
        status = str(inv.get("status", "pendente"))
        fill = color_map.get(status, "#6b7280")
        short_lbl = short_map.get(status, "?")
        inv_id = html.escape(str(inv.get("invariant_id", f"inv_{idx + 1}")))
        cx = x + cell_w / 2
        parts.append(
            f'<rect x="{x:.1f}" y="14" width="{cell_w:.1f}" height="32" rx="4" fill="{fill}" />'
        )
        parts.append(
            f'<text x="{cx:.1f}" y="34" text-anchor="middle" fill="#ffffff" '
            f'font-family="sans-serif" font-size="11" font-weight="bold">#{idx + 1} {html.escape(short_lbl)}</text>'
        )
        parts.append(
            f'<text x="{cx:.1f}" y="62" text-anchor="middle" fill="#334155" '
            f'font-family="monospace" font-size="9">{inv_id[:12]}</text>'
        )
    parts.append("</svg>")
    return "".join(parts)


def render_attestation_html_report(result: dict[str, Any], source_label: str) -> str:
    """Gera relatório HTML imprimível autocontido (zero <script>, zero links externos) para --verify-attestation."""
    valid = bool(result["attestation_valid"])
    status_class = "ok" if valid else "bad"
    status_label = (
        "ATESTADO ÍNTEGRO (SHA-256 canônico verificado)"
        if valid
        else "FALHA DE INTEGRIDADE OU INCONSISTÊNCIA"
    )
    summary = result["summary"]
    svg_bar = render_attestation_svg(result["invariants"])

    rows_html = []
    for inv in result["invariants"]:
        counts_str = ", ".join(
            f"{k}={v}" for k, v in sorted(inv["observed_counts"].items())
        )
        tipo = "Obrigatório" if inv["required"] else "Observação empírica"
        rows_html.append(
            "<tr>"
            f"<td><strong>{html.escape(inv['title_pt'])}</strong><br /><code>{html.escape(inv['invariant_id'])}</code></td>"
            f"<td>{html.escape(tipo)}</td>"
            f"<td><code>{html.escape(inv['status'])}</code></td>"
            f"<td>{html.escape(inv['evidence_summary_pt'])}</td>"
            f"<td><code>{html.escape(counts_str)}</code></td>"
            "</tr>"
        )

    errors_html = ""
    if result["errors"]:
        items = "".join(f"<li>{html.escape(err)}</li>" for err in result["errors"])
        errors_html = f'<section class="box bad"><h2>Divergências detectadas</h2><ul>{items}</ul></section>'

    digests = result["source_digests"]
    digest_rows = "".join(
        f"<tr><td><code>{html.escape(k)}</code></td><td><code>{html.escape(str(digests.get(k) or ''))}</code></td></tr>"
        for k in COMPLIANCE_ATTESTATION_SOURCE_DIGEST_KEYS
    )

    lines = [
        "<!DOCTYPE html>",
        '<html lang="pt-BR">',
        "<head>",
        '<meta charset="utf-8" />',
        '<meta name="viewport" content="width=device-width, initial-scale=1" />',
        "<title>HIRS Ultra — Verificação do Atestado de Conformidade Científica (HIAT)</title>",
        "<style>",
        "body{font-family:system-ui,-apple-system,sans-serif;color:#111827;margin:24px;line-height:1.45;}",
        "h1,h2{margin:0 0 10px;} .box{border:1px solid #d1d5db;border-radius:8px;padding:12px 14px;margin:14px 0;}",
        ".ok{border-color:#166534;background:#f0fdf4;} .bad{border-color:#991b1b;background:#fef2f2;}",
        ".grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:12px 0;}",
        ".kpi{border:1px solid #e5e7eb;border-radius:6px;padding:8px 10px;background:#ffffff;}",
        "code{font-family:ui-monospace,monospace;font-size:12px;word-break:break-all;}",
        "table{width:100%;border-collapse:collapse;margin:10px 0;font-size:13px;}",
        "th,td{border:1px solid #d1d5db;padding:6px 8px;text-align:left;vertical-align:top;}",
        "th{background:#f3f4f6;}",
        "@media print{body{margin:10mm;} .box,table{page-break-inside:avoid;}}",
        "</style>",
        "</head>",
        "<body>",
        "<h1>HIRS Ultra — Atestado Descritivo de Conformidade Científica (HIAT)</h1>",
        f'<div class="box {status_class}"><strong>Estado da verificação offline:</strong> {html.escape(status_label)}<br />'
        f"<strong>Origem:</strong> <code>{html.escape(source_label)}</code> · "
        f"<strong>Gerado em:</strong> <code>{html.escape(result['generated_at'])}</code></div>",
        f'<div class="box"><strong>Abstenção científica:</strong> {html.escape(result["abstention_statement"])}</div>',
        '<div class="grid">'
        f'<div class="kpi"><div>Invariantes totais</div><strong>{summary["total_invariants"]}</strong></div>'
        f'<div class="kpi"><div>Atendidos</div><strong>{summary["met_count"]}</strong></div>'
        f'<div class="kpi"><div>Pendentes</div><strong>{summary["pending_count"]}</strong></div>'
        f'<div class="kpi"><div>Observações descritivas</div><strong>{summary["descriptive_observation_count"]}</strong></div>'
        f'<div class="kpi"><div>Todos obrigatórios atendidos</div><strong>{"Sim" if summary["all_required_invariants_met"] else "Não"}</strong></div>'
        "</div>",
        f"<section><h2>Barra descritiva dos 7 invariantes</h2>{svg_bar}</section>",
        errors_html,
        "<section><h2>Checklist descritivo dos 7 invariantes</h2>"
        "<table><thead><tr><th>Invariante</th><th>Tipo</th><th>Estado</th><th>Evidência factual</th><th>Contagens</th></tr></thead>"
        f"<tbody>{''.join(rows_html)}</tbody></table></section>",
        "<section><h2>Integridade criptográfica (SHA-256 canônico)</h2>"
        "<table><thead><tr><th>Digest</th><th>Valor SHA-256</th></tr></thead><tbody>"
        f"<tr><td><code>attestation_sha256 (declarado)</code></td><td><code>{html.escape(result['declared_attestation_sha256'])}</code></td></tr>"
        f"<tr><td><code>attestation_sha256 (recalculado)</code></td><td><code>{html.escape(result['recomputed_attestation_sha256'])}</code></td></tr>"
        f"{digest_rows}"
        "</tbody></table></section>",
        "</body>",
        "</html>",
    ]
    return "\n".join(lines) + "\n"


def _format_human_attestation(result: dict[str, Any], source_label: str) -> str:
    status = "VÁLIDO" if result["attestation_valid"] else "INVÁLIDO"
    s = result["summary"]
    lines = [
        f"Atestado de Conformidade Científica (HIAT): {status}",
        f"  Arquivo: {source_label}",
        f"  Esquema: {result['attestation_schema']} (v{result['attestation_version']})",
        f"  Gerado em: {result['generated_at']}",
        f"  Invariantes: {s['met_count']} atendido(s), {s['pending_count']} pendente(s), {s['descriptive_observation_count']} observação(ões) descritiva(s) (total={s['total_invariants']})",
        f"  attestation_sha256 declarado:   {result['declared_attestation_sha256']}",
        f"  attestation_sha256 recalculado: {result['recomputed_attestation_sha256']}",
    ]
    if result["errors"]:
        lines.append("  Erros:")
        for err in result["errors"]:
            lines.append(f"    - {err}")
    return "\n".join(lines)



# ── HIAC: Verificação Offline Canônica do Mapa de Cobertura Atlas ↔ 12 Domínios ──


def _build_atlas_coverage_hash_payload(raw: dict[str, Any]) -> dict[str, Any]:
    """Reconstrói byte a byte AtlasDomainCoverageHashPayload na ordem exata da struct Rust."""
    schema = _require_str(raw.get("schema"), "schema")
    if "ontology_release" not in raw:
        raise SnapshotValidationError("Campo obrigatório 'ontology_release' ausente no artefato HIAC.")
    ontology_release = raw["ontology_release"]
    summary_raw = _require_dict(raw.get("summary"), "summary")
    summary = {
        "total_atlas_perspectives": _require_int(summary_raw.get("total_atlas_perspectives"), "summary.total_atlas_perspectives"),
        "perspectives_with_links": _require_int(summary_raw.get("perspectives_with_links"), "summary.perspectives_with_links"),
        "perspectives_without_links": _require_int(summary_raw.get("perspectives_without_links"), "summary.perspectives_without_links"),
        "total_atlas_nodes": _require_int(summary_raw.get("total_atlas_nodes"), "summary.total_atlas_nodes"),
        "nodes_with_links": _require_int(summary_raw.get("nodes_with_links"), "summary.nodes_with_links"),
        "nodes_without_links": _require_int(summary_raw.get("nodes_without_links"), "summary.nodes_without_links"),
        "total_evidence_links": _require_int(summary_raw.get("total_evidence_links"), "summary.total_evidence_links"),
        "distinct_source_methods_linked": _require_int(summary_raw.get("distinct_source_methods_linked"), "summary.distinct_source_methods_linked"),
        "consolidated_domains_total": _require_int(summary_raw.get("consolidated_domains_total"), "summary.consolidated_domains_total"),
        "consolidated_domains_with_records": _require_int(summary_raw.get("consolidated_domains_with_records"), "summary.consolidated_domains_with_records"),
    }

    perspectives_raw = _require_list(raw.get("perspectives"), "perspectives")
    perspectives: list[dict[str, Any]] = []
    for idx, p in enumerate(perspectives_raw):
        pd = _require_dict(p, f"perspectives[{idx}]")
        perspectives.append(
            {
                "perspective_key": _require_str(pd.get("perspective_key"), f"perspectives[{idx}].perspective_key"),
                "perspective_label": _require_str(pd.get("perspective_label"), f"perspectives[{idx}].perspective_label"),
                "total_nodes": _require_int(pd.get("total_nodes"), f"perspectives[{idx}].total_nodes"),
                "nodes_with_links": _require_int(pd.get("nodes_with_links"), f"perspectives[{idx}].nodes_with_links"),
                "nodes_without_links": _require_int(pd.get("nodes_without_links"), f"perspectives[{idx}].nodes_without_links"),
                "evidence_link_count": _require_int(pd.get("evidence_link_count"), f"perspectives[{idx}].evidence_link_count"),
                "distinct_methods": [_require_str(m, f"perspectives[{idx}].distinct_methods[{mi}]") for mi, m in enumerate(_require_list(pd.get("distinct_methods"), f"perspectives[{idx}].distinct_methods"))],
                "related_domain_codes": [_require_str(c, f"perspectives[{idx}].related_domain_codes[{ci}]") for ci, c in enumerate(_require_list(pd.get("related_domain_codes"), f"perspectives[{idx}].related_domain_codes"))],
            }
        )

    nodes_raw = _require_list(raw.get("nodes"), "nodes")
    nodes: list[dict[str, Any]] = []
    for idx, n in enumerate(nodes_raw):
        nd = _require_dict(n, f"nodes[{idx}]")
        nodes.append(
            {
                "node_id": _require_str(nd.get("node_id"), f"nodes[{idx}].node_id"),
                "node_label": _require_str(nd.get("node_label"), f"nodes[{idx}].node_label"),
                "perspective_key": _require_str(nd.get("perspective_key"), f"nodes[{idx}].perspective_key"),
                "evidence_link_count": _require_int(nd.get("evidence_link_count"), f"nodes[{idx}].evidence_link_count"),
                "distinct_methods": [_require_str(m, f"nodes[{idx}].distinct_methods[{mi}]") for mi, m in enumerate(_require_list(nd.get("distinct_methods"), f"nodes[{idx}].distinct_methods"))],
                "has_links": _require_bool(nd.get("has_links"), f"nodes[{idx}].has_links"),
                "coverage_status": _require_str(nd.get("coverage_status"), f"nodes[{idx}].coverage_status"),
            }
        )

    bridge_raw = _require_list(raw.get("domain_bridge"), "domain_bridge")
    domain_bridge: list[dict[str, Any]] = []
    for idx, b in enumerate(bridge_raw):
        bd = _require_dict(b, f"domain_bridge[{idx}]")
        domain_bridge.append(
            {
                "phase_code": _require_str(bd.get("phase_code"), f"domain_bridge[{idx}].phase_code"),
                "domain_key": _require_str(bd.get("domain_key"), f"domain_bridge[{idx}].domain_key"),
                "section_anchor": _require_str(bd.get("section_anchor"), f"domain_bridge[{idx}].section_anchor"),
                "record_count": _require_int(bd.get("record_count"), f"domain_bridge[{idx}].record_count"),
                "evidence_link_count": _require_int(bd.get("evidence_link_count"), f"domain_bridge[{idx}].evidence_link_count"),
                "covered_perspectives": [_require_str(cp, f"domain_bridge[{idx}].covered_perspectives[{ci}]") for ci, cp in enumerate(_require_list(bd.get("covered_perspectives"), f"domain_bridge[{idx}].covered_perspectives"))],
            }
        )

    privacy_raw = _require_dict(raw.get("privacy_hygiene"), "privacy_hygiene")
    privacy_hygiene = {
        "personal_entries_narrative_read": _require_bool(
            privacy_raw.get("personal_entries_narrative_read"),
            "privacy_hygiene.personal_entries_narrative_read",
        ),
        "personal_profile_alias_read": _require_bool(
            privacy_raw.get("personal_profile_alias_read"),
            "privacy_hygiene.personal_profile_alias_read",
        ),
    }

    abstention = _require_str(raw.get("abstention"), "abstention")

    return {
        "schema": schema,
        "ontology_release": ontology_release,
        "summary": summary,
        "perspectives": perspectives,
        "nodes": nodes,
        "domain_bridge": domain_bridge,
        "privacy_hygiene": privacy_hygiene,
        "abstention": abstention,
    }


def compute_atlas_coverage_sha256(raw: dict[str, Any]) -> str:
    payload = _build_atlas_coverage_hash_payload(raw)
    canonical_bytes = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return sha256_hex(canonical_bytes)


def verify_atlas_domain_coverage(raw: Any) -> dict[str, Any]:
    """Verifica offline e determinísticamente um artefato HIAC (atlas-domain-coverage/v1)."""
    obj = _require_dict(raw, "atlas_domain_coverage")
    schema = _require_str(obj.get("schema"), "schema")
    if schema != ATLAS_DOMAIN_COVERAGE_SCHEMA:
        raise SnapshotValidationError(
            f"Esquema HIAC não suportado: '{schema}'. Esperado '{ATLAS_DOMAIN_COVERAGE_SCHEMA}'."
        )
    version = _require_str(obj.get("version"), "version")
    generated_at = _require_str(obj.get("generated_at"), "generated_at")
    declared_sha = _require_str(obj.get("atlas_coverage_sha256"), "atlas_coverage_sha256")

    payload = _build_atlas_coverage_hash_payload(obj)
    canonical_bytes = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    recomputed_sha = sha256_hex(canonical_bytes)

    errors: list[str] = []
    sha_valid = declared_sha == recomputed_sha
    if not sha_valid:
        errors.append(
            f"atlas_coverage_sha256 divergente: declarado='{declared_sha}', recalculado='{recomputed_sha}'."
        )

    summary = payload["summary"]
    perspectives = payload["perspectives"]
    nodes = payload["nodes"]
    domain_bridge = payload["domain_bridge"]
    privacy = payload["privacy_hygiene"]
    abstention = payload["abstention"]

    summary_valid = True
    if summary["total_atlas_perspectives"] != len(perspectives):
        summary_valid = False
        errors.append(
            f"summary.total_atlas_perspectives ({summary['total_atlas_perspectives']}) difere de len(perspectives) ({len(perspectives)})."
        )
    if summary["perspectives_with_links"] + summary["perspectives_without_links"] != summary["total_atlas_perspectives"]:
        summary_valid = False
        errors.append("Soma perspectives_with_links + perspectives_without_links difere de total_atlas_perspectives.")
    actual_persp_linked = sum(1 for p in perspectives if p["nodes_with_links"] > 0)
    if actual_persp_linked != summary["perspectives_with_links"]:
        summary_valid = False
        errors.append(
            f"Contagem efetiva de perspectivas com vínculos ({actual_persp_linked}) difere de summary.perspectives_with_links ({summary['perspectives_with_links']})."
        )
    for p in perspectives:
        if p["nodes_with_links"] + p["nodes_without_links"] != p["total_nodes"]:
            summary_valid = False
            errors.append(
                f"Perspectiva '{p['perspective_key']}': nodes_with_links + nodes_without_links != total_nodes."
            )

    if summary["total_atlas_nodes"] != len(nodes):
        summary_valid = False
        errors.append(
            f"summary.total_atlas_nodes ({summary['total_atlas_nodes']}) difere de len(nodes) ({len(nodes)})."
        )
    if summary["nodes_with_links"] + summary["nodes_without_links"] != summary["total_atlas_nodes"]:
        summary_valid = False
        errors.append("Soma nodes_with_links + nodes_without_links difere de total_atlas_nodes.")
    actual_nodes_linked = sum(1 for n in nodes if n["has_links"])
    if actual_nodes_linked != summary["nodes_with_links"]:
        summary_valid = False
        errors.append(
            f"Contagem efetiva de nós com vínculos ({actual_nodes_linked}) difere de summary.nodes_with_links ({summary['nodes_with_links']})."
        )
    for n in nodes:
        expected_has_links = n["evidence_link_count"] > 0
        expected_status = "com_vinculos" if expected_has_links else "sem_vinculos"
        if n["has_links"] != expected_has_links or n["coverage_status"] != expected_status:
            summary_valid = False
            errors.append(
                f"Nó '{n['node_id']}': inconsistência entre evidence_link_count={n['evidence_link_count']}, has_links={n['has_links']} e coverage_status='{n['coverage_status']}'."
            )

    if summary["consolidated_domains_total"] != len(domain_bridge):
        summary_valid = False
        errors.append(
            f"summary.consolidated_domains_total ({summary['consolidated_domains_total']}) difere de len(domain_bridge) ({len(domain_bridge)})."
        )
    actual_domains_with_records = sum(1 for d in domain_bridge if d["record_count"] > 0)
    if actual_domains_with_records != summary["consolidated_domains_with_records"]:
        summary_valid = False
        errors.append(
            f"Contagem efetiva de domínios com registros ({actual_domains_with_records}) difere de summary.consolidated_domains_with_records ({summary['consolidated_domains_with_records']})."
        )

    privacy_valid = (
        privacy["personal_entries_narrative_read"] is False
        and privacy["personal_profile_alias_read"] is False
    )
    if not privacy_valid:
        errors.append(
            "Violação de higiene de privacidade HIAC: personal_entries_narrative_read e personal_profile_alias_read devem ser false."
        )

    abstention_present = bool(abstention.strip())
    if not abstention_present:
        errors.append("Declaração de abstenção científica ausente ou vazia no artefato HIAC.")

    atlas_coverage_valid = (
        sha_valid and summary_valid and privacy_valid and abstention_present and len(errors) == 0
    )

    return {
        "schema": ATLAS_COVERAGE_VERIFICATION_SCHEMA,
        "atlas_coverage_schema": schema,
        "atlas_coverage_version": version,
        "generated_at": generated_at,
        "atlas_coverage_valid": atlas_coverage_valid,
        "atlas_coverage_sha256_valid": sha_valid,
        "summary_counts_valid": summary_valid,
        "privacy_hygiene_valid": privacy_valid,
        "abstention_present": abstention_present,
        "declared_atlas_coverage_sha256": declared_sha,
        "recomputed_atlas_coverage_sha256": recomputed_sha,
        "summary": summary,
        "private_fields_excluded": list(COMPLIANCE_ATTESTATION_PRIVATE_FIELDS),
        "errors": errors,
        "abstention_statement": ATLAS_COVERAGE_ABSTENTION_TEXT,
    }


def render_atlas_coverage_html_report(result: dict[str, Any], source_label: str) -> str:
    esc = html.escape
    status_label = "VÁLIDO" if result["atlas_coverage_valid"] else "INVÁLIDO"
    s = result["summary"]
    error_rows = "".join(f"<li>{esc(err)}</li>" for err in result["errors"])
    errors_html = (
        f"<section><h2>Achados e divergências</h2><ul>{error_rows}</ul></section>"
        if result["errors"]
        else "<section><h2>Achados e divergências</h2><p>Nenhuma divergência estrutural ou criptográfica detectada.</p></section>"
    )
    return "\n".join(
        [
            "<!DOCTYPE html>",
            '<html lang="pt-BR">',
            "<head>",
            '<meta charset="utf-8">',
            "<title>HIRS Ultra — Verificação Offline HIAC (Cobertura Atlas ↔ 12 Domínios)</title>",
            "<style>",
            "body{font-family:system-ui,-apple-system,sans-serif;max-width:960px;margin:2rem auto;padding:0 1rem;color:#111827;line-height:1.5}",
            "h1,h2{color:#0f172a}table{width:100%;border-collapse:collapse;margin:1rem 0}",
            "th,td{border:1px solid #cbd5e1;padding:0.5rem;text-align:left;word-break:break-word}",
            "th{background:#f1f5f9}code{font-family:ui-monospace,monospace;font-size:0.9em}",
            ".ok{color:#065f46;font-weight:700}.fail{color:#991b1b;font-weight:700}",
            "</style>",
            "</head>",
            "<body>",
            "<h1>HIRS Ultra — Verificação Offline do Mapa de Cobertura Ontológica (HIAC)</h1>",
            f"<p><strong>Arquivo:</strong> {esc(source_label)} | <strong>Estado:</strong> <span class='{'ok' if result['atlas_coverage_valid'] else 'fail'}'>{status_label}</span></p>",
            f"<p><strong>Abstenção científica explícita:</strong> {esc(result['abstention_statement'])}</p>",
            "<section><h2>Contagens factuais verificadas</h2><table><tbody>",
            f"<tr><th>Perspectivas (macrodomínios)</th><td>{s['total_atlas_perspectives']} total ({s['perspectives_with_links']} com vínculos, {s['perspectives_without_links']} sem vínculos)</td></tr>",
            f"<tr><th>Nós ontológicos ativos</th><td>{s['total_atlas_nodes']} total ({s['nodes_with_links']} com vínculos, {s['nodes_without_links']} sem vínculos)</td></tr>",
            f"<tr><th>Vínculos de evidência</th><td>{s['total_evidence_links']} ({s['distinct_source_methods_linked']} métodos distintos)</td></tr>",
            f"<tr><th>Domínios consolidados na ponte</th><td>{s['consolidated_domains_with_records']} / {s['consolidated_domains_total']} com registros</td></tr>",
            "</tbody></table></section>",
            "<section><h2>Integridade SHA-256 canônica</h2><table><tbody>",
            f"<tr><th>atlas_coverage_sha256 declarado</th><td><code>{esc(result['declared_atlas_coverage_sha256'])}</code></td></tr>",
            f"<tr><th>atlas_coverage_sha256 recalculado</th><td><code>{esc(result['recomputed_atlas_coverage_sha256'])}</code></td></tr>",
            f"<tr><th>Higiene de privacidade (zero PII)</th><td>{'OK (narrative e alias excluídos)' if result['privacy_hygiene_valid'] else 'FALHA'}</td></tr>",
            "</tbody></table></section>",
            errors_html,
            "</body>",
            "</html>",
        ]
    ) + "\n"


def _format_human_atlas_coverage(result: dict[str, Any], source_label: str) -> str:
    status = "VÁLIDO" if result["atlas_coverage_valid"] else "INVÁLIDO"
    s = result["summary"]
    lines = [
        f"Mapa de Cobertura Ontológica Atlas ↔ 12 Domínios (HIAC): {status}",
        f"  Arquivo: {source_label}",
        f"  Esquema: {result['atlas_coverage_schema']} (v{result['atlas_coverage_version']})",
        f"  Gerado em: {result['generated_at']}",
        f"  Perspectivas: {s['total_atlas_perspectives']} ({s['perspectives_with_links']} com vínculos) | Nós: {s['total_atlas_nodes']} ({s['nodes_with_links']} com vínculos) | Vínculos: {s['total_evidence_links']}",
        f"  atlas_coverage_sha256 declarado:   {result['declared_atlas_coverage_sha256']}",
        f"  atlas_coverage_sha256 recalculado: {result['recomputed_atlas_coverage_sha256']}",
    ]
    if result["errors"]:
        lines.append("  Erros:")
        for err in result["errors"]:
            lines.append(f"    - {err}")
    return "\n".join(lines)


# ── HIRP: Reconciliação Determinística Cruzada de Proveniência e Cobertura ─────


def _build_consent_governance_hash_payload(raw: dict[str, Any]) -> dict[str, Any]:
    """Reproduz byte a byte serde_json::to_vec(&ConsentGovernanceHashPayload) do servidor Rust."""
    by_scope_raw = _require_list(raw.get("by_scope"), "by_scope")
    by_scope = [
        {
            "scope": _require_str(_require_dict(item, f"by_scope[{i}]").get("scope"), f"by_scope[{i}].scope"),
            "current_status": _require_str(item.get("current_status"), f"by_scope[{i}].current_status"),
            "total_events": _require_int(item.get("total_events"), f"by_scope[{i}].total_events"),
            "granted_count": _require_int(item.get("granted_count"), f"by_scope[{i}].granted_count"),
            "revoked_count": _require_int(item.get("revoked_count"), f"by_scope[{i}].revoked_count"),
            "latest_version": _require_str(item.get("latest_version"), f"by_scope[{i}].latest_version"),
            "versions_seen": [
                _require_str(v, f"by_scope[{i}].versions_seen[{j}]")
                for j, v in enumerate(_require_list(item.get("versions_seen"), f"by_scope[{i}].versions_seen"))
            ],
            "first_event_at": _require_str(item.get("first_event_at"), f"by_scope[{i}].first_event_at"),
            "last_event_at": _require_str(item.get("last_event_at"), f"by_scope[{i}].last_event_at"),
        }
        for i, item in enumerate(by_scope_raw)
    ]

    by_version_raw = _require_list(raw.get("by_version"), "by_version")
    by_version = [
        {
            "version": _require_str(_require_dict(item, f"by_version[{i}]").get("version"), f"by_version[{i}].version"),
            "total_events": _require_int(item.get("total_events"), f"by_version[{i}].total_events"),
            "granted_count": _require_int(item.get("granted_count"), f"by_version[{i}].granted_count"),
            "revoked_count": _require_int(item.get("revoked_count"), f"by_version[{i}].revoked_count"),
            "scopes": [
                _require_str(s, f"by_version[{i}].scopes[{j}]")
                for j, s in enumerate(_require_list(item.get("scopes"), f"by_version[{i}].scopes"))
            ],
        }
        for i, item in enumerate(by_version_raw)
    ]

    events_raw = _require_list(raw.get("events"), "events")
    events = [
        {
            "event_id": _require_str(_require_dict(ev, f"events[{i}]").get("event_id"), f"events[{i}].event_id"),
            "source_table": _require_str(ev.get("source_table"), f"events[{i}].source_table"),
            "scope": _require_str(ev.get("scope"), f"events[{i}].scope"),
            "action": _require_str(ev.get("action"), f"events[{i}].action"),
            "version": _require_str(ev.get("version"), f"events[{i}].version"),
            "recorded_at": _require_str(ev.get("recorded_at"), f"events[{i}].recorded_at"),
            "linked_runs_count": _require_int(ev.get("linked_runs_count"), f"events[{i}].linked_runs_count"),
        }
        for i, ev in enumerate(events_raw)
    ]

    earliest = raw.get("earliest_event_at")
    if earliest is not None and not isinstance(earliest, str):
        raise SnapshotValidationError("Campo 'earliest_event_at' deve ser string ou null.")
    latest = raw.get("latest_event_at")
    if latest is not None and not isinstance(latest, str):
        raise SnapshotValidationError("Campo 'latest_event_at' deve ser string ou null.")

    return {
        "schema": _require_str(raw.get("schema"), "schema"),
        "consent_events_table_rows": _require_int(raw.get("consent_events_table_rows"), "consent_events_table_rows"),
        "total_events": _require_int(raw.get("total_events"), "total_events"),
        "distinct_scopes": _require_int(raw.get("distinct_scopes"), "distinct_scopes"),
        "distinct_versions": _require_int(raw.get("distinct_versions"), "distinct_versions"),
        "granted_events": _require_int(raw.get("granted_events"), "granted_events"),
        "revoked_events": _require_int(raw.get("revoked_events"), "revoked_events"),
        "active_scopes_count": _require_int(raw.get("active_scopes_count"), "active_scopes_count"),
        "revoked_scopes_count": _require_int(raw.get("revoked_scopes_count"), "revoked_scopes_count"),
        "earliest_event_at": earliest,
        "latest_event_at": latest,
        "by_scope": by_scope,
        "by_version": by_version,
        "events": events,
    }


def compute_consent_governance_sha256(raw: dict[str, Any]) -> str:
    payload = _build_consent_governance_hash_payload(raw)
    canonical_bytes = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return sha256_hex(canonical_bytes)


def verify_consent_governance_audit(raw: Any) -> dict[str, Any]:
    """Verifica offline e determinísticamente um artefato HICG (consent-governance-audit/v1)."""
    obj = _require_dict(raw, "consent_governance_audit")
    schema = _require_str(obj.get("schema"), "schema")
    if schema != CONSENT_GOVERNANCE_SCHEMA:
        raise SnapshotValidationError(
            f"Esquema HICG não suportado: '{schema}'. Esperado '{CONSENT_GOVERNANCE_SCHEMA}'."
        )
    version = _require_str(obj.get("version"), "version")
    generated_at = _require_str(obj.get("generated_at"), "generated_at")
    declared_sha = _require_str(obj.get("governance_sha256"), "governance_sha256")
    abstention = _require_str(obj.get("abstention"), "abstention")

    payload = _build_consent_governance_hash_payload(obj)
    canonical_bytes = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    recomputed_sha = sha256_hex(canonical_bytes)

    errors: list[str] = []
    sha_valid = declared_sha == recomputed_sha
    if not sha_valid:
        errors.append(
            f"governance_sha256 divergente: declarado='{declared_sha}', recalculado='{recomputed_sha}'."
        )

    counts_valid = True
    if payload["total_events"] != len(payload["events"]):
        counts_valid = False
        errors.append(
            f"total_events ({payload['total_events']}) difere de len(events) ({len(payload['events'])})."
        )
    if payload["distinct_scopes"] != len(payload["by_scope"]):
        counts_valid = False
        errors.append(
            f"distinct_scopes ({payload['distinct_scopes']}) difere de len(by_scope) ({len(payload['by_scope'])})."
        )
    if payload["distinct_versions"] != len(payload["by_version"]):
        counts_valid = False
        errors.append(
            f"distinct_versions ({payload['distinct_versions']}) difere de len(by_version) ({len(payload['by_version'])})."
        )
    if payload["active_scopes_count"] + payload["revoked_scopes_count"] != payload["distinct_scopes"]:
        counts_valid = False
        errors.append("active_scopes_count + revoked_scopes_count difere de distinct_scopes.")
    if sum(s["total_events"] for s in payload["by_scope"]) != payload["total_events"]:
        counts_valid = False
        errors.append("Soma de by_scope[].total_events difere de total_events.")
    if sum(v["total_events"] for v in payload["by_version"]) != payload["total_events"]:
        counts_valid = False
        errors.append("Soma de by_version[].total_events difere de total_events.")

    pii_keys = {"alias", "narrative"}
    privacy_valid = not any(k in obj for k in pii_keys)
    if not privacy_valid:
        errors.append("Violação de higiene de privacidade HICG: campos proibidos ('alias'/'narrative') detectados.")

    abstention_present = bool(abstention.strip())
    if not abstention_present:
        errors.append("Declaração de abstenção científica ausente ou vazia no artefato HICG.")

    governance_valid = sha_valid and counts_valid and privacy_valid and abstention_present and len(errors) == 0
    return {
        "schema": CONSENT_GOVERNANCE_VERIFICATION_SCHEMA,
        "version": "1.0.0",
        "governance_schema": schema,
        "governance_version": version,
        "generated_at": generated_at,
        "declared_governance_sha256": declared_sha,
        "recomputed_governance_sha256": recomputed_sha,
        "governance_sha256_valid": sha_valid,
        "counts_consistent": counts_valid,
        "privacy_hygiene_valid": privacy_valid,
        "abstention_present": abstention_present,
        "governance_valid": governance_valid,
        "summary": {
            "consent_events_table_rows": payload["consent_events_table_rows"],
            "total_events": payload["total_events"],
            "distinct_scopes": payload["distinct_scopes"],
            "distinct_versions": payload["distinct_versions"],
            "granted_events": payload["granted_events"],
            "revoked_events": payload["revoked_events"],
            "active_scopes_count": payload["active_scopes_count"],
            "revoked_scopes_count": payload["revoked_scopes_count"],
        },
        "private_fields_excluded": ["personal_entries.narrative", "personal_profile.alias"],
        "abstention_statement": CONSENT_GOVERNANCE_ABSTENTION_TEXT,
        "errors": errors,
    }


def render_consent_governance_html_report(report: dict[str, Any], source_label: str) -> str:
    esc = html.escape
    s = report["summary"]
    status = "Íntegro (SHA-256 verificado)" if report["governance_valid"] else "Divergência detectada"
    err_html = "".join(f"<li>{esc(e)}</li>" for e in report["errors"]) or "<li>Nenhum erro detectado.</li>"
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Verificação Offline HICG — Governança de Consentimento</title>
<style>
body {{ font-family: system-ui, -apple-system, sans-serif; margin: 1.5rem; color: #1a202c; line-height: 1.5; }}
h1, h2 {{ color: #102a43; }}
.grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 0.75rem; margin: 1rem 0; }}
.card {{ border: 1px solid #cbd5e0; border-radius: 6px; padding: 0.75rem; background: #f8fafc; }}
code {{ font-family: ui-monospace, SFMono-Regular, monospace; word-break: break-all; }}
.abstention {{ border-left: 4px solid #2b6cb0; background: #ebf8ff; padding: 0.75rem 1rem; margin: 1rem 0; }}
</style>
</head>
<body>
<h1>Verificação Offline HICG — Governança de Consentimento</h1>
<p><strong>Fonte:</strong> <code>{esc(source_label)}</code> | <strong>Estado:</strong> {esc(status)}</p>
<p><strong>governance_sha256 (declarado):</strong> <code>{esc(report['declared_governance_sha256'])}</code></p>
<p><strong>governance_sha256 (recalculado):</strong> <code>{esc(report['recomputed_governance_sha256'])}</code></p>
<div class="abstention">{esc(report['abstention_statement'])}</div>
<div class="grid">
  <div class="card"><div>Total de eventos</div><strong>{s['total_events']}</strong></div>
  <div class="card"><div>Concedidos / Revogados</div><strong>{s['granted_events']} / {s['revoked_events']}</strong></div>
  <div class="card"><div>Escopos ativos / revogados</div><strong>{s['active_scopes_count']} / {s['revoked_scopes_count']}</strong></div>
  <div class="card"><div>Versões distintas</div><strong>{s['distinct_versions']}</strong></div>
</div>
<h2>Diagnóstico</h2>
<ul>{err_html}</ul>
</body>
</html>
"""


def _format_human_consent_governance(report: dict[str, Any], source_label: str) -> str:
    s = report["summary"]
    lines = [
        f"Verificação HICG ({source_label}): {'VÁLIDO' if report['governance_valid'] else 'INVÁLIDO'}",
        f"  governance_sha256 declarado   : {report['declared_governance_sha256']}",
        f"  governance_sha256 recalculado : {report['recomputed_governance_sha256']}",
        f"  eventos={s['total_events']} (concedidos={s['granted_events']}, revogados={s['revoked_events']}), "
        f"escopos={s['distinct_scopes']} (ativos={s['active_scopes_count']}), versões={s['distinct_versions']}",
    ]
    for err in report["errors"]:
        lines.append(f"  ERRO: {err}")
    return "\n".join(lines)


def _build_structural_integrity_hash_payload(raw: dict[str, Any]) -> dict[str, Any]:
    """Reproduz byte a byte serde_json::to_vec(&StructuralIntegrityHashPayload) do servidor Rust."""
    tables_covered = [
        _require_str(t, f"tables_covered[{i}]")
        for i, t in enumerate(_require_list(raw.get("tables_covered"), "tables_covered"))
    ]
    checks_raw = _require_list(raw.get("checks"), "checks")
    checks = [
        {
            "check_key": _require_str(_require_dict(c, f"checks[{i}]").get("check_key"), f"checks[{i}].check_key"),
            "category": _require_str(c.get("category"), f"checks[{i}].category"),
            "label": _require_str(c.get("label"), f"checks[{i}].label"),
            "tables_inspected": [
                _require_str(t, f"checks[{i}].tables_inspected[{j}]")
                for j, t in enumerate(_require_list(c.get("tables_inspected"), f"checks[{i}].tables_inspected"))
            ],
            "status": _require_str(c.get("status"), f"checks[{i}].status"),
            "inspected_count": _require_int(c.get("inspected_count"), f"checks[{i}].inspected_count"),
            "finding_count": _require_int(c.get("finding_count"), f"checks[{i}].finding_count"),
            "detail": _require_str(c.get("detail"), f"checks[{i}].detail"),
        }
        for i, c in enumerate(checks_raw)
    ]
    vd_raw = _require_list(raw.get("version_diversity"), "version_diversity")
    version_diversity = [
        {
            "table_name": _require_str(_require_dict(v, f"version_diversity[{i}]").get("table_name"), f"version_diversity[{i}].table_name"),
            "column_name": _require_str(v.get("column_name"), f"version_diversity[{i}].column_name"),
            "row_count": _require_int(v.get("row_count"), f"version_diversity[{i}].row_count"),
            "distinct_versions_count": _require_int(v.get("distinct_versions_count"), f"version_diversity[{i}].distinct_versions_count"),
            "versions": [
                _require_str(ver, f"version_diversity[{i}].versions[{j}]")
                for j, ver in enumerate(_require_list(v.get("versions"), f"version_diversity[{i}].versions"))
            ],
        }
        for i, v in enumerate(vd_raw)
    ]

    return {
        "schema": _require_str(raw.get("schema"), "schema"),
        "tables_covered_count": _require_int(raw.get("tables_covered_count"), "tables_covered_count"),
        "tables_covered": tables_covered,
        "total_checks": _require_int(raw.get("total_checks"), "total_checks"),
        "checks_ok": _require_int(raw.get("checks_ok"), "checks_ok"),
        "checks_with_findings": _require_int(raw.get("checks_with_findings"), "checks_with_findings"),
        "checks_not_applicable": _require_int(raw.get("checks_not_applicable"), "checks_not_applicable"),
        "total_findings_count": _require_int(raw.get("total_findings_count"), "total_findings_count"),
        "personal_entries_narrative_read": _require_bool(raw.get("personal_entries_narrative_read"), "personal_entries_narrative_read"),
        "personal_profile_alias_read": _require_bool(raw.get("personal_profile_alias_read"), "personal_profile_alias_read"),
        "checks": checks,
        "version_diversity": version_diversity,
    }


def compute_structural_integrity_sha256(raw: dict[str, Any]) -> str:
    payload = _build_structural_integrity_hash_payload(raw)
    canonical_bytes = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return sha256_hex(canonical_bytes)


def verify_structural_integrity_audit(raw: Any) -> dict[str, Any]:
    """Verifica offline e determinísticamente um artefato HISI (structural-integrity-audit/v1)."""
    obj = _require_dict(raw, "structural_integrity_audit")
    schema = _require_str(obj.get("schema"), "schema")
    if schema != STRUCTURAL_INTEGRITY_SCHEMA:
        raise SnapshotValidationError(
            f"Esquema HISI não suportado: '{schema}'. Esperado '{STRUCTURAL_INTEGRITY_SCHEMA}'."
        )
    version = _require_str(obj.get("version"), "version")
    generated_at = _require_str(obj.get("generated_at"), "generated_at")
    declared_sha = _require_str(obj.get("structural_integrity_sha256"), "structural_integrity_sha256")
    abstention = _require_str(obj.get("abstention"), "abstention")

    payload = _build_structural_integrity_hash_payload(obj)
    canonical_bytes = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    recomputed_sha = sha256_hex(canonical_bytes)

    errors: list[str] = []
    sha_valid = declared_sha == recomputed_sha
    if not sha_valid:
        errors.append(
            f"structural_integrity_sha256 divergente: declarado='{declared_sha}', recalculado='{recomputed_sha}'."
        )

    counts_valid = True
    if payload["tables_covered_count"] != len(payload["tables_covered"]):
        counts_valid = False
        errors.append(
            f"tables_covered_count ({payload['tables_covered_count']}) difere de len(tables_covered) ({len(payload['tables_covered'])})."
        )
    if payload["total_checks"] != len(payload["checks"]):
        counts_valid = False
        errors.append(
            f"total_checks ({payload['total_checks']}) difere de len(checks) ({len(payload['checks'])})."
        )
    if (
        payload["checks_ok"] + payload["checks_with_findings"] + payload["checks_not_applicable"]
        != payload["total_checks"]
    ):
        counts_valid = False
        errors.append("Soma checks_ok + checks_with_findings + checks_not_applicable difere de total_checks.")
    actual_findings = sum(c["finding_count"] for c in payload["checks"])
    if actual_findings != payload["total_findings_count"]:
        counts_valid = False
        errors.append(
            f"Soma de checks[].finding_count ({actual_findings}) difere de total_findings_count ({payload['total_findings_count']})."
        )

    privacy_valid = (
        payload["personal_entries_narrative_read"] is False
        and payload["personal_profile_alias_read"] is False
    )
    if not privacy_valid:
        errors.append(
            "Violação de higiene de privacidade HISI: personal_entries_narrative_read e personal_profile_alias_read devem ser false."
        )

    abstention_present = bool(abstention.strip())
    if not abstention_present:
        errors.append("Declaração de abstenção científica ausente ou vazia no artefato HISI.")

    structural_valid = sha_valid and counts_valid and privacy_valid and abstention_present and len(errors) == 0
    return {
        "schema": STRUCTURAL_INTEGRITY_VERIFICATION_SCHEMA,
        "version": "1.0.0",
        "structural_integrity_schema": schema,
        "structural_integrity_version": version,
        "generated_at": generated_at,
        "declared_structural_integrity_sha256": declared_sha,
        "recomputed_structural_integrity_sha256": recomputed_sha,
        "structural_integrity_sha256_valid": sha_valid,
        "counts_consistent": counts_valid,
        "privacy_hygiene_valid": privacy_valid,
        "abstention_present": abstention_present,
        "structural_integrity_valid": structural_valid,
        "summary": {
            "tables_covered_count": payload["tables_covered_count"],
            "total_checks": payload["total_checks"],
            "checks_ok": payload["checks_ok"],
            "checks_with_findings": payload["checks_with_findings"],
            "checks_not_applicable": payload["checks_not_applicable"],
            "total_findings_count": payload["total_findings_count"],
            "version_diversity_entries": len(payload["version_diversity"]),
        },
        "private_fields_excluded": ["personal_entries.narrative", "personal_profile.alias"],
        "abstention_statement": STRUCTURAL_INTEGRITY_ABSTENTION_TEXT,
        "errors": errors,
    }


def render_structural_integrity_html_report(report: dict[str, Any], source_label: str) -> str:
    esc = html.escape
    s = report["summary"]
    status = "Íntegro (SHA-256 verificado)" if report["structural_integrity_valid"] else "Divergência detectada"
    err_html = "".join(f"<li>{esc(e)}</li>" for e in report["errors"]) or "<li>Nenhum erro detectado.</li>"
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Verificação Offline HISI — Integridade Estrutural</title>
<style>
body {{ font-family: system-ui, -apple-system, sans-serif; margin: 1.5rem; color: #1a202c; line-height: 1.5; }}
h1, h2 {{ color: #102a43; }}
.grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 0.75rem; margin: 1rem 0; }}
.card {{ border: 1px solid #cbd5e0; border-radius: 6px; padding: 0.75rem; background: #f8fafc; }}
code {{ font-family: ui-monospace, SFMono-Regular, monospace; word-break: break-all; }}
.abstention {{ border-left: 4px solid #2b6cb0; background: #ebf8ff; padding: 0.75rem 1rem; margin: 1rem 0; }}
</style>
</head>
<body>
<h1>Verificação Offline HISI — Integridade Estrutural</h1>
<p><strong>Fonte:</strong> <code>{esc(source_label)}</code> | <strong>Estado:</strong> {esc(status)}</p>
<p><strong>structural_integrity_sha256 (declarado):</strong> <code>{esc(report['declared_structural_integrity_sha256'])}</code></p>
<p><strong>structural_integrity_sha256 (recalculado):</strong> <code>{esc(report['recomputed_structural_integrity_sha256'])}</code></p>
<div class="abstention">{esc(report['abstention_statement'])}</div>
<div class="grid">
  <div class="card"><div>Tabelas cobertas</div><strong>{s['tables_covered_count']}</strong></div>
  <div class="card"><div>Checagens totais / OK</div><strong>{s['total_checks']} / {s['checks_ok']}</strong></div>
  <div class="card"><div>Com achados / N/A</div><strong>{s['checks_with_findings']} / {s['checks_not_applicable']}</strong></div>
  <div class="card"><div>Total de achados</div><strong>{s['total_findings_count']}</strong></div>
</div>
<h2>Diagnóstico</h2>
<ul>{err_html}</ul>
</body>
</html>
"""


def _format_human_structural_integrity(report: dict[str, Any], source_label: str) -> str:
    s = report["summary"]
    lines = [
        f"Verificação HISI ({source_label}): {'VÁLIDO' if report['structural_integrity_valid'] else 'INVÁLIDO'}",
        f"  structural_integrity_sha256 declarado   : {report['declared_structural_integrity_sha256']}",
        f"  structural_integrity_sha256 recalculado : {report['recomputed_structural_integrity_sha256']}",
        f"  tabelas={s['tables_covered_count']}, checagens={s['total_checks']} (ok={s['checks_ok']}, achados={s['total_findings_count']})",
    ]
    for err in report["errors"]:
        lines.append(f"  ERRO: {err}")
    return "\n".join(lines)


def _extract_dossier_anchors(
    raw_json: dict[str, Any],
    artifact_label: str,
    artifact_kind: str,
    prefix: str,
    anchors: dict[str, list[dict[str, str]]],
) -> dict[str, Any]:
    """Extrai digests e contagens de um payload HICP (API, UI bundle ou UI snapshot)."""
    container = raw_json.get("dossier") if isinstance(raw_json.get("dossier"), dict) else raw_json
    meta: dict[str, Any] = {
        "domain_count": None,
        "hiac_record_count": None,
        "hiac_evidence_link_count": None,
        "hicg_record_count": None,
        "hicg_revoked_count": None,
        "hisi_record_count": None,
        "hisi_tables_covered_count": None,
    }
    master_sha = container.get("master_sha256")
    if isinstance(master_sha, str) and master_sha:
        anchors["master_sha256"].append(
            {
                "artifact_label": artifact_label,
                "artifact_kind": artifact_kind,
                "field_path": f"{prefix}master_sha256",
                "digest": master_sha,
            }
        )
    domains = container.get("domains")
    if isinstance(domains, list):
        meta["domain_count"] = len(domains)
        phase_to_anchor = {
            "HICG": "governance_sha256",
            "HISI": "structural_integrity_sha256",
            "HIAC": "atlas_coverage_sha256",
        }
        for d in domains:
            if not isinstance(d, dict):
                continue
            pcode = d.get("phase_code")
            src_sha = d.get("source_audit_sha256")
            if pcode in phase_to_anchor and isinstance(src_sha, str) and src_sha:
                anchors[phase_to_anchor[pcode]].append(
                    {
                        "artifact_label": artifact_label,
                        "artifact_kind": artifact_kind,
                        "field_path": f"{prefix}domains[{pcode}].source_audit_sha256",
                        "digest": src_sha,
                    }
                )
            if pcode == "HIAC":
                if isinstance(d.get("record_count"), int):
                    meta["hiac_record_count"] = d["record_count"]
                if isinstance(d.get("evidence_link_count"), int):
                    meta["hiac_evidence_link_count"] = d["evidence_link_count"]
            elif pcode == "HICG":
                if isinstance(d.get("record_count"), int):
                    meta["hicg_record_count"] = d["record_count"]
                if isinstance(d.get("revoked_count"), int):
                    meta["hicg_revoked_count"] = d["revoked_count"]
            elif pcode == "HISI":
                if isinstance(d.get("record_count"), int):
                    meta["hisi_record_count"] = d["record_count"]
                if isinstance(d.get("tables_covered"), list):
                    meta["hisi_tables_covered_count"] = len(d["tables_covered"])
    return meta


def _extract_manifest_anchors(
    raw_json: dict[str, Any],
    artifact_label: str,
    artifact_kind: str,
    prefix: str,
    anchors: dict[str, list[dict[str, str]]],
) -> dict[str, Any]:
    """Extrai digests e contagens de um payload HIAE (manifesto ou bundle arquivável)."""
    container = raw_json.get("manifest") if isinstance(raw_json.get("manifest"), dict) else raw_json
    meta: dict[str, Any] = {"domain_count": None}
    master_sha = container.get("master_sha256")
    if isinstance(master_sha, str) and master_sha:
        anchors["master_sha256"].append(
            {
                "artifact_label": artifact_label,
                "artifact_kind": artifact_kind,
                "field_path": f"{prefix}master_sha256",
                "digest": master_sha,
            }
        )
    manifest_sha = container.get("manifest_sha256")
    if isinstance(manifest_sha, str) and manifest_sha:
        anchors["manifest_sha256"].append(
            {
                "artifact_label": artifact_label,
                "artifact_kind": artifact_kind,
                "field_path": f"{prefix}manifest_sha256",
                "digest": manifest_sha,
            }
        )
    domains = container.get("domains")
    if isinstance(domains, list):
        meta["domain_count"] = len(domains)
    comp_to_anchor = {
        "consolidated_dossier_master": "master_sha256",
        "hicg_governance": "governance_sha256",
        "hisi_structural_integrity": "structural_integrity_sha256",
        "hiac_atlas_coverage": "atlas_coverage_sha256",
    }
    comp_digests = container.get("component_digests")
    if isinstance(comp_digests, list):
        for comp in comp_digests:
            if not isinstance(comp, dict):
                continue
            ckey = comp.get("component_key")
            csha = comp.get("sha256")
            if ckey in comp_to_anchor and isinstance(csha, str) and csha:
                anchors[comp_to_anchor[ckey]].append(
                    {
                        "artifact_label": artifact_label,
                        "artifact_kind": artifact_kind,
                        "field_path": f"{prefix}component_digests[{ckey}].sha256",
                        "digest": csha,
                    }
                )
    return meta


def _extract_attestation_anchors(
    raw_att: dict[str, Any],
    artifact_label: str,
    artifact_kind: str,
    prefix: str,
    anchors: dict[str, list[dict[str, str]]],
) -> dict[str, Any]:
    """Extrai digests e invariante ontology_atlas_coverage de um artefato HIAT."""
    meta: dict[str, Any] = {
        "ontology_invariant_status": None,
        "consent_invariant_counts": None,
        "structural_invariant_counts": None,
    }
    src = raw_att.get("source_digests")
    if isinstance(src, dict):
        for key in COMPLIANCE_ATTESTATION_SOURCE_DIGEST_KEYS:
            val = src.get(key)
            if isinstance(val, str) and val:
                anchors[key].append(
                    {
                        "artifact_label": artifact_label,
                        "artifact_kind": artifact_kind,
                        "field_path": f"{prefix}source_digests.{key}",
                        "digest": val,
                    }
                )
    integrity = raw_att.get("integrity")
    if isinstance(integrity, dict):
        att_sha = integrity.get("attestation_sha256")
        if isinstance(att_sha, str) and att_sha:
            anchors["attestation_sha256"].append(
                {
                    "artifact_label": artifact_label,
                    "artifact_kind": artifact_kind,
                    "field_path": f"{prefix}integrity.attestation_sha256",
                    "digest": att_sha,
                }
            )
    invs = raw_att.get("invariants")
    if isinstance(invs, list):
        for inv in invs:
            if not isinstance(inv, dict):
                continue
            inv_id = inv.get("invariant_id")
            if inv_id == "ontology_atlas_coverage":
                status = inv.get("status")
                if isinstance(status, str):
                    meta["ontology_invariant_status"] = status
            elif inv_id == "consent_governance_active" and isinstance(inv.get("observed_counts"), dict):
                c = inv["observed_counts"]
                if all(isinstance(c.get(k), int) for k in ("total_events", "active_scopes_count", "distinct_versions")):
                    meta["consent_invariant_counts"] = (
                        int(c["total_events"]),
                        int(c["active_scopes_count"]),
                        int(c["distinct_versions"]),
                    )
            elif inv_id == "structural_referential_integrity" and isinstance(inv.get("observed_counts"), dict):
                c = inv["observed_counts"]
                if all(
                    isinstance(c.get(k), int)
                    for k in (
                        "tables_audited_count",
                        "structural_checks_total",
                        "structural_checks_ok",
                        "structural_findings_count",
                    )
                ):
                    meta["structural_invariant_counts"] = (
                        int(c["tables_audited_count"]),
                        int(c["structural_checks_total"]),
                        int(c["structural_checks_ok"]),
                        int(c["structural_findings_count"]),
                    )
    return meta


def compute_reconciliation_sha256(payload: dict[str, Any]) -> str:
    canonical_payload = {
        "schema": payload["schema"],
        "version": payload["version"],
        "abstention_statement": payload["abstention_statement"],
        "private_fields_excluded": payload["private_fields_excluded"],
        "summary": payload["summary"],
        "artifacts": payload["artifacts"],
        "anchor_checks": payload["anchor_checks"],
        "coverage_checks": payload["coverage_checks"],
        "custody_inclusion": payload["custody_inclusion"],
    }
    return sha256_hex(
        json.dumps(canonical_payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    )


def reconcile_artifacts(
    inputs: list[tuple[str, Any]],
    *,
    zip_paths: dict[int, Path] | None = None,
) -> dict[str, Any]:
    """Reconcilia determinísticamente proveniência SHA-256, cobertura e custódia entre 2+ artefatos."""
    if len(inputs) < 2:
        raise SnapshotValidationError(
            "Uso inválido de reconciliação: informe pelo menos 2 artefatos HIRS Ultra."
        )

    anchors: dict[str, list[dict[str, str]]] = {
        key: [] for key in PROVENANCE_RECONCILIATION_ANCHOR_KEYS
    }
    artifacts_out: list[dict[str, Any]] = []
    ledger_canonical_sets: list[tuple[str, set[str]]] = []
    hiac_summaries: list[tuple[str, dict[str, Any]]] = []
    hicg_summaries: list[tuple[str, dict[str, Any]]] = []
    hisi_summaries: list[tuple[str, dict[str, Any]]] = []
    ontology_audit_summaries: list[tuple[str, dict[str, Any]]] = []
    reference_audit_summaries: list[tuple[str, dict[str, Any]]] = []
    protocol_audit_summaries: list[tuple[str, dict[str, Any]]] = []
    auxiliary_audit_summaries: list[tuple[str, dict[str, Any]]] = []
    operational_audit_summaries: list[tuple[str, dict[str, Any]]] = []
    hicp_hiac_counts: list[tuple[str, int, int]] = []
    hicp_hicg_counts: list[tuple[str, int, int]] = []
    hicp_hisi_counts: list[tuple[str, int, int]] = []
    hiat_ontology_statuses: list[tuple[str, str]] = []
    hiat_consent_counts: list[tuple[str, int, int, int]] = []
    hiat_structural_counts: list[tuple[str, int, int, int, int]] = []
    domain_count_observations: list[tuple[str, str, int]] = []
    global_errors: list[str] = []
    all_zero_pii = True

    for idx, (artifact_label, raw_item) in enumerate(inputs):
        zip_path = (zip_paths or {}).get(idx)
        if zip_path is not None:
            ver = verify_reproducibility_zip(zip_path)
            artifact_kind = "reproducibility_zip"
            detected_schema = ver["bundle_schema"]
            generated_at = ver["generated_at"]
            canonical_sha256 = ver["recomputed_bundle_sha256"]
            valid = bool(ver["archive_valid"])
            errors = _collect_bundle_errors(ver)
            zero_pii = bool(ver.get("privacy_guards_intact", False))
            with zipfile.ZipFile(zip_path, "r") as zf:
                raw_json = json.loads(zf.read("bundle.json").decode("utf-8"))
        else:
            raw_json = _require_dict(raw_item, f"artifact[{idx}]")
            schema = raw_json.get("schema")
            if schema == REPRODUCIBILITY_BUNDLE_SCHEMA:
                ver = verify_reproducibility_bundle(raw_json)
                artifact_kind = "reproducibility_bundle"
                detected_schema = ver["bundle_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_bundle_sha256"]
                valid = bool(ver["bundle_valid"])
                errors = _collect_bundle_errors(ver)
                zero_pii = bool(ver.get("privacy_guards_intact", False))
            elif schema == COMPLIANCE_ATTESTATION_SCHEMA:
                ver = verify_compliance_attestation(raw_json)
                artifact_kind = "compliance_attestation"
                detected_schema = ver["attestation_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_attestation_sha256"]
                valid = bool(ver["attestation_valid"])
                errors = list(ver["errors"])
                zero_pii = bool(ver.get("private_fields_excluded_valid", False))
            elif schema == ATLAS_DOMAIN_COVERAGE_SCHEMA:
                ver = verify_atlas_domain_coverage(raw_json)
                artifact_kind = "atlas_domain_coverage"
                detected_schema = ver["atlas_coverage_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_atlas_coverage_sha256"]
                valid = bool(ver["atlas_coverage_valid"])
                errors = list(ver["errors"])
                zero_pii = bool(ver.get("privacy_hygiene_valid", False))
            elif schema == CONSENT_GOVERNANCE_SCHEMA:
                ver = verify_consent_governance_audit(raw_json)
                artifact_kind = "consent_governance_audit"
                detected_schema = ver["governance_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_governance_sha256"]
                valid = bool(ver["governance_valid"])
                errors = list(ver["errors"])
                zero_pii = bool(ver.get("privacy_hygiene_valid", False))
            elif schema == STRUCTURAL_INTEGRITY_SCHEMA:
                ver = verify_structural_integrity_audit(raw_json)
                artifact_kind = "structural_integrity_audit"
                detected_schema = ver["structural_integrity_schema"]
                generated_at = ver["generated_at"]
                canonical_sha256 = ver["recomputed_structural_integrity_sha256"]
                valid = bool(ver["structural_integrity_valid"])
                errors = list(ver["errors"])
                zero_pii = bool(ver.get("privacy_hygiene_valid", False))
            elif schema in CATALOG_AUDIT_SCHEMA_TO_KIND:
                ver = verify_catalog_audit(raw_json)
                artifact_kind = CATALOG_AUDIT_SCHEMA_TO_KIND[str(schema)]
                detected_schema = ver["detected_schema"]
                generated_at = raw_json.get("generated_at") if isinstance(raw_json.get("generated_at"), str) else None
                canonical_sha256 = ver["recomputed_audit_sha256"]
                valid = bool(ver["catalog_audit_valid"])
                errors = list(ver["errors"])
                zero_pii = bool(ver.get("privacy_hygiene_ok", False))
            elif schema == CUSTODY_LEDGER_SCHEMA:
                ver = verify_custody_ledger(raw_json)
                artifact_kind = "custody_ledger"
                detected_schema = ver["ledger_schema"]
                generated_at = None
                canonical_sha256 = ver["recomputed_ledger_sha256"]
                valid = bool(ver["ledger_valid"])
                errors = list(ver.get("errors", []))
                zero_pii = True
                if valid:
                    entry_hashes = {
                        e["canonical_sha256"]
                        for e in ver["entry_checks"]
                        if isinstance(e.get("canonical_sha256"), str)
                    }
                    ledger_canonical_sets.append((artifact_label, entry_hashes))
            else:
                ver = verify_snapshot(raw_json)
                is_archival = bool(ver.get("is_archival_manifest"))
                artifact_kind = "archival_manifest" if is_archival else "consolidated_dossier"
                detected_schema = ver["snapshot_schema"]
                generated_at = ver["snapshot_generated_at"]
                canonical_sha256 = (
                    ver["recomputed_manifest_sha256"]
                    if is_archival
                    else ver["recomputed_master_sha256"]
                )
                valid = bool(ver["self_integrity_valid"])
                errors = _collect_snapshot_errors(ver)
                zero_pii = bool(ver.get("privacy_guards_intact", False)) and (bool(ver.get("privacy_guarantees_valid", True)) if is_archival else True)

        if not zero_pii:
            all_zero_pii = False

        # Extract cross-artifact provenance anchors & structural metadata
        if artifact_kind == "consolidated_dossier":
            dmeta = _extract_dossier_anchors(raw_json, artifact_label, artifact_kind, "", anchors)
            if dmeta["domain_count"] is not None:
                domain_count_observations.append((artifact_label, artifact_kind, dmeta["domain_count"]))
            if dmeta["hiac_record_count"] is not None and dmeta["hiac_evidence_link_count"] is not None:
                hicp_hiac_counts.append(
                    (artifact_label, dmeta["hiac_record_count"], dmeta["hiac_evidence_link_count"])
                )
            if dmeta["hicg_record_count"] is not None and dmeta["hicg_revoked_count"] is not None:
                hicp_hicg_counts.append(
                    (artifact_label, dmeta["hicg_record_count"], dmeta["hicg_revoked_count"])
                )
            if dmeta["hisi_record_count"] is not None and dmeta["hisi_tables_covered_count"] is not None:
                hicp_hisi_counts.append(
                    (artifact_label, dmeta["hisi_record_count"], dmeta["hisi_tables_covered_count"])
                )
        elif artifact_kind == "archival_manifest":
            mmeta = _extract_manifest_anchors(raw_json, artifact_label, artifact_kind, "", anchors)
            if mmeta["domain_count"] is not None:
                domain_count_observations.append((artifact_label, artifact_kind, mmeta["domain_count"]))
        elif artifact_kind in ("reproducibility_bundle", "reproducibility_zip"):
            if isinstance(raw_json.get("consolidated_dossier"), dict):
                dmeta = _extract_dossier_anchors(
                    raw_json["consolidated_dossier"],
                    artifact_label,
                    artifact_kind,
                    "consolidated_dossier.",
                    anchors,
                )
                if dmeta["domain_count"] is not None:
                    domain_count_observations.append((artifact_label, f"{artifact_kind}.dossier", dmeta["domain_count"]))
                if dmeta["hiac_record_count"] is not None and dmeta["hiac_evidence_link_count"] is not None:
                    hicp_hiac_counts.append(
                        (f"{artifact_label} (consolidated_dossier)", dmeta["hiac_record_count"], dmeta["hiac_evidence_link_count"])
                    )
                if dmeta["hicg_record_count"] is not None and dmeta["hicg_revoked_count"] is not None:
                    hicp_hicg_counts.append(
                        (f"{artifact_label} (consolidated_dossier)", dmeta["hicg_record_count"], dmeta["hicg_revoked_count"])
                    )
                if dmeta["hisi_record_count"] is not None and dmeta["hisi_tables_covered_count"] is not None:
                    hicp_hisi_counts.append(
                        (f"{artifact_label} (consolidated_dossier)", dmeta["hisi_record_count"], dmeta["hisi_tables_covered_count"])
                    )
            if isinstance(raw_json.get("manifest"), dict):
                mmeta = _extract_manifest_anchors(
                    raw_json["manifest"],
                    artifact_label,
                    artifact_kind,
                    "manifest.",
                    anchors,
                )
                if mmeta["domain_count"] is not None:
                    domain_count_observations.append((artifact_label, f"{artifact_kind}.manifest", mmeta["domain_count"]))
            if isinstance(raw_json.get("compliance_attestation"), dict):
                ameta = _extract_attestation_anchors(
                    raw_json["compliance_attestation"],
                    artifact_label,
                    artifact_kind,
                    "compliance_attestation.",
                    anchors,
                )
                if ameta["ontology_invariant_status"] is not None:
                    hiat_ontology_statuses.append(
                        (f"{artifact_label} (compliance_attestation)", ameta["ontology_invariant_status"])
                    )
                if ameta["consent_invariant_counts"] is not None:
                    hiat_consent_counts.append((f"{artifact_label} (compliance_attestation)", *ameta["consent_invariant_counts"]))
                if ameta["structural_invariant_counts"] is not None:
                    hiat_structural_counts.append((f"{artifact_label} (compliance_attestation)", *ameta["structural_invariant_counts"]))
        elif artifact_kind == "compliance_attestation":
            ameta = _extract_attestation_anchors(raw_json, artifact_label, artifact_kind, "", anchors)
            if ameta["ontology_invariant_status"] is not None:
                hiat_ontology_statuses.append((artifact_label, ameta["ontology_invariant_status"]))
            if ameta["consent_invariant_counts"] is not None:
                hiat_consent_counts.append((artifact_label, *ameta["consent_invariant_counts"]))
            if ameta["structural_invariant_counts"] is not None:
                hiat_structural_counts.append((artifact_label, *ameta["structural_invariant_counts"]))
        elif artifact_kind == "atlas_domain_coverage":
            declared_atlas_sha = raw_json.get("atlas_coverage_sha256")
            if isinstance(declared_atlas_sha, str) and declared_atlas_sha:
                anchors["atlas_coverage_sha256"].append(
                    {
                        "artifact_label": artifact_label,
                        "artifact_kind": artifact_kind,
                        "field_path": "atlas_coverage_sha256",
                        "digest": declared_atlas_sha,
                    }
                )
            if isinstance(raw_json.get("summary"), dict):
                hiac_summaries.append((artifact_label, raw_json["summary"]))
        elif artifact_kind == "consent_governance_audit":
            declared_gov_sha = raw_json.get("governance_sha256")
            if isinstance(declared_gov_sha, str) and declared_gov_sha:
                anchors["governance_sha256"].append(
                    {
                        "artifact_label": artifact_label,
                        "artifact_kind": artifact_kind,
                        "field_path": "governance_sha256",
                        "digest": declared_gov_sha,
                    }
                )
            if isinstance(ver.get("summary"), dict):
                hicg_summaries.append((artifact_label, ver["summary"]))
        elif artifact_kind == "structural_integrity_audit":
            declared_struct_sha = raw_json.get("structural_integrity_sha256")
            if isinstance(declared_struct_sha, str) and declared_struct_sha:
                anchors["structural_integrity_sha256"].append(
                    {
                        "artifact_label": artifact_label,
                        "artifact_kind": artifact_kind,
                        "field_path": "structural_integrity_sha256",
                        "digest": declared_struct_sha,
                    }
                )
            if isinstance(ver.get("summary"), dict):
                hisi_summaries.append((artifact_label, ver["summary"]))
        elif artifact_kind == "ontology_integrity_audit":
            if isinstance(raw_json.get("summary"), dict):
                ontology_audit_summaries.append((artifact_label, raw_json["summary"]))
        elif artifact_kind == "scientific_reference_audit":
            if isinstance(raw_json.get("summary"), dict):
                reference_audit_summaries.append((artifact_label, raw_json["summary"]))
        elif artifact_kind == "protocol_indicator_audit":
            if isinstance(raw_json.get("summary"), dict):
                protocol_audit_summaries.append((artifact_label, raw_json["summary"]))
        elif artifact_kind == "auxiliary_catalog_audit":
            if isinstance(raw_json.get("summary"), dict):
                auxiliary_audit_summaries.append((artifact_label, raw_json["summary"]))
        elif artifact_kind == "operational_catalog_audit":
            if isinstance(raw_json.get("summary"), dict):
                operational_audit_summaries.append((artifact_label, raw_json["summary"]))

        artifacts_out.append(
            {
                "artifact_label": artifact_label,
                "artifact_kind": artifact_kind,
                "detected_schema": detected_schema,
                "generated_at": generated_at,
                "canonical_sha256": canonical_sha256,
                "valid": valid,
                "zero_pii": zero_pii,
                "errors": sorted(errors),
            }
        )

    artifacts_out.sort(
        key=lambda a: (a["artifact_kind"], a["detected_schema"], a["canonical_sha256"], a["artifact_label"])
    )

    # 1. Build deterministic anchor checks
    anchor_checks: list[dict[str, Any]] = []
    for anchor_key in PROVENANCE_RECONCILIATION_ANCHOR_KEYS:
        obs = sorted(
            anchors[anchor_key],
            key=lambda o: (o["artifact_kind"], o["artifact_label"], o["field_path"], o["digest"]),
        )
        distinct_digests = sorted({o["digest"] for o in obs})
        sources_checked = len(obs)
        if sources_checked == 0:
            status = "ausente"
            consistent = True
        elif sources_checked == 1:
            status = "fonte_unica"
            consistent = True
        elif len(distinct_digests) == 1:
            status = "conciliado"
            consistent = True
        else:
            status = "divergente"
            consistent = False
            global_errors.append(
                f"Âncora criptográfica '{anchor_key}' divergente entre {sources_checked} observações ({len(distinct_digests)} digests distintos)."
            )
        anchor_checks.append(
            {
                "anchor_key": anchor_key,
                "sources_checked": sources_checked,
                "distinct_digests": distinct_digests,
                "status": status,
                "consistent": consistent,
                "observations": obs,
            }
        )

    # 2. Build deterministic coverage & structural cross-checks
    coverage_checks: list[dict[str, Any]] = []

    # 2a. HIAC summary vs HICP HIAC domain counts
    if hiac_summaries and hicp_hiac_counts:
        hiac_pairs = sorted(
            (lbl, int(s["total_atlas_nodes"]), int(s["total_evidence_links"]))
            for lbl, s in hiac_summaries
        )
        hicp_pairs = sorted(hicp_hiac_counts)
        hiac_vals = {(n, e) for _, n, e in hiac_pairs}
        hicp_vals = {(n, e) for _, n, e in hicp_pairs}
        consistent = len(hiac_vals) == 1 and hiac_vals == hicp_vals
        if not consistent:
            global_errors.append(
                "Divergência de cobertura entre HIAC (total_atlas_nodes/total_evidence_links) e domínio HIAC no HICP."
            )
        coverage_checks.append(
            {
                "check_id": "hiac_vs_hicp_counts",
                "status": "conciliado" if consistent else "divergente",
                "consistent": consistent,
                "detail": (
                    f"HIAC={sorted(list(hiac_vals))}, HICP[HIAC]={sorted(list(hicp_vals))} "
                    "(tuplas [total_atlas_nodes, total_evidence_links])."
                ),
            }
        )
    else:
        coverage_checks.append(
            {
                "check_id": "hiac_vs_hicp_counts",
                "status": "nao_aplicavel",
                "consistent": True,
                "detail": "Requer ao menos um artefato HIAC e um artefato HICP/HIAB no conjunto.",
            }
        )

    # 2b. HIAC nodes_with_links vs HIAT ontology_atlas_coverage invariant
    if hiac_summaries and hiat_ontology_statuses:
        expected_statuses = sorted(
            {"atendido" if int(s["nodes_with_links"]) > 0 else "observacao_descritiva" for _, s in hiac_summaries}
        )
        observed_statuses = sorted({st for _, st in hiat_ontology_statuses})
        consistent = len(expected_statuses) == 1 and expected_statuses == observed_statuses
        if not consistent:
            global_errors.append(
                f"Invariante HIAT ontology_atlas_coverage ({observed_statuses}) diverge da cobertura HIAC ({expected_statuses})."
            )
        coverage_checks.append(
            {
                "check_id": "hiac_vs_hiat_ontology_invariant",
                "status": "conciliado" if consistent else "divergente",
                "consistent": consistent,
                "detail": f"Esperado por HIAC={expected_statuses}, observado em HIAT={observed_statuses}.",
            }
        )
    else:
        coverage_checks.append(
            {
                "check_id": "hiac_vs_hiat_ontology_invariant",
                "status": "nao_aplicavel",
                "consistent": True,
                "detail": "Requer ao menos um artefato HIAC e um artefato HIAT/HIAB no conjunto.",
            }
        )

    # 2c. Multidomain count alignment across HICP / HIAE / HIAB
    if len(domain_count_observations) >= 2:
        distinct_counts = sorted({cnt for _, _, cnt in domain_count_observations})
        consistent = len(distinct_counts) == 1
        if not consistent:
            global_errors.append(
                f"Contagem de domínios consolidados divergente entre artefatos: {distinct_counts}."
            )
        coverage_checks.append(
            {
                "check_id": "multidomain_count_alignment",
                "status": "conciliado" if consistent else "divergente",
                "consistent": consistent,
                "detail": f"Contagens observadas em {len(domain_count_observations)} fontes: {distinct_counts}.",
            }
        )
    else:
        coverage_checks.append(
            {
                "check_id": "multidomain_count_alignment",
                "status": "nao_aplicavel",
                "consistent": True,
                "detail": "Requer pelo menos 2 fontes de domínios consolidados (HICP/HIAE/HIAB).",
            }
        )

    # 2d-2g. Checagens cruzadas HICG e HISI (emitidas quando HICG ou HISI estão presentes no conjunto)
    if hicg_summaries:
        if hicp_hicg_counts:
            hicg_vals = {(int(s["total_events"]), int(s["revoked_events"])) for _, s in hicg_summaries}
            hicp_vals = {(r, rev) for _, r, rev in hicp_hicg_counts}
            consistent = len(hicg_vals) == 1 and hicg_vals == hicp_vals
            if not consistent:
                global_errors.append(
                    "Divergência de governança entre HICG (total_events/revoked_events) e domínio HICG no HICP."
                )
            coverage_checks.append(
                {
                    "check_id": "hicg_vs_hicp_counts",
                    "status": "conciliado" if consistent else "divergente",
                    "consistent": consistent,
                    "detail": (
                        f"HICG={sorted(list(hicg_vals))}, HICP[HICG]={sorted(list(hicp_vals))} "
                        "(tuplas [total_events, revoked_events])."
                    ),
                }
            )
        else:
            coverage_checks.append(
                {
                    "check_id": "hicg_vs_hicp_counts",
                    "status": "nao_aplicavel",
                    "consistent": True,
                    "detail": "Requer ao menos um artefato HICG e um artefato HICP/HIAB no conjunto.",
                }
            )

        if hiat_consent_counts:
            hicg_inv_vals = {
                (int(s["total_events"]), int(s["active_scopes_count"]), int(s["distinct_versions"]))
                for _, s in hicg_summaries
            }
            hiat_inv_vals = {(t, a, v) for _, t, a, v in hiat_consent_counts}
            consistent = len(hicg_inv_vals) == 1 and hicg_inv_vals == hiat_inv_vals
            if not consistent:
                global_errors.append(
                    "Divergência entre contagens HICG e invariante HIAT consent_governance_active."
                )
            coverage_checks.append(
                {
                    "check_id": "hicg_vs_hiat_consent_invariant",
                    "status": "conciliado" if consistent else "divergente",
                    "consistent": consistent,
                    "detail": (
                        f"HICG={sorted(list(hicg_inv_vals))}, HIAT={sorted(list(hiat_inv_vals))} "
                        "(tuplas [total_events, active_scopes_count, distinct_versions])."
                    ),
                }
            )
        else:
            coverage_checks.append(
                {
                    "check_id": "hicg_vs_hiat_consent_invariant",
                    "status": "nao_aplicavel",
                    "consistent": True,
                    "detail": "Requer ao menos um artefato HICG e um artefato HIAT/HIAB no conjunto.",
                }
            )

    if hisi_summaries:
        if hicp_hisi_counts:
            hisi_vals = {(int(s["total_checks"]), int(s["tables_covered_count"])) for _, s in hisi_summaries}
            hicp_vals = {(chk, tbl) for _, chk, tbl in hicp_hisi_counts}
            consistent = len(hisi_vals) == 1 and hisi_vals == hicp_vals
            if not consistent:
                global_errors.append(
                    "Divergência estrutural entre HISI (total_checks/tables_covered_count) e domínio HISI no HICP."
                )
            coverage_checks.append(
                {
                    "check_id": "hisi_vs_hicp_counts",
                    "status": "conciliado" if consistent else "divergente",
                    "consistent": consistent,
                    "detail": (
                        f"HISI={sorted(list(hisi_vals))}, HICP[HISI]={sorted(list(hicp_vals))} "
                        "(tuplas [total_checks, tables_covered_count])."
                    ),
                }
            )
        else:
            coverage_checks.append(
                {
                    "check_id": "hisi_vs_hicp_counts",
                    "status": "nao_aplicavel",
                    "consistent": True,
                    "detail": "Requer ao menos um artefato HISI e um artefato HICP/HIAB no conjunto.",
                }
            )

        if hiat_structural_counts:
            hisi_inv_vals = {
                (
                    int(s["tables_covered_count"]),
                    int(s["total_checks"]),
                    int(s["checks_ok"]),
                    int(s["total_findings_count"]),
                )
                for _, s in hisi_summaries
            }
            hiat_inv_vals = {(tbl, tot, ok, fnd) for _, tbl, tot, ok, fnd in hiat_structural_counts}
            consistent = len(hisi_inv_vals) == 1 and hisi_inv_vals == hiat_inv_vals
            if not consistent:
                global_errors.append(
                    "Divergência entre contagens HISI e invariante HIAT structural_referential_integrity."
                )
            coverage_checks.append(
                {
                    "check_id": "hisi_vs_hiat_structural_invariant",
                    "status": "conciliado" if consistent else "divergente",
                    "consistent": consistent,
                    "detail": (
                        f"HISI={sorted(list(hisi_inv_vals))}, HIAT={sorted(list(hiat_inv_vals))} "
                        "(tuplas [tables_covered_count, total_checks, checks_ok, total_findings_count])."
                    ),
                }
            )
        else:
            coverage_checks.append(
                {
                    "check_id": "hisi_vs_hiat_structural_invariant",
                    "status": "nao_aplicavel",
                    "consistent": True,
                    "detail": "Requer ao menos um artefato HISI e um artefato HIAT/HIAB no conjunto.",
                }
            )

    # 2f. Cross-checks aditivos de auditorias determinísticas de catálogos (emitidos somente quando presentes)
    if ontology_audit_summaries and protocol_audit_summaries:
        ont_prot_vals = {
            (int(s.get("unique_node_ids", -1)), int(s.get("total_indicators", -1)))
            for _, s in ontology_audit_summaries
        }
        prot_vals = {
            (int(s.get("ontology_nodes_indexed", -1)), int(s.get("ontology_indicators_indexed", -1)))
            for _, s in protocol_audit_summaries
        }
        consistent = len(ont_prot_vals) == 1 and ont_prot_vals == prot_vals
        if not consistent:
            global_errors.append(
                "Divergência de contagem ontológica entre auditoria de integridade da ontologia e auditoria de protocolos/indicadores."
            )
        coverage_checks.append(
            {
                "check_id": "ontology_vs_protocol_audit_counts",
                "status": "conciliado" if consistent else "divergente",
                "consistent": consistent,
                "detail": (
                    f"Ontologia={sorted(list(ont_prot_vals))}, Protocolos={sorted(list(prot_vals))} "
                    "(tuplas [unique_node_ids, total_indicators])."
                ),
            }
        )

    if ontology_audit_summaries and reference_audit_summaries:
        ont_src_vals = sorted({int(s.get("total_sources", -1)) for _, s in ontology_audit_summaries})
        ref_src_vals = sorted({int(s.get("ontology_sources_total", -1)) for _, s in reference_audit_summaries})
        consistent = len(ont_src_vals) == 1 and ont_src_vals == ref_src_vals
        if not consistent:
            global_errors.append(
                "Divergência de contagem de fontes entre auditoria da ontologia e auditoria de referências científicas."
            )
        coverage_checks.append(
            {
                "check_id": "ontology_vs_reference_audit_sources",
                "status": "conciliado" if consistent else "divergente",
                "consistent": consistent,
                "detail": (
                    f"Ontologia={ont_src_vals}, Referências={ref_src_vals} "
                    "(valores [total_sources])."
                ),
            }
        )

    if ontology_audit_summaries and auxiliary_audit_summaries:
        ont_aux_vals = sorted({int(s.get("unique_node_ids", -1)) for _, s in ontology_audit_summaries})
        aux_node_vals = sorted({int(s.get("ontology_nodes_indexed", -1)) for _, s in auxiliary_audit_summaries})
        consistent = len(ont_aux_vals) == 1 and ont_aux_vals == aux_node_vals
        if not consistent:
            global_errors.append(
                "Divergência de contagem de nós entre auditoria da ontologia (unique_node_ids) e auditoria de catálogos auxiliares (ontology_nodes_indexed)."
            )
        coverage_checks.append(
            {
                "check_id": "ontology_vs_auxiliary_catalog_nodes",
                "status": "conciliado" if consistent else "divergente",
                "consistent": consistent,
                "detail": (
                    f"Ontologia={ont_aux_vals}, Auxiliares={aux_node_vals} "
                    "(valores [ontology_nodes_indexed])."
                ),
            }
        )

    if ontology_audit_summaries and operational_audit_summaries:
        ont_op_vals = sorted({int(s.get("unique_node_ids", -1)) for _, s in ontology_audit_summaries})
        op_node_vals = sorted({int(s.get("ontology_nodes_indexed", -1)) for _, s in operational_audit_summaries})
        consistent = len(ont_op_vals) == 1 and ont_op_vals == op_node_vals
        if not consistent:
            global_errors.append(
                "Divergência de contagem de nós entre auditoria da ontologia (unique_node_ids) e auditoria de catálogos operacionais (ontology_nodes_indexed)."
            )
        coverage_checks.append(
            {
                "check_id": "ontology_vs_operational_catalog_nodes",
                "status": "conciliado" if consistent else "divergente",
                "consistent": consistent,
                "detail": (
                    f"Ontologia={ont_op_vals}, Catálogos Operacionais={op_node_vals} "
                    "(valores [unique_node_ids vs ontology_nodes_indexed])."
                ),
            }
        )

    if ontology_audit_summaries and hiac_summaries:
        ont_node_vals = sorted({int(s.get("unique_node_ids", -1)) for _, s in ontology_audit_summaries})
        hiac_node_vals = sorted({int(s.get("total_atlas_nodes", -1)) for _, s in hiac_summaries})
        consistent = len(ont_node_vals) == 1 and ont_node_vals == hiac_node_vals
        if not consistent:
            global_errors.append(
                "Divergência de contagem de nós entre auditoria da ontologia (unique_node_ids) e mapa HIAC (total_atlas_nodes)."
            )
        coverage_checks.append(
            {
                "check_id": "ontology_audit_vs_hiac_nodes",
                "status": "conciliado" if consistent else "divergente",
                "consistent": consistent,
                "detail": (
                    f"AuditoriaOntologia={ont_node_vals}, HIAC={hiac_node_vals} "
                    "(valores [total_atlas_nodes])."
                ),
            }
        )

    # 3. Custody ledger inclusion reconciliation
    ledger_canonical_sets.sort(key=lambda item: item[0])
    non_ledger_artifacts = [a for a in artifacts_out if a["artifact_kind"] != "custody_ledger"]
    inclusion_items: list[dict[str, Any]] = []
    covered_count = 0
    missing_count = 0
    for a in non_ledger_artifacts:
        matching = [lbl for lbl, hset in ledger_canonical_sets if a["canonical_sha256"] in hset]
        in_ledger = len(matching) > 0
        if ledger_canonical_sets:
            if in_ledger:
                covered_count += 1
            else:
                missing_count += 1
                global_errors.append(
                    f"Artefato '{a['artifact_label']}' ({a['artifact_kind']}) não encontrado em nenhum livro-razão HIAG fornecido."
                )
        inclusion_items.append(
            {
                "artifact_label": a["artifact_label"],
                "artifact_kind": a["artifact_kind"],
                "canonical_sha256": a["canonical_sha256"],
                "in_ledger": in_ledger,
                "matching_ledgers": matching,
            }
        )

    ledgers_provided = sum(1 for a in artifacts_out if a["artifact_kind"] == "custody_ledger")
    all_covered = (ledgers_provided == 0) or (missing_count == 0 and len(ledger_canonical_sets) == ledgers_provided)
    custody_inclusion = {
        "ledgers_provided": ledgers_provided,
        "non_ledger_artifacts_total": len(non_ledger_artifacts),
        "covered_in_ledger": covered_count,
        "missing_from_ledger": missing_count,
        "all_covered": all_covered,
        "items": inclusion_items,
    }

    total_artifacts = len(artifacts_out)
    valid_artifacts = sum(1 for a in artifacts_out if a["valid"])
    invalid_artifacts = total_artifacts - valid_artifacts
    reconciled_anchors = sum(1 for c in anchor_checks if c["status"] == "conciliado")
    divergent_anchors = sum(1 for c in anchor_checks if c["status"] == "divergente")
    single_source_anchors = sum(1 for c in anchor_checks if c["status"] == "fonte_unica")
    absent_anchors = sum(1 for c in anchor_checks if c["status"] == "ausente")
    divergent_coverage = sum(1 for c in coverage_checks if not c["consistent"])

    for a in artifacts_out:
        if not a["valid"]:
            global_errors.append(
                f"Artefato inválido '{a['artifact_label']}' ({a['artifact_kind']}): {'; '.join(a['errors'])}"
            )
    if not all_zero_pii:
        global_errors.append(
            "Contrato zero-PII violado em ao menos um artefato do conjunto reconciliado."
        )

    reconciliation_valid = (
        invalid_artifacts == 0
        and divergent_anchors == 0
        and divergent_coverage == 0
        and all_covered
        and all_zero_pii
        and len(global_errors) == 0
    )

    summary = {
        "total_artifacts": total_artifacts,
        "valid_artifacts": valid_artifacts,
        "invalid_artifacts": invalid_artifacts,
        "reconciled_anchors": reconciled_anchors,
        "divergent_anchors": divergent_anchors,
        "single_source_anchors": single_source_anchors,
        "absent_anchors": absent_anchors,
        "coverage_checks_divergent": divergent_coverage,
        "all_artifacts_valid": invalid_artifacts == 0,
        "all_anchors_consistent": divergent_anchors == 0,
        "all_coverage_checks_consistent": divergent_coverage == 0,
        "all_zero_pii": all_zero_pii,
        "reconciliation_valid": reconciliation_valid,
    }

    report: dict[str, Any] = {
        "schema": PROVENANCE_RECONCILIATION_SCHEMA,
        "version": PROVENANCE_RECONCILIATION_VERSION,
        "hash_algorithm": "sha256",
        "canonicalization": "rfc8785_sorted_keys_utf8",
        "reconciliation_valid": reconciliation_valid,
        "abstention_statement": PROVENANCE_RECONCILIATION_ABSTENTION_TEXT,
        "private_fields_excluded": list(COMPLIANCE_ATTESTATION_PRIVATE_FIELDS),
        "summary": summary,
        "artifacts": artifacts_out,
        "anchor_checks": anchor_checks,
        "coverage_checks": coverage_checks,
        "custody_inclusion": custody_inclusion,
        "errors": sorted(set(global_errors)),
    }
    report["reconciliation_sha256"] = compute_reconciliation_sha256(report)
    return report


def reconcile_artifact_paths(paths: list[Path]) -> dict[str, Any]:
    if len(paths) < 2:
        raise SnapshotValidationError(
            "Uso inválido de --reconcile-artifacts: informe pelo menos 2 arquivos de artefatos."
        )
    inputs: list[tuple[str, Any]] = []
    zip_paths: dict[int, Path] = {}
    for idx, path in enumerate(paths):
        try:
            raw_bytes = path.read_bytes()
        except OSError as exc:
            raise SnapshotValidationError(f"Não foi possível ler '{path}': {exc}") from exc
        if _is_zip_artifact(path, raw_bytes):
            zip_paths[idx] = path
            inputs.append((path.name, None))
        else:
            try:
                raw_json = json.loads(raw_bytes.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError) as exc:
                raise SnapshotValidationError(f"JSON inválido em '{path}': {exc}") from exc
            inputs.append((path.name, raw_json))
    return reconcile_artifacts(inputs, zip_paths=zip_paths)


def render_reconciliation_html_report(result: dict[str, Any], source_label: str) -> str:
    esc = html.escape
    status_label = "CONCILIADO" if result["reconciliation_valid"] else "DIVERGENTE / INVÁLIDO"
    s = result["summary"]
    art_rows = "".join(
        f"<tr><td>{esc(a['artifact_label'])}</td><td><code>{esc(a['artifact_kind'])}</code></td>"
        f"<td><code>{esc(a['detected_schema'])}</code></td>"
        f"<td class='{'ok' if a['valid'] else 'fail'}'>{'OK' if a['valid'] else 'FALHA'}</td>"
        f"<td><code>{esc(a['canonical_sha256'])}</code></td></tr>"
        for a in result["artifacts"]
    )
    anchor_rows = "".join(
        f"<tr><td><code>{esc(c['anchor_key'])}</code></td><td>{c['sources_checked']}</td>"
        f"<td class='{'ok' if c['consistent'] else 'fail'}'>{esc(c['status'])}</td>"
        f"<td>{'<br>'.join('<code>' + esc(d) + '</code>' for d in c['distinct_digests']) or '—'}</td></tr>"
        for c in result["anchor_checks"]
    )
    cov_rows = "".join(
        f"<tr><td><code>{esc(c['check_id'])}</code></td>"
        f"<td class='{'ok' if c['consistent'] else 'fail'}'>{esc(c['status'])}</td>"
        f"<td>{esc(c['detail'])}</td></tr>"
        for c in result["coverage_checks"]
    )
    ci = result["custody_inclusion"]
    ci_rows = "".join(
        f"<tr><td>{esc(item['artifact_label'])}</td><td><code>{esc(item['artifact_kind'])}</code></td>"
        f"<td>{'Sim (' + esc(', '.join(item['matching_ledgers'])) + ')' if item['in_ledger'] else ('Não' if ci['ledgers_provided'] > 0 else 'Sem livro-razão')}</td>"
        f"<td><code>{esc(item['canonical_sha256'])}</code></td></tr>"
        for item in ci["items"]
    )
    err_html = (
        "<section><h2>Divergências e achados</h2><ul>"
        + "".join(f"<li>{esc(e)}</li>" for e in result["errors"])
        + "</ul></section>"
        if result["errors"]
        else "<section><h2>Divergências e achados</h2><p>Nenhuma divergência detectada entre os artefatos.</p></section>"
    )
    return "\n".join(
        [
            "<!DOCTYPE html>",
            '<html lang="pt-BR">',
            "<head>",
            '<meta charset="utf-8">',
            "<title>HIRS Ultra — Reconciliação Determinística de Proveniência (HIRP)</title>",
            "<style>",
            "body{font-family:system-ui,-apple-system,sans-serif;max-width:1040px;margin:2rem auto;padding:0 1rem;color:#111827;line-height:1.5}",
            "h1,h2{color:#0f172a}table{width:100%;border-collapse:collapse;margin:1rem 0}",
            "th,td{border:1px solid #cbd5e1;padding:0.5rem;text-align:left;word-break:break-word}",
            "th{background:#f1f5f9}code{font-family:ui-monospace,monospace;font-size:0.88em}",
            ".ok{color:#065f46;font-weight:700}.fail{color:#991b1b;font-weight:700}",
            "</style>",
            "</head>",
            "<body>",
            "<h1>HIRS Ultra — Reconciliação Determinística de Proveniência e Cobertura (HIRP)</h1>",
            f"<p><strong>Entradas:</strong> {esc(source_label)} | <strong>Estado:</strong> <span class='{'ok' if result['reconciliation_valid'] else 'fail'}'>{status_label}</span></p>",
            f"<p><strong>reconciliation_sha256:</strong> <code>{esc(result['reconciliation_sha256'])}</code></p>",
            f"<p><strong>Abstenção científica explícita:</strong> {esc(result['abstention_statement'])}</p>",
            f"<p><strong>Resumo factual:</strong> {s['valid_artifacts']}/{s['total_artifacts']} artefatos válidos | {s['reconciled_anchors']} âncoras conciliadas | {s['divergent_anchors']} âncoras divergentes | zero PII: {'sim' if s['all_zero_pii'] else 'não'}.</p>",
            "<section><h2>Artefatos auditados</h2><table><thead><tr><th>Artefato</th><th>Tipo</th><th>Esquema</th><th>Estado</th><th>SHA-256 canônico</th></tr></thead><tbody>"
            + art_rows
            + "</tbody></table></section>",
            "<section><h2>Âncoras criptográficas cruzadas</h2><table><thead><tr><th>Âncora</th><th>Fontes</th><th>Estado</th><th>Digests observados</th></tr></thead><tbody>"
            + anchor_rows
            + "</tbody></table></section>",
            "<section><h2>Checagens de cobertura e alinhamento estrutural</h2><table><thead><tr><th>Checagem</th><th>Estado</th><th>Detalhe factual</th></tr></thead><tbody>"
            + cov_rows
            + "</tbody></table></section>",
            f"<section><h2>Inclusão na cadeia de custódia (HIAG)</h2><p>Livros-razão fornecidos: {ci['ledgers_provided']} | Cobertos: {ci['covered_in_ledger']} | Ausentes: {ci['missing_from_ledger']}</p>"
            + "<table><thead><tr><th>Artefato</th><th>Tipo</th><th>Presente na cadeia</th><th>SHA-256 canônico</th></tr></thead><tbody>"
            + ci_rows
            + "</tbody></table></section>",
            err_html,
            "</body>",
            "</html>",
        ]
    ) + "\n"


def _format_human_reconciliation(result: dict[str, Any], source_label: str) -> str:
    status = "CONCILIADO" if result["reconciliation_valid"] else "DIVERGENTE / INVÁLIDO"
    s = result["summary"]
    lines = [
        f"Reconciliação Determinística de Proveniência (HIRP): {status}",
        f"  Entradas: {source_label}",
        f"  Artefatos: {s['valid_artifacts']}/{s['total_artifacts']} válidos",
        f"  Âncoras SHA-256: {s['reconciled_anchors']} conciliadas, {s['single_source_anchors']} fonte única, {s['divergent_anchors']} divergentes, {s['absent_anchors']} ausentes",
        f"  reconciliation_sha256: {result['reconciliation_sha256']}",
    ]
    if result["errors"]:
        lines.append("  Divergências / Erros:")
        for err in result["errors"]:
            lines.append(f"    - {err}")
    return "\n".join(lines)


CATALOG_AUDIT_SCHEMAS = (
    "hirs-ultra.analysis.ontology-integrity-audit/v1",
    "hirs-ultra.analysis.scientific-reference-audit/v1",
    "hirs-ultra.analysis.protocol-indicator-audit/v1",
    "hirs-ultra.analysis.auxiliary-catalog-audit/v1",
    "hirs-ultra.analysis.operational-catalogs-audit/v1",
    "hirs-ultra.analysis.catalog-governance-summary/v1",
)
CATALOG_AUDIT_VERIFICATION_SCHEMA = "hirs-ultra.analysis.catalog-audit-verification/v1"


def _is_sha256_hex(val: Any) -> bool:
    return isinstance(val, str) and len(val) == 64 and all(c in "0123456789abcdef" for c in val.lower())


def verify_catalog_audit(raw: Any) -> dict[str, Any]:
    """Verifica offline qualquer relatório JSON das auditorias determinísticas de catálogos HIRS."""
    if not isinstance(raw, dict):
        raise SnapshotValidationError("Auditoria de catálogo deve ser um objeto JSON.")
    schema = str(raw.get("schema", "")).strip()
    if schema not in CATALOG_AUDIT_SCHEMAS:
        raise SnapshotValidationError(
            f"Esquema de auditoria de catálogo não suportado: '{schema}'. "
            f"Esperado um de: {', '.join(CATALOG_AUDIT_SCHEMAS)}."
        )
    is_gov_summary = schema == CATALOG_GOVERNANCE_SUMMARY_SCHEMA
    hash_field = "summary_sha256" if is_gov_summary else "audit_sha256"
    declared_sha = str(raw.get(hash_field, "")).strip()
    if not _is_sha256_hex(declared_sha):
        raise SnapshotValidationError(f"Campo '{hash_field}' ausente ou inválido na auditoria de catálogo.")
    payload_without_hash = {k: v for k, v in raw.items() if k != hash_field}
    recomputed_sha = hashlib.sha256(json.dumps(payload_without_hash, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()
    hash_match = recomputed_sha == declared_sha

    abstention = str(raw.get("abstention_statement", "")).strip()
    abstention_present = bool(abstention)
    private_excluded = raw.get("private_fields_excluded")
    required_private = {"personal_entries.narrative", "personal_profile.alias"}
    def _has_forbidden_pii_key(val: Any) -> bool:
        if isinstance(val, dict):
            for k, v in val.items():
                if k in required_private:
                    return True
                if _has_forbidden_pii_key(v):
                    return True
        elif isinstance(val, list):
            return any(_has_forbidden_pii_key(item) for item in val)
        return False
    no_pii_keys = not _has_forbidden_pii_key(raw)
    if schema == ONTOLOGY_INTEGRITY_AUDIT_SCHEMA and private_excluded is None:
        privacy_declared = no_pii_keys
    else:
        privacy_declared = (
            no_pii_keys
            and isinstance(private_excluded, list)
            and required_private.issubset(set(private_excluded))
        )

    summary = raw.get("summary") if isinstance(raw.get("summary"), dict) else {}
    errors: list[str] = []
    if not hash_match:
        errors.append(
            f"Digest {hash_field} divergente: declarado='{declared_sha}', recalculado='{recomputed_sha}'."
        )
    if not abstention_present:
        errors.append("Declaração de abstenção científica ausente.")
    if not privacy_declared:
        errors.append("Exclusão declarada de campos privados (narrative/alias) ausente ou incompleta.")

    governance_structure_ok = True
    if is_gov_summary:
        raw_errors = raw.get("errors")
        structural_valid = bool(summary.get("governance_valid", False))
        structural_errors_count = len(raw_errors) if isinstance(raw_errors, list) else 0
        custody_sha = str(raw.get("custody_ledger_sha256", "")).strip()
        rec_sha = str(raw.get("reconciliation_sha256", "")).strip()
        audits_list = raw.get("audits")
        cross_checks = raw.get("cross_checks")
        if not _is_sha256_hex(custody_sha):
            governance_structure_ok = False
            errors.append("Campo 'custody_ledger_sha256' ausente ou inválido no resumo de governança.")
        if not _is_sha256_hex(rec_sha):
            governance_structure_ok = False
            errors.append("Campo 'reconciliation_sha256' ausente ou inválido no resumo de governança.")
        if not isinstance(audits_list, list) or len(audits_list) == 0:
            governance_structure_ok = False
            errors.append("Lista 'audits' ausente ou vazia no resumo de governança.")
        else:
            for idx, entry in enumerate(audits_list):
                if not isinstance(entry, dict) or not _is_sha256_hex(entry.get("audit_sha256")):
                    governance_structure_ok = False
                    errors.append(f"Entrada audits[{idx}] com 'audit_sha256' inválido no resumo de governança.")
        if not isinstance(cross_checks, list):
            governance_structure_ok = False
            errors.append("Lista 'cross_checks' ausente no resumo de governança.")
    else:
        structural_valid = bool(summary.get("structural_integrity_valid", False))
        structural_errors_count = int(summary.get("structural_errors_count", 0))

    valid = hash_match and abstention_present and privacy_declared and governance_structure_ok
    result: dict[str, Any] = {
        "schema": CATALOG_AUDIT_VERIFICATION_SCHEMA,
        "version": "1.0.0",
        "detected_schema": schema,
        "catalog_audit_valid": valid,
        "hash_match": hash_match,
        "declared_audit_sha256": declared_sha,
        "recomputed_audit_sha256": recomputed_sha,
        "structural_integrity_valid": structural_valid,
        "structural_errors_count": structural_errors_count,
        "abstention_present": abstention_present,
        "privacy_hygiene_ok": privacy_declared,
        "private_fields_excluded": sorted(required_private),
        "abstention_statement": (
            "Verificação criptográfica offline (SHA-256 canônico RFC 8785) de auditoria "
            "determinística de catálogo. Estritamente descritiva; não gera escores, "
            "rankings ou inferência clínica."
        ),
        "errors": errors,
    }
    result["verification_sha256"] = hashlib.sha256(json.dumps(result, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()
    return result


def render_catalog_audit_verification_html(result: dict[str, Any], source_label: str) -> str:
    esc = html.escape
    status_txt = "VÁLIDO" if result["catalog_audit_valid"] else "INVÁLIDO / ADULTERADO"
    err_items = "".join(f"<li>{esc(e)}</li>" for e in result["errors"]) or "<li>Nenhuma divergência detectada.</li>"
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Verificação Offline de Auditoria de Catálogo — HIRS Ultra</title>
<style>
  body {{ font-family: system-ui, -apple-system, sans-serif; margin: 1.5rem; color: #1b2430; background: #fff; line-height: 1.5; }}
  .box {{ border: 1px solid #d9e2ec; border-radius: 8px; padding: 1rem; margin: 1rem 0; background: #f8fafc; }}
  .ok {{ color: #166534; font-weight: 600; }}
  .fail {{ color: #991b1b; font-weight: 600; }}
  code {{ font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.88em; word-break: break-all; }}
</style>
</head>
<body>
<h1>Verificação Offline de Auditoria de Catálogo (HIRS Ultra)</h1>
<div class="box">
  <p><strong>Arquivo:</strong> <code>{esc(source_label)}</code></p>
  <p><strong>Esquema auditado:</strong> <code>{esc(result['detected_schema'])}</code></p>
  <p><strong>Resultado criptográfico:</strong> <span class="{'ok' if result['catalog_audit_valid'] else 'fail'}">{esc(status_txt)}</span></p>
  <p><strong>SHA-256 declarado:</strong> <code>{esc(result['declared_audit_sha256'])}</code></p>
  <p><strong>SHA-256 recalculado:</strong> <code>{esc(result['recomputed_audit_sha256'])}</code></p>
  <p><strong>Integridade estrutural reportada:</strong> {'Íntegro' if result['structural_integrity_valid'] else 'Com erros'} ({result['structural_errors_count']} erros)</p>
  <p><strong>Abstenção:</strong> {esc(result['abstention_statement'])}</p>
</div>
<h2>Observações de verificação</h2>
<ul>{err_items}</ul>
</body>
</html>
"""


def _format_human_catalog_audit_verification(result: dict[str, Any], source_label: str) -> str:
    status = "VÁLIDO" if result["catalog_audit_valid"] else "INVÁLIDO"
    return (
        f"Verificação de auditoria de catálogo ({source_label}): {status} | "
        f"esquema={result['detected_schema']} | hash_match={result['hash_match']} | "
        f"erros_estruturais={result['structural_errors_count']} | "
        f"audit_sha256={result['recomputed_audit_sha256']}"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Verificador offline independente de integridade SHA-256 e diff estrutural "
            "para snapshots do dossiê consolidado do HIRS Ultra."
        )
    )
    parser.add_argument(
        "snapshot",
        type=Path,
        nargs="?",
        default=None,
        help="Caminho para o arquivo JSON do dossiê consolidado ou manifesto arquivável.",
    )
    parser.add_argument(
        "--diff",
        type=Path,
        nargs="+",
        default=None,
        metavar="SNAPSHOT",
        help=(
            "Compara dois snapshots completamente offline. Aceita tanto "
            "'snapshot_a.json --diff snapshot_b.json' quanto '--diff snapshot_a.json snapshot_b.json'."
        ),
    )
    parser.add_argument(
        "--series",
        type=Path,
        nargs="+",
        default=None,
        metavar="SNAPSHOT",
        help=(
            "Audita descritivamente uma série de 2 ou mais snapshots JSON (esquemas HICP API/UI "
            "e HIAE manifesto/pacote podem ser misturados), ordenada por snapshot_generated_at."
        ),
    )
    parser.add_argument(
        "--verify-bundle",
        type=Path,
        default=None,
        metavar="BUNDLE_JSON",
        help="Verifica offline um pacote portátil de reprodutibilidade científica (HIAB).",
    )
    parser.add_argument(
        "--export-zip",
        type=Path,
        nargs=2,
        default=None,
        metavar=("BUNDLE_JSON", "OUT_ZIP"),
        help="Verifica o pacote HIAB e exporta um arquivo ZIP determinístico com SHA256SUMS.txt e relatório HTML.",
    )
    parser.add_argument(
        "--verify-zip",
        type=Path,
        default=None,
        metavar="ARCHIVE_ZIP",
        help="Verifica offline todas as entradas, SHA256SUMS.txt e bundle.json de um arquivo ZIP HIAB.",
    )
    parser.add_argument(
        "--batch-audit",
        type=Path,
        nargs="+",
        default=None,
        metavar="ARTIFACT",
        help="Audita em lote 1+ artefatos HIRS Ultra (HICP, HIAE, HIAB JSON ou HIAB ZIP) e emite cadeia de custódia encadeada (HIAG).",
    )
    parser.add_argument(
        "--verify-ledger",
        type=Path,
        default=None,
        metavar="LEDGER_JSON",
        help="Verifica offline um livro-razão de cadeia de custódia (hirs-ultra.analysis.custody-ledger/v1).",
    )
    parser.add_argument(
        "--append-ledger",
        type=Path,
        nargs="+",
        default=None,
        metavar="PATH",
        help="Verifica um livro-razão base HIAG/HIAL e anexa 1+ novos artefatos à cadeia sem quebrar a gênesis: '--append-ledger base_ledger.json artefato1.json [artefato2.json ...]'.",
    )
    parser.add_argument(
        "--compare-ledgers",
        type=Path,
        nargs=2,
        default=None,
        metavar=("LEDGER_A", "LEDGER_B"),
        help="Compara offline e descritivamente dois livros-razão de custódia (hirs-ultra.analysis.custody-ledger/v1) após verificar ambos (HICL).",
    )
    parser.add_argument(
        "--verify-attestation",
        type=Path,
        default=None,
        metavar="ATTESTATION_JSON",
        help="Verifica offline um atestado descritivo de conformidade científica (hirs-ultra.analysis.compliance-attestation/v1).",
    )
    parser.add_argument(
        "--verify-atlas-coverage",
        type=Path,
        default=None,
        metavar="ATLAS_COVERAGE_JSON",
        help="Verifica offline um mapa descritivo de cobertura ontológica Atlas ↔ 12 domínios (hirs-ultra.evidence.atlas-domain-coverage/v1).",
    )
    parser.add_argument(
        "--verify-consent-governance",
        type=Path,
        default=None,
        metavar="HICG_JSON",
        help="Verifica offline um artefato HICG (hirs-ultra.evidence.consent-governance-audit/v1).",
    )
    parser.add_argument(
        "--verify-structural-integrity",
        type=Path,
        default=None,
        metavar="HISI_JSON",
        help="Verifica offline um artefato HISI (hirs-ultra.evidence.structural-integrity-audit/v1).",
    )
    parser.add_argument(
        "--verify-catalog-audit",
        type=Path,
        default=None,
        metavar="CATALOG_AUDIT_JSON",
        help="Verifica offline um JSON de auditoria determinística de catálogo (ontologia, referências científicas ou protocolos/indicadores).",
    )
    parser.add_argument(
        "--reconcile-artifacts",
        type=Path,
        nargs="+",
        default=None,
        metavar="ARTIFACT",
        help="Reconcilia determinísticamente proveniência SHA-256, cobertura e custódia entre 2+ artefatos HIRS Ultra (HICP, HIAE, HIAB JSON/ZIP, HIAT, HIAC, HIAG).",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emite resultado estruturado em JSON.",
    )
    parser.add_argument(
        "--html-report",
        type=Path,
        default=None,
        metavar="REPORT_HTML",
        help="Grava um relatório arquivável ou de diff imprimível autocontido em HTML (zero recursos externos).",
    )
    args = parser.parse_args(argv)

    try:
        special_modes = sum(
            1
            for flag in (
                args.verify_bundle,
                args.export_zip,
                args.verify_zip,
                args.batch_audit,
                args.append_ledger,
                args.verify_ledger,
                args.compare_ledgers,
                args.verify_attestation,
                args.verify_atlas_coverage,
                args.verify_consent_governance,
                args.verify_structural_integrity,
                args.verify_catalog_audit,
                args.reconcile_artifacts,
            )
            if flag is not None
        )
        if special_modes > 1 or (
            special_modes == 1 and (args.series is not None or args.diff is not None or args.snapshot is not None)
        ):
            raise SnapshotValidationError(
                "Modos --verify-bundle, --export-zip, --verify-zip, --batch-audit, --append-ledger, --verify-ledger, --compare-ledgers, --verify-attestation, --verify-atlas-coverage e --reconcile-artifacts são mutuamente exclusivos entre si e com outros modos."
            )

        if args.verify_catalog_audit is not None:
            raw_cat = _load_json_file(args.verify_catalog_audit)
            result = verify_catalog_audit(raw_cat)
            ok = bool(result["catalog_audit_valid"])
            if args.html_report is not None:
                html_content = render_catalog_audit_verification_html(
                    result, str(args.verify_catalog_audit)
                )
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML de verificação de catálogo em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_catalog_audit_verification(result, str(args.verify_catalog_audit)))
            return 0 if ok else 1

        if args.verify_atlas_coverage is not None:
            raw_hiac = _load_json_file(args.verify_atlas_coverage)
            result = verify_atlas_domain_coverage(raw_hiac)
            ok = bool(result["atlas_coverage_valid"])
            if args.html_report is not None:
                html_content = render_atlas_coverage_html_report(
                    result, str(args.verify_atlas_coverage)
                )
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML HIAC em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_atlas_coverage(result, str(args.verify_atlas_coverage)))
            return 0 if ok else 1

        if args.verify_consent_governance is not None:
            raw_hicg = _load_json_file(args.verify_consent_governance)
            result = verify_consent_governance_audit(raw_hicg)
            ok = bool(result["governance_valid"])
            if args.html_report is not None:
                html_content = render_consent_governance_html_report(
                    result, str(args.verify_consent_governance)
                )
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML HICG em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_consent_governance(result, str(args.verify_consent_governance)))
            return 0 if ok else 1

        if args.verify_structural_integrity is not None:
            raw_hisi = _load_json_file(args.verify_structural_integrity)
            result = verify_structural_integrity_audit(raw_hisi)
            ok = bool(result["structural_integrity_valid"])
            if args.html_report is not None:
                html_content = render_structural_integrity_html_report(
                    result, str(args.verify_structural_integrity)
                )
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML HISI em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_structural_integrity(result, str(args.verify_structural_integrity)))
            return 0 if ok else 1

        if args.reconcile_artifacts is not None:
            result = reconcile_artifact_paths(args.reconcile_artifacts)
            ok = bool(result["reconciliation_valid"])
            source_label = ", ".join(p.name for p in args.reconcile_artifacts)
            if args.html_report is not None:
                html_content = render_reconciliation_html_report(result, source_label)
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML de reconciliação em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_reconciliation(result, source_label))
            return 0 if ok else 1

        if args.verify_attestation is not None:
            raw_att = _load_json_file(args.verify_attestation)
            result = verify_compliance_attestation(raw_att)
            ok = bool(result["attestation_valid"])
            if args.html_report is not None:
                html_content = render_attestation_html_report(
                    result, str(args.verify_attestation)
                )
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML do atestado em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_attestation(result, str(args.verify_attestation)))
            return 0 if ok else 1

        if args.batch_audit is not None:
            ledger = audit_custody_batch(args.batch_audit)
            ok = bool(ledger["summary"]["all_artifacts_valid"])
            if args.html_report is not None:
                html_content = render_custody_ledger_html_report(
                    ledger, ", ".join(p.name for p in args.batch_audit)
                )
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML da cadeia em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(ledger, ensure_ascii=False, indent=2))
            else:
                print(_format_human_custody_ledger(ledger))
            return 0 if ok else 1

        if args.append_ledger is not None:
            if len(args.append_ledger) < 2:
                raise SnapshotValidationError(
                    "Uso inválido de --append-ledger. Informe '--append-ledger base_ledger.json artefato1.json [artefato2.json ...]'."
                )
            base_ledger_path = args.append_ledger[0]
            new_artifact_paths = args.append_ledger[1:]
            try:
                ledger = append_custody_ledger(base_ledger_path, new_artifact_paths)
            except CustodyBaseLedgerTamperedError as exc:
                print(f"Erro: {exc}", file=sys.stderr)
                return 1
            ok = bool(ledger["summary"]["all_artifacts_valid"])
            if args.html_report is not None:
                source_label = f"{base_ledger_path.name} + " + ", ".join(
                    p.name for p in new_artifact_paths
                )
                html_content = render_custody_ledger_html_report(ledger, source_label)
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML da cadeia estendida em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(ledger, ensure_ascii=False, indent=2))
            else:
                print(_format_human_custody_ledger(ledger))
            return 0 if ok else 1

        if args.compare_ledgers is not None:
            path_a, path_b = args.compare_ledgers
            result = compare_custody_ledgers(
                _load_json_file(path_a), path_a.name, _load_json_file(path_b), path_b.name
            )
            ok = bool(result["both_ledgers_valid"])
            if args.html_report is not None:
                html_content = render_custody_comparison_html_report(result)
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML da comparação de livros-razão em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_custody_comparison(result))
            return 0 if ok else 1

        if args.verify_ledger is not None:
            raw_ledger = _load_json_file(args.verify_ledger)
            result = verify_custody_ledger(raw_ledger)
            ok = bool(result["ledger_valid"])
            if args.html_report is not None:
                html_content = render_custody_verification_html_report(
                    result, str(args.verify_ledger)
                )
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML de verificação do livro-razão em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_custody_verification(result, str(args.verify_ledger)))
            return 0 if ok else 1

        if args.verify_bundle is not None:
            raw_bundle = _load_json_file(args.verify_bundle)
            result = verify_reproducibility_bundle(raw_bundle)
            ok = result["bundle_valid"]
            if args.html_report is not None:
                html_content = render_bundle_html_report(result, str(args.verify_bundle))
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML do pacote em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_bundle(result, str(args.verify_bundle)))
            return 0 if ok else 1

        if args.export_zip is not None:
            bundle_path, out_zip = args.export_zip
            ok, result = export_reproducibility_zip(bundle_path, out_zip)
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            elif ok:
                print(f"ZIP determinístico gravado em: {out_zip} (bundle_sha256={result['bundle_sha256']})")
            else:
                print(_format_human_bundle(result, str(bundle_path)))
            return 0 if ok else 1

        if args.verify_zip is not None:
            result = verify_reproducibility_zip(args.verify_zip)
            ok = result["archive_valid"]
            if args.html_report is not None:
                html_content = render_bundle_html_report(result, str(args.verify_zip))
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML do ZIP em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_bundle(result, str(args.verify_zip)))
            return 0 if ok else 1

        if args.series is not None:
            if args.diff is not None or args.snapshot is not None:
                raise SnapshotValidationError(
                    "Uso inválido de --series. Informe apenas '--series s1.json s2.json [s3.json ...]'."
                )
            if len(args.series) < 2:
                raise SnapshotValidationError(
                    "A auditoria de série (--series) requer ao menos 2 caminhos de snapshots JSON."
                )
            entries = [(str(path), _load_json_file(path)) for path in args.series]
            result = audit_snapshot_series(entries)
            ok = result["all_snapshots_valid"]
            if args.html_report is not None:
                html_content = render_series_html_report(result)
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML de série em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_series(result))
            return 0 if ok else 1

        if args.diff is not None:
            if len(args.diff) == 1 and args.snapshot is not None:
                path_a = args.snapshot
                path_b = args.diff[0]
            elif len(args.diff) == 2 and args.snapshot is None:
                path_a = args.diff[0]
                path_b = args.diff[1]
            else:
                raise SnapshotValidationError(
                    "Uso inválido de --diff. Informe 'snapshot_a.json --diff snapshot_b.json' "
                    "ou '--diff snapshot_a.json snapshot_b.json'."
                )
            raw_a = _load_json_file(path_a)
            raw_b = _load_json_file(path_b)
            result = compare_snapshots(raw_a, raw_b)
            ok = result["both_self_integrity_valid"]
            if args.html_report is not None:
                html_content = render_diff_html_report(result, str(path_a), str(path_b))
                try:
                    args.html_report.parent.mkdir(parents=True, exist_ok=True)
                    args.html_report.write_text(html_content, encoding="utf-8")
                except OSError as exc:
                    raise SnapshotValidationError(
                        f"Não foi possível gravar relatório HTML de diff em '{args.html_report}': {exc}"
                    ) from exc
            if args.json:
                print(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                print(_format_human_diff(result, str(path_a), str(path_b)))
            return 0 if ok else 1

        if args.snapshot is None:
            raise SnapshotValidationError("Informe o caminho do snapshot JSON ou utilize --diff A.json B.json.")
        raw_a = _load_json_file(args.snapshot)

        result = verify_snapshot(raw_a)
        ok = result["self_integrity_valid"]
        if args.html_report is not None:
            html_content = render_html_report(result, str(args.snapshot))
            try:
                args.html_report.parent.mkdir(parents=True, exist_ok=True)
                args.html_report.write_text(html_content, encoding="utf-8")
            except OSError as exc:
                raise SnapshotValidationError(
                    f"Não foi possível gravar relatório HTML em '{args.html_report}': {exc}"
                ) from exc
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
