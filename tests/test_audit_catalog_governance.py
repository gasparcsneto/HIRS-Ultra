"""Testes unitários da governança composta de catálogos, custódia HIAG e reconciliação HIRP (Lote 05)."""

from __future__ import annotations

import copy
import json
import tempfile
import unittest
from pathlib import Path

from scripts.audit_catalog_governance import (
    CATALOG_GOVERNANCE_SUMMARY_SCHEMA,
    render_html_report,
    run_catalog_governance_audit,
)
from scripts.audit_ontology_integrity import _load_json, audit_ontology_integrity
from scripts.audit_protocols_and_indicators import audit_protocols_and_indicators
from scripts.audit_scientific_references import audit_scientific_references
from scripts.verify_consolidated_dossier import (
    append_custody_ledger,
    audit_custody_batch,
    reconcile_artifacts,
    verify_catalog_audit,
    verify_custody_ledger,
)

REPO_ROOT = Path(__file__).resolve().parent.parent
CATALOG_DIR = REPO_ROOT / "catalog"


class TestCatalogGovernanceAndIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.ontology_raw = _load_json(CATALOG_DIR / "ontology.json")
        cls.ontology_audit = audit_ontology_integrity(cls.ontology_raw)
        cls.reference_audit = audit_scientific_references(CATALOG_DIR)
        cls.protocol_audit = audit_protocols_and_indicators(CATALOG_DIR)

    def test_verify_catalog_audit_accepts_live_ontology_audit_without_pii(self) -> None:
        ver = verify_catalog_audit(self.ontology_audit)
        self.assertTrue(ver["catalog_audit_valid"], ver["errors"])
        self.assertTrue(ver["hash_match"])
        self.assertTrue(ver["privacy_hygiene_ok"])
        self.assertEqual(ver["errors"], [])

    def test_verify_catalog_audit_rejects_injected_pii_key_in_ontology_audit(self) -> None:
        tampered = copy.deepcopy(self.ontology_audit)
        tampered["personal_entries.narrative"] = "proibido"
        ver = verify_catalog_audit(tampered)
        self.assertFalse(ver["catalog_audit_valid"])
        self.assertFalse(ver["privacy_hygiene_ok"])

    def test_custody_batch_and_append_with_three_catalog_audits(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            p_ont = tdir / "ont.json"
            p_ref = tdir / "ref.json"
            p_prot = tdir / "prot.json"
            p_ont.write_text(json.dumps(self.ontology_audit), encoding="utf-8")
            p_ref.write_text(json.dumps(self.reference_audit), encoding="utf-8")
            p_prot.write_text(json.dumps(self.protocol_audit), encoding="utf-8")

            ledger_2 = audit_custody_batch([p_ont, p_ref])
            self.assertTrue(ledger_2["summary"]["all_artifacts_valid"])
            self.assertEqual(ledger_2["summary"]["total_artifacts"], 2)
            kinds_2 = [e["artifact_kind"] for e in ledger_2["entries"]]
            self.assertEqual(kinds_2, ["ontology_integrity_audit", "scientific_reference_audit"])

            lpath = tdir / "ledger.json"
            lpath.write_text(json.dumps(ledger_2), encoding="utf-8")
            ledger_3 = append_custody_ledger(lpath, [p_prot])
            self.assertTrue(ledger_3["summary"]["all_artifacts_valid"])
            self.assertEqual(ledger_3["summary"]["total_artifacts"], 3)
            self.assertEqual(ledger_3["entries"][2]["artifact_kind"], "protocol_indicator_audit")

            ver_ledger = verify_custody_ledger(ledger_3)
            self.assertTrue(ver_ledger["ledger_valid"])
            self.assertTrue(ver_ledger["chain_intact"])

    def test_hirp_reconciliation_with_catalog_audits_and_custody_ledger(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            p_ont = tdir / "ont.json"
            p_ref = tdir / "ref.json"
            p_prot = tdir / "prot.json"
            p_ont.write_text(json.dumps(self.ontology_audit), encoding="utf-8")
            p_ref.write_text(json.dumps(self.reference_audit), encoding="utf-8")
            p_prot.write_text(json.dumps(self.protocol_audit), encoding="utf-8")
            ledger = audit_custody_batch([p_ont, p_ref, p_prot])

            rec = reconcile_artifacts(
                [
                    ("ont.json", self.ontology_audit),
                    ("ref.json", self.reference_audit),
                    ("prot.json", self.protocol_audit),
                    ("ledger.json", ledger),
                ]
            )
            self.assertTrue(rec["reconciliation_valid"], rec["errors"])
            self.assertTrue(rec["custody_inclusion"]["all_covered"])
            self.assertEqual(rec["custody_inclusion"]["covered_in_ledger"], 3)
            by_id = {c["check_id"]: c for c in rec["coverage_checks"]}
            self.assertEqual(by_id["ontology_vs_protocol_audit_counts"]["status"], "conciliado")
            self.assertEqual(by_id["ontology_vs_reference_audit_sources"]["status"], "conciliado")

    def test_hirp_detects_catalog_count_divergence_and_missing_custody(self) -> None:
        bad_prot = copy.deepcopy(self.protocol_audit)
        bad_prot["summary"]["ontology_nodes_indexed"] = 999999
        # Re-sign bad_prot so hash is valid but cross-check diverges
        import hashlib
        payload = {k: v for k, v in bad_prot.items() if k != "audit_sha256"}
        bad_prot["audit_sha256"] = hashlib.sha256(
            json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
        ).hexdigest()

        rec = reconcile_artifacts(
            [
                ("ont.json", self.ontology_audit),
                ("bad_prot.json", bad_prot),
            ]
        )
        self.assertFalse(rec["reconciliation_valid"])
        by_id = {c["check_id"]: c for c in rec["coverage_checks"]}
        self.assertEqual(by_id["ontology_vs_protocol_audit_counts"]["status"], "divergente")
        self.assertFalse(by_id["ontology_vs_protocol_audit_counts"]["consistent"])

    def test_composite_governance_cli_bundle_and_html_determinism(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            bdir = Path(tmp) / "bundle"
            r1 = run_catalog_governance_audit(CATALOG_DIR, write_bundle_dir=bdir)
            r2 = run_catalog_governance_audit(CATALOG_DIR)

            self.assertEqual(r1["schema"], CATALOG_GOVERNANCE_SUMMARY_SCHEMA)
            self.assertTrue(r1["summary"]["governance_valid"])
            self.assertEqual(r1["summary_sha256"], r2["summary_sha256"])
            self.assertIn("personal_entries.narrative", r1["private_fields_excluded"])
            self.assertIn("personal_profile.alias", r1["private_fields_excluded"])

            expected_files = [
                "ontology-integrity-audit.json",
                "scientific-reference-audit.json",
                "protocol-indicator-audit.json",
                "catalog-custody-ledger.json",
                "catalog-provenance-reconciliation.json",
                "catalog-governance-summary.json",
            ]
            for fname in expected_files:
                self.assertTrue((bdir / fname).exists(), f"Arquivo ausente no bundle: {fname}")

            html_out = render_html_report(r1)
            self.assertIn("<!DOCTYPE html>", html_out)
            self.assertIn(r1["summary_sha256"], html_out)
            self.assertNotIn("http://", html_out)
            self.assertNotIn("https://", html_out)


if __name__ == "__main__":
    unittest.main()
