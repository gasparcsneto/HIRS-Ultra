import json
import tempfile
import unittest
from pathlib import Path

from scripts import audit_ontology_integrity as aoi


ROOT = Path(__file__).resolve().parent.parent


class TestOntologyIntegrityAudit(unittest.TestCase):
    def test_real_catalog_is_structurally_valid_and_deterministic(self):
        ont = json.loads((ROOT / "catalog/ontology.json").read_text(encoding="utf-8"))
        cls = json.loads((ROOT / "catalog/ontology-scientific-classes.json").read_text(encoding="utf-8"))
        guides = json.loads((ROOT / "catalog/ontology-observation-guides.json").read_text(encoding="utf-8"))

        r1 = aoi.audit_ontology_integrity(ont, scientific_classes=cls, observation_guides=guides)
        r2 = aoi.audit_ontology_integrity(ont, scientific_classes=cls, observation_guides=guides)

        self.assertEqual(r1["schema"], aoi.SCHEMA_ID)
        self.assertEqual(r1["audit_sha256"], r2["audit_sha256"])
        self.assertEqual(len(r1["audit_sha256"]), 64)
        self.assertTrue(r1["summary"]["structural_integrity_valid"], r1["structural_errors"])
        self.assertEqual(r1["summary"]["duplicate_versioned_node_keys_count"], 0)
        self.assertEqual(r1["summary"]["dangling_edges_count"], 0)
        self.assertEqual(r1["summary"]["self_loop_edges_count"], 0)
        self.assertEqual(r1["summary"]["duplicate_edges_count"], 0)
        self.assertEqual(r1["summary"]["dangling_source_refs_count"], 0)
        self.assertEqual(r1["scientific_classes_alignment"]["nodes_without_class_count"], 0)
        self.assertEqual(r1["scientific_classes_alignment"]["orphan_class_entries_count"], 0)
        self.assertIn("Abstenção explícita", r1["abstention_statement"])

        html_out = aoi.render_html_report(r1)
        self.assertIn(r1["audit_sha256"], html_out)
        self.assertNotIn("http://", html_out)
        self.assertNotIn("https://", html_out)

    def test_detects_duplicates_dangling_edges_self_loops_and_incomplete_guides(self):
        synthetic_ont = {
            "schema_version": "1.0.0",
            "release": "0.0.1-sintetico",
            "sources": [{"id": "src-1"}, {"id": "src-1"}],
            "nodes": [
                {"id": "n-1", "version": 1, "kind": "construto", "label": "Atenção Focada", "status": "candidato", "source_ids": ["src-1"]},
                {"id": "n-1", "version": 1, "kind": "construto", "label": "Atencao focada", "status": "candidato", "source_ids": ["src-missing"]},
                {"id": "n-1", "version": 2, "kind": "construto", "label": "Atenção Focada v2", "status": "candidato", "source_ids": ["src-1"]},
                {"id": "N-1", "version": 1, "kind": "construto", "label": "atencao focada", "status": "candidato", "source_ids": []},
                {"id": "ind-1", "version": 1, "kind": "indicador", "label": "Indicador A", "status": "candidato", "operationalization": "", "source_ids": []},
            ],
            "relations": [
                {"from": {"id": "ind-1", "version": 1}, "to": {"id": "n-1", "version": 1}, "predicate": "operacionaliza", "source_ids": ["src-1"]},
                {"from": {"id": "ind-1", "version": 1}, "to": {"id": "n-1", "version": 1}, "predicate": "operacionaliza", "source_ids": ["src-ghost"]},
                {"from": {"id": "n-1", "version": 1}, "to": {"id": "n-1", "version": 1}, "predicate": "parte_de", "source_ids": []},
                {"from": {"id": "ind-1", "version": 1}, "to": {"id": "ghost-node", "version": 1}, "predicate": "parte_de", "source_ids": []},
            ],
        }
        synthetic_cls = {
            "labels": {"construto": "Construto", "indicador": "Indicador"},
            "nodes": {
                "n-1": {"class": "construto"},
                "orphan-node": {"class": "classe_inexistente"},
            },
        }
        synthetic_guides = {
            "indicators": {
                "ind-1": {"method": "tarefa", "context": "", "window": "1 sessao", "limitation": "descritivo"},
                "orphan-ind": {"method": "a", "context": "b", "window": "c", "limitation": "d"},
            }
        }

        report = aoi.audit_ontology_integrity(
            synthetic_ont,
            scientific_classes=synthetic_cls,
            observation_guides=synthetic_guides,
        )
        s = report["summary"]
        self.assertFalse(s["structural_integrity_valid"])
        self.assertEqual(s["duplicate_versioned_node_keys_count"], 1)
        self.assertEqual(s["multi_version_node_ids_count"], 1)
        self.assertEqual(s["normalized_id_collisions_count"], 1)
        self.assertEqual(s["normalized_label_collisions_count"], 1)
        self.assertEqual(s["dangling_edges_count"], 1)
        self.assertEqual(s["self_loop_edges_count"], 1)
        self.assertEqual(s["duplicate_edges_count"], 1)
        self.assertEqual(s["indicators_without_operationalization_count"], 1)
        self.assertEqual(report["scientific_classes_alignment"]["orphan_class_entries_count"], 1)
        self.assertEqual(report["scientific_classes_alignment"]["unknown_class_labels_count"], 1)
        self.assertEqual(report["observation_guides_alignment"]["orphan_guide_ids_count"], 1)
        self.assertEqual(report["observation_guides_alignment"]["indicators_with_incomplete_guide_count"], 1)

    def test_cli_json_and_html_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            html_path = Path(tmp) / "ontologia.html"
            rc = aoi.main([
                "--ontology", str(ROOT / "catalog/ontology.json"),
                "--classes", str(ROOT / "catalog/ontology-scientific-classes.json"),
                "--guides", str(ROOT / "catalog/ontology-observation-guides.json"),
                "--html-report", str(html_path),
            ])
            self.assertEqual(rc, 0)
            self.assertTrue(html_path.exists())
            content = html_path.read_text(encoding="utf-8")
            self.assertIn("Auditoria de Integridade Estrutural e Deduplicação da Ontologia HIRS", content)


if __name__ == "__main__":
    unittest.main()
