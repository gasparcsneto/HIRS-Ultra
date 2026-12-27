"""Testes unitários e de paridade criptográfica Rust <-> Python para o verificador offline (HIVO)."""

from __future__ import annotations

import copy
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from scripts.verify_consolidated_dossier import (
    API_SCHEMA,
    CLI_OUTPUT_SCHEMA,
    UI_BUNDLE_SCHEMA,
    SnapshotValidationError,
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
RUST_VECTOR_MASTER_SHA256 = "a0f290044590296b2e5723d7e98e77d58313c2476cb82ce6c6fbd19ac759b125"
RUST_VECTOR_MANIFEST_SHA256 = "0583238014fc1154b3224ea45b542b09a226a3cc71ccf982493ecb36468738e4"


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
    return {
        "version": "1.0.0",
        "schema": API_SCHEMA,
        "ontology_release": "2026.1",
        "generated_at": "2026-12-27T16:00:00Z",
        "total_domains": 4,
        "populated_domains": 4,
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
        "domains": [d1, d2, d3, d4],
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
        self.assertEqual(same_diff["domains_unchanged_count"], 4)
        self.assertEqual(same_diff["domains_modified_count"], 0)
        self.assertEqual(same_diff["tables_modified_count"], 0)

        snap_b = copy.deepcopy(snap_a)
        snap_b["domains"][0]["record_count"] = 5
        snap_b["domains"][0]["evidence_link_count"] = 3
        snap_b["domains"][2]["source_audit_sha256"] = "e" * 64
        snap_b["domains"][3]["source_audit_sha256"] = "f" * 64
        snap_b["domains"][3]["evidence_link_count"] = 3
        snap_b["table_counts"][1]["row_count"] = 5
        snap_b["integrity_hygiene"]["evidence_links_total"] = 3
        snap_b = resign_snapshot(snap_b)

        mod_diff = compare_snapshots(snap_a, snap_b)
        self.assertTrue(mod_diff["both_self_integrity_valid"])
        self.assertFalse(mod_diff["master_sha256_identical"])
        self.assertEqual(mod_diff["domains_unchanged_count"], 1)
        self.assertEqual(mod_diff["domains_modified_count"], 3)
        hisi_diff = next(d for d in mod_diff["domain_diffs"] if d["domain_key"] == "integridade-estrutural")
        self.assertEqual(hisi_diff["status"], "modified")
        self.assertTrue(hisi_diff["source_audit_sha256_changed"])
        hiac_diff = next(d for d in mod_diff["domain_diffs"] if d["domain_key"] == "cobertura-atlas-dominios")
        self.assertEqual(hiac_diff["status"], "modified")
        self.assertTrue(hiac_diff["source_audit_sha256_changed"])
        self.assertEqual(hiac_diff["evidence_link_count_delta"], 2)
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


if __name__ == "__main__":
    unittest.main()
