import unittest
from unittest.mock import patch

from scripts import acquire_ontology as acquire, review_ontology as review, tpae


class OntologyExpansionTest(unittest.TestCase):
    def test_imports_stable_source_hierarchy_and_ignores_occupational_rank_artifacts(self):
        base = review.load(review.ROOT / "catalog/ontology.json")
        base["sources"] = [source for source in base["sources"] if source["id"] != acquire.SOURCE["id"]]
        base["nodes"] = [node for node in base["nodes"] if not node["id"].startswith("onet-")]
        base["relations"] = [edge for edge in base["relations"] if not edge["from"]["id"].startswith("onet-")]
        additions = {"base_release": base["release"], "release": "99.0.0", "sources": [], "nodes": [
            {"id": "synth-indicador", "version": 1, "kind": "indicador", "label": "Indicador sintético de teste",
             "language": "pt-BR", "status": "candidato", "source_ids": []}
        ], "relations": []}
        rows = [
            {"Element ID": "1.B.1", "Element Name": "Group", "Description": "Synthetic"},
            {"Element ID": "1.B.1.a", "Element Name": "A", "Description": "Description A"},
            {"Element ID": "1.B.1.g", "Element Name": "Rank", "Description": "Classification artifact"},
        ]
        with patch.dict(acquire.GROUPS, {"1.B.1": ("Grupo sintético", "macro-07")}, clear=True):
            batch, report = acquire.make_batch(base, rows, additions)
            self.assertEqual([row["id"] for row in batch["nodes"]], [
                "synth-indicador", "onet-1-b-1", "onet-1-b-1-a",
            ])
            self.assertEqual(report["revisoes_adicionadas"], 3)
            with self.assertRaisesRegex(ValueError, "grupos ausentes"):
                acquire.make_batch(base, [], additions)

    def test_role_contracts_and_tpae_examples_refer_to_catalogued_editions(self):
        chamber = review.load(review.ROOT / "catalog/scientific-roles.json")
        self.assertEqual(len({row["id"] for row in chamber["roles"]}), 20)
        self.assertTrue(all(row["stage"] == "contrato" for row in chamber["roles"] if row["kind"] == "humano_ou_ia"))
        tpae_manifest = review.load(review.ROOT / "catalog/tpae.json")
        self.assertTrue(all(row["use"] == "bloqueado" and row["id"] in tpae.known_ids()
                            for row in tpae_manifest["examples"]))
