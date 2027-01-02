"""Testes unitários e de paridade criptográfica Rust <-> Python para o verificador offline (HIVO)."""

from __future__ import annotations

import copy
import contextlib
import copy
import io
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import scripts.verify_consolidated_dossier as verifier

from scripts.verify_consolidated_dossier import (
    API_SCHEMA,
    CLI_OUTPUT_SCHEMA,
    UI_BUNDLE_SCHEMA,
    SnapshotValidationError,
    SERIES_AUDIT_SCHEMA,
    audit_snapshot_series,
    compare_snapshots,
    compute_domain_sha256,
    compute_master_sha256,
    verify_snapshot,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
CLI_SCRIPT = REPO_ROOT / "scripts" / "verify_consolidated_dossier.py"

# Vetores canônicos validados simultaneamente no teste Rust:
# server/src/storage/evidence.rs::provenance_hash_tests::consolidated_dossier_canonical_hash_vector_matches_python_verifier
RUST_VECTOR_D1_SHA256 = "29cda10167d344e21653529f64d82f252f582ea6a9d425c171bb092b6abff447"
RUST_VECTOR_D2_SHA256 = "3a27f705970c8af517efb61713ce32763bd5c515bf4aa47be674e3493f556297"
RUST_VECTOR_D3_SHA256 = "66ff883be940cd0193f2e321d5638e67a88e182370b3daebcc089bd00450dd91"
RUST_VECTOR_D4_SHA256 = "c0d98a4845660a6bae42cfcb9a930dedace612e4568518038dabda991d35b443"
RUST_VECTOR_D5_SHA256 = "297044ad7eafdd46ac37a135182e79880b6cb3fc6cafacc943c6be951fcbb108"
RUST_VECTOR_MASTER_SHA256 = "bae66db77ba2171b6fc588dd16ee5f931e0dc127de97f6861472a45a160ea9bc"
RUST_VECTOR_MANIFEST_SHA256 = "fa7c440577f807ce4a3b8cd231340a3ee78a348de242dd50730bf9c4792b5cbd"


def build_canonical_api_snapshot() -> dict:
    d1 = {
        "domain_key": "registros-pessoais",
        "phase_code": "HIPN",
        "label": "Registros pessoais e autorreflexões",
        "section_anchor": "#registros-pessoais",
        "tables": ["personal_entries"],
        "record_count": 2,
        "evidence_link_count": 1,
        "revoked_or_inactive_count": 0,
        "earliest_recorded_at": "2026-12-20T10:00:00Z",
        "latest_recorded_at": "2026-12-21T15:30:00Z",
        "has_records": True,
        "redacted_fields": ["personal_entries.narrative", "personal_profile.alias"],
        "source_audit_sha256": None,
        "domain_sha256": RUST_VECTOR_D1_SHA256,
    }
    d2 = {
        "domain_key": "governanca-consentimento",
        "phase_code": "HICG",
        "label": "Governança de consentimento e revogações",
        "section_anchor": "#governanca-consentimento",
        "tables": ["consent_events"],
        "record_count": 1,
        "evidence_link_count": 0,
        "revoked_or_inactive_count": 0,
        "earliest_recorded_at": "2026-12-20T09:00:00Z",
        "latest_recorded_at": None,
        "has_records": True,
        "redacted_fields": ["personal_profile.alias"],
        "source_audit_sha256": "a" * 64,
        "domain_sha256": RUST_VECTOR_D2_SHA256,
    }
    d3 = {
        "domain_key": "integridade-estrutural",
        "phase_code": "HISI",
        "label": "Integridade estrutural, proveniência referencial e coerência temporal",
        "section_anchor": "integridade-estrutural",
        "tables": [
            "consent_events",
            "digital_sources",
            "evidence_links",
            "hmaa_drafts",
            "hmaa_events",
            "hmaa_plan",
            "hmaa_sessions",
            "personal_entries",
            "personal_profile",
            "professional_results",
            "research_sessions",
            "runs",
        ],
        "record_count": 12,
        "evidence_link_count": 1,
        "revoked_or_inactive_count": 0,
        "earliest_recorded_at": None,
        "latest_recorded_at": None,
        "has_records": True,
        "redacted_fields": ["personal_entries.narrative", "personal_profile.alias"],
        "source_audit_sha256": "b" * 64,
        "domain_sha256": RUST_VECTOR_D3_SHA256,
    }
    d4 = {
        "domain_key": "cobertura-atlas-dominios",
        "phase_code": "HIAC",
        "label": "Mapa descritivo de cobertura ontológica Atlas ↔ 12 domínios",
        "section_anchor": "cobertura-atlas-dominios",
        "tables": ["evidence_links"],
        "record_count": 4509,
        "evidence_link_count": 1,
        "revoked_or_inactive_count": 0,
        "earliest_recorded_at": "2026-12-20T10:00:00Z",
        "latest_recorded_at": "2026-12-21T15:30:00Z",
        "has_records": True,
        "redacted_fields": ["personal_entries.narrative", "personal_profile.alias"],
        "source_audit_sha256": "c" * 64,
        "domain_sha256": RUST_VECTOR_D4_SHA256,
    }
    d5 = {
        "domain_key": "conformidade-cientifica",
        "phase_code": "HIAT",
        "label": "Atestado descritivo de conformidade científica",
        "section_anchor": "conformidade-cientifica",
        "tables": [
            "consent_events",
            "digital_sources",
            "evidence_links",
            "hmaa_drafts",
            "hmaa_events",
            "hmaa_plan",
            "hmaa_sessions",
            "personal_entries",
            "personal_profile",
            "professional_results",
            "research_sessions",
            "runs",
        ],
        "record_count": 7,
        "evidence_link_count": 6,
        "revoked_or_inactive_count": 0,
        "earliest_recorded_at": None,
        "latest_recorded_at": None,
        "has_records": True,
        "redacted_fields": ["personal_entries.narrative", "personal_profile.alias"],
        "source_audit_sha256": "d" * 64,
        "domain_sha256": RUST_VECTOR_D5_SHA256,
    }
    return {
        "version": "1.0.0",
        "schema": API_SCHEMA,
        "ontology_release": "2026.1",
        "generated_at": "2026-12-27T16:00:00Z",
        "total_domains": 5,
        "populated_domains": 5,
        "empty_domains": 0,
        "total_table_rows": 3,
        "table_counts": [
            {"table_name": "consent_events", "row_count": 1},
            {"table_name": "personal_entries", "row_count": 2},
        ],
        "integrity_hygiene": {
            "active_consent_events": 1,
            "revoked_consent_events": 0,
            "evidence_links_total": 1,
            "orphan_evidence_links_count": 0,
            "personal_entries_narrative_exposed": False,
            "personal_profile_alias_exposed": False,
        },
        "domains": [d1, d2, d3, d4, d5],
        "master_sha256": RUST_VECTOR_MASTER_SHA256,
        "abstention": "Abstenção descritiva sintética.",
    }


def resign_snapshot(snap: dict) -> dict:
    """Recalcula todos os hashes de um snapshot sintético para gerar um segundo estado válido."""
    cloned = copy.deepcopy(snap)
    recomputed_pairs = []
    for d in cloned["domains"]:
        digest = compute_domain_sha256(d)
        d["domain_sha256"] = digest
        recomputed_pairs.append((d["domain_key"], digest))
    master = compute_master_sha256(
        recomputed_pairs, cloned["table_counts"], cloned["integrity_hygiene"]
    )
    if cloned["schema"] == UI_BUNDLE_SCHEMA and "provenance" in cloned:
        cloned["provenance"]["master_sha256"] = master
    else:
        cloned["master_sha256"] = master
    return cloned


class VerifyConsolidatedDossierTests(unittest.TestCase):
    def test_exact_rust_python_sha256_parity_api_payload(self) -> None:
        snap = build_canonical_api_snapshot()
        res = verify_snapshot(snap)
        self.assertEqual(res["schema"], CLI_OUTPUT_SCHEMA)
        self.assertTrue(res["self_integrity_valid"])
        self.assertTrue(res["master_sha256_valid"])
        self.assertTrue(res["all_domain_hashes_valid"])
        self.assertTrue(res["privacy_guards_intact"])
        self.assertEqual(res["recomputed_master_sha256"], RUST_VECTOR_MASTER_SHA256)
        self.assertEqual(res["domains"][0]["recomputed_domain_sha256"], RUST_VECTOR_D1_SHA256)
        self.assertEqual(res["domains"][1]["recomputed_domain_sha256"], RUST_VECTOR_D2_SHA256)
        self.assertEqual(res["domains"][2]["recomputed_domain_sha256"], RUST_VECTOR_D3_SHA256)

    def test_valid_ui_exported_bundle_payload(self) -> None:
        api_snap = build_canonical_api_snapshot()
        bundle = {
            "schema": UI_BUNDLE_SCHEMA,
            "exported_at": "2026-12-27T16:10:00Z",
            "provenance": {
                "endpoint": "/api/personal/evidence/consolidated-dossier",
                "source_schema": API_SCHEMA,
                "master_sha256": api_snap["master_sha256"],
                "generated_at": api_snap["generated_at"],
            },
            "integrity_hygiene": api_snap["integrity_hygiene"],
            "table_counts": api_snap["table_counts"],
            "domains": api_snap["domains"],
        }
        res = verify_snapshot(bundle)
        self.assertTrue(res["self_integrity_valid"])
        self.assertEqual(res["snapshot_schema"], UI_BUNDLE_SCHEMA)
        self.assertEqual(res["recomputed_master_sha256"], RUST_VECTOR_MASTER_SHA256)

    def test_detects_tampered_record_count(self) -> None:
        snap = build_canonical_api_snapshot()
        snap["domains"][0]["record_count"] = 999
        res = verify_snapshot(snap)
        self.assertFalse(res["self_integrity_valid"])
        self.assertFalse(res["all_domain_hashes_valid"])
        self.assertFalse(res["master_sha256_valid"])
        self.assertFalse(res["domains"][0]["domain_sha256_valid"])
        self.assertTrue(res["domains"][1]["domain_sha256_valid"])

    def test_detects_tampered_master_sha256(self) -> None:
        snap = build_canonical_api_snapshot()
        snap["master_sha256"] = "0" * 64
        res = verify_snapshot(snap)
        self.assertFalse(res["self_integrity_valid"])
        self.assertTrue(res["all_domain_hashes_valid"])
        self.assertFalse(res["master_sha256_valid"])

    def test_detects_tampered_source_audit_sha256(self) -> None:
        snap = build_canonical_api_snapshot()
        snap["domains"][1]["source_audit_sha256"] = "c" * 64
        res = verify_snapshot(snap)
        self.assertFalse(res["self_integrity_valid"])
        self.assertFalse(res["domains"][1]["domain_sha256_valid"])
        self.assertFalse(res["master_sha256_valid"])

        snap_hisi = build_canonical_api_snapshot()
        snap_hisi["domains"][2]["source_audit_sha256"] = "d" * 64
        res_hisi = verify_snapshot(snap_hisi)
        self.assertFalse(res_hisi["self_integrity_valid"])
        self.assertFalse(res_hisi["domains"][2]["domain_sha256_valid"])
        self.assertFalse(res_hisi["master_sha256_valid"])

        snap_hiac = build_canonical_api_snapshot()
        snap_hiac["domains"][3]["source_audit_sha256"] = "f" * 64
        res_hiac = verify_snapshot(snap_hiac)
        self.assertFalse(res_hiac["self_integrity_valid"])
        self.assertFalse(res_hiac["domains"][3]["domain_sha256_valid"])
        self.assertFalse(res_hiac["master_sha256_valid"])

        snap_hiat = build_canonical_api_snapshot()
        snap_hiat["domains"][4]["source_audit_sha256"] = "f" * 64
        res_hiat = verify_snapshot(snap_hiat)
        self.assertFalse(res_hiat["self_integrity_valid"])
        self.assertFalse(res_hiat["domains"][4]["domain_sha256_valid"])
        self.assertFalse(res_hiat["master_sha256_valid"])

    def test_detects_duplicate_domain_key(self) -> None:
        snap = build_canonical_api_snapshot()
        snap["domains"].append(copy.deepcopy(snap["domains"][0]))
        res = verify_snapshot(snap)
        self.assertFalse(res["self_integrity_valid"])
        self.assertEqual(res["duplicate_domain_keys"], ["registros-pessoais"])

    def test_detects_privacy_hygiene_violation(self) -> None:
        snap = build_canonical_api_snapshot()
        snap["integrity_hygiene"]["personal_entries_narrative_exposed"] = True
        snap = resign_snapshot(snap)
        res = verify_snapshot(snap)
        self.assertTrue(res["master_sha256_valid"])
        self.assertFalse(res["privacy_guards_intact"])
        self.assertFalse(res["self_integrity_valid"])

    def test_rejects_unsupported_schema(self) -> None:
        snap = build_canonical_api_snapshot()
        snap["schema"] = "hirs-ultra.unknown/v99"
        with self.assertRaises(SnapshotValidationError):
            verify_snapshot(snap)

    def test_diff_identical_and_modified_snapshots(self) -> None:
        snap_a = build_canonical_api_snapshot()
        same_diff = compare_snapshots(snap_a, copy.deepcopy(snap_a))
        self.assertTrue(same_diff["both_self_integrity_valid"])
        self.assertTrue(same_diff["master_sha256_identical"])
        self.assertEqual(same_diff["domains_unchanged_count"], 5)
        self.assertEqual(same_diff["domains_modified_count"], 0)
        self.assertEqual(same_diff["tables_modified_count"], 0)

        snap_b = copy.deepcopy(snap_a)
        snap_b["domains"][0]["record_count"] = 5
        snap_b["domains"][0]["evidence_link_count"] = 3
        snap_b["domains"][2]["source_audit_sha256"] = "e" * 64
        snap_b["domains"][3]["source_audit_sha256"] = "f" * 64
        snap_b["domains"][3]["evidence_link_count"] = 3
        snap_b["domains"][4]["source_audit_sha256"] = "e" * 64
        snap_b["domains"][4]["revoked_or_inactive_count"] = 1
        snap_b["table_counts"][1]["row_count"] = 5
        snap_b["integrity_hygiene"]["evidence_links_total"] = 3
        snap_b = resign_snapshot(snap_b)

        mod_diff = compare_snapshots(snap_a, snap_b)
        self.assertTrue(mod_diff["both_self_integrity_valid"])
        self.assertFalse(mod_diff["master_sha256_identical"])
        self.assertEqual(mod_diff["domains_unchanged_count"], 1)
        self.assertEqual(mod_diff["domains_modified_count"], 4)
        hisi_diff = next(d for d in mod_diff["domain_diffs"] if d["domain_key"] == "integridade-estrutural")
        self.assertEqual(hisi_diff["status"], "modified")
        self.assertTrue(hisi_diff["source_audit_sha256_changed"])
        hiac_diff = next(d for d in mod_diff["domain_diffs"] if d["domain_key"] == "cobertura-atlas-dominios")
        self.assertEqual(hiac_diff["status"], "modified")
        self.assertTrue(hiac_diff["source_audit_sha256_changed"])
        self.assertEqual(hiac_diff["evidence_link_count_delta"], 2)
        hiat_diff = next(d for d in mod_diff["domain_diffs"] if d["domain_key"] == "conformidade-cientifica")
        self.assertEqual(hiat_diff["status"], "modified")
        self.assertTrue(hiat_diff["source_audit_sha256_changed"])
        self.assertEqual(hiat_diff["revoked_or_inactive_count_delta"], 1)
        self.assertEqual(mod_diff["tables_modified_count"], 1)
        hipn = next(d for d in mod_diff["domain_diffs"] if d["domain_key"] == "registros-pessoais")
        self.assertEqual(hipn["status"], "modified")
        self.assertEqual(hipn["record_count_delta"], 3)
        self.assertEqual(hipn["evidence_link_count_delta"], 2)
        pe_table = next(t for t in mod_diff["table_diffs"] if t["table_name"] == "personal_entries")
        self.assertEqual(pe_table["row_delta"], 3)
        self.assertEqual(mod_diff["hygiene_diff"]["evidence_links_total_delta"], 2)

    def test_cli_exit_codes_and_json_output(self) -> None:
        snap_a = build_canonical_api_snapshot()
        snap_tampered = copy.deepcopy(snap_a)
        snap_tampered["domains"][0]["record_count"] = 42

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            valid_path = tmp / "valid.json"
            tampered_path = tmp / "tampered.json"
            malformed_path = tmp / "malformed.json"
            valid_path.write_text(json.dumps(snap_a, ensure_ascii=False), encoding="utf-8")
            tampered_path.write_text(json.dumps(snap_tampered, ensure_ascii=False), encoding="utf-8")
            malformed_path.write_text("{not valid json", encoding="utf-8")

            # Exit code 0 (valid + --json)
            p_ok = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), str(valid_path), "--json"],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(p_ok.returncode, 0, msg=p_ok.stderr)
            parsed_ok = json.loads(p_ok.stdout)
            self.assertTrue(parsed_ok["self_integrity_valid"])
            self.assertEqual(parsed_ok["recomputed_master_sha256"], RUST_VECTOR_MASTER_SHA256)

            # Exit code 1 (tampered)
            p_bad = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), str(tampered_path), "--json"],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(p_bad.returncode, 1)
            parsed_bad = json.loads(p_bad.stdout)
            self.assertFalse(parsed_bad["self_integrity_valid"])

            # Exit code 1 (--diff with one tampered snapshot)
            p_diff_bad = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), str(valid_path), "--diff", str(tampered_path)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(p_diff_bad.returncode, 1)
            self.assertIn("INTEGRIDADE COMPROMETIDA", p_diff_bad.stdout)

            # Exit code 2 (malformed JSON)
            p_err = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), str(malformed_path)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(p_err.returncode, 2)
            self.assertIn("JSON inválido", p_err.stderr)


    def _build_canonical_archival_manifest(self) -> dict:
        base = build_canonical_api_snapshot()
        return {
            "version": "1.0.0",
            "schema": "hirs-ultra.evidence.archival-dossier-manifest/v1",
            "ontology_release": base["ontology_release"],
            "generated_at": base["generated_at"],
            "total_domains": len(base["domains"]),
            "populated_domains": len(base["domains"]),
            "empty_domains": 0,
            "total_tables": len(base["table_counts"]),
            "master_sha256": RUST_VECTOR_MASTER_SHA256,
            "component_digests": [
                {
                    "component_key": "consolidated_dossier_master",
                    "phase_code": "HICP",
                    "sha256": RUST_VECTOR_MASTER_SHA256,
                },
                {
                    "component_key": "hicg_governance",
                    "phase_code": "HICG",
                    "sha256": "a" * 64,
                },
                {
                    "component_key": "hisi_structural_integrity",
                    "phase_code": "HISI",
                    "sha256": "b" * 64,
                },
                {
                    "component_key": "hiac_atlas_coverage",
                    "phase_code": "HIAC",
                    "sha256": "c" * 64,
                },
            ],
            "table_counts": base["table_counts"],
            "integrity_hygiene": base["integrity_hygiene"],
            "domains": base["domains"],
            "privacy_guarantees": {
                "personal_entries_narrative_read": False,
                "personal_profile_alias_read": False,
                "redacted_fields": ["personal_entries.narrative", "personal_profile.alias"],
            },
            "manifest_sha256": RUST_VECTOR_MANIFEST_SHA256,
            "abstention": "Manifesto arquivável estritamente descritivo.",
        }

    def test_archival_manifest_matches_rust_canonical_hash_vector(self) -> None:
        manifest = self._build_canonical_archival_manifest()
        result = verify_snapshot(manifest)
        self.assertTrue(result["is_archival_manifest"])
        self.assertTrue(result["self_integrity_valid"])
        self.assertTrue(result["manifest_sha256_valid"])
        self.assertTrue(result["component_digests_valid"])
        self.assertTrue(result["privacy_guarantees_valid"])
        self.assertEqual(result["recomputed_manifest_sha256"], RUST_VECTOR_MANIFEST_SHA256)

    def test_archival_manifest_detects_manifest_sha_and_component_tampering(self) -> None:
        manifest = self._build_canonical_archival_manifest()
        tampered_sha = copy.deepcopy(manifest)
        tampered_sha["manifest_sha256"] = "0" * 64
        res_sha = verify_snapshot(tampered_sha)
        self.assertFalse(res_sha["manifest_sha256_valid"])
        self.assertFalse(res_sha["self_integrity_valid"])

        tampered_comp = copy.deepcopy(manifest)
        tampered_comp["component_digests"][2]["sha256"] = "f" * 64
        res_comp = verify_snapshot(tampered_comp)
        self.assertFalse(res_comp["component_digests_valid"])
        self.assertFalse(res_comp["manifest_sha256_valid"])
        self.assertFalse(res_comp["self_integrity_valid"])

    def test_archival_ui_bundle_verification(self) -> None:
        manifest = self._build_canonical_archival_manifest()
        bundle = {
            "schema": "hirs-ultra.analysis.archival-dossier-bundle/v1",
            "version": "1.0.0",
            "exported_at": "2026-12-27T21:00:00Z",
            "ontology_release": manifest["ontology_release"],
            "manifest": manifest,
        }
        result = verify_snapshot(bundle)
        self.assertTrue(result["is_archival_manifest"])
        self.assertTrue(result["self_integrity_valid"])
        self.assertTrue(result["manifest_sha256_valid"])
        self.assertEqual(result["snapshot_schema"], "hirs-ultra.analysis.archival-dossier-bundle/v1")

    def test_cli_html_report_generation_is_self_contained_and_escaped(self) -> None:
        manifest = self._build_canonical_archival_manifest()
        # Inject HTML-sensitive characters in label to verify escaping (domain_sha256 will diverge -> exit 1)
        escaped_manifest = copy.deepcopy(manifest)
        escaped_manifest["domains"][0]["label"] = "Registros <script>alert(1)</script> & notas"

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            valid_path = tmp / "manifest.json"
            valid_html = tmp / "report-valid.html"
            esc_path = tmp / "manifest-esc.json"
            esc_html = tmp / "report-esc.html"
            valid_path.write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")
            esc_path.write_text(json.dumps(escaped_manifest, ensure_ascii=False), encoding="utf-8")

            p_ok = subprocess.run(
                [
                    sys.executable,
                    str(CLI_SCRIPT),
                    str(valid_path),
                    "--html-report",
                    str(valid_html),
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(p_ok.returncode, 0, msg=p_ok.stderr)
            html_text = valid_html.read_text(encoding="utf-8")
            self.assertTrue(html_text.startswith("<!DOCTYPE html>"))
            self.assertIn(RUST_VECTOR_MANIFEST_SHA256, html_text)
            self.assertIn(RUST_VECTOR_MASTER_SHA256, html_text)
            self.assertIn("@media print", html_text)
            self.assertNotIn("<script", html_text.lower())
            self.assertNotIn("http://", html_text.lower())
            self.assertNotIn("https://", html_text.lower())

            p_bad = subprocess.run(
                [
                    sys.executable,
                    str(CLI_SCRIPT),
                    str(esc_path),
                    "--html-report",
                    str(esc_html),
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(p_bad.returncode, 1)
            esc_html_text = esc_html.read_text(encoding="utf-8")
            self.assertNotIn("<script>alert(1)</script>", esc_html_text)
            self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", esc_html_text)



    def test_diff_archival_manifest_vs_manifest_and_component_digests(self) -> None:
        manifest_a = self._build_canonical_archival_manifest()
        manifest_b = copy.deepcopy(manifest_a)
        manifest_b["domains"][0]["record_count"] = 6
        manifest_b["domains"][0]["evidence_link_count"] = 4
        manifest_b["table_counts"][1]["row_count"] = 6
        manifest_b["integrity_hygiene"]["evidence_links_total"] = 4
        # Resign domains, master_sha256, component_digests, and manifest_sha256
        from scripts.verify_consolidated_dossier import (
            compute_domain_sha256,
            compute_manifest_sha256,
            compute_master_sha256,
        )

        pairs = []
        for d in manifest_b["domains"]:
            d["domain_sha256"] = compute_domain_sha256(d)
            pairs.append((d["domain_key"], d["domain_sha256"]))
        new_master = compute_master_sha256(pairs, manifest_b["table_counts"], manifest_b["integrity_hygiene"])
        manifest_b["master_sha256"] = new_master
        manifest_b["component_digests"][0]["sha256"] = new_master
        manifest_b["manifest_sha256"] = compute_manifest_sha256(
            version=manifest_b["version"],
            total_domains=manifest_b["total_domains"],
            populated_domains=manifest_b["populated_domains"],
            empty_domains=manifest_b["empty_domains"],
            total_tables=manifest_b["total_tables"],
            master_sha256=new_master,
            component_digests=manifest_b["component_digests"],
            table_counts=manifest_b["table_counts"],
            recomputed_domains=pairs,
            privacy_guarantees=manifest_b["privacy_guarantees"],
        )

        diff = compare_snapshots(manifest_a, manifest_b)
        self.assertEqual(diff["schema"], "hirs-ultra.analysis.snapshot-diff-report/v1")
        self.assertTrue(diff["descriptive_only"])
        self.assertTrue(diff["both_self_integrity_valid"])
        self.assertTrue(diff["snapshot_a"]["integrity_verified"])
        self.assertTrue(diff["snapshot_b"]["integrity_verified"])
        self.assertFalse(diff["master_sha256_identical"])
        self.assertFalse(diff["manifest_sha256_identical"])
        self.assertEqual(diff["snapshot_a"]["manifest_sha256"], RUST_VECTOR_MANIFEST_SHA256)
        self.assertEqual(diff["snapshot_b"]["manifest_sha256"], manifest_b["manifest_sha256"])
        self.assertEqual(diff["components_modified_count"], 1)
        self.assertEqual(diff["components_unchanged_count"], 3)
        hicp_comp = next(c for c in diff["component_digests_diffs"] if c["phase_code"] == "HICP")
        self.assertEqual(hicp_comp["status"], "modified")
        hipn = next(d for d in diff["domain_diffs"] if d["domain_key"] == "registros-pessoais")
        self.assertEqual(hipn["total_items_a"], 2)
        self.assertEqual(hipn["total_items_b"], 6)
        self.assertEqual(hipn["delta_items"], 4)
        pe_tbl = next(t for t in diff["table_diffs"] if t["table_name"] == "personal_entries")
        self.assertEqual(pe_tbl["delta"], 4)

    def test_diff_archival_bundle_vs_consolidated_dossier_and_ui_snapshot_schema(self) -> None:
        manifest = self._build_canonical_archival_manifest()
        bundle = {
            "schema": "hirs-ultra.analysis.archival-dossier-bundle/v1",
            "version": "1.0.0",
            "exported_at": "2026-12-27T21:00:00Z",
            "ontology_release": manifest["ontology_release"],
            "manifest": manifest,
        }
        dossier = build_canonical_api_snapshot()
        diff_bundle_dossier = compare_snapshots(bundle, dossier)
        self.assertTrue(diff_bundle_dossier["both_self_integrity_valid"])
        self.assertTrue(diff_bundle_dossier["master_sha256_identical"])
        self.assertIsNone(diff_bundle_dossier["manifest_sha256_identical"])
        self.assertEqual(diff_bundle_dossier["components_removed_count"], 4)

        ui_snap = copy.deepcopy(dossier)
        ui_snap["schema"] = "hirs-ultra.analysis.consolidated-dossier-snapshot/v1"
        diff_ui = compare_snapshots(ui_snap, bundle)
        self.assertTrue(diff_ui["both_self_integrity_valid"])
        self.assertTrue(diff_ui["master_sha256_identical"])
        self.assertEqual(diff_ui["components_added_count"], 4)

    def test_cli_diff_html_report_both_syntaxes_escaped_and_self_contained(self) -> None:
        manifest_a = self._build_canonical_archival_manifest()
        manifest_b = copy.deepcopy(manifest_a)
        manifest_b["domains"][0]["label"] = "Diário <script>alert(2)</script> & síntese"
        manifest_b["domains"][0]["record_count"] = 9
        manifest_b["table_counts"][1]["row_count"] = 9

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            path_a = tmp / "a.json"
            path_b = tmp / "b.json"
            out_html_1 = tmp / "diff-1.html"
            out_html_2 = tmp / "diff-2.html"
            path_a.write_text(json.dumps(manifest_a, ensure_ascii=False), encoding="utf-8")
            path_b.write_text(json.dumps(manifest_b, ensure_ascii=False), encoding="utf-8")

            # Syntax 1: --diff A B --html-report out.html (B is tampered -> exit 1, still generates HTML safely escaped)
            p1 = subprocess.run(
                [
                    sys.executable,
                    str(CLI_SCRIPT),
                    "--diff",
                    str(path_a),
                    str(path_b),
                    "--html-report",
                    str(out_html_1),
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(p1.returncode, 1)
            html1 = out_html_1.read_text(encoding="utf-8")
            self.assertTrue(html1.startswith("<!DOCTYPE html>"))
            self.assertIn("@media print", html1)
            self.assertNotIn("<script", html1.lower())
            self.assertNotIn("http://", html1.lower())
            self.assertNotIn("https://", html1.lower())
            self.assertIn("&lt;script&gt;alert(2)&lt;/script&gt;", html1)
            self.assertIn("+7", html1)
            self.assertIn("INTEGRIDADE COMPROMETIDA", html1)

            # Syntax 2: A --diff A --html-report out2.html --json (both valid -> exit 0)
            p2 = subprocess.run(
                [
                    sys.executable,
                    str(CLI_SCRIPT),
                    str(path_a),
                    "--diff",
                    str(path_a),
                    "--html-report",
                    str(out_html_2),
                    "--json",
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(p2.returncode, 0, msg=p2.stderr)
            parsed = json.loads(p2.stdout)
            self.assertEqual(parsed["schema"], "hirs-ultra.analysis.snapshot-diff-report/v1")
            self.assertTrue(parsed["both_self_integrity_valid"])
            self.assertTrue(parsed["master_sha256_identical"])
            html2 = out_html_2.read_text(encoding="utf-8")
            self.assertIn("AMBOS OS SNAPSHOTS ÍNTEGROS", html2)
            self.assertIn(RUST_VECTOR_MANIFEST_SHA256, html2)

    def _series_variant(self, generated_at: str, personal_rows: int | None = None, evidence_links: int | None = None) -> dict:
        snap = build_canonical_api_snapshot()
        snap["generated_at"] = generated_at
        if personal_rows is not None:
            snap["domains"][0]["record_count"] = personal_rows
            snap["table_counts"][1]["row_count"] = personal_rows
        if evidence_links is not None:
            snap["integrity_hygiene"]["evidence_links_total"] = evidence_links
            snap["domains"][0]["evidence_link_count"] = evidence_links
        return resign_snapshot(snap)

    def test_series_orders_three_snapshots_chronologically_with_input_tiebreaker(self) -> None:
        s1 = self._series_variant("2026-12-27T16:00:00Z")
        s2 = self._series_variant("2026-12-27T17:00:00Z", personal_rows=3)
        s3 = self._series_variant("2026-12-27T18:00:00Z", personal_rows=3, evidence_links=2)
        manifest = self._build_canonical_archival_manifest()
        manifest["generated_at"] = "2026-12-27T18:00:00Z"

        # Entrada fora de ordem: S3, S1, S2
        result = audit_snapshot_series([("late.json", s3), ("early.json", s1), ("mid.json", s2)])
        self.assertEqual(result["schema"], SERIES_AUDIT_SCHEMA)
        self.assertTrue(result["descriptive_only"])
        self.assertEqual([s["label"] for s in result["snapshots"]], ["early.json", "mid.json", "late.json"])
        self.assertEqual([s["position"] for s in result["snapshots"]], [1, 2, 3])
        self.assertEqual([s["input_index"] for s in result["snapshots"]], [1, 2, 0])
        self.assertEqual(result["snapshot_count"], 3)
        self.assertEqual(result["valid_snapshot_count"], 3)
        self.assertEqual(result["invalid_snapshot_count"], 0)
        self.assertTrue(result["all_snapshots_valid"])
        self.assertEqual(result["distinct_master_sha256_count"], 3)
        self.assertEqual(result["duplicate_transition_count"], 0)
        self.assertEqual(len(result["transitions"]), 2)
        t1, t2 = result["transitions"]
        self.assertEqual((t1["from_position"], t1["to_position"]), (1, 2))
        self.assertEqual((t2["from_position"], t2["to_position"]), (2, 3))
        self.assertFalse(t1["identical_master_sha256"])
        self.assertEqual(t1["changed_table_count"], 1)
        pe1 = next(t for t in t1["table_deltas"] if t["table_name"] == "personal_entries")
        self.assertEqual(pe1["row_delta"], 1)
        self.assertEqual(t2["total_row_delta"], 0)
        self.assertGreaterEqual(t2["changed_domain_count"], 1)
        self.assertTrue(any(d["evidence_link_count_delta"] == 1 for d in t2["changed_domains"]))
        net = result["net_span"]
        self.assertEqual((net["from_position"], net["to_position"]), (1, 3))
        pe_net = next(t for t in net["table_deltas"] if t["table_name"] == "personal_entries")
        self.assertEqual(pe_net["first_row_count"], 2)
        self.assertEqual(pe_net["last_row_count"], 3)
        self.assertEqual(pe_net["net_delta"], 1)
        self.assertEqual(result["net_total_row_delta"], 1)
        self.assertIn("abstenção", result["abstention"].lower())

        # Empate de generated_at: preserva o índice original de entrada; mistura manifesto HIAE.
        tie = audit_snapshot_series([("m.json", manifest), ("s3.json", s3), ("s1.json", s1)])
        self.assertEqual([s["label"] for s in tie["snapshots"]], ["s1.json", "m.json", "s3.json"])
        self.assertEqual(tie["snapshots"][1]["snapshot_schema"], "hirs-ultra.evidence.archival-dossier-manifest/v1")
        self.assertEqual(tie["snapshots"][1]["manifest_sha256"], RUST_VECTOR_MANIFEST_SHA256)
        self.assertTrue(tie["all_snapshots_valid"])

    def test_series_detects_identical_hash_steps(self) -> None:
        s1 = self._series_variant("2026-12-27T16:00:00Z")
        s1_again = self._series_variant("2026-12-27T16:30:00Z")
        s2 = self._series_variant("2026-12-27T17:00:00Z", personal_rows=4)
        result = audit_snapshot_series([("a.json", s1), ("a2.json", s1_again), ("b.json", s2)])
        self.assertTrue(result["transitions"][0]["identical_master_sha256"])
        self.assertFalse(result["transitions"][0]["has_structural_change"])
        self.assertEqual(result["transitions"][0]["changed_domain_count"], 0)
        self.assertFalse(result["transitions"][1]["identical_master_sha256"])
        self.assertEqual(result["duplicate_transition_count"], 1)
        self.assertEqual(result["changed_transition_count"], 1)
        self.assertEqual(result["distinct_master_sha256_count"], 2)

    def test_cli_series_json_tampered_exit_code_and_usage_errors(self) -> None:
        s1 = self._series_variant("2026-12-27T16:00:00Z")
        s2 = self._series_variant("2026-12-27T17:00:00Z", personal_rows=3)
        s3 = self._series_variant("2026-12-27T18:00:00Z", personal_rows=3, evidence_links=2)
        tampered = copy.deepcopy(s2)
        tampered["domains"][0]["record_count"] = 77

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            paths = {}
            for name, payload in (("s1", s1), ("s2", s2), ("s3", s3), ("bad", tampered)):
                paths[name] = tmp / f"{name}.json"
                paths[name].write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            malformed = tmp / "malformed.json"
            malformed.write_text("{nope", encoding="utf-8")

            p_ok = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--series", str(paths["s3"]), str(paths["s1"]), str(paths["s2"]), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p_ok.returncode, 0, msg=p_ok.stderr)
            parsed = json.loads(p_ok.stdout)
            self.assertEqual(parsed["schema"], "hirs-ultra.analysis.snapshot-series-audit/v1")
            self.assertEqual([s["label"] for s in parsed["snapshots"]], [str(paths["s1"]), str(paths["s2"]), str(paths["s3"])])
            self.assertTrue(parsed["all_snapshots_valid"])

            p_human = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--series", str(paths["s1"]), str(paths["s2"])],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p_human.returncode, 0, msg=p_human.stderr)
            self.assertIn("S1 → S2", p_human.stdout)

            p_bad = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--series", str(paths["s1"]), str(paths["bad"]), str(paths["s3"]), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p_bad.returncode, 1)
            parsed_bad = json.loads(p_bad.stdout)
            self.assertFalse(parsed_bad["all_snapshots_valid"])
            self.assertEqual(parsed_bad["invalid_snapshot_count"], 1)
            self.assertEqual(parsed_bad["valid_snapshot_count"], 2)

            p_one = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--series", str(paths["s1"])],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p_one.returncode, 2)

            p_malformed = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--series", str(paths["s1"]), str(malformed)],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p_malformed.returncode, 2)

            p_missing = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--series", str(paths["s1"]), str(tmp / "absent.json")],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p_missing.returncode, 2)

    def test_cli_series_html_report_is_escaped_and_self_contained(self) -> None:
        s1 = self._series_variant("2026-12-27T16:00:00Z<script>alert(3)</script>&")
        s2 = self._series_variant("2026-12-27T17:00:00Z", personal_rows=3)
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            p1 = tmp / "s1.json"
            p2 = tmp / "s2.json"
            p1.write_text(json.dumps(s1), encoding="utf-8")
            p2.write_text(json.dumps(s2), encoding="utf-8")
            out_html = tmp / "serie.html"
            proc = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--series", str(p2), str(p1), "--html-report", str(out_html), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(proc.returncode, 0, msg=proc.stderr)
            html_text = out_html.read_text(encoding="utf-8")
            self.assertTrue(html_text.startswith("<!DOCTYPE html>"))
            self.assertIn("@media print", html_text)
            self.assertIn("<svg ", html_text)
            self.assertNotIn("<script", html_text.lower())
            self.assertNotIn("http://", html_text.lower())
            self.assertNotIn("https://", html_text.lower())
            self.assertNotIn("href=", html_text.lower())
            self.assertNotIn("src=", html_text.lower())
            self.assertIn("&lt;script&gt;alert(3)&lt;/script&gt;&amp;", html_text)
            self.assertIn("TODOS OS SNAPSHOTS DA SÉRIE ÍNTEGROS", html_text)



    def _build_valid_reproducibility_bundle(self, generated_at: str = "2026-12-27T20:00:00.000Z") -> dict:
        """Constrói um pacote HIAB completo com 13 domínios, 12 tabelas, manifesto HIAE e dossiê HICP canônicos."""
        table_names = [
            "personal_profile",
            "consent_events",
            "personal_entries",
            "runs",
            "evidence_links",
            "professional_results",
            "digital_sources",
            "digital_extractions",
            "hmaa_plan",
            "hmaa_sessions",
            "hmaa_drafts",
            "hmaa_reuse_log",
        ]
        table_counts = [{"table_name": name, "row_count": idx + 1} for idx, name in enumerate(table_names)]
        domain_specs = [
            ("cobertura", "HIAV", "Cobertura descritiva de evidências", None),
            ("trajetoria", "HILT", "Auditoria longitudinal e trajetórias", None),
            ("proveniencia", "HIPA", "Proveniência e reprodutibilidade", None),
            ("prontidao", "HIMC", "Prontidão multimétodo", None),
            ("cobertura-operacional", "HICO", "Cobertura operacional de protocolos", None),
            ("calibracao", "HICA", "Calibração multimétodo", None),
            ("avaliacoes-externas", "HIEA", "Avaliações externas e curadoria", None),
            ("planos-investigacao", "HISP", "Planos de investigação e sessões guiadas", None),
            ("fontes-digitais", "HIDS", "Fontes digitais e extração", None),
            ("registros-pessoais", "HIPN", "Registros pessoais e versões de atividade", None),
            ("governanca-consentimento", "HICG", "Governança de consentimento", "a" * 64),
            ("integridade-estrutural", "HISI", "Integridade estrutural", "b" * 64),
            ("cobertura-atlas-dominios", "HIAC", "Mapa descritivo de cobertura ontológica", "c" * 64),
        ]
        domains = []
        for key, phase, label, source_sha in domain_specs:
            dom = {
                "domain_key": key,
                "phase_code": phase,
                "label": label,
                "section_anchor": key,
                "tables": ["evidence_links"],
                "record_count": 2,
                "evidence_link_count": 1,
                "revoked_or_inactive_count": 0,
                "earliest_recorded_at": "2026-12-27T18:00:00Z",
                "latest_recorded_at": "2026-12-27T19:00:00Z",
                "has_records": True,
                "redacted_fields": ["personal_entries.narrative", "personal_profile.alias"] if key == "registros-pessoais" else [],
                "source_audit_sha256": source_sha,
            }
            dom["domain_sha256"] = verifier.compute_domain_sha256(dom)
            domains.append(dom)

        hygiene = {
            "active_consent_events": 1,
            "revoked_consent_events": 0,
            "evidence_links_total": 1,
            "orphan_evidence_links_count": 0,
            "personal_entries_narrative_exposed": False,
            "personal_profile_alias_exposed": False,
        }
        dossier = {
            "version": "1.0.0",
            "schema": verifier.API_SCHEMA,
            "ontology_release": "2026.12",
            "generated_at": generated_at,
            "total_domains": 13,
            "populated_domains": 13,
            "empty_domains": 0,
            "total_table_rows": sum(t["row_count"] for t in table_counts),
            "table_counts": table_counts,
            "integrity_hygiene": hygiene,
            "domains": domains,
            "abstention": verifier.ABSTENTION_TEXT,
        }
        dossier["master_sha256"] = verifier.compute_master_sha256(
            [(d["domain_key"], d["domain_sha256"]) for d in domains],
            table_counts,
            hygiene,
        )
        component_digests = [
            {"component_key": "consolidated_dossier_master", "phase_code": "HICP", "sha256": dossier["master_sha256"]},
            {"component_key": "hicg_governance", "phase_code": "HICG", "sha256": "a" * 64},
            {"component_key": "hisi_structural_integrity", "phase_code": "HISI", "sha256": "b" * 64},
            {"component_key": "hiac_atlas_coverage", "phase_code": "HIAC", "sha256": "c" * 64},
        ]
        privacy_guarantees = {
            "personal_entries_narrative_read": False,
            "personal_profile_alias_read": False,
            "redacted_fields": ["personal_entries.narrative", "personal_profile.alias"],
        }
        manifest = {
            "version": "1.0.0",
            "schema": verifier.ARCHIVAL_MANIFEST_SCHEMA,
            "ontology_release": "2026.12",
            "generated_at": generated_at,
            "total_domains": 13,
            "populated_domains": 13,
            "empty_domains": 0,
            "total_tables": 12,
            "master_sha256": dossier["master_sha256"],
            "component_digests": component_digests,
            "table_counts": table_counts,
            "integrity_hygiene": hygiene,
            "domains": domains,
            "privacy_guarantees": privacy_guarantees,
            "abstention": verifier.ABSTENTION_TEXT,
        }
        manifest["manifest_sha256"] = verifier.compute_manifest_sha256(
            version="1.0.0",
            total_domains=13,
            populated_domains=13,
            empty_domains=0,
            total_tables=12,
            master_sha256=dossier["master_sha256"],
            component_digests=component_digests,
            table_counts=table_counts,
            recomputed_domains=[(d["domain_key"], d["domain_sha256"]) for d in domains],
            privacy_guarantees=privacy_guarantees,
        )
        schema_registry = [
            {
                "schema_id": verifier.REPRODUCIBILITY_BUNDLE_SCHEMA,
                "category": "bundle",
                "canonical_hash_field": "integrity.bundle_sha256",
                "pii_policy": "zero_pii_descriptive_only",
                "description_pt": "Pacote portátil de reprodutibilidade científica.",
            },
            {
                "schema_id": "hirs-ultra.analysis.archival-dossier-manifest/v1",
                "category": "manifest",
                "canonical_hash_field": "manifest_sha256",
                "pii_policy": "zero_pii_descriptive_only",
                "description_pt": "Manifesto arquivável descritivo.",
            },
        ]
        bundle = {
            "schema": verifier.REPRODUCIBILITY_BUNDLE_SCHEMA,
            "generated_at": generated_at,
            "scope_notice": "Pacote descritivo local (zero PII).",
            "abstention_statement": "Abstenção explícita de inferência conjunta ou clínica.",
            "manifest": manifest,
            "consolidated_dossier": dossier,
            "schema_registry": schema_registry,
            "integrity_cross_check": {
                "manifest_matches_dossier_sha256": True,
                "domain_count": 13,
                "table_count": 12,
                "schema_registry_count": len(schema_registry),
                "private_fields_excluded": ["personal_entries.narrative", "personal_profile.alias"],
            },
        }
        bundle["integrity"] = {
            "hash_algorithm": "sha256",
            "canonicalization": "rfc8785_sorted_keys_utf8",
            "bundle_sha256": verifier.compute_reproducibility_bundle_sha256(bundle),
            "manifest_sha256": manifest["manifest_sha256"],
            "dossier_sha256": dossier["master_sha256"],
        }
        return bundle

    def test_reproducibility_bundle_canonical_sorted_keys_matches_rust_vector(self) -> None:
        entry = {
            "schema_id": "hirs-ultra.analysis.reproducibility-bundle/v1",
            "category": "bundle",
            "canonical_hash_field": "integrity.bundle_sha256",
            "pii_policy": "zero_pii_descriptive_only",
            "description_pt": "Pacote portátil de reprodutibilidade científica.",
        }
        raw = verifier.canonical_sorted_json_bytes(entry).decode("utf-8")
        self.assertEqual(
            raw,
            '{"canonical_hash_field":"integrity.bundle_sha256","category":"bundle","description_pt":"Pacote portátil de reprodutibilidade científica.","pii_policy":"zero_pii_descriptive_only","schema_id":"hirs-ultra.analysis.reproducibility-bundle/v1"}',
        )

    def test_cli_verify_bundle_valid_tampered_and_nested_domain_tamper(self) -> None:
        bundle = self._build_valid_reproducibility_bundle()
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            valid_path = tmp / "bundle.json"
            valid_path.write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")

            out_html = tmp / "bundle-report.html"
            proc_ok = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--verify-bundle", str(valid_path), "--json", "--html-report", str(out_html)],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(proc_ok.returncode, 0, msg=proc_ok.stderr)
            payload = json.loads(proc_ok.stdout)
            self.assertEqual(payload["schema"], verifier.REPRODUCIBILITY_BUNDLE_VERIFICATION_SCHEMA)
            self.assertTrue(payload["bundle_valid"])
            self.assertTrue(payload["bundle_sha256_valid"])
            self.assertTrue(payload["manifest_matches_dossier_sha256"])

            html_text = out_html.read_text(encoding="utf-8")
            self.assertIn("@media print", html_text)
            self.assertNotIn("<script", html_text.lower())
            self.assertNotIn("http://", html_text.lower())
            self.assertNotIn("https://", html_text.lower())

            # Adulteração direta de bundle_sha256 => exit 1
            tampered_sha = copy.deepcopy(bundle)
            tampered_sha["integrity"]["bundle_sha256"] = "0" * 64
            p_t1 = tmp / "tampered-sha.json"
            p_t1.write_text(json.dumps(tampered_sha, ensure_ascii=False), encoding="utf-8")
            proc_t1 = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--verify-bundle", str(p_t1), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(proc_t1.returncode, 1)
            self.assertFalse(json.loads(proc_t1.stdout)["bundle_sha256_valid"])

            # Adulteração de domínio aninhado (mesmo recalculando bundle_sha256) => exit 1
            tampered_dom = copy.deepcopy(bundle)
            tampered_dom["consolidated_dossier"]["domains"][0]["record_count"] = 999
            tampered_dom["integrity"]["bundle_sha256"] = verifier.compute_reproducibility_bundle_sha256(tampered_dom)
            p_t2 = tmp / "tampered-dom.json"
            p_t2.write_text(json.dumps(tampered_dom, ensure_ascii=False), encoding="utf-8")
            proc_t2 = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--verify-bundle", str(p_t2), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(proc_t2.returncode, 1)
            res_t2 = json.loads(proc_t2.stdout)
            self.assertFalse(res_t2["bundle_valid"])
            self.assertFalse(res_t2["all_domain_hashes_valid"])

    def test_cli_export_zip_deterministic_and_verify_zip_valid_and_tampered(self) -> None:
        import zipfile
        bundle = self._build_valid_reproducibility_bundle("2026-12-27T20:00:00Z<script>alert(9)</script>&")
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            b_path = tmp / "bundle.json"
            b_path.write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")
            zip1 = tmp / "out1.zip"
            zip2 = tmp / "out2.zip"

            p1 = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--export-zip", str(b_path), str(zip1), "--json"],
                capture_output=True, text=True, check=False,
            )
            p2 = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--export-zip", str(b_path), str(zip2), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p1.returncode, 0, msg=p1.stderr)
            self.assertEqual(p2.returncode, 0, msg=p2.stderr)
            self.assertEqual(zip1.read_bytes(), zip2.read_bytes(), "ZIP determinístico deve produzir bytes idênticos")

            with zipfile.ZipFile(zip1, "r") as zf:
                self.assertEqual(sorted(zf.namelist()), list(verifier.ZIP_REQUIRED_ALL_FILES))
                report_html = zf.read("verification_report.html").decode("utf-8")
                self.assertIn("&lt;script&gt;alert(9)&lt;/script&gt;&amp;", report_html)
                self.assertNotIn("<script", report_html.lower())

            # --verify-zip válido + --html-report
            zip_html = tmp / "zip-report.html"
            pv = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--verify-zip", str(zip1), "--json", "--html-report", str(zip_html)],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(pv.returncode, 0, msg=pv.stderr)
            pv_json = json.loads(pv.stdout)
            self.assertTrue(pv_json["archive_valid"])
            self.assertTrue(pv_json["zip_verification"]["sha256sums_valid"])
            self.assertIn("@media print", zip_html.read_text(encoding="utf-8"))

            # --export-zip recusa bundle adulterado com exit 1 e não grava ZIP
            bad_bundle = copy.deepcopy(bundle)
            bad_bundle["integrity"]["bundle_sha256"] = "f" * 64
            bad_path = tmp / "bad.json"
            bad_path.write_text(json.dumps(bad_bundle, ensure_ascii=False), encoding="utf-8")
            refused_zip = tmp / "refused.zip"
            p_refuse = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--export-zip", str(bad_path), str(refused_zip)],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p_refuse.returncode, 1)
            self.assertFalse(refused_zip.exists())

            # Adulterar um membro dentro do ZIP => --verify-zip exit 1
            tampered_zip = tmp / "tampered.zip"
            with zipfile.ZipFile(zip1, "r") as zin, zipfile.ZipFile(tampered_zip, "w", zipfile.ZIP_DEFLATED) as zout:
                for item in zin.infolist():
                    data = zin.read(item.filename)
                    if item.filename == "manifest.json":
                        data = data + b" "
                    zout.writestr(item, data)
            ptz = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--verify-zip", str(tampered_zip), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(ptz.returncode, 1)
            self.assertFalse(json.loads(ptz.stdout)["archive_valid"])



class TestHIAGCustodyLedger(unittest.TestCase):
    """Testes unitários da fase HIAG: --batch-audit, --verify-ledger e paridade canônica WebCrypto↔CLI."""

    def test_batch_audit_mixed_artifacts_and_verify_ledger(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            # 1) HICP consolidated dossier (older timestamp)
            dossier = VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle(generated_at="2026-12-27T10:00:00Z")["consolidated_dossier"]
            dossier_path = tmp / "01-dossie.json"
            dossier_path.write_text(json.dumps(dossier, ensure_ascii=False), encoding="utf-8")

            # 2) HIAE archival manifest (middle timestamp)
            manifest = VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle(generated_at="2026-12-27T12:00:00Z")["manifest"]
            manifest_path = tmp / "02-manifesto.json"
            manifest_path.write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")

            # 3) HIAB reproducibility bundle JSON (newer timestamp)
            bundle = VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle(generated_at="2026-12-27T14:00:00Z")
            bundle_path = tmp / "03-pacote.json"
            bundle_path.write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")

            # 4) HIAB deterministic ZIP (exported from bundle)
            zip_path = tmp / "04-pacote.zip"
            p_zip = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--export-zip", str(bundle_path), str(zip_path)],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p_zip.returncode, 0, msg=p_zip.stderr)

            # Pass intentionally out of chronological order to confirm deterministic sorting
            html_out = tmp / "cadeia.html"
            p_batch = subprocess.run(
                [
                    sys.executable, str(CLI_SCRIPT),
                    "--batch-audit",
                    str(bundle_path),
                    str(dossier_path),
                    str(zip_path),
                    str(manifest_path),
                    "--json",
                    "--html-report", str(html_out),
                ],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p_batch.returncode, 0, msg=p_batch.stderr)
            ledger = json.loads(p_batch.stdout)
            self.assertEqual(ledger["schema"], verifier.CUSTODY_LEDGER_SCHEMA)
            self.assertEqual(ledger["version"], 1)
            self.assertEqual(ledger["summary"]["total_artifacts"], 4)
            self.assertEqual(ledger["summary"]["valid_artifacts"], 4)
            self.assertEqual(ledger["summary"]["invalid_artifacts"], 0)
            self.assertTrue(ledger["summary"]["all_artifacts_valid"])

            entries = ledger["entries"]
            self.assertEqual([e["artifact_label"] for e in entries], [
                "01-dossie.json",
                "02-manifesto.json",
                "03-pacote.json",
                "04-pacote.zip",
            ])
            self.assertEqual(entries[0]["prev_entry_sha256"], "0" * 64)
            for idx in range(1, len(entries)):
                self.assertEqual(entries[idx]["prev_entry_sha256"], entries[idx - 1]["entry_sha256"])

            html_text = html_out.read_text(encoding="utf-8")
            self.assertIn("<!DOCTYPE html>", html_text)
            self.assertIn("@media print", html_text)
            self.assertIn("<svg", html_text)
            self.assertNotIn("<script", html_text.lower())

            # --verify-ledger on valid exported ledger => exit 0
            ledger_path = tmp / "custody-ledger.json"
            ledger_path.write_text(json.dumps(ledger, ensure_ascii=False, indent=2), encoding="utf-8")
            verify_html = tmp / "verify-ledger.html"
            p_ver = subprocess.run(
                [
                    sys.executable, str(CLI_SCRIPT),
                    "--verify-ledger", str(ledger_path),
                    "--json",
                    "--html-report", str(verify_html),
                ],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p_ver.returncode, 0, msg=p_ver.stderr)
            ver_json = json.loads(p_ver.stdout)
            self.assertEqual(ver_json["schema"], verifier.CUSTODY_LEDGER_VERIFICATION_SCHEMA)
            self.assertTrue(ver_json["ledger_valid"])
            self.assertTrue(ver_json["chain_intact"])
            self.assertTrue(ver_json["ledger_sha256_valid"])
            self.assertNotIn("<script", verify_html.read_text(encoding="utf-8").lower())

            # Tampered entry_sha256 => exit 1
            tampered_entry = copy.deepcopy(ledger)
            tampered_entry["entries"][1]["entry_sha256"] = "a" * 64
            p_t1 = tmp / "tampered-entry.json"
            p_t1.write_text(json.dumps(tampered_entry, ensure_ascii=False), encoding="utf-8")
            r_t1 = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--verify-ledger", str(p_t1), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(r_t1.returncode, 1)
            self.assertFalse(json.loads(r_t1.stdout)["chain_intact"])

            # Reordered entries (broken prev_entry_sha256 link) => exit 1
            reordered = copy.deepcopy(ledger)
            reordered["entries"][0], reordered["entries"][1] = reordered["entries"][1], reordered["entries"][0]
            p_t2 = tmp / "reordered.json"
            p_t2.write_text(json.dumps(reordered, ensure_ascii=False), encoding="utf-8")
            r_t2 = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--verify-ledger", str(p_t2), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(r_t2.returncode, 1)
            self.assertFalse(json.loads(r_t2.stdout)["chain_intact"])

            # Tampered ledger_sha256 => exit 1
            tampered_top = copy.deepcopy(ledger)
            tampered_top["ledger_sha256"] = "b" * 64
            p_t3 = tmp / "tampered-top.json"
            p_t3.write_text(json.dumps(tampered_top, ensure_ascii=False), encoding="utf-8")
            r_t3 = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--verify-ledger", str(p_t3), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(r_t3.returncode, 1)
            self.assertFalse(json.loads(r_t3.stdout)["ledger_sha256_valid"])

            # Malformed JSON => exit 2
            bad_json = tmp / "malformed.json"
            bad_json.write_text("{not-valid-json", encoding="utf-8")
            r_bad = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--verify-ledger", str(bad_json), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(r_bad.returncode, 2)

    def test_batch_audit_detects_invalid_artifact_exit_1_and_parity_vector(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            bad_dossier = VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle(generated_at="2026-12-27T10:00:00Z")["consolidated_dossier"]
            bad_dossier["master_sha256"] = "f" * 64
            bad_path = tmp / "adulterado.json"
            bad_path.write_text(json.dumps(bad_dossier, ensure_ascii=False), encoding="utf-8")

            p = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--batch-audit", str(bad_path), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(p.returncode, 1)
            out = json.loads(p.stdout)
            self.assertEqual(out["summary"]["invalid_artifacts"], 1)
            self.assertFalse(out["summary"]["all_artifacts_valid"])
            self.assertFalse(out["entries"][0]["valid"])

            # Deterministic canonical parity vector (independent of JSON whitespace)
            entry = {
                "sequence_index": 1,
                "artifact_label": "amostra.json",
                "artifact_kind": "consolidated_dossier",
                "detected_schema": verifier.API_SCHEMA,
                "generated_at": "2026-12-28T00:00:00Z",
                "canonical_sha256": "1" * 64,
                "valid": True,
                "prev_entry_sha256": "0" * 64,
            }
            entry_sha = verifier.compute_custody_entry_sha256(entry)
            expected_entry_bytes = (
                '{"artifact_kind":"consolidated_dossier","artifact_label":"amostra.json",'
                '"canonical_sha256":"' + ("1" * 64) + '",'
                '"detected_schema":"hirs-ultra.evidence.consolidated-dossier/v1",'
                '"generated_at":"2026-12-28T00:00:00Z",'
                '"prev_entry_sha256":"' + ("0" * 64) + '",'
                '"sequence_index":1,"valid":true}'
            ).encode("utf-8")
            self.assertEqual(entry_sha, verifier.sha256_hex(expected_entry_bytes))

            ledger_vec = {
                "schema": verifier.CUSTODY_LEDGER_SCHEMA,
                "version": 1,
                "abstention_statement": verifier.CUSTODY_ABSTENTION_TEXT,
                "summary": {
                    "total_artifacts": 1,
                    "valid_artifacts": 1,
                    "invalid_artifacts": 0,
                    "all_artifacts_valid": True,
                },
                "entries": [{**entry, "entry_sha256": entry_sha}],
            }
            ledger_sha = verifier.compute_custody_ledger_sha256(ledger_vec)
            ledger_vec["ledger_sha256"] = ledger_sha
            ver = verifier.verify_custody_ledger(ledger_vec)
            self.assertTrue(ver["ledger_valid"])
            self.assertEqual(ver["recomputed_ledger_sha256"], ledger_sha)



    def _build_valid_compliance_attestation(self) -> dict:
        invariants = [
            {
                "invariant_id": "consent_governance_active",
                "title_pt": "Governança de consentimento ativa",
                "status": "atendido",
                "required": True,
                "evidence_summary_pt": "1 evento ativo em 1 escopo ativo <sem escore>.",
                "observed_counts": {"active_consent_events": 1, "active_scopes_count": 1},
            },
            {
                "invariant_id": "zero_pii_exposure_contract",
                "title_pt": "Contrato estrutural de exclusão de PII",
                "status": "atendido",
                "required": True,
                "evidence_summary_pt": "Campos privados excluídos.",
                "observed_counts": {"excluded_private_fields_count": 2},
            },
            {
                "invariant_id": "structural_referential_integrity",
                "title_pt": "Integridade referencial e estrutural SQLCipher",
                "status": "atendido",
                "required": True,
                "evidence_summary_pt": "12 tabelas auditadas, 0 órfãos.",
                "observed_counts": {"orphan_evidence_links_count": 0, "tables_audited_count": 12},
            },
            {
                "invariant_id": "ontology_atlas_coverage",
                "title_pt": "Cobertura descritiva da ontologia do Atlas",
                "status": "observacao_descritiva",
                "required": False,
                "evidence_summary_pt": "0 de 28 elementos cobertos.",
                "observed_counts": {"atlas_covered_nodes": 0, "atlas_total_nodes": 28},
            },
            {
                "invariant_id": "multidomain_cryptographic_completeness",
                "title_pt": "Completude criptográfica multidomínio (HICP/HIAE)",
                "status": "atendido",
                "required": True,
                "evidence_summary_pt": "13 domínios e 4 digests presentes.",
                "observed_counts": {"component_digests_count": 4, "domains_total": 13},
            },
            {
                "invariant_id": "non_inferential_abstention_present",
                "title_pt": "Abstenção não inferencial explícita",
                "status": "atendido",
                "required": True,
                "evidence_summary_pt": "6/6 módulos com abstenção explícita.",
                "observed_counts": {"abstention_statements_present": 6, "audited_modules_count": 6},
            },
            {
                "invariant_id": "reproducibility_offline_verifiable",
                "title_pt": "Reprodutibilidade verificável offline (SHA-256 + CLI)",
                "status": "atendido",
                "required": True,
                "evidence_summary_pt": "5/5 digests canônicos presentes.",
                "observed_counts": {"canonical_source_digests_count": 5},
            },
        ]
        att = {
            "schema": verifier.COMPLIANCE_ATTESTATION_SCHEMA,
            "version": "1.0.0",
            "generated_at": "2026-12-28T20:30:00Z",
            "scope_notice": "Atestado descritivo local <sem escore>.",
            "abstention_statement": "Abstenção explícita de inferência conjunta ou clínica.",
            "source_digests": {
                "master_sha256": "a" * 64,
                "manifest_sha256": "b" * 64,
                "governance_sha256": "c" * 64,
                "structural_integrity_sha256": "d" * 64,
                "atlas_coverage_sha256": "e" * 64,
            },
            "summary": {
                "total_invariants": 7,
                "met_count": 6,
                "pending_count": 0,
                "descriptive_observation_count": 1,
                "all_required_invariants_met": True,
            },
            "invariants": invariants,
            "private_fields_excluded": [
                "personal_entries.narrative",
                "personal_profile.alias",
            ],
        }
        att["integrity"] = {
            "hash_algorithm": "sha256",
            "canonicalization": "rfc8785_sorted_keys_utf8",
            "attestation_sha256": verifier.compute_compliance_attestation_sha256(att),
        }
        return att

    def test_compliance_attestation_rust_python_canonical_parity_and_cli_verification(self) -> None:
        # 1) Paridade exata Rust <-> Python sobre vetor sorted-keys UTF-8 (mesmo vetor do unit test Rust).
        item_vec = {
            "title_pt": "Contrato estrutural de exclusão de PII",
            "status": "atendido",
            "required": True,
            "observed_counts": {"z_count": 2, "a_count": 1},
            "invariant_id": "zero_pii_exposure_contract",
            "evidence_summary_pt": "Sem exposição de PII.",
        }
        expected_canonical = (
            '{"evidence_summary_pt":"Sem exposição de PII.","invariant_id":"zero_pii_exposure_contract",'
            '"observed_counts":{"a_count":1,"z_count":2},"required":true,"status":"atendido",'
            '"title_pt":"Contrato estrutural de exclusão de PII"}'
        ).encode("utf-8")
        self.assertEqual(verifier.canonical_sorted_json_bytes(item_vec), expected_canonical)

        att = self._build_valid_compliance_attestation()
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            valid_path = tmp / "atestado.json"
            html_path = tmp / "atestado.html"
            valid_path.write_text(json.dumps(att, ensure_ascii=False), encoding="utf-8")

            # 2) --verify-attestation válido (exit 0) + --html-report seguro
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = verifier.main(
                    ["--verify-attestation", str(valid_path), "--json", "--html-report", str(html_path)]
                )
            self.assertEqual(rc, 0)
            out = json.loads(buf.getvalue())
            self.assertEqual(out["schema"], verifier.COMPLIANCE_ATTESTATION_VERIFICATION_SCHEMA)
            self.assertTrue(out["attestation_valid"])
            self.assertTrue(out["attestation_sha256_matches"])
            self.assertTrue(out["summary_consistent"])

            html_text = html_path.read_text(encoding="utf-8")
            self.assertIn("<svg", html_text)
            self.assertIn("@media print", html_text)
            self.assertNotIn("<script", html_text.lower())
            self.assertIn("&lt;sem escore&gt;", html_text)

            # 3) Adulteração de attestation_sha256 => exit 1
            tampered_hash = copy.deepcopy(att)
            tampered_hash["integrity"]["attestation_sha256"] = "0" * 64
            tampered_hash_path = tmp / "adulterado_hash.json"
            tampered_hash_path.write_text(json.dumps(tampered_hash), encoding="utf-8")
            buf2 = io.StringIO()
            with contextlib.redirect_stdout(buf2):
                rc2 = verifier.main(["--verify-attestation", str(tampered_hash_path), "--json"])
            self.assertEqual(rc2, 1)
            out2 = json.loads(buf2.getvalue())
            self.assertFalse(out2["attestation_valid"])
            self.assertFalse(out2["attestation_sha256_matches"])

            # 4) Adulteração de contagem no summary (mesmo recalculando hash) => exit 1
            tampered_sum = copy.deepcopy(att)
            tampered_sum["summary"]["met_count"] = 7
            tampered_sum["integrity"]["attestation_sha256"] = (
                verifier.compute_compliance_attestation_sha256(tampered_sum)
            )
            tampered_sum_path = tmp / "adulterado_summary.json"
            tampered_sum_path.write_text(json.dumps(tampered_sum), encoding="utf-8")
            buf3 = io.StringIO()
            with contextlib.redirect_stdout(buf3):
                rc3 = verifier.main(["--verify-attestation", str(tampered_sum_path), "--json"])
            self.assertEqual(rc3, 1)
            out3 = json.loads(buf3.getvalue())
            self.assertFalse(out3["attestation_valid"])
            self.assertFalse(out3["summary_consistent"])

            # 5) JSON malformado => exit 2
            bad_path = tmp / "malformado.json"
            bad_path.write_text("{json invalido", encoding="utf-8")
            err_buf = io.StringIO()
            with contextlib.redirect_stderr(err_buf):
                rc4 = verifier.main(["--verify-attestation", str(bad_path)])
            self.assertEqual(rc4, 2)

            # 6) --batch-audit incluindo compliance-attestation/v1 ao lado de HICP
            dossier = VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle(generated_at="2026-12-27T10:00:00Z")["consolidated_dossier"]
            dossier_path = tmp / "dossie.json"
            dossier_path.write_text(json.dumps(dossier), encoding="utf-8")
            buf5 = io.StringIO()
            with contextlib.redirect_stdout(buf5):
                rc5 = verifier.main(
                    ["--batch-audit", str(dossier_path), str(valid_path), "--json"]
                )
            self.assertEqual(rc5, 0)
            ledger = json.loads(buf5.getvalue())
            self.assertTrue(ledger["summary"]["all_artifacts_valid"])
            self.assertEqual(ledger["summary"]["total_artifacts"], 2)
            kinds = [e["artifact_kind"] for e in ledger["entries"]]
            self.assertIn("compliance_attestation", kinds)
            att_entry = next(e for e in ledger["entries"] if e["artifact_kind"] == "compliance_attestation")
            self.assertEqual(
                att_entry["canonical_sha256"],
                att["integrity"]["attestation_sha256"],
            )
            ver_ledger = verifier.verify_custody_ledger(ledger)
            self.assertTrue(ver_ledger["ledger_valid"])


class TestHIARBundleAttestationIntegration(unittest.TestCase):
    """Testes da fase HIAR: atestado HIAT embutido no pacote HIAB e no ZIP portátil (retrocompatível)."""

    def _legacy_bundle(self) -> dict:
        return VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle()

    def _attestation_for(self, bundle: dict) -> dict:
        att = TestHIAGCustodyLedger()._build_valid_compliance_attestation()
        comps = {c["component_key"]: c["sha256"] for c in bundle["manifest"]["component_digests"]}
        att["generated_at"] = bundle["generated_at"]
        att["source_digests"] = {
            "master_sha256": bundle["consolidated_dossier"]["master_sha256"],
            "manifest_sha256": bundle["manifest"]["manifest_sha256"],
            "governance_sha256": comps["hicg_governance"],
            "structural_integrity_sha256": comps["hisi_structural_integrity"],
            "atlas_coverage_sha256": comps["hiac_atlas_coverage"],
        }
        att["integrity"]["attestation_sha256"] = verifier.compute_compliance_attestation_sha256(att)
        return att

    def _bundle_with_attestation(self) -> dict:
        bundle = self._legacy_bundle()
        bundle["schema_registry"].append(
            {
                "schema_id": verifier.COMPLIANCE_ATTESTATION_SCHEMA,
                "category": "attestation",
                "canonical_hash_field": "integrity.attestation_sha256",
                "pii_policy": "zero_pii_descriptive_only",
                "description_pt": "Atestado descritivo de conformidade científica (HIAT) embutido.",
            }
        )
        bundle["integrity_cross_check"]["schema_registry_count"] = len(bundle["schema_registry"])
        bundle["compliance_attestation"] = self._attestation_for(bundle)
        bundle["integrity"]["bundle_sha256"] = verifier.compute_reproducibility_bundle_sha256(bundle)
        return bundle

    @staticmethod
    def _run(args: list[str]) -> subprocess.CompletedProcess:
        return subprocess.run(
            [sys.executable, str(CLI_SCRIPT), *args], capture_output=True, text=True, check=False
        )

    def test_bundle_with_attestation_canonical_parity_and_legacy_backward_compatibility(self) -> None:
        import hashlib

        bundle = self._bundle_with_attestation()
        # Paridade canônica: payload de 9 campos (inclui compliance_attestation), chaves ordenadas, UTF-8 compacto.
        payload = {
            k: bundle[k]
            for k in (
                "schema",
                "generated_at",
                "scope_notice",
                "abstention_statement",
                "manifest",
                "consolidated_dossier",
                "schema_registry",
                "integrity_cross_check",
                "compliance_attestation",
            )
        }
        independent = hashlib.sha256(
            json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
        ).hexdigest()
        self.assertEqual(bundle["integrity"]["bundle_sha256"], independent)
        legacy_payload = {k: v for k, v in payload.items() if k != "compliance_attestation"}
        self.assertNotEqual(
            independent,
            hashlib.sha256(
                json.dumps(legacy_payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
            ).hexdigest(),
        )

        res = verifier.verify_reproducibility_bundle(bundle)
        self.assertTrue(res["bundle_valid"])
        self.assertTrue(res["compliance_attestation_present"])
        check = res["compliance_attestation_verification"]
        self.assertTrue(check["compliance_attestation_valid"])
        self.assertTrue(check["source_digests_cross_match"])
        self.assertEqual(len(check["source_digest_checks"]), 5)
        self.assertEqual(check["total_invariants"], 7)

        legacy = self._legacy_bundle()
        legacy_res = verifier.verify_reproducibility_bundle(legacy)
        self.assertTrue(legacy_res["bundle_valid"])
        self.assertFalse(legacy_res["compliance_attestation_present"])
        self.assertIsNone(legacy_res["compliance_attestation_verification"]["compliance_attestation_valid"])

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            bp = tmp / "bundle.json"
            bp.write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")
            html_path = tmp / "bundle.html"
            proc = self._run(["--verify-bundle", str(bp), "--json", "--html-report", str(html_path)])
            self.assertEqual(proc.returncode, 0, msg=proc.stderr)
            out = json.loads(proc.stdout)
            self.assertTrue(out["compliance_attestation_present"])
            self.assertTrue(out["compliance_attestation_verification"]["compliance_attestation_valid"])
            html_text = html_path.read_text(encoding="utf-8")
            self.assertIn("Atestado HIAT embutido", html_text)
            self.assertNotIn("<script", html_text.lower())

            lp = tmp / "legacy.json"
            lp.write_text(json.dumps(legacy, ensure_ascii=False), encoding="utf-8")
            proc_l = self._run(["--verify-bundle", str(lp), "--json"])
            self.assertEqual(proc_l.returncode, 0, msg=proc_l.stderr)
            self.assertFalse(json.loads(proc_l.stdout)["compliance_attestation_present"])

    def test_tampered_embedded_attestation_and_mismatched_source_digests_are_detected(self) -> None:
        bundle = self._bundle_with_attestation()
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)

            # 1) Adultera invariante do atestado sem recalcular attestation_sha256 (recalcula bundle_sha256).
            t1 = copy.deepcopy(bundle)
            t1["compliance_attestation"]["invariants"][0]["evidence_summary_pt"] += " (alterado)"
            t1["integrity"]["bundle_sha256"] = verifier.compute_reproducibility_bundle_sha256(t1)
            p1 = tmp / "t1.json"
            p1.write_text(json.dumps(t1), encoding="utf-8")
            r1 = self._run(["--verify-bundle", str(p1), "--json"])
            self.assertEqual(r1.returncode, 1)
            o1 = json.loads(r1.stdout)
            self.assertFalse(o1["bundle_valid"])
            self.assertFalse(o1["compliance_attestation_verification"]["attestation_sha256_matches"])

            # 2) Digest de origem divergente, com attestation_sha256 e bundle_sha256 recalculados.
            t2 = copy.deepcopy(bundle)
            t2["compliance_attestation"]["source_digests"]["governance_sha256"] = "d" * 64
            t2["compliance_attestation"]["integrity"]["attestation_sha256"] = (
                verifier.compute_compliance_attestation_sha256(t2["compliance_attestation"])
            )
            t2["integrity"]["bundle_sha256"] = verifier.compute_reproducibility_bundle_sha256(t2)
            res2 = verifier.verify_reproducibility_bundle(t2)
            self.assertTrue(res2["bundle_sha256_valid"])
            self.assertTrue(res2["compliance_attestation_verification"]["attestation_sha256_matches"])
            self.assertFalse(res2["compliance_attestation_verification"]["source_digests_cross_match"])
            self.assertFalse(res2["bundle_valid"])

            # 3) Atestado embutido alterado sem recalcular bundle_sha256.
            t3 = copy.deepcopy(bundle)
            t3["compliance_attestation"]["summary"]["met_count"] = 0
            self.assertFalse(verifier.verify_reproducibility_bundle(t3)["bundle_sha256_valid"])

            # 4) Atestado embutido estruturalmente inválido.
            t4 = copy.deepcopy(bundle)
            t4["compliance_attestation"] = {"schema": "x"}
            t4["integrity"]["bundle_sha256"] = verifier.compute_reproducibility_bundle_sha256(t4)
            res4 = verifier.verify_reproducibility_bundle(t4)
            self.assertFalse(res4["bundle_valid"])
            self.assertFalse(res4["compliance_attestation_verification"]["compliance_attestation_valid"])

    def test_zip_exports_compliance_attestation_and_verifies_cross_consistency(self) -> None:
        import zipfile

        bundle = self._bundle_with_attestation()
        legacy = self._legacy_bundle()
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            bp = tmp / "bundle.json"
            bp.write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")
            zp = tmp / "bundle.zip"
            pe = self._run(["--export-zip", str(bp), str(zp), "--json"])
            self.assertEqual(pe.returncode, 0, msg=pe.stderr)
            self.assertIn("compliance_attestation.json", json.loads(pe.stdout)["files"])
            with zipfile.ZipFile(zp, "r") as zf:
                names = zf.namelist()
                self.assertIn("compliance_attestation.json", names)
                self.assertEqual(names, sorted(names))
                sums = zf.read("SHA256SUMS.txt").decode("utf-8")
                self.assertIn("  compliance_attestation.json", sums)
                member = json.loads(zf.read("compliance_attestation.json").decode("utf-8"))
                self.assertEqual(member, bundle["compliance_attestation"])

            pv = self._run(["--verify-zip", str(zp), "--json"])
            self.assertEqual(pv.returncode, 0, msg=pv.stderr)
            ov = json.loads(pv.stdout)
            self.assertTrue(ov["archive_valid"])
            self.assertTrue(ov["zip_verification"]["attestation_member_consistent"])
            self.assertTrue(ov["compliance_attestation_present"])

            # ZIP legado sem compliance_attestation.json continua válido.
            lp = tmp / "legacy.json"
            lp.write_text(json.dumps(legacy, ensure_ascii=False), encoding="utf-8")
            lz = tmp / "legacy.zip"
            self.assertEqual(self._run(["--export-zip", str(lp), str(lz)]).returncode, 0)
            with zipfile.ZipFile(lz, "r") as zf:
                self.assertNotIn("compliance_attestation.json", zf.namelist())
            pl = self._run(["--verify-zip", str(lz), "--json"])
            self.assertEqual(pl.returncode, 0, msg=pl.stderr)
            ol = json.loads(pl.stdout)
            self.assertTrue(ol["archive_valid"])
            self.assertFalse(ol["compliance_attestation_present"])

            # Adultera compliance_attestation.json dentro do ZIP.
            tz = tmp / "tampered.zip"
            with zipfile.ZipFile(zp, "r") as zin, zipfile.ZipFile(tz, "w", zipfile.ZIP_DEFLATED) as zout:
                for item in zin.infolist():
                    data = zin.read(item.filename)
                    if item.filename == "compliance_attestation.json":
                        obj = json.loads(data.decode("utf-8"))
                        obj["summary"]["met_count"] = 0
                        data = (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
                    zout.writestr(item, data)
            pt = self._run(["--verify-zip", str(tz), "--json"])
            self.assertEqual(pt.returncode, 1)
            ot = json.loads(pt.stdout)
            self.assertFalse(ot["archive_valid"])
            self.assertFalse(ot["zip_verification"]["attestation_member_consistent"])

            # Remove compliance_attestation.json de um ZIP cujo bundle embute o atestado.
            mz = tmp / "missing.zip"
            with zipfile.ZipFile(zp, "r") as zin, zipfile.ZipFile(mz, "w", zipfile.ZIP_DEFLATED) as zout:
                for item in zin.infolist():
                    if item.filename != "compliance_attestation.json":
                        zout.writestr(item, zin.read(item.filename))
            pm = self._run(["--verify-zip", str(mz), "--json"])
            self.assertEqual(pm.returncode, 1)
            self.assertFalse(json.loads(pm.stdout)["zip_verification"]["attestation_member_consistent"])

            # --batch-audit: metadados do atestado embutido, ledger ainda verificável.
            pb = self._run(["--batch-audit", str(bp), str(zp), str(lp), str(lz), "--json"])
            self.assertEqual(pb.returncode, 0, msg=pb.stderr)
            ledger = json.loads(pb.stdout)
            meta = ledger["compliance_attestation_metadata"]
            self.assertEqual(len(meta), 4)
            by_label = {m["artifact_label"]: m for m in meta}
            self.assertTrue(by_label["bundle.json"]["compliance_attestation_present"])
            self.assertTrue(by_label["bundle.zip"]["compliance_attestation_valid"])
            self.assertTrue(by_label["bundle.zip"]["zip_attestation_member_consistent"])
            self.assertFalse(by_label["legacy.json"]["compliance_attestation_present"])
            self.assertTrue(verifier.verify_custody_ledger(ledger)["ledger_valid"])


class TestHIATDossierDomainIntegration(unittest.TestCase):
    """HIAT como 14º domínio do dossiê consolidado: projeção descritiva não circular e retrocompatibilidade de 13 domínios."""

    RUST_PROJECTION_VECTOR_SHA256 = "4c51b92dce1ed236c83c4a6289016b0174f5019d866e6ef7dd7efc589f80e0ef"

    @staticmethod
    def _projection_vector_attestation() -> dict:
        return {
            "summary": {
                "total_invariants": 7,
                "met_count": 6,
                "pending_count": 0,
                "descriptive_observation_count": 1,
                "all_required_invariants_met": True,
            },
            "invariants": [
                {
                    "invariant_id": "multidomain_cryptographic_completeness",
                    "status": "atendido",
                    "required": True,
                    "observed_counts": {
                        "component_digests_count": 4,
                        "domains_total": 14,
                        "domains_populated": 14,
                        "domains_empty": 0,
                        "manifest_dossier_hash_match": 1,
                    },
                }
            ],
        }

    def _bundle_14(self) -> dict:
        bundle = VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle()
        att = TestHIAGCustodyLedger()._build_valid_compliance_attestation()
        for inv in att["invariants"]:
            if inv["invariant_id"] == "multidomain_cryptographic_completeness":
                inv["observed_counts"]["domains_total"] = 14
        att["integrity"]["attestation_sha256"] = verifier.compute_compliance_attestation_sha256(att)
        projection_sha = verifier.compute_compliance_domain_projection_sha256(att)
        hiat = {
            "domain_key": "conformidade-cientifica",
            "phase_code": "HIAT",
            "label": "Atestado descritivo de conformidade científica",
            "section_anchor": "conformidade-cientifica",
            "tables": [tc["table_name"] for tc in bundle["consolidated_dossier"]["table_counts"]],
            "record_count": att["summary"]["total_invariants"],
            "evidence_link_count": att["summary"]["met_count"],
            "revoked_or_inactive_count": att["summary"]["pending_count"],
            "earliest_recorded_at": None,
            "latest_recorded_at": None,
            "has_records": True,
            "redacted_fields": ["personal_entries.narrative", "personal_profile.alias"],
            "source_audit_sha256": projection_sha,
        }
        hiat["tables"] = sorted(hiat["tables"])
        hiat["domain_sha256"] = verifier.compute_domain_sha256(hiat)
        dossier = bundle["consolidated_dossier"]
        manifest = bundle["manifest"]
        dossier["domains"].append(copy.deepcopy(hiat))
        dossier["domains"].sort(key=lambda d: d["domain_key"])
        dossier["total_domains"] = len(dossier["domains"])
        dossier["populated_domains"] = sum(1 for d in dossier["domains"] if d["has_records"])
        dossier["empty_domains"] = dossier["total_domains"] - dossier["populated_domains"]
        dossier["master_sha256"] = verifier.compute_master_sha256(
            [(d["domain_key"], d["domain_sha256"]) for d in dossier["domains"]],
            dossier["table_counts"],
            dossier["integrity_hygiene"],
        )
        manifest["domains"] = copy.deepcopy(dossier["domains"])
        manifest["total_domains"] = dossier["total_domains"]
        manifest["populated_domains"] = dossier["populated_domains"]
        manifest["empty_domains"] = dossier["empty_domains"]
        manifest["master_sha256"] = dossier["master_sha256"]
        manifest["component_digests"][0]["sha256"] = dossier["master_sha256"]
        manifest["manifest_sha256"] = verifier.compute_manifest_sha256(
            version=manifest["version"],
            total_domains=manifest["total_domains"],
            populated_domains=manifest["populated_domains"],
            empty_domains=manifest["empty_domains"],
            total_tables=manifest["total_tables"],
            master_sha256=manifest["master_sha256"],
            component_digests=manifest["component_digests"],
            table_counts=manifest["table_counts"],
            recomputed_domains=[(d["domain_key"], d["domain_sha256"]) for d in manifest["domains"]],
            privacy_guarantees=manifest["privacy_guarantees"],
        )
        bundle["integrity_cross_check"]["domain_count"] = 14
        comps = {c["component_key"]: c["sha256"] for c in manifest["component_digests"]}
        att["generated_at"] = bundle["generated_at"]
        att["source_digests"] = {
            "master_sha256": dossier["master_sha256"],
            "manifest_sha256": manifest["manifest_sha256"],
            "governance_sha256": comps["hicg_governance"],
            "structural_integrity_sha256": comps["hisi_structural_integrity"],
            "atlas_coverage_sha256": comps["hiac_atlas_coverage"],
        }
        att["integrity"]["attestation_sha256"] = verifier.compute_compliance_attestation_sha256(att)
        bundle["compliance_attestation"] = att
        bundle["integrity"]["manifest_sha256"] = manifest["manifest_sha256"]
        bundle["integrity"]["dossier_sha256"] = dossier["master_sha256"]
        bundle["integrity"]["bundle_sha256"] = verifier.compute_reproducibility_bundle_sha256(bundle)
        return bundle

    def test_projection_vector_matches_rust_and_excludes_source_digests(self) -> None:
        att = self._projection_vector_attestation()
        self.assertEqual(
            verifier.compute_compliance_domain_projection_sha256(att),
            self.RUST_PROJECTION_VECTOR_SHA256,
        )
        # Acrescentar digests de origem, generated_at ou attestation_sha256 não altera a projeção (não circular).
        enriched = copy.deepcopy(att)
        enriched["generated_at"] = "2026-12-28T00:00:00Z"
        enriched["source_digests"] = {"master_sha256": "f" * 64}
        enriched["integrity"] = {"attestation_sha256": "e" * 64}
        self.assertEqual(
            verifier.compute_compliance_domain_projection_sha256(enriched),
            self.RUST_PROJECTION_VECTOR_SHA256,
        )
        changed = copy.deepcopy(att)
        changed["invariants"][0]["status"] = "pendente"
        self.assertNotEqual(
            verifier.compute_compliance_domain_projection_sha256(changed),
            self.RUST_PROJECTION_VECTOR_SHA256,
        )

    def test_fourteen_domain_bundle_valid_and_thirteen_domain_legacy_still_accepted(self) -> None:
        bundle = self._bundle_14()
        self.assertEqual(len(bundle["consolidated_dossier"]["domains"]), 14)
        res = verifier.verify_reproducibility_bundle(bundle)
        self.assertTrue(res["bundle_valid"], msg=json.dumps(res, ensure_ascii=False)[:2000])
        self.assertEqual(res["domain_count"], 14)
        self.assertTrue(res["compliance_attestation_verification"]["compliance_attestation_valid"])
        proj = verifier.verify_dossier_hiat_domain_projection(
            bundle["consolidated_dossier"], bundle["compliance_attestation"]
        )
        self.assertTrue(proj["hiat_domain_present"])
        self.assertTrue(proj["hiat_domain_projection_valid"])
        hiat = next(d for d in bundle["consolidated_dossier"]["domains"] if d["phase_code"] == "HIAT")
        self.assertNotEqual(
            hiat["source_audit_sha256"],
            bundle["compliance_attestation"]["integrity"]["attestation_sha256"],
        )

        legacy = VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle()
        legacy_res = verifier.verify_reproducibility_bundle(legacy)
        self.assertTrue(legacy_res["bundle_valid"])
        self.assertEqual(legacy_res["domain_count"], 13)
        legacy_proj = verifier.verify_dossier_hiat_domain_projection(
            legacy["consolidated_dossier"], bundle["compliance_attestation"]
        )
        self.assertFalse(legacy_proj["hiat_domain_present"])
        self.assertIsNone(legacy_proj["hiat_domain_projection_valid"])

        # Contagem não suportada (12) continua reprovada.
        bad = copy.deepcopy(bundle)
        bad["integrity_cross_check"]["domain_count"] = 12
        bad["integrity"]["bundle_sha256"] = verifier.compute_reproducibility_bundle_sha256(bad)
        self.assertFalse(verifier.verify_reproducibility_bundle(bad)["cross_check_valid"])

    def test_tampered_hiat_domain_projection_is_detected(self) -> None:
        bundle = self._bundle_14()
        tampered = copy.deepcopy(bundle)
        hiat = next(d for d in tampered["consolidated_dossier"]["domains"] if d["phase_code"] == "HIAT")
        hiat["source_audit_sha256"] = "0" * 64
        proj = verifier.verify_dossier_hiat_domain_projection(
            tampered["consolidated_dossier"], tampered["compliance_attestation"]
        )
        self.assertFalse(proj["hiat_domain_projection_valid"])
        self.assertFalse(verifier.verify_snapshot(tampered["consolidated_dossier"])["self_integrity_valid"])

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            bp = tmp / "bundle14.json"
            bp.write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")
            proc = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--verify-bundle", str(bp), "--json"],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, msg=proc.stderr)
            self.assertEqual(json.loads(proc.stdout)["domain_count"], 14)
            zp = tmp / "bundle14.zip"
            pz = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--export-zip", str(bp), str(zp)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(pz.returncode, 0, msg=pz.stderr)
            pv = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--verify-zip", str(zp), "--json"],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(pv.returncode, 0, msg=pv.stderr)
            pb = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--batch-audit", str(bp), str(zp), "--json"],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(pb.returncode, 0, msg=pb.stderr)
            self.assertTrue(verifier.verify_custody_ledger(json.loads(pb.stdout))["ledger_valid"])



class TestHIRPProvenanceReconciliationAndHIAC(unittest.TestCase):
    """Lote Accelerated 02: verificação offline canônica de HIAC, HIAC na cadeia HIAG e reconciliação cruzada HIRP."""

    def _make_valid_hiac(self, *, total_nodes: int = 3, nodes_with_links: int = 2, total_links: int = 5) -> dict:
        nodes = []
        for idx in range(total_nodes):
            has_links = idx < nodes_with_links
            link_cnt = (total_links - (nodes_with_links - 1)) if (has_links and idx == 0) else (1 if has_links else 0)
            nodes.append(
                {
                    "node_id": f"node-{idx + 1}",
                    "node_label": f"Nó Sintético {idx + 1}",
                    "perspective_key": "cognitiva",
                    "evidence_link_count": link_cnt,
                    "distinct_methods": ["diario"] if has_links else [],
                    "has_links": has_links,
                    "coverage_status": "com_vinculos" if has_links else "sem_vinculos",
                }
            )
        persp_with = 1 if nodes_with_links > 0 else 0
        perspectives = [
            {
                "perspective_key": "cognitiva",
                "perspective_label": "Cognitiva",
                "total_nodes": total_nodes,
                "nodes_with_links": nodes_with_links,
                "nodes_without_links": total_nodes - nodes_with_links,
                "evidence_link_count": total_links if nodes_with_links > 0 else 0,
                "distinct_methods": ["diario"] if nodes_with_links > 0 else [],
                "related_domain_codes": ["HIAV"],
            }
        ]
        domain_bridge = [
            {
                "phase_code": "HIAV",
                "domain_key": "evidencias-atlas",
                "section_anchor": "mapa-evidencias",
                "record_count": total_links,
                "evidence_link_count": total_links,
                "covered_perspectives": ["cognitiva"] if nodes_with_links > 0 else [],
            }
        ]
        hiac = {
            "version": "1.0.0",
            "schema": verifier.ATLAS_DOMAIN_COVERAGE_SCHEMA,
            "ontology_release": "2026.01-sintetico",
            "generated_at": "2026-12-31T08:00:00Z",
            "consent_version": "fase0-v1",
            "consent_accepted_at": "2026-12-31T07:00:00Z",
            "summary": {
                "total_atlas_perspectives": 1,
                "perspectives_with_links": persp_with,
                "perspectives_without_links": 1 - persp_with,
                "total_atlas_nodes": total_nodes,
                "nodes_with_links": nodes_with_links,
                "nodes_without_links": total_nodes - nodes_with_links,
                "total_evidence_links": total_links if nodes_with_links > 0 else 0,
                "distinct_source_methods_linked": 1 if nodes_with_links > 0 else 0,
                "consolidated_domains_total": 1,
                "consolidated_domains_with_records": 1 if total_links > 0 else 0,
            },
            "perspectives": perspectives,
            "nodes": nodes,
            "domain_bridge": domain_bridge,
            "privacy_hygiene": {
                "personal_entries_narrative_read": False,
                "personal_profile_alias_read": False,
            },
            "abstention": "Abstenção explícita de inferência conjunta: dados estritamente sintéticos e descritivos.",
        }
        hiac["atlas_coverage_sha256"] = verifier.compute_atlas_coverage_sha256(hiac)
        return hiac

    def _make_consistent_kit(self) -> dict:
        """Constrói um kit coerente com HICP, HIAE, HIAB, HIAT, HIAC e HIAG compartilhando todos os digests."""
        hiac = self._make_valid_hiac(total_nodes=3, nodes_with_links=2, total_links=5)
        bundle = TestHIATDossierDomainIntegration()._bundle_14()
        dossier = bundle["consolidated_dossier"]
        manifest = bundle["manifest"]
        att = bundle["compliance_attestation"]

        # Sincronizar HIAC em HICP, HIAE e HIAT
        for d in dossier["domains"]:
            if d["phase_code"] == "HIAC":
                d["record_count"] = hiac["summary"]["total_atlas_nodes"]
                d["evidence_link_count"] = hiac["summary"]["total_evidence_links"]
                d["source_audit_sha256"] = hiac["atlas_coverage_sha256"]
                d["domain_sha256"] = verifier.compute_domain_sha256(d)
        dossier["master_sha256"] = verifier.compute_master_sha256(
            [(d["domain_key"], d["domain_sha256"]) for d in dossier["domains"]],
            dossier["table_counts"],
            dossier["integrity_hygiene"],
        )

        manifest["domains"] = copy.deepcopy(dossier["domains"])
        manifest["master_sha256"] = dossier["master_sha256"]
        for c in manifest["component_digests"]:
            if c["component_key"] == "consolidated_dossier_master":
                c["sha256"] = dossier["master_sha256"]
            elif c["component_key"] == "hiac_atlas_coverage":
                c["sha256"] = hiac["atlas_coverage_sha256"]
        manifest["manifest_sha256"] = verifier.compute_manifest_sha256(
            version=manifest["version"],
            total_domains=manifest["total_domains"],
            populated_domains=manifest["populated_domains"],
            empty_domains=manifest["empty_domains"],
            total_tables=manifest["total_tables"],
            master_sha256=manifest["master_sha256"],
            component_digests=manifest["component_digests"],
            table_counts=manifest["table_counts"],
            recomputed_domains=[(d["domain_key"], d["domain_sha256"]) for d in manifest["domains"]],
            privacy_guarantees=manifest["privacy_guarantees"],
        )

        comps = {c["component_key"]: c["sha256"] for c in manifest["component_digests"]}
        att["source_digests"] = {
            "master_sha256": dossier["master_sha256"],
            "manifest_sha256": manifest["manifest_sha256"],
            "governance_sha256": comps["hicg_governance"],
            "structural_integrity_sha256": comps["hisi_structural_integrity"],
            "atlas_coverage_sha256": hiac["atlas_coverage_sha256"],
        }
        for inv in att["invariants"]:
            if inv["invariant_id"] == "ontology_atlas_coverage":
                inv["status"] = "atendido"
        att["summary"]["met_count"] = sum(1 for inv in att["invariants"] if inv["status"] == "atendido")
        att["summary"]["pending_count"] = sum(1 for inv in att["invariants"] if inv["status"] == "pendente")
        att["summary"]["descriptive_observation_count"] = sum(1 for inv in att["invariants"] if inv["status"] == "observacao_descritiva")
        att["summary"]["all_mandatory_met"] = all(inv["status"] == "atendido" for inv in att["invariants"] if inv.get("required"))
        # Atualizar projeção HIAT no domínio 14 após garantir status ontology_atlas_coverage
        proj_sha = verifier.compute_compliance_domain_projection_sha256(att)
        for d in dossier["domains"]:
            if d["phase_code"] == "HIAT":
                d["source_audit_sha256"] = proj_sha
                d["domain_sha256"] = verifier.compute_domain_sha256(d)
        dossier["master_sha256"] = verifier.compute_master_sha256(
            [(d["domain_key"], d["domain_sha256"]) for d in dossier["domains"]],
            dossier["table_counts"],
            dossier["integrity_hygiene"],
        )
        manifest["domains"] = copy.deepcopy(dossier["domains"])
        manifest["master_sha256"] = dossier["master_sha256"]
        for c in manifest["component_digests"]:
            if c["component_key"] == "consolidated_dossier_master":
                c["sha256"] = dossier["master_sha256"]
        manifest["manifest_sha256"] = verifier.compute_manifest_sha256(
            version=manifest["version"],
            total_domains=manifest["total_domains"],
            populated_domains=manifest["populated_domains"],
            empty_domains=manifest["empty_domains"],
            total_tables=manifest["total_tables"],
            master_sha256=manifest["master_sha256"],
            component_digests=manifest["component_digests"],
            table_counts=manifest["table_counts"],
            recomputed_domains=[(d["domain_key"], d["domain_sha256"]) for d in manifest["domains"]],
            privacy_guarantees=manifest["privacy_guarantees"],
        )
        att["source_digests"]["master_sha256"] = dossier["master_sha256"]
        att["source_digests"]["manifest_sha256"] = manifest["manifest_sha256"]
        att["integrity"]["attestation_sha256"] = verifier.compute_compliance_attestation_sha256(att)

        bundle["consolidated_dossier"] = dossier
        bundle["manifest"] = manifest
        bundle["compliance_attestation"] = att
        bundle["integrity"]["manifest_sha256"] = manifest["manifest_sha256"]
        bundle["integrity"]["dossier_sha256"] = dossier["master_sha256"]
        bundle["integrity"]["bundle_sha256"] = verifier.compute_reproducibility_bundle_sha256(bundle)

        return {
            "dossier": dossier,
            "manifest": manifest,
            "bundle": bundle,
            "attestation": att,
            "hiac": hiac,
        }

    def test_verify_atlas_domain_coverage_valid_tampered_and_cli_html(self) -> None:
        hiac = self._make_valid_hiac()
        res = verifier.verify_atlas_domain_coverage(hiac)
        self.assertTrue(res["atlas_coverage_valid"], msg=res["errors"])
        self.assertEqual(res["schema"], verifier.ATLAS_COVERAGE_VERIFICATION_SCHEMA)
        self.assertTrue(res["atlas_coverage_sha256_valid"])
        self.assertTrue(res["summary_counts_valid"])
        self.assertTrue(res["privacy_hygiene_valid"])
        self.assertEqual(res["declared_atlas_coverage_sha256"], res["recomputed_atlas_coverage_sha256"])

        # Hash adulterado falha
        bad_sha = copy.deepcopy(hiac)
        bad_sha["atlas_coverage_sha256"] = "0" * 64
        bad_sha_res = verifier.verify_atlas_domain_coverage(bad_sha)
        self.assertFalse(bad_sha_res["atlas_coverage_valid"])
        self.assertFalse(bad_sha_res["atlas_coverage_sha256_valid"])

        # Violação de privacidade falha mesmo com hash recalculado
        bad_priv = copy.deepcopy(hiac)
        bad_priv["privacy_hygiene"]["personal_profile_alias_read"] = True
        bad_priv["atlas_coverage_sha256"] = verifier.compute_atlas_coverage_sha256(bad_priv)
        bad_priv_res = verifier.verify_atlas_domain_coverage(bad_priv)
        self.assertFalse(bad_priv_res["atlas_coverage_valid"])
        self.assertFalse(bad_priv_res["privacy_hygiene_valid"])

        # CLI --verify-atlas-coverage --json --html-report
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            hiac_path = tmp / "hiac.json"
            html_path = tmp / "hiac.html"
            hiac_path.write_text(json.dumps(hiac, ensure_ascii=False), encoding="utf-8")
            proc = subprocess.run(
                [
                    sys.executable,
                    str(CLI_SCRIPT),
                    "--verify-atlas-coverage",
                    str(hiac_path),
                    "--json",
                    "--html-report",
                    str(html_path),
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, msg=proc.stderr)
            out = json.loads(proc.stdout)
            self.assertTrue(out["atlas_coverage_valid"])
            html_text = html_path.read_text(encoding="utf-8")
            self.assertIn("VÁLIDO", html_text)
            self.assertIn(hiac["atlas_coverage_sha256"], html_text)

    def test_hiac_supported_in_custody_batch_audit_and_append_ledger(self) -> None:
        kit = self._make_consistent_kit()
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            dp = tmp / "dossier.json"
            hp = tmp / "hiac.json"
            ap = tmp / "attestation.json"
            dp.write_text(json.dumps(kit["dossier"], ensure_ascii=False), encoding="utf-8")
            hp.write_text(json.dumps(kit["hiac"], ensure_ascii=False), encoding="utf-8")
            ap.write_text(json.dumps(kit["attestation"], ensure_ascii=False), encoding="utf-8")

            ledger = verifier.audit_custody_batch([dp, hp])
            self.assertTrue(ledger["summary"]["all_artifacts_valid"])
            self.assertEqual(ledger["summary"]["total_artifacts"], 2)
            kinds = {e["artifact_kind"] for e in ledger["entries"]}
            self.assertEqual(kinds, {"consolidated_dossier", "atlas_domain_coverage"})
            ver = verifier.verify_custody_ledger(ledger)
            self.assertTrue(ver["ledger_valid"])

            lp = tmp / "ledger.json"
            lp.write_text(json.dumps(ledger, ensure_ascii=False), encoding="utf-8")
            extended = verifier.append_custody_ledger(lp, [ap])
            self.assertTrue(extended["summary"]["all_artifacts_valid"])
            self.assertEqual(extended["summary"]["total_artifacts"], 3)
            self.assertTrue(verifier.verify_custody_ledger(extended)["ledger_valid"])

    def test_reconcile_artifacts_full_kit_order_independent_and_cli_zip(self) -> None:
        kit = self._make_consistent_kit()
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            dp = tmp / "dossier.json"
            mp = tmp / "manifest.json"
            bp = tmp / "bundle.json"
            ap = tmp / "attestation.json"
            hp = tmp / "hiac.json"
            zp = tmp / "bundle.zip"
            lp = tmp / "ledger.json"
            html_path = tmp / "reconciliation.html"

            dp.write_text(json.dumps(kit["dossier"], ensure_ascii=False), encoding="utf-8")
            mp.write_text(json.dumps(kit["manifest"], ensure_ascii=False), encoding="utf-8")
            bp.write_text(json.dumps(kit["bundle"], ensure_ascii=False), encoding="utf-8")
            ap.write_text(json.dumps(kit["attestation"], ensure_ascii=False), encoding="utf-8")
            hp.write_text(json.dumps(kit["hiac"], ensure_ascii=False), encoding="utf-8")

            ok_zip, _ = verifier.export_reproducibility_zip(bp, zp)
            self.assertTrue(ok_zip)

            ledger = verifier.audit_custody_batch([dp, mp, bp, ap, hp])
            lp.write_text(json.dumps(ledger, ensure_ascii=False), encoding="utf-8")

            res1 = verifier.reconcile_artifact_paths([dp, mp, bp, ap, hp, lp])
            res2 = verifier.reconcile_artifact_paths([lp, hp, ap, bp, mp, dp])
            self.assertTrue(res1["reconciliation_valid"], msg=res1["errors"])
            self.assertEqual(res1["schema"], verifier.PROVENANCE_RECONCILIATION_SCHEMA)
            self.assertEqual(res1["reconciliation_sha256"], res2["reconciliation_sha256"])
            self.assertEqual(res1["summary"]["reconciled_anchors"], 6)
            self.assertEqual(res1["summary"]["divergent_anchors"], 0)
            self.assertTrue(res1["custody_inclusion"]["all_covered"])
            self.assertEqual(res1["custody_inclusion"]["covered_in_ledger"], 5)

            # CLI com ZIP + HTML report
            proc = subprocess.run(
                [
                    sys.executable,
                    str(CLI_SCRIPT),
                    "--reconcile-artifacts",
                    str(zp),
                    str(ap),
                    str(hp),
                    "--json",
                    "--html-report",
                    str(html_path),
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, msg=proc.stderr)
            cli_out = json.loads(proc.stdout)
            self.assertTrue(cli_out["reconciliation_valid"])
            self.assertIn(cli_out["reconciliation_sha256"], html_path.read_text(encoding="utf-8"))

    def test_reconcile_artifacts_detects_anchor_divergence_and_missing_ledger(self) -> None:
        kit = self._make_consistent_kit()
        # 1. Divergência de atlas_coverage_sha256 entre HIAC diferente e HIAT
        other_hiac = self._make_valid_hiac(total_nodes=4, nodes_with_links=1, total_links=2)
        div_res = verifier.reconcile_artifacts(
            [
                ("dossier.json", kit["dossier"]),
                ("hiac_other.json", other_hiac),
                ("attestation.json", kit["attestation"]),
            ]
        )
        self.assertFalse(div_res["reconciliation_valid"])
        self.assertGreater(div_res["summary"]["divergent_anchors"], 0)
        self.assertGreater(div_res["summary"]["coverage_checks_divergent"], 0)

        # 2. Artefato ausente no livro-razão HIAG fornecido
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            dp = tmp / "dossier.json"
            ap = tmp / "attestation.json"
            dp.write_text(json.dumps(kit["dossier"], ensure_ascii=False), encoding="utf-8")
            ap.write_text(json.dumps(kit["attestation"], ensure_ascii=False), encoding="utf-8")
            partial_ledger = verifier.audit_custody_batch([dp])
            missing_res = verifier.reconcile_artifacts(
                [
                    ("dossier.json", kit["dossier"]),
                    ("attestation.json", kit["attestation"]),
                    ("ledger.json", partial_ledger),
                ]
            )
            self.assertFalse(missing_res["reconciliation_valid"])
            self.assertFalse(missing_res["custody_inclusion"]["all_covered"])
            self.assertEqual(missing_res["custody_inclusion"]["missing_from_ledger"], 1)

if __name__ == "__main__":
    unittest.main()


class TestHIALIncrementalCustodyLedger(unittest.TestCase):
    """Testes unitários da fase HIAL: livro-razão vivo (4 entradas) e extensão incremental --append-ledger."""

    @staticmethod
    def _build_live_four_entry_ledger() -> dict:
        bundle = VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle()
        att = TestHIAGCustodyLedger()._build_valid_compliance_attestation()
        gen_at = bundle["generated_at"]
        specs = [
            (
                "hirs-dossie-consolidado.json",
                "consolidated_dossier",
                bundle["consolidated_dossier"]["schema"],
                bundle["consolidated_dossier"]["master_sha256"],
            ),
            (
                "hirs-manifesto-arquivavel.json",
                "archival_manifest",
                bundle["manifest"]["schema"],
                bundle["manifest"]["manifest_sha256"],
            ),
            (
                "hirs-pacote-reprodutibilidade.json",
                "reproducibility_bundle",
                bundle["schema"],
                bundle["integrity"]["bundle_sha256"],
            ),
            (
                "hirs-atestado-conformidade.json",
                "compliance_attestation",
                att["schema"],
                att["integrity"]["attestation_sha256"],
            ),
        ]
        entries = []
        prev_hash = verifier.CUSTODY_GENESIS_SHA256
        for idx, (label, kind, schema, canonical_sha) in enumerate(specs, start=1):
            entry = {
                "sequence_index": idx,
                "artifact_label": label,
                "artifact_kind": kind,
                "detected_schema": schema,
                "generated_at": gen_at,
                "canonical_sha256": canonical_sha,
                "raw_file_sha256": None,
                "valid": True,
                "errors": [],
                "prev_entry_sha256": prev_hash,
            }
            entry["entry_sha256"] = verifier.compute_custody_entry_sha256(entry)
            entries.append(entry)
            prev_hash = entry["entry_sha256"]
        summary = {
            "total_artifacts": 4,
            "valid_artifacts": 4,
            "invalid_artifacts": 0,
            "all_artifacts_valid": True,
        }
        ledger = {
            "schema": verifier.CUSTODY_LEDGER_SCHEMA,
            "version": verifier.CUSTODY_LEDGER_VERSION,
            "hash_algorithm": "sha256",
            "canonicalization": "rfc8785_sorted_keys_utf8",
            "genesis_sha256": verifier.CUSTODY_GENESIS_SHA256,
            "abstention_statement": verifier.CUSTODY_ABSTENTION_TEXT,
            "summary": summary,
            "entries": entries,
        }
        ledger["ledger_sha256"] = verifier.compute_custody_ledger_sha256(ledger)
        return ledger

    def test_live_four_entry_genesis_ledger_verifies_cleanly(self) -> None:
        ledger = self._build_live_four_entry_ledger()
        res = verifier.verify_custody_ledger(ledger)
        self.assertTrue(res["ledger_valid"])
        self.assertTrue(res["chain_intact"])
        self.assertTrue(res["ledger_sha256_valid"])
        self.assertEqual(res["total_artifacts"], 4)

    def test_append_custody_ledger_preserves_genesis_and_prior_hashes(self) -> None:
        base_ledger = self._build_live_four_entry_ledger()
        dossier = VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle()["consolidated_dossier"]
        att = TestHIAGCustodyLedger()._build_valid_compliance_attestation()

        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            base_path = tmp_dir / "base-ledger.json"
            doss_path = tmp_dir / "extra-dossier.json"
            att_path = tmp_dir / "extra-attestation.json"
            html_path = tmp_dir / "extended-report.html"

            base_path.write_text(json.dumps(base_ledger), encoding="utf-8")
            doss_path.write_text(json.dumps(dossier), encoding="utf-8")
            att_path.write_text(json.dumps(att), encoding="utf-8")

            extended = verifier.append_custody_ledger(base_path, [doss_path, att_path])
            self.assertEqual(extended["summary"]["total_artifacts"], 6)
            self.assertTrue(extended["summary"]["all_artifacts_valid"])
            # Entradas 1..4 preservadas byte a byte
            for idx in range(4):
                self.assertEqual(
                    extended["entries"][idx]["entry_sha256"],
                    base_ledger["entries"][idx]["entry_sha256"],
                )
            # Entrada 5 encadeada à cauda do livro-razão base
            self.assertEqual(
                extended["entries"][4]["prev_entry_sha256"],
                base_ledger["entries"][3]["entry_sha256"],
            )
            self.assertEqual(extended["entries"][4]["sequence_index"], 5)
            self.assertEqual(extended["entries"][5]["sequence_index"], 6)

            check = verifier.verify_custody_ledger(extended)
            self.assertTrue(check["ledger_valid"])
            self.assertTrue(check["chain_intact"])

            # CLI --append-ledger com --json e --html-report
            import contextlib
            stdout_buf = io.StringIO()
            with contextlib.redirect_stdout(stdout_buf):
                rc = verifier.main(
                    [
                        "--append-ledger",
                        str(base_path),
                        str(doss_path),
                        str(att_path),
                        "--json",
                        "--html-report",
                        str(html_path),
                    ]
                )
            self.assertEqual(rc, 0)
            cli_ledger = json.loads(stdout_buf.getvalue())
            self.assertEqual(cli_ledger["ledger_sha256"], extended["ledger_sha256"])
            html = html_path.read_text(encoding="utf-8")
            self.assertNotIn("<script", html.lower())
            self.assertIn(extended["ledger_sha256"], html)

    def test_append_custody_ledger_rejects_tampered_base_with_exit_1(self) -> None:
        tampered = self._build_live_four_entry_ledger()
        tampered["entries"][0]["artifact_label"] = "adulterado.json"
        att = TestHIAGCustodyLedger()._build_valid_compliance_attestation()

        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            base_path = tmp_dir / "tampered-ledger.json"
            att_path = tmp_dir / "extra-attestation.json"
            base_path.write_text(json.dumps(tampered), encoding="utf-8")
            att_path.write_text(json.dumps(att), encoding="utf-8")

            with self.assertRaises(verifier.CustodyBaseLedgerTamperedError):
                verifier.append_custody_ledger(base_path, [att_path])

            rc = verifier.main(["--append-ledger", str(base_path), str(att_path)])
            self.assertEqual(rc, 1)

    def test_reproducibility_bundle_accepts_20_schema_registry_with_custody_ledger(self) -> None:
        bundle = VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle()
        bundle["schema_registry"].append(
            {
                "schema_id": "hirs-ultra.analysis.custody-ledger/v1",
                "category": "custody",
                "canonical_hash_field": "ledger_sha256",
                "pii_policy": "zero_pii_descriptive_only",
                "description_pt": "Livro-razão criptográfico encadeado por SHA-256 (HIAG/HIAL).",
            }
        )
        bundle["integrity_cross_check"]["schema_registry_count"] = len(bundle["schema_registry"])
        bundle["integrity"]["bundle_sha256"] = verifier.compute_reproducibility_bundle_sha256(bundle)
        res = verifier.verify_reproducibility_bundle(bundle)
        self.assertTrue(res["bundle_valid"])
        self.assertTrue(res["schema_registry_valid"])
        self.assertEqual(res["schema_registry_count"], len(bundle["schema_registry"]))


class TestHICLCustodyLedgerComparison(unittest.TestCase):
    """Testes unitários da fase HICL: comparação offline descritiva --compare-ledgers."""

    def _base(self) -> dict:
        return TestHIALIncrementalCustodyLedger._build_live_four_entry_ledger()

    def _extend(self, base: dict, paths_content: list[tuple[str, dict]], tmp_dir: Path) -> dict:
        base_path = tmp_dir / f"base-{len(list(tmp_dir.iterdir()))}.json"
        base_path.write_text(json.dumps(base), encoding="utf-8")
        artifact_paths = []
        for name, content in paths_content:
            p = tmp_dir / name
            p.write_text(json.dumps(content), encoding="utf-8")
            artifact_paths.append(p)
        return verifier.append_custody_ledger(base_path, artifact_paths)

    def test_identical_ledgers(self) -> None:
        base = self._base()
        res = verifier.compare_custody_ledgers(base, "a.json", copy.deepcopy(base), "b.json")
        self.assertEqual(res["schema"], "hirs-ultra.analysis.custody-ledger-comparison/v1")
        self.assertTrue(res["both_ledgers_valid"])
        self.assertTrue(res["comparison_performed"])
        self.assertEqual(res["relationship"], "identical")
        self.assertTrue(res["identical"])
        self.assertEqual(res["shared_prefix_length"], 4)
        self.assertIsNone(res["first_divergence_index"])
        self.assertIsNone(res["first_divergence"])
        self.assertEqual(res["entries_only_in_a"], 0)
        self.assertEqual(res["entries_only_in_b"], 0)
        self.assertFalse(res["a_is_strict_prefix_of_b"])
        self.assertFalse(res["b_is_strict_prefix_of_a"])

    def test_strict_extension_both_directions_and_cli(self) -> None:
        base = self._base()
        att = TestHIAGCustodyLedger()._build_valid_compliance_attestation()
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            extended = self._extend(base, [("extra-atestado-hicl.json", att)], tmp_dir)
            self.assertEqual(extended["summary"]["total_artifacts"], 5)
            res = verifier.compare_custody_ledgers(base, "a.json", extended, "b.json")
            self.assertEqual(res["relationship"], "a_strict_prefix_of_b")
            self.assertTrue(res["a_is_strict_prefix_of_b"])
            self.assertEqual(res["shared_prefix_length"], 4)
            self.assertEqual(res["first_divergence_index"], 5)
            self.assertFalse(res["first_divergence"]["side_a"]["present"])
            self.assertTrue(res["first_divergence"]["side_b"]["present"])
            self.assertEqual(res["first_divergence"]["side_b"]["artifact_label"], "extra-atestado-hicl.json")
            self.assertEqual(res["first_divergence"]["side_b"]["artifact_kind"], "compliance_attestation")
            self.assertEqual(res["first_divergence"]["side_b"]["entry_sha256"], extended["entries"][4]["entry_sha256"])
            self.assertEqual(res["entries_only_in_a"], 0)
            self.assertEqual(res["entries_only_in_b"], 1)
            self.assertEqual(res["side_a"]["entry_count"], 4)
            self.assertEqual(res["side_b"]["entry_count"], 5)

            rev = verifier.compare_custody_ledgers(extended, "b.json", base, "a.json")
            self.assertEqual(rev["relationship"], "b_strict_prefix_of_a")
            self.assertTrue(rev["b_is_strict_prefix_of_a"])
            self.assertEqual(rev["entries_only_in_a"], 1)
            self.assertEqual(rev["entries_only_in_b"], 0)

            a_path = tmp_dir / "lado-a.json"
            b_path = tmp_dir / "lado-b.json"
            html_path = tmp_dir / "comparacao.html"
            a_path.write_text(json.dumps(base), encoding="utf-8")
            b_path.write_text(json.dumps(extended), encoding="utf-8")
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                rc = verifier.main(["--compare-ledgers", str(a_path), str(b_path), "--json", "--html-report", str(html_path)])
            self.assertEqual(rc, 0)
            cli = json.loads(out.getvalue())
            self.assertEqual(cli["relationship"], "a_strict_prefix_of_b")
            self.assertEqual(cli["side_a"]["source_label"], "lado-a.json")
            html_text = html_path.read_text(encoding="utf-8")
            self.assertNotIn("<script", html_text.lower())
            self.assertIn("HICL", html_text)
            self.assertIn(extended["entries"][4]["entry_sha256"], html_text)
            out2 = io.StringIO()
            with contextlib.redirect_stdout(out2):
                rc2 = verifier.main(["--compare-ledgers", str(a_path), str(b_path)])
            self.assertEqual(rc2, 0)
            self.assertIn("Prefixo compartilhado", out2.getvalue())

    def test_divergence_reports_first_index_and_both_sides(self) -> None:
        base = self._base()
        att = TestHIAGCustodyLedger()._build_valid_compliance_attestation()
        dossier = VerifyConsolidatedDossierTests()._build_valid_reproducibility_bundle()["consolidated_dossier"]
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            ext_att = self._extend(base, [("extra-atestado-hicl.json", att)], tmp_dir)
            ext_doss = self._extend(base, [("extra-dossie-hicl.json", dossier)], tmp_dir)
            res = verifier.compare_custody_ledgers(ext_att, "a.json", ext_doss, "b.json")
            self.assertEqual(res["relationship"], "divergent")
            self.assertEqual(res["shared_prefix_length"], 4)
            self.assertEqual(res["first_divergence_index"], 5)
            self.assertEqual(res["first_divergence"]["side_a"]["artifact_label"], "extra-atestado-hicl.json")
            self.assertEqual(res["first_divergence"]["side_b"]["artifact_label"], "extra-dossie-hicl.json")
            self.assertNotEqual(
                res["first_divergence"]["side_a"]["entry_sha256"],
                res["first_divergence"]["side_b"]["entry_sha256"],
            )
            self.assertEqual(res["entries_only_in_a"], 1)
            self.assertEqual(res["entries_only_in_b"], 1)
            self.assertFalse(res["identical"])

    def test_tampered_ledger_blocks_comparison_exit_1_and_malformed_exit_2(self) -> None:
        base = self._base()
        tampered = copy.deepcopy(base)
        tampered["entries"][1]["artifact_label"] = "adulterado-hicl.json"
        res = verifier.compare_custody_ledgers(base, "a.json", tampered, "b.json")
        self.assertFalse(res["both_ledgers_valid"])
        self.assertTrue(res["side_a"]["ledger_valid"])
        self.assertFalse(res["side_b"]["ledger_valid"])
        self.assertTrue(len(res["side_b"]["reasons"]) > 0)
        self.assertFalse(res["comparison_performed"])
        self.assertEqual(res["relationship"], "not_compared")
        self.assertIsNone(res["shared_prefix_length"])
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            a_path = tmp_dir / "a.json"
            t_path = tmp_dir / "t.json"
            m_path = tmp_dir / "m.json"
            a_path.write_text(json.dumps(base), encoding="utf-8")
            t_path.write_text(json.dumps(tampered), encoding="utf-8")
            m_path.write_text("{ nao e json", encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(verifier.main(["--compare-ledgers", str(a_path), str(t_path), "--json"]), 1)
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(verifier.main(["--compare-ledgers", str(a_path), str(m_path)]), 2)
            proc = subprocess.run(
                [sys.executable, str(CLI_SCRIPT), "--compare-ledgers", str(a_path)],
                capture_output=True, text=True, cwd=REPO_ROOT,
            )
            self.assertEqual(proc.returncode, 2)
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(verifier.main(["--compare-ledgers", str(a_path), str(a_path), "--verify-ledger", str(a_path)]), 2)


class TestHICGHISICanonicalVerificationAndFullHIRP(unittest.TestCase):
    """Testes do Lote Accelerated 03: verificação canônica HICG e HISI, custódia e reconciliação HIRP completa."""

    @staticmethod
    def _build_valid_hicg() -> dict:
        hicg = {
            "version": "1.0.0",
            "schema": verifier.CONSENT_GOVERNANCE_SCHEMA,
            "ontology_release": "0.200.0",
            "generated_at": "2026-12-31T10:00:00Z",
            "consent_events_table_rows": 2,
            "total_events": 2,
            "distinct_scopes": 2,
            "distinct_versions": 1,
            "granted_events": 2,
            "revoked_events": 0,
            "active_scopes_count": 2,
            "revoked_scopes_count": 0,
            "earliest_event_at": "2026-12-30T10:00:00Z",
            "latest_event_at": "2026-12-30T10:05:00Z",
            "by_scope": [
                {
                    "scope": "pesquisa",
                    "current_status": "ativo",
                    "total_events": 1,
                    "granted_count": 1,
                    "revoked_count": 0,
                    "latest_version": "1.0",
                    "versions_seen": ["1.0"],
                    "first_event_at": "2026-12-30T10:00:00Z",
                    "last_event_at": "2026-12-30T10:00:00Z",
                },
                {
                    "scope": "digital",
                    "current_status": "ativo",
                    "total_events": 1,
                    "granted_count": 1,
                    "revoked_count": 0,
                    "latest_version": "1.0",
                    "versions_seen": ["1.0"],
                    "first_event_at": "2026-12-30T10:05:00Z",
                    "last_event_at": "2026-12-30T10:05:00Z",
                },
            ],
            "by_version": [
                {
                    "version": "1.0",
                    "total_events": 2,
                    "granted_count": 2,
                    "revoked_count": 0,
                    "scopes": ["digital", "pesquisa"],
                }
            ],
            "events": [
                {
                    "event_id": "evt-1",
                    "source_table": "consent_events",
                    "scope": "pesquisa",
                    "action": "granted",
                    "version": "1.0",
                    "recorded_at": "2026-12-30T10:00:00Z",
                    "linked_runs_count": 1,
                },
                {
                    "event_id": "evt-2",
                    "source_table": "consent_events",
                    "scope": "digital",
                    "action": "granted",
                    "version": "1.0",
                    "recorded_at": "2026-12-30T10:05:00Z",
                    "linked_runs_count": 0,
                },
            ],
            "governance_sha256": "",
            "abstention": "Abstenção explícita de inferência conjunta: registro descritivo de eventos de consentimento.",
        }
        hicg["governance_sha256"] = verifier.compute_consent_governance_sha256(hicg)
        return hicg

    @staticmethod
    def _build_valid_hisi() -> dict:
        tables = [
            "consent_events",
            "digital_observations",
            "digital_sources",
            "evidence_links",
            "hmaa_sessions",
            "investigation_plans",
            "personal_entries",
            "personal_profile",
            "professional_results",
            "runs",
            "self_assessment_responses",
            "sessions",
        ]
        hisi = {
            "version": "1.0.0",
            "schema": verifier.STRUCTURAL_INTEGRITY_SCHEMA,
            "ontology_release": "0.200.0",
            "generated_at": "2026-12-31T10:00:00Z",
            "tables_covered_count": 12,
            "tables_covered": tables,
            "total_checks": 2,
            "checks_ok": 2,
            "checks_with_findings": 0,
            "checks_not_applicable": 0,
            "total_findings_count": 0,
            "personal_entries_narrative_read": False,
            "personal_profile_alias_read": False,
            "checks": [
                {
                    "check_key": "orphan_evidence_links",
                    "category": "referential",
                    "label": "Vínculos órfãos",
                    "tables_inspected": ["evidence_links", "runs"],
                    "status": "ok",
                    "inspected_count": 3,
                    "finding_count": 0,
                    "detail": "Nenhum vínculo órfão detectado.",
                },
                {
                    "check_key": "temporal_order",
                    "category": "temporal",
                    "label": "Ordem temporal",
                    "tables_inspected": ["consent_events"],
                    "status": "ok",
                    "inspected_count": 2,
                    "finding_count": 0,
                    "detail": "Timestamps coerentes.",
                },
            ],
            "version_diversity": [
                {
                    "table_name": "consent_events",
                    "column_name": "version",
                    "row_count": 2,
                    "distinct_versions_count": 1,
                    "versions": ["1.0"],
                }
            ],
            "structural_integrity_sha256": "",
            "abstention": "Abstenção explícita de inferência conjunta: auditoria exclusivamente estrutural.",
        }
        hisi["structural_integrity_sha256"] = verifier.compute_structural_integrity_sha256(hisi)
        return hisi

    def test_hicg_valid_tampered_pii_and_cli_html_report(self) -> None:
        hicg = self._build_valid_hicg()
        res = verifier.verify_consent_governance_audit(hicg)
        self.assertTrue(res["governance_valid"])
        self.assertEqual(res["schema"], verifier.CONSENT_GOVERNANCE_VERIFICATION_SCHEMA)
        self.assertEqual(res["declared_governance_sha256"], res["recomputed_governance_sha256"])

        tampered = copy.deepcopy(hicg)
        tampered["granted_events"] = 1
        res_bad = verifier.verify_consent_governance_audit(tampered)
        self.assertFalse(res_bad["governance_valid"])
        self.assertFalse(res_bad["governance_sha256_valid"])

        pii = copy.deepcopy(hicg)
        pii["alias"] = "proibido"
        res_pii = verifier.verify_consent_governance_audit(pii)
        self.assertFalse(res_pii["governance_valid"])
        self.assertFalse(res_pii["privacy_hygiene_valid"])

        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "hicg.json"
            h = Path(tmp) / "hicg.html"
            p.write_text(json.dumps(hicg), encoding="utf-8")
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = verifier.main(["--verify-consent-governance", str(p), "--json", "--html-report", str(h)])
            self.assertEqual(rc, 0)
            out = json.loads(buf.getvalue())
            self.assertTrue(out["governance_valid"])
            html_txt = h.read_text(encoding="utf-8")
            self.assertIn(hicg["governance_sha256"], html_txt)
            self.assertNotIn("<script", html_txt.lower())

    def test_hisi_valid_tampered_pii_and_cli_html_report(self) -> None:
        hisi = self._build_valid_hisi()
        res = verifier.verify_structural_integrity_audit(hisi)
        self.assertTrue(res["structural_integrity_valid"])
        self.assertEqual(res["schema"], verifier.STRUCTURAL_INTEGRITY_VERIFICATION_SCHEMA)

        tampered = copy.deepcopy(hisi)
        tampered["checks_ok"] = 1
        res_bad = verifier.verify_structural_integrity_audit(tampered)
        self.assertFalse(res_bad["structural_integrity_valid"])
        self.assertFalse(res_bad["structural_integrity_sha256_valid"])
        self.assertFalse(res_bad["counts_consistent"])

        pii = copy.deepcopy(hisi)
        pii["personal_entries_narrative_read"] = True
        pii["structural_integrity_sha256"] = verifier.compute_structural_integrity_sha256(pii)
        res_pii = verifier.verify_structural_integrity_audit(pii)
        self.assertFalse(res_pii["structural_integrity_valid"])
        self.assertFalse(res_pii["privacy_hygiene_valid"])

        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "hisi.json"
            h = Path(tmp) / "hisi.html"
            p.write_text(json.dumps(hisi), encoding="utf-8")
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = verifier.main(["--verify-structural-integrity", str(p), "--json", "--html-report", str(h)])
            self.assertEqual(rc, 0)
            out = json.loads(buf.getvalue())
            self.assertTrue(out["structural_integrity_valid"])
            html_txt = h.read_text(encoding="utf-8")
            self.assertIn(hisi["structural_integrity_sha256"], html_txt)
            self.assertNotIn("<script", html_txt.lower())

    def test_hicg_and_hisi_custody_chain_batch_audit_and_append(self) -> None:
        hicg = self._build_valid_hicg()
        hisi = self._build_valid_hisi()
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            p_hicg = tmp_dir / "hicg.json"
            p_hisi = tmp_dir / "hisi.json"
            p_hicg.write_text(json.dumps(hicg), encoding="utf-8")
            p_hisi.write_text(json.dumps(hisi), encoding="utf-8")

            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = verifier.main(["--batch-audit", str(p_hicg), "--json"])
            self.assertEqual(rc, 0)
            ledger1 = json.loads(buf.getvalue())
            self.assertEqual(ledger1["entries"][0]["artifact_kind"], "consent_governance_audit")
            self.assertEqual(ledger1["entries"][0]["canonical_sha256"], hicg["governance_sha256"])

            ledger_path = tmp_dir / "ledger.json"
            ledger_path.write_text(json.dumps(ledger1), encoding="utf-8")
            buf2 = io.StringIO()
            with contextlib.redirect_stdout(buf2):
                rc2 = verifier.main(["--append-ledger", str(ledger_path), str(p_hisi), "--json"])
            self.assertEqual(rc2, 0)
            ledger2 = json.loads(buf2.getvalue())
            self.assertEqual(len(ledger2["entries"]), 2)
            self.assertEqual(ledger2["entries"][1]["artifact_kind"], "structural_integrity_audit")
            self.assertEqual(ledger2["entries"][1]["canonical_sha256"], hisi["structural_integrity_sha256"])
            self.assertTrue(verifier.verify_custody_ledger(ledger2)["ledger_valid"])

    def test_hirp_reconciliation_with_hicg_and_hisi_order_independent_and_detects_divergence(self) -> None:
        hicg = self._build_valid_hicg()
        hisi = self._build_valid_hisi()

        bundle = TestHIARBundleAttestationIntegration()._bundle_with_attestation()
        dossier = bundle["consolidated_dossier"]
        for d in dossier["domains"]:
            if d["phase_code"] == "HICG":
                d["source_audit_sha256"] = hicg["governance_sha256"]
                d["record_count"] = hicg["total_events"]
                d["revoked_count"] = hicg["revoked_events"]
                d["domain_sha256"] = verifier.compute_domain_sha256(d)
            elif d["phase_code"] == "HISI":
                d["source_audit_sha256"] = hisi["structural_integrity_sha256"]
                d["record_count"] = hisi["total_checks"]
                d["tables_covered"] = list(hisi["tables_covered"])
                d["domain_sha256"] = verifier.compute_domain_sha256(d)
        dossier["master_sha256"] = verifier.compute_master_sha256([(d["domain_key"], d["domain_sha256"]) for d in dossier["domains"]], dossier["table_counts"], dossier["integrity_hygiene"])

        manifest = bundle["manifest"]
        manifest["master_sha256"] = dossier["master_sha256"]
        d_by_key = {d["domain_key"]: d for d in dossier["domains"]}
        for md in manifest["domains"]:
            dd = d_by_key[md["domain_key"]]
            md["record_count"] = dd["record_count"]
            md["domain_sha256"] = dd["domain_sha256"]
        for c in manifest["component_digests"]:
            if c["component_key"] == "consolidated_dossier_master":
                c["sha256"] = dossier["master_sha256"]
            elif c["component_key"] == "hicg_governance":
                c["sha256"] = hicg["governance_sha256"]
            elif c["component_key"] == "hisi_structural_integrity":
                c["sha256"] = hisi["structural_integrity_sha256"]
        manifest["manifest_sha256"] = verifier.compute_manifest_sha256(
            version=manifest["version"],
            total_domains=manifest["total_domains"],
            populated_domains=manifest["populated_domains"],
            empty_domains=manifest["empty_domains"],
            total_tables=manifest["total_tables"],
            master_sha256=manifest["master_sha256"],
            component_digests=manifest["component_digests"],
            table_counts=manifest["table_counts"],
            recomputed_domains=[(d["domain_key"], d["domain_sha256"]) for d in dossier["domains"]],
            privacy_guarantees=manifest["privacy_guarantees"],
        )

        att = bundle["compliance_attestation"]
        att["source_digests"]["master_sha256"] = dossier["master_sha256"]
        att["source_digests"]["manifest_sha256"] = manifest["manifest_sha256"]
        att["source_digests"]["governance_sha256"] = hicg["governance_sha256"]
        att["source_digests"]["structural_integrity_sha256"] = hisi["structural_integrity_sha256"]
        for inv in att["invariants"]:
            if inv["invariant_id"] == "consent_governance_active":
                inv["observed_counts"]["total_events"] = hicg["total_events"]
                inv["observed_counts"]["active_scopes_count"] = hicg["active_scopes_count"]
                inv["observed_counts"]["distinct_versions"] = hicg["distinct_versions"]
            elif inv["invariant_id"] == "structural_referential_integrity":
                inv["observed_counts"]["tables_audited_count"] = hisi["tables_covered_count"]
                inv["observed_counts"]["structural_checks_total"] = hisi["total_checks"]
                inv["observed_counts"]["structural_checks_ok"] = hisi["checks_ok"]
                inv["observed_counts"]["structural_findings_count"] = hisi["total_findings_count"]
        att["integrity"]["attestation_sha256"] = verifier.compute_compliance_attestation_sha256(att)

        bundle["integrity_cross_check"]["dossier_master_sha256"] = dossier["master_sha256"]
        bundle["integrity_cross_check"]["manifest_master_sha256"] = manifest["master_sha256"]
        bundle["integrity_cross_check"]["manifest_sha256"] = manifest["manifest_sha256"]
        bundle["integrity"]["bundle_sha256"] = verifier.compute_reproducibility_bundle_sha256(bundle)

        r1 = verifier.reconcile_artifacts([
            ("dossie.json", dossier),
            ("manifesto.json", manifest),
            ("atestado.json", att),
            ("hicg.json", hicg),
            ("hisi.json", hisi),
        ])
        r2 = verifier.reconcile_artifacts([
            ("hisi.json", hisi),
            ("hicg.json", hicg),
            ("atestado.json", att),
            ("manifesto.json", manifest),
            ("dossie.json", dossier),
        ])
        self.assertTrue(r1["reconciliation_valid"], r1["errors"])
        self.assertEqual(r1["reconciliation_sha256"], r2["reconciliation_sha256"])
        check_map = {c["check_id"]: c for c in r1["coverage_checks"]}
        for cid in (
            "hicg_vs_hicp_counts",
            "hicg_vs_hiat_consent_invariant",
            "hisi_vs_hicp_counts",
            "hisi_vs_hiat_structural_invariant",
        ):
            self.assertIn(cid, check_map)
            self.assertEqual(check_map[cid]["status"], "conciliado")

        # Divergência: HICG diferente (válido por si só, porém com contagem/hash diferente do HICP/HIAT)
        hicg_other = copy.deepcopy(hicg)
        hicg_other["events"][0]["linked_runs_count"] = 99
        hicg_other["governance_sha256"] = verifier.compute_consent_governance_sha256(hicg_other)
        r_div = verifier.reconcile_artifacts([
            ("dossie.json", dossier),
            ("hicg.json", hicg_other),
        ])
        self.assertFalse(r_div["reconciliation_valid"])
        gov_anchor = next(a for a in r_div["anchor_checks"] if a["anchor_key"] == "governance_sha256")
        self.assertEqual(gov_anchor["status"], "divergente")


class CustodyCatalogMatrixArtifactsTest(unittest.TestCase):
    """Lote Accelerated 13: matrizes de catálogo como tipos de artefato da cadeia de custódia."""

    def _write_matrices(self, tmp: Path) -> dict[str, Path]:
        from scripts import build_curriculum_matrix as cm
        from scripts import build_unified_catalog_matrix as um

        paths: dict[str, Path] = {}
        v1, _ = um.build_unified_summary(REPO_ROOT)
        v2, _ = um.build_unified_summary_v2(REPO_ROOT)
        v3, _ = um.build_unified_summary_v3(REPO_ROOT)
        primary, targets = cm.load_inputs(REPO_ROOT / "catalog")
        curriculum = cm.build_matrix(primary, targets)
        for name, payload in (("v1", v1), ("v2", v2), ("v3", v3), ("curriculum", curriculum)):
            path = tmp / f"{name}.json"
            path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            paths[name] = path
        paths["payloads"] = {"v1": v1, "v2": v2, "v3": v3, "curriculum": curriculum}  # type: ignore[assignment]
        return paths

    def test_matrizes_entram_na_cadeia_com_digest_canonico_e_livro_verificavel(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            paths = self._write_matrices(tmp)
            payloads = paths["payloads"]
            ledger = verifier.audit_custody_batch([paths["v1"], paths["curriculum"], paths["v2"]])
            self.assertEqual(ledger["schema"], "hirs-ultra.analysis.custody-ledger/v1")
            self.assertTrue(ledger["summary"]["all_artifacts_valid"])
            by_label = {e["artifact_label"]: e for e in ledger["entries"]}
            self.assertEqual(by_label["v1.json"]["artifact_kind"], "unified_matrix_summary")
            self.assertEqual(by_label["v2.json"]["artifact_kind"], "unified_matrix_summary")
            self.assertEqual(by_label["curriculum.json"]["artifact_kind"], "curriculum_matrix")
            self.assertEqual(by_label["v1.json"]["canonical_sha256"], payloads["v1"]["summary_sha256"])
            self.assertEqual(by_label["v2.json"]["canonical_sha256"], payloads["v2"]["summary_sha256"])
            self.assertEqual(by_label["v2.json"]["detected_schema"], "hirs-ultra.catalog.unified-matrix-summary/v2")
            self.assertEqual(by_label["curriculum.json"]["canonical_sha256"], payloads["curriculum"]["matrix_sha256"])
            self.assertTrue(verifier.verify_custody_ledger(ledger)["ledger_valid"])
            text = json.dumps(ledger, ensure_ascii=False)
            self.assertNotIn('"narrative"', text)
            self.assertNotIn('"alias"', text)

            lp = tmp / "ledger.json"
            lp.write_text(json.dumps(ledger, ensure_ascii=False), encoding="utf-8")
            before = [(e["entry_sha256"], e["prev_entry_sha256"]) for e in ledger["entries"]]
            extended = verifier.append_custody_ledger(lp, [paths["curriculum"]])
            self.assertEqual(extended["summary"]["total_artifacts"], 4)
            self.assertEqual(
                [(e["entry_sha256"], e["prev_entry_sha256"]) for e in extended["entries"][:3]],
                before,
            )
            self.assertEqual(extended["entries"][3]["prev_entry_sha256"], ledger["entries"][2]["entry_sha256"])
            self.assertTrue(verifier.verify_custody_ledger(extended)["ledger_valid"])

    def test_matriz_adulterada_e_registrada_como_invalida(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            paths = self._write_matrices(tmp)
            bad = copy.deepcopy(paths["payloads"]["curriculum"])
            bad["summary"]["entries_total"] = bad["summary"]["entries_total"] + 1
            bad_path = tmp / "curriculum-adulterada.json"
            bad_path.write_text(json.dumps(bad, ensure_ascii=False), encoding="utf-8")
            ledger = verifier.audit_custody_batch([paths["v1"], bad_path])
            self.assertFalse(ledger["summary"]["all_artifacts_valid"])
            entry = next(e for e in ledger["entries"] if e["artifact_label"] == "curriculum-adulterada.json")
            self.assertEqual(entry["artifact_kind"], "curriculum_matrix")
            self.assertFalse(entry["valid"])
            self.assertTrue(any("divergente" in err for err in entry["errors"]))
            ver = verifier.verify_custody_ledger(ledger)
            self.assertTrue(ver["chain_intact"])
            self.assertFalse(ver["ledger_valid"])

            ledger_v3 = verifier.audit_custody_batch([paths["v3"]])
            self.assertTrue(ledger_v3["summary"]["all_artifacts_valid"])
            self.assertEqual(ledger_v3["entries"][0]["artifact_kind"], "unified_matrix_summary")
            self.assertEqual(ledger_v3["entries"][0]["detected_schema"], "hirs-ultra.catalog.unified-matrix-summary/v3")
            self.assertEqual(ledger_v3["entries"][0]["canonical_sha256"], paths["payloads"]["v3"]["summary_sha256"])
            self.assertTrue(verifier.verify_custody_ledger(ledger_v3)["ledger_valid"])

            bad_v3 = copy.deepcopy(paths["payloads"]["v3"])
            bad_v3["summary"]["curriculum_ontology_crosswalk_counts"]["entries_without_declared_links"] = 0
            bad_v3_path = tmp / "v3-adulterado.json"
            bad_v3_path.write_text(json.dumps(bad_v3, ensure_ascii=False), encoding="utf-8")
            ledger_bad_v3 = verifier.audit_custody_batch([bad_v3_path])
            self.assertFalse(ledger_bad_v3["summary"]["all_artifacts_valid"])
            self.assertFalse(ledger_bad_v3["entries"][0]["valid"])

            bad_v2 = copy.deepcopy(paths["payloads"]["v2"])
            bad_v2["summary"]["matrices_total"] = 9
            bad_v2_path = tmp / "v2-adulterado.json"
            bad_v2_path.write_text(json.dumps(bad_v2, ensure_ascii=False), encoding="utf-8")
            ledger2 = verifier.audit_custody_batch([bad_v2_path])
            self.assertEqual(ledger2["entries"][0]["artifact_kind"], "unified_matrix_summary")
            self.assertFalse(ledger2["entries"][0]["valid"])
