import unittest
from unittest.mock import patch

from scripts import acquire_ontology as acquire, review_ontology as review, tpae


class OntologyExpansionTest(unittest.TestCase):
    def test_imports_stable_source_hierarchy_and_ignores_occupational_rank_artifacts(self):
        base = review.load(review.ROOT / "catalog/ontology.json")
        base["sources"] = [source for source in base["sources"] if source["id"] != acquire.SOURCE["id"]]
        base["nodes"] = [node for node in base["nodes"] if not node["id"].startswith("onet-")]
        base["relations"] = [edge for edge in base["relations"] if not any(edge[side]["id"].startswith("onet-") for side in ("from", "to"))]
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

    def test_descriptor_batch_rebuilds_release_and_retains_operational_provenance(self):
        catalog = review.ROOT / "catalog"
        release = review.load(catalog / "ontology.json")
        extension = review.load(catalog / "ontology-observation-batch.json")
        release = dict(release, release=extension["base_release"], **{
            key: release[key][:-len(extension[key])] for key in ("nodes", "relations", "sources")
        })
        batch = review.load(catalog / "ontology-functioning-batch.json")
        base = dict(release, release=batch["base_release"])
        for key in ("nodes", "relations", "sources"):
            base[key] = release[key][:-len(batch[key])]
        sources = review.load(catalog / "sources/hio-funcionalidade-fontes.json")
        text = (catalog / "sources/hio-funcionalidade.tsv").read_text(encoding="utf-8")
        built = acquire.descriptor_batch(base, sources, text, release["release"])
        self.assertEqual(built, batch)
        self.assertEqual(review.expand_batch(base, built), release)
        self.assertEqual(sum(node["kind"] == "indicador" for node in built["nodes"]), 22)
        rating = review.assess(base, release)
        self.assertGreater(len(rating["sobreposicoes_propostas"]), 0)
        rows = text.splitlines(keepends=True)
        with self.assertRaisesRegex(ValueError, "repetid"):
            acquire.descriptor_batch(base, sources, text + rows[1], release["release"])
        marker = next(row for row in rows if "\tindicador\t" in row)
        incomplete = marker.rstrip("\n").rsplit("\t", 1)[0] + "\t\n"
        with self.assertRaisesRegex(ValueError, "sem descrição operacional"):
            acquire.descriptor_batch(base, sources, text.replace(marker, incomplete), release["release"])

    def test_current_batch_and_operational_guides_are_reproducible(self):
        catalog = review.ROOT / "catalog"
        release = review.load(catalog / "ontology.json")
        batch = review.load(catalog / "ontology-observation-batch.json")
        base = dict(release, release=batch["base_release"])
        for key in ("nodes", "relations", "sources"):
            base[key] = release[key][:-len(batch[key])]
        text = (catalog / "sources/hio-operacionalizacao.tsv").read_text(encoding="utf-8")
        sources = review.load(catalog / "sources/hio-operacionalizacao-fontes.json")
        built = acquire.descriptor_batch(base, sources, text, release["release"])
        self.assertEqual(built, batch)
        self.assertEqual(review.expand_batch(base, built), release)
        guides = review.load(catalog / "ontology-observation-guides.json")
        self.assertEqual(guides["ontology_release"], release["release"])
        self.assertEqual(set(guides["indicators"]), {n["id"] for n in batch["nodes"] if n["kind"] == "indicador"})
        for item in guides["indicators"].values():
            self.assertEqual(set(item), {"method", "context", "window", "limitation"})
            self.assertTrue(all(value.strip() for value in item.values()))

    def test_role_contracts_and_tpae_examples_refer_to_catalogued_editions(self):
        chamber = review.load(review.ROOT / "catalog/scientific-roles.json")
        self.assertEqual(len({row["id"] for row in chamber["roles"]}), 20)
        self.assertTrue(all(row["stage"] == "contrato" for row in chamber["roles"] if row["kind"] == "humano_ou_ia"))
        tpae_manifest = review.load(review.ROOT / "catalog/tpae.json")
        self.assertTrue(all(row["use"] == "bloqueado" and row["id"] in tpae.known_ids()
                            for row in tpae_manifest["examples"]))
