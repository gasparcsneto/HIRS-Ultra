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


class IntentionalPendingOperationalizationsTest(unittest.TestCase):
    """Lote Accelerated 30: decisão do proprietário de 2027-01-02 sobre os 6 indicadores sem operacionalização."""

    FILLED = ("nih-lista-ordenada-total", "nih-psmt-pares-adjacentes", "nih-simbolo-digito-acertos",
              "simon-contraste-latencia")
    ERQ = ["erq-episodio-reavaliacao", "erq-episodio-supressao"]

    @staticmethod
    def _ontology():
        return json.loads((ROOT / "catalog/ontology.json").read_text(encoding="utf-8"))

    def test_four_indicators_repeat_their_definition_in_revision_two(self):
        ontology = self._ontology()
        for nid in self.FILLED:
            versions = {n["version"]: n for n in ontology["nodes"] if n["id"] == nid}
            self.assertEqual(sorted(versions), [1, 2], nid)
            self.assertNotIn("operationalization", versions[1], nid)
            self.assertEqual(versions[2]["operationalization"], versions[1]["definition"], nid)
            self.assertEqual(versions[2]["status"], "candidato", nid)
            self.assertEqual({k: v for k, v in versions[2].items() if k not in ("version", "operationalization")},
                             {k: v for k, v in versions[1].items() if k != "version"}, nid)
        flanker = [n for n in ontology["nodes"] if n["id"] == "flanker-latencia-por-condicao"][-1]
        self.assertEqual(flanker["operationalization"], flanker["definition"])

    def test_erq_indicators_stay_without_operationalization(self):
        ontology = self._ontology()
        for nid in self.ERQ:
            versions = [n for n in ontology["nodes"] if n["id"] == nid]
            self.assertEqual([n["version"] for n in versions], [1], nid)
            self.assertFalse(str(versions[0].get("operationalization", "")).strip(), nid)

    def test_pending_registry_records_owner_decision_for_erq(self):
        registry = json.loads((ROOT / "catalog" / aoi.PENDING_OPERATIONALIZATIONS_FILE).read_text(encoding="utf-8"))
        self.assertEqual(registry["schema"], aoi.PENDING_OPERATIONALIZATIONS_SCHEMA)
        self.assertEqual(registry["decision_note"], "decisão do proprietário")
        self.assertEqual(registry["decided_on"], "2027-01-02")
        self.assertEqual([e["indicator_id"] for e in registry["entries"]], self.ERQ)
        self.assertTrue(all(e["reason"] == "pendência intencional até a revisão de edição e licença do ERQ"
                            for e in registry["entries"]))

    def test_real_catalog_has_two_intentional_and_zero_unreviewed_pendings(self):
        ont = self._ontology()
        cls = json.loads((ROOT / "catalog/ontology-scientific-classes.json").read_text(encoding="utf-8"))
        guides = json.loads((ROOT / "catalog/ontology-observation-guides.json").read_text(encoding="utf-8"))
        report = aoi.audit_ontology_integrity(ont, scientific_classes=cls, observation_guides=guides)
        comp = report["indicator_completeness"]
        self.assertEqual(comp["indicators_without_operationalization_sample"], self.ERQ)
        self.assertEqual(comp["intentional_pending_operationalizations_count"], 2)
        self.assertEqual(comp["unreviewed_indicators_without_operationalization_count"], 0)
        self.assertEqual(comp["intentional_pending_operationalizations_registry"]["unmatched_entries"], [])
        self.assertEqual(report["version"], "1.1.0")
        self.assertEqual(report["ontology_release"], "0.201.0")

    SYNTHETIC = {
        "schema_version": "1.0.0",
        "release": "0.0.1-sintetico",
        "sources": [],
        "nodes": [
            {"id": "ind-pendente", "version": 1, "kind": "indicador", "label": "Indicador pendente", "status": "candidato", "source_ids": []},
            {"id": "ind-sem-revisao", "version": 1, "kind": "indicador", "label": "Indicador sem revisão", "status": "candidato", "source_ids": []},
            {"id": "ind-preenchido", "version": 1, "kind": "indicador", "label": "Indicador preenchido", "status": "candidato", "definition": "Definição sintética.", "operationalization": "Definição sintética.", "source_ids": []},
        ],
        "relations": [],
    }

    @staticmethod
    def _registry(ids, schema=None):
        return {
            "schema": schema or aoi.PENDING_OPERATIONALIZATIONS_SCHEMA,
            "version": "1.0.0",
            "decision_note": "decisão do proprietário",
            "decided_on": "2027-01-02",
            "entries": [{"indicator_id": i, "reason": "pendência intencional sintética"} for i in ids],
        }

    def test_missing_operationalizations_are_split_into_intentional_and_unreviewed(self):
        absent = aoi.audit_ontology_integrity(self.SYNTHETIC, pending_operationalizations=None,
                                              pending_operationalizations_present=False)
        comp = absent["indicator_completeness"]
        self.assertEqual(comp["indicators_without_operationalization_sample"], ["ind-pendente", "ind-sem-revisao"])
        self.assertEqual(comp["unreviewed_indicators_without_operationalization_count"], 2)
        self.assertFalse(comp["intentional_pending_operationalizations_registry"]["present"])

        report = aoi.audit_ontology_integrity(
            self.SYNTHETIC,
            pending_operationalizations=self._registry(["ind-pendente", "ind-preenchido"]),
            pending_operationalizations_present=True)
        comp = report["indicator_completeness"]
        self.assertTrue(report["summary"]["structural_integrity_valid"], report["structural_errors"])
        self.assertEqual(comp["intentional_pending_operationalizations"], [{
            "indicator_id": "ind-pendente",
            "review_status": aoi.PENDING_STATUS_INTENTIONAL,
            "reason": "pendência intencional sintética",
            "decision_note": "decisão do proprietário",
            "decided_on": "2027-01-02",
        }])
        self.assertEqual([i["indicator_id"] for i in comp["unreviewed_indicators_without_operationalization"]],
                         ["ind-sem-revisao"])
        self.assertEqual(comp["intentional_pending_operationalizations_registry"]["unmatched_entries"], ["ind-preenchido"])

    def test_invalid_pending_registry_is_reported_as_structural_error(self):
        report = aoi.audit_ontology_integrity(self.SYNTHETIC, pending_operationalizations={"__invalid__": True},
                                              pending_operationalizations_present=True)
        self.assertFalse(report["summary"]["structural_integrity_valid"])
        bad = aoi.audit_ontology_integrity(self.SYNTHETIC,
                                           pending_operationalizations=self._registry(["ind-pendente"], "outro/v9"),
                                           pending_operationalizations_present=True)
        self.assertFalse(bad["summary"]["structural_integrity_valid"])


if __name__ == "__main__":
    unittest.main()
