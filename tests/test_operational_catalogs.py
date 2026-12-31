"""Testes determinísticos da auditoria dos 14 catálogos operacionais (Lote Accelerated 07)."""

from __future__ import annotations

import copy
import json
import tempfile
import unittest
from pathlib import Path

from scripts.audit_catalog_governance import (
    run_catalog_governance_audit,
    verify_catalog_governance_summary,
)
from scripts.audit_ontology_integrity import audit_ontology_integrity
from scripts.audit_operational_catalogs import (
    OPERATIONAL_CATALOG_AUDIT_SCHEMA,
    audit_operational_catalogs,
    main as operational_main,
    render_operational_catalogs_csv,
    render_operational_catalogs_html,
)
from scripts.testes_afetados import select as select_affected_tests
from scripts.verify_consolidated_dossier import (
    audit_custody_batch,
    reconcile_artifacts,
    verify_catalog_audit,
)

REPO_ROOT = Path(__file__).resolve().parent.parent
CATALOG_DIR = REPO_ROOT / "catalog"


class OperationalCatalogsAuditTest(unittest.TestCase):
    def test_real_catalog_audit_is_valid_and_deterministic(self) -> None:
        r1 = audit_operational_catalogs(CATALOG_DIR)
        r2 = audit_operational_catalogs(CATALOG_DIR)
        self.assertEqual(r1["schema"], OPERATIONAL_CATALOG_AUDIT_SCHEMA)
        self.assertEqual(r1["audit_sha256"], r2["audit_sha256"])
        self.assertEqual(r1, r2)

        s = r1["summary"]
        self.assertEqual(s["catalogs_audited_total"], 14)
        self.assertEqual(s["catalogs_present_total"], 14)
        self.assertTrue(s["structural_integrity_valid"])
        self.assertEqual(s["structural_errors_count"], 0)
        self.assertEqual(s["duplicate_ids_count"], 0)
        self.assertEqual(s["dangling_ontology_refs_count"], 0)
        self.assertEqual(s["dangling_indicator_refs_count"], 0)
        self.assertEqual(s["dangling_lineage_refs_count"], 0)
        self.assertGreater(s["skae_candidates_total"], 0)
        self.assertGreater(s["hmaa_guide_variants_total"], 0)
        self.assertIn("personal_entries.narrative", r1["private_fields_excluded"])
        self.assertIn("personal_profile.alias", r1["private_fields_excluded"])

    def test_synthetic_fixture_detects_duplicates_dangling_refs_and_missing_files(self) -> None:
        with tempfile.TemporaryDirectory(prefix="hirs-op-cat-") as tmp:
            cat = Path(tmp)
            (cat / "ontology.json").write_text(
                json.dumps({"release": "test-1.0", "nodes": [{"id": "node-a"}]}),
                encoding="utf-8",
            )
            (cat / "skae-instruments.json").write_text(
                json.dumps({
                    "version": "1.0.0",
                    "candidates": [
                        {"id": "dup-1", "construct_ids": ["node-a", "node-missing"], "status": "ativo"},
                        {"id": "dup-1", "construct_ids": ["node-a"], "status": "ativo"},
                    ],
                }),
                encoding="utf-8",
            )
            (cat / "hmaa-simple-cue.json").write_text(
                json.dumps({"indicator": "ind-inexistente", "trials": 4}),
                encoding="utf-8",
            )
            report = audit_operational_catalogs(cat)
            s = report["summary"]
            self.assertFalse(s["structural_integrity_valid"])
            self.assertEqual(s["duplicate_ids_count"], 1)
            self.assertIn("node-missing", report["dangling_ontology_refs"])
            self.assertIn("ind-inexistente", report["dangling_indicator_refs"])
            self.assertGreater(s["structural_errors_count"], 0)
            self.assertEqual(operational_main(["--catalog-dir", str(cat), "--check"]), 1)

    def test_html_csv_and_cli_outputs(self) -> None:
        with tempfile.TemporaryDirectory(prefix="hirs-op-cli-") as tmp:
            out_dir = Path(tmp)
            out_json = out_dir / "op.json"
            out_html = out_dir / "op.html"
            out_csv = out_dir / "op.csv"
            rc = operational_main([
                "--catalog-dir", str(CATALOG_DIR),
                "--output-json", str(out_json),
                "--output-html", str(out_html),
                "--output-csv", str(out_csv),
                "--check",
            ])
            self.assertEqual(rc, 0)
            loaded = json.loads(out_json.read_text(encoding="utf-8"))
            html_text = render_operational_catalogs_html(loaded)
            csv_text = render_operational_catalogs_csv(loaded)
            self.assertEqual(out_html.read_text(encoding="utf-8"), html_text)
            self.assertEqual(out_csv.read_text(encoding="utf-8"), csv_text)
            self.assertIn(loaded["audit_sha256"], html_text)
            self.assertIn("Abstenção científica", html_text)
            self.assertIn("skae-instruments.json", csv_text)

    def test_dossier_verifier_custody_and_hirp_reconciliation(self) -> None:
        op_report = audit_operational_catalogs(CATALOG_DIR)
        ver = verify_catalog_audit(op_report)
        self.assertTrue(ver["catalog_audit_valid"])
        self.assertEqual(ver["recomputed_audit_sha256"], op_report["audit_sha256"])

        tampered = copy.deepcopy(op_report)
        tampered["summary"]["skae_candidates_total"] = 99999
        ver_bad = verify_catalog_audit(tampered)
        self.assertFalse(ver_bad["catalog_audit_valid"])

        ont_raw = json.loads((CATALOG_DIR / "ontology.json").read_text(encoding="utf-8"))
        ont_report = audit_ontology_integrity(ont_raw)

        with tempfile.TemporaryDirectory(prefix="hirs-op-hirp-") as tmp:
            tdir = Path(tmp)
            p_ont = tdir / "ont.json"
            p_op = tdir / "op.json"
            p_ont.write_text(json.dumps(ont_report), encoding="utf-8")
            p_op.write_text(json.dumps(op_report), encoding="utf-8")
            ledger = audit_custody_batch([p_ont, p_op])
            self.assertTrue(ledger["summary"]["all_artifacts_valid"])
            self.assertEqual(ledger["summary"]["total_artifacts"], 2)

            rec = reconcile_artifacts([
                ("ont.json", ont_report),
                ("op.json", op_report),
                ("ledger.json", ledger),
            ])
            self.assertTrue(rec["reconciliation_valid"])
            check_ids = {c["check_id"]: c for c in rec["coverage_checks"]}
            self.assertIn("ontology_vs_operational_catalog_nodes", check_ids)
            self.assertTrue(check_ids["ontology_vs_operational_catalog_nodes"]["consistent"])

    def test_catalog_governance_with_include_operational(self) -> None:
        with tempfile.TemporaryDirectory(prefix="hirs-gov-op-") as tmp:
            bundle_dir = Path(tmp) / "bundle"
            summary = run_catalog_governance_audit(
                CATALOG_DIR,
                write_bundle_dir=bundle_dir,
                include_auxiliary=True,
                include_operational=True,
            )
            self.assertTrue(summary["summary"]["governance_valid"])
            self.assertEqual(summary["summary"]["audits_executed"], 5)
            self.assertEqual(summary["summary"]["custody_ledger_entries"], 5)
            self.assertEqual(summary["summary"]["operational_catalogs_present"], 14)
            self.assertTrue((bundle_dir / "operational-catalogs-audit.json").exists())
            ver = verify_catalog_governance_summary(summary)
            self.assertTrue(ver["catalog_audit_valid"])

    def test_testes_afetados_maps_operational_script(self) -> None:
        sel = select_affected_tests(["scripts/audit_operational_catalogs.py"])
        self.assertEqual(sel["modo"], "parcial")
        self.assertIn("tests.test_operational_catalogs", sel["python"])


if __name__ == "__main__":
    unittest.main()
