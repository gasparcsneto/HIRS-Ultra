"""Testes unitários da auditoria de catálogos auxiliares (A3) e verificação de catalog-governance-summary/v1 (A2)."""

from __future__ import annotations

import copy
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from scripts.audit_auxiliary_catalogs import (
    AUXILIARY_CATALOG_AUDIT_SCHEMA,
    audit_auxiliary_catalogs,
    render_html_report as render_aux_html,
)
from scripts.audit_catalog_governance import (
    CATALOG_GOVERNANCE_SUMMARY_SCHEMA,
    run_catalog_governance_audit,
    verify_catalog_governance_summary,
)
from scripts.audit_ontology_integrity import _load_json, audit_ontology_integrity
from scripts.verify_consolidated_dossier import (
    audit_custody_batch,
    reconcile_artifacts,
    verify_catalog_audit,
)

REPO_ROOT = Path(__file__).resolve().parent.parent
CATALOG_DIR = REPO_ROOT / "catalog"


class TestAuxiliaryCatalogAuditAndGovernanceVerification(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.ontology_raw = _load_json(CATALOG_DIR / "ontology.json")
        cls.ontology_audit = audit_ontology_integrity(cls.ontology_raw)
        cls.aux_audit = audit_auxiliary_catalogs(CATALOG_DIR)
        cls.gov_summary = run_catalog_governance_audit(CATALOG_DIR, include_auxiliary=True)

    def test_live_auxiliary_catalogs_audit_is_valid_and_deterministic(self) -> None:
        second = audit_auxiliary_catalogs(CATALOG_DIR)
        self.assertEqual(self.aux_audit["schema"], AUXILIARY_CATALOG_AUDIT_SCHEMA)
        self.assertEqual(self.aux_audit["audit_sha256"], second["audit_sha256"])
        s = self.aux_audit["summary"]
        self.assertTrue(s["structural_integrity_valid"], self.aux_audit["structural_errors"])
        self.assertEqual(s["structural_errors_count"], 0)
        self.assertEqual(s["catalogs_audited"], 4)
        self.assertGreater(s["scientific_classes_nodes_total"], 4000)
        self.assertEqual(
            s["scientific_classes_matched_ontology_nodes"],
            s["ontology_nodes_indexed"],
        )
        self.assertGreater(s["sire_dossiers_total"], 40)
        self.assertGreater(s["reading_entries_total"], 10)
        self.assertGreater(s["modules_total"], 20)
        self.assertIn("personal_entries.narrative", self.aux_audit["private_fields_excluded"])
        self.assertIn("personal_profile.alias", self.aux_audit["private_fields_excluded"])

    def test_auxiliary_html_report_is_offline_and_contains_digest(self) -> None:
        html_doc = render_aux_html(self.aux_audit)
        self.assertIn("<!DOCTYPE html>", html_doc)
        self.assertIn(self.aux_audit["audit_sha256"], html_doc)
        self.assertNotIn("http://", html_doc)
        self.assertNotIn("https://", html_doc)

    def test_synthetic_fixture_detects_errors_and_supports_scientific_classes_fallback(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            (tdir / "ontology.json").write_text(
                json.dumps({"release": "0.1.0", "nodes": [{"id": "n1"}, {"id": "n2"}]}),
                encoding="utf-8",
            )
            (tdir / "registry.json").write_text(
                json.dumps({"instruments": [{"id": "inst-1"}]}),
                encoding="utf-8",
            )
            # Fallback filename scientific-classes.json with unknown class and orphan node
            (tdir / "scientific-classes.json").write_text(
                json.dumps(
                    {
                        "version": "1.0.0",
                        "ontology_release": "0.1.0",
                        "labels": {"faceta": "Facetas"},
                        "nodes": {
                            "n1": {"revision": 1, "class": "faceta", "basis": "taxonomia_primaria"},
                            "orphan-x": {"revision": 1, "class": "inexistente", "basis": "taxonomia_primaria"},
                        },
                    }
                ),
                encoding="utf-8",
            )
            (tdir / "sire.json").write_text(
                json.dumps(
                    {
                        "version": "1.0.0",
                        "reviewed_on": "2026-01-01",
                        "dossiers": [
                            {
                                "id": "inst-1",
                                "edition": "Edição 1",
                                "references": [{"title": "Ref 1", "url": "nota-invalida"}],
                                "fields": {"pt_br": {"status": "desconhecido", "detail": "Detalhe"}},
                            },
                            {
                                "id": "inst-1",
                                "edition": "Duplicado",
                                "references": [],
                                "fields": {"pt_br": {"status": "pendente", "detail": "Detalhe"}},
                            },
                        ],
                    }
                ),
                encoding="utf-8",
            )
            (tdir / "reading.json").write_text(
                json.dumps(
                    [
                        {"title": "L1", "url": "https://example.org/a", "purpose": "P1"},
                        {"title": "L2", "url": "https://example.org/a", "purpose": "P2"},
                        {"title": "L3", "url": "ftp://invalid.example", "purpose": "P3"},
                    ]
                ),
                encoding="utf-8",
            )
            (tdir / "modules.json").write_text(
                json.dumps(
                    [
                        {"id": "M1", "name": "Mod 1", "stage": "inicial", "scope": "Escopo 1"},
                        {"id": "M1", "name": "Mod 1 dup", "stage": "previsto", "scope": "Escopo 2"},
                    ]
                ),
                encoding="utf-8",
            )

            report = audit_auxiliary_catalogs(tdir)
            self.assertEqual(report["catalogs"]["scientific_classes"]["resolved_filename"], "scientific-classes.json")
            self.assertFalse(report["summary"]["structural_integrity_valid"])
            self.assertEqual(report["summary"]["scientific_classes_orphan_nodes"], 1)
            self.assertEqual(report["summary"]["scientific_classes_missing_from_ontology"], 1)
            self.assertEqual(report["summary"]["reading_duplicate_urls"], 1)
            self.assertGreaterEqual(report["summary"]["structural_errors_count"], 5)

    def test_hirp_and_hiag_integration_for_auxiliary_catalog_audit(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            p_ont = tdir / "ont.json"
            p_aux = tdir / "aux.json"
            p_ont.write_text(json.dumps(self.ontology_audit), encoding="utf-8")
            p_aux.write_text(json.dumps(self.aux_audit), encoding="utf-8")

            ledger = audit_custody_batch([p_ont, p_aux])
            self.assertTrue(ledger["summary"]["all_artifacts_valid"])
            self.assertEqual(
                [e["artifact_kind"] for e in ledger["entries"]],
                ["ontology_integrity_audit", "auxiliary_catalog_audit"],
            )

            rec = reconcile_artifacts(
                [
                    ("ont.json", self.ontology_audit),
                    ("aux.json", self.aux_audit),
                    ("ledger.json", ledger),
                ]
            )
            self.assertTrue(rec["reconciliation_valid"], rec["errors"])
            by_id = {c["check_id"]: c for c in rec["coverage_checks"]}
            self.assertEqual(by_id["ontology_vs_auxiliary_catalog_nodes"]["status"], "conciliado")

            # Divergent auxiliary count
            bad_aux = copy.deepcopy(self.aux_audit)
            bad_aux["summary"]["ontology_nodes_indexed"] = 999999
            payload = {k: v for k, v in bad_aux.items() if k != "audit_sha256"}
            bad_aux["audit_sha256"] = hashlib.sha256(
                json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
            ).hexdigest()
            rec_bad = reconcile_artifacts([("ont.json", self.ontology_audit), ("bad_aux.json", bad_aux)])
            self.assertFalse(rec_bad["reconciliation_valid"])
            by_id_bad = {c["check_id"]: c for c in rec_bad["coverage_checks"]}
            self.assertEqual(by_id_bad["ontology_vs_auxiliary_catalog_nodes"]["status"], "divergente")

    def test_verify_catalog_governance_summary_valid_tampered_and_pii(self) -> None:
        self.assertEqual(self.gov_summary["schema"], CATALOG_GOVERNANCE_SUMMARY_SCHEMA)
        self.assertEqual(self.gov_summary["summary"]["audits_executed"], 4)
        ver = verify_catalog_governance_summary(self.gov_summary)
        self.assertTrue(ver["catalog_audit_valid"], ver["errors"])
        self.assertTrue(ver["hash_match"])
        self.assertEqual(ver["recomputed_audit_sha256"], self.gov_summary["summary_sha256"])

        # Tampered digest
        tampered = copy.deepcopy(self.gov_summary)
        tampered["summary"]["modules_total"] = 999
        ver_bad = verify_catalog_audit(tampered)
        self.assertFalse(ver_bad["catalog_audit_valid"])
        self.assertFalse(ver_bad["hash_match"])

        # Injected PII key
        pii_bad = copy.deepcopy(self.gov_summary)
        pii_bad["personal_profile.alias"] = "proibido"
        ver_pii = verify_catalog_audit(pii_bad)
        self.assertFalse(ver_pii["catalog_audit_valid"])
        self.assertFalse(ver_pii["privacy_hygiene_ok"])


if __name__ == "__main__":
    unittest.main()
