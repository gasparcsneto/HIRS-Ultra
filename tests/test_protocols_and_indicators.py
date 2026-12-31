import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from scripts import audit_protocols_and_indicators as mod
from scripts import verify_consolidated_dossier as verifier

ROOT = Path(__file__).resolve().parents[1]


class ProtocolsAndIndicatorsAuditTest(unittest.TestCase):
    def test_real_catalog_passes_deterministically_and_verifies_offline(self):
        r1 = mod.audit_protocols_and_indicators(ROOT / "catalog")
        r2 = mod.audit_protocols_and_indicators(ROOT / "catalog")
        self.assertEqual(r1["schema"], "hirs-ultra.analysis.protocol-indicator-audit/v1")
        self.assertTrue(r1["summary"]["structural_integrity_valid"], r1["structural_errors"])
        self.assertEqual(r1["summary"]["structural_errors_count"], 0)
        self.assertEqual(r1["audit_sha256"], r2["audit_sha256"])
        self.assertGreaterEqual(r1["summary"]["hmaa_activities_total"], 700)
        self.assertEqual(r1["summary"]["hmaa_dangling_atlas_nodes_count"], 0)
        self.assertEqual(r1["summary"]["dpe_dangling_indicators_count"], 0)
        self.assertEqual(r1["summary"]["registry_dangling_construct_refs_count"], 0)
        self.assertIn("personal_entries.narrative", r1["private_fields_excluded"])
        self.assertIn("personal_profile.alias", r1["private_fields_excluded"])

        v = verifier.verify_catalog_audit(r1)
        self.assertTrue(v["catalog_audit_valid"], v["errors"])
        self.assertTrue(v["hash_match"])

    def test_detects_dangling_refs_and_duplicates_in_synthetic_catalog(self):
        with tempfile.TemporaryDirectory() as tmp:
            cat = Path(tmp)
            (cat / "ontology.json").write_text(json.dumps({
                "nodes": [
                    {"id": "c1", "version": 1, "kind": "constructo"},
                    {"id": "ind1", "version": 1, "kind": "indicador"},
                ]
            }), encoding="utf-8")
            (cat / "ontology-observation-guides.json").write_text(json.dumps({"guides": []}), encoding="utf-8")
            (cat / "registry.json").write_text(json.dumps({
                "instruments": [
                    {
                        "id": "inst-1", "version": "1.0.0", "name": "Sintético",
                        "license": "CC0", "language": "pt",
                        "construct_ids": ["c1", "c-inexistente"],
                        "administration": {"status": "bloqueado"},
                        "satepsi": {"status": "nao_consultado"},
                        "brazilian_validation": {"status": "em_revisao"},
                    },
                    {
                        "id": "inst-1", "version": "1.0.0", "name": "Duplicado",
                        "license": "CC0", "language": "pt",
                        "construct_ids": ["c1"],
                    },
                ]
            }), encoding="utf-8")
            (cat / "hmaa-protocols.json").write_text(json.dumps({
                "version": "1.0.0",
                "activities": [
                    {
                        "id": "act-1", "title": "Proto 1", "route": "#pesquisa",
                        "instruction": "Instrução sintética", "method": "reflexao",
                        "scope": "escopo-1", "minutes": 5, "level": 1, "effort": 1,
                        "protocol": {
                            "atlas_node": "no-inexistente",
                            "purpose": "p", "completion": "c", "limitation": "l", "consent": "ok",
                            "execution": {"mode": "orientado"},
                        },
                    }
                ],
            }), encoding="utf-8")
            (cat / "dpe-indicator-fields.json").write_text(json.dumps({
                "extractor_version": "1.0.0",
                "fields": {"words": "ind1", "bad": "ind-inexistente"},
            }), encoding="utf-8")
            (cat / "modules.json").write_text(json.dumps([
                {"id": "M1", "name": "Mod 1", "stage": "inicial", "scope": "s"},
                {"id": "M1", "name": "Mod 1 dup", "stage": "inicial", "scope": "s"},
            ]), encoding="utf-8")
            (cat / "questionnaire.json").write_text(json.dumps({
                "id": "q-sint", "version": "1.0.0", "instruction": "Conte",
                "items": [{"id": "q1", "shapes": ["circulo"], "options": [1, 2]}],
            }), encoding="utf-8")

            report = mod.audit_protocols_and_indicators(cat)
            self.assertFalse(report["summary"]["structural_integrity_valid"])
            self.assertEqual(report["summary"]["registry_dangling_construct_refs_count"], 1)
            self.assertEqual(report["summary"]["hmaa_dangling_atlas_nodes_count"], 1)
            self.assertEqual(report["summary"]["dpe_dangling_indicators_count"], 1)
            self.assertEqual(len(report["registry_audit"]["duplicate_keys"]), 1)
            self.assertEqual(len(report["modules_audit"]["duplicate_ids"]), 1)

    def test_cli_json_and_html_report_plus_verify_cli(self):
        with tempfile.TemporaryDirectory() as tmp:
            json_out = Path(tmp) / "proto.json"
            html_out = Path(tmp) / "proto.html"
            v_html = Path(tmp) / "verify.html"
            proc = subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "audit_protocols_and_indicators.py"),
                 "--json", "--html-report", str(html_out)],
                cwd=ROOT, capture_output=True, text=True,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            json_out.write_text(proc.stdout, encoding="utf-8")
            self.assertIn(json.loads(proc.stdout)["audit_sha256"], html_out.read_text(encoding="utf-8"))

            vproc = subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "verify_consolidated_dossier.py"),
                 "--verify-catalog-audit", str(json_out), "--json", "--html-report", str(v_html)],
                cwd=ROOT, capture_output=True, text=True,
            )
            self.assertEqual(vproc.returncode, 0, vproc.stderr)
            vdata = json.loads(vproc.stdout)
            self.assertTrue(vdata["catalog_audit_valid"])
            self.assertTrue(v_html.is_file())


if __name__ == "__main__":
    unittest.main()
