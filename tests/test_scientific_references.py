import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from scripts import audit_scientific_references as mod
from scripts import verify_consolidated_dossier as verifier

ROOT = Path(__file__).resolve().parents[1]


class ScientificReferencesAuditTest(unittest.TestCase):
    def test_real_catalog_passes_deterministically_and_verifies_offline(self):
        r1 = mod.audit_scientific_references(ROOT / "catalog")
        r2 = mod.audit_scientific_references(ROOT / "catalog")
        self.assertEqual(r1["schema"], "hirs-ultra.analysis.scientific-reference-audit/v1")
        self.assertTrue(r1["summary"]["structural_integrity_valid"], r1["structural_errors"])
        self.assertEqual(r1["summary"]["structural_errors_count"], 0)
        self.assertEqual(r1["audit_sha256"], r2["audit_sha256"])
        self.assertGreaterEqual(r1["summary"]["source_files_scanned"], 50)
        self.assertGreaterEqual(r1["summary"]["ontology_unique_source_ids"], 190)
        self.assertGreaterEqual(r1["summary"]["sire_dossiers_audited"], 40)
        self.assertIn("personal_entries.narrative", r1["private_fields_excluded"])
        self.assertIn("personal_profile.alias", r1["private_fields_excluded"])
        self.assertIn("abstém-se", r1["abstention_statement"])

        # Cross-verify with verify_consolidated_dossier.verify_catalog_audit
        v = verifier.verify_catalog_audit(r1)
        self.assertTrue(v["catalog_audit_valid"], v["errors"])
        self.assertTrue(v["hash_match"])
        self.assertEqual(v["declared_audit_sha256"], r1["audit_sha256"])

        # Tamper detection
        tampered = json.loads(json.dumps(r1))
        tampered["summary"]["ontology_sources_total"] += 1
        vt = verifier.verify_catalog_audit(tampered)
        self.assertFalse(vt["catalog_audit_valid"])
        self.assertFalse(vt["hash_match"])

    def test_detects_invalid_url_date_conflicts_and_shared_doi(self):
        with tempfile.TemporaryDirectory() as tmp:
            cat = Path(tmp)
            (cat / "sources").mkdir()
            (cat / "sources" / "a.json").write_text(json.dumps([
                {
                    "id": "src-1",
                    "citation": "Autor (2020). Estudo sintético A.",
                    "locator": "https://doi.org/10.1000/synthetic.1",
                    "accessed_on": "2026-12-30",
                },
                {
                    "id": "src-bad",
                    "citation": "",
                    "locator": "not-a-url",
                    "accessed_on": "2026-99-99",
                },
            ]), encoding="utf-8")
            (cat / "sources" / "b.json").write_text(json.dumps([
                {
                    "id": "src-1",
                    "citation": "Autor (2020). Citação conflitante.",
                    "locator": "https://doi.org/10.1000/synthetic.other",
                    "accessed_on": "2026-12-30",
                },
            ]), encoding="utf-8")
            (cat / "ontology.json").write_text(json.dumps({
                "sources": [
                    {
                        "id": "src-1",
                        "citation": "Autor (2020). Estudo sintético A.",
                        "locator": "https://doi.org/10.1000/synthetic.1",
                        "accessed_on": "2026-12-30",
                    },
                    {
                        "id": "src-1-alias",
                        "citation": "Autor (2020). Estudo sintético A (entrada 2).",
                        "locator": "https://doi.org/10.1000/SYNTHETIC.1",
                        "accessed_on": "2026-12-30",
                    },
                ],
                "nodes": [{"id": "n1", "version": 1, "source_ids": ["src-1"]}],
                "relations": [],
            }), encoding="utf-8")
            (cat / "registry.json").write_text(json.dumps({"instruments": []}), encoding="utf-8")
            (cat / "reading.json").write_text(json.dumps([]), encoding="utf-8")
            (cat / "sire.json").write_text(json.dumps({"dossiers": []}), encoding="utf-8")

            report = mod.audit_scientific_references(cat)
            self.assertFalse(report["summary"]["structural_integrity_valid"])
            self.assertEqual(report["summary"]["duplicate_source_ids_across_files_count"], 1)
            self.assertEqual(report["summary"]["conflicting_source_ids_across_files_count"], 1)
            self.assertEqual(report["summary"]["shared_normalized_locators_count"], 1)
            self.assertEqual(report["summary"]["unused_ontology_source_ids_count"], 1)
            self.assertEqual(len(report["catalog_sources_audit"]["invalid_entries"]), 1)

    def test_cli_json_and_html_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            html_out = Path(tmp) / "refs.html"
            proc = subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "audit_scientific_references.py"),
                 "--json", "--html-report", str(html_out)],
                cwd=ROOT, capture_output=True, text=True,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            data = json.loads(proc.stdout)
            self.assertTrue(data["summary"]["structural_integrity_valid"])
            html_text = html_out.read_text(encoding="utf-8")
            self.assertIn(data["audit_sha256"], html_text)
            self.assertNotIn("<script", html_text.lower())


if __name__ == "__main__":
    unittest.main()
