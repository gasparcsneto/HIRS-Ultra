import copy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from scripts.review_ontology import apply_review, assess, expand_batch

ROOT = Path(__file__).resolve().parents[1]


class ReviewTest(unittest.TestCase):
    def setUp(self):
        self.base = json.loads((ROOT / "catalog/ontology.json").read_text())
        self.proposal = copy.deepcopy(self.base)
        major, minor, patch = map(int, self.base["release"].split("."))
        self.proposal["release"] = f"{major}.{minor}.{patch + 1}"
        self.proposal["nodes"].append({
            "id": "teste-sintetico", "version": 1, "kind": "subdominio",
            "label": "Subdomínio de teste", "language": "pt-BR",
            "status": "candidato", "source_ids": [],
        })
        self.proposal["relations"].append({
            "from": {"id": "teste-sintetico", "version": 1},
            "to": {"id": "macro-01", "version": 1},
            "predicate": "parte_de", "source_ids": [],
        })

    def test_review_and_apply_are_bound_to_exact_contents(self):
        report = assess(self.base, self.proposal)
        self.assertEqual(len(report["descendentes_por_macrodominio"]), 50)
        self.assertEqual(report["revisoes_adicionadas"], 1)
        self.assertGreater(report["descendentes_por_macrodominio"]["macro-01"], 0)
        with TemporaryDirectory() as directory:
            file = Path(directory) / "catalog.json"
            file.write_text(json.dumps(self.base))
            altered = copy.deepcopy(self.proposal)
            altered["nodes"][-1]["label"] = "Alterado"
            with self.assertRaisesRegex(ValueError, "mudou desde a revisão"):
                apply_review(file, altered, report["sha256_da_revisao"])
            self.assertEqual(json.loads(file.read_text()), self.base)
            apply_review(file, self.proposal, report["sha256_da_revisao"])
            self.assertEqual(json.loads(file.read_text()), self.proposal)

    def test_removal_or_renaming_requires_preserving_published_revision(self):
        self.proposal["nodes"][0]["label"] = "Alterado"
        with self.assertRaisesRegex(ValueError, "permanecer intactas"):
            assess(self.base, self.proposal)

    def test_additive_batch_matches_snapshot_and_rejects_stale_base(self):
        batch = {"base_release": self.base["release"], "release": self.proposal["release"], "sources": [],
                 "nodes": self.proposal["nodes"][-1:], "relations": self.proposal["relations"][-1:]}
        self.assertEqual(expand_batch(self.base, batch), self.proposal)
        with self.assertRaisesRegex(ValueError, "edição base"):
            expand_batch(self.proposal, batch)

    def test_cycles_and_duplicate_concepts_are_rejected(self):
        duplicate = copy.deepcopy(self.proposal["nodes"][-1])
        duplicate.update(id="teste-sintetico-2", label="Subdominio  de teste")
        self.proposal["nodes"].append(duplicate)
        edge = copy.deepcopy(self.proposal["relations"][-1])
        edge["from"]["id"] = duplicate["id"]
        self.proposal["relations"].append(edge)
        with self.assertRaisesRegex(ValueError, "rótulo redundante"):
            assess(self.base, self.proposal)
        self.proposal["relations"].append({
            "from": {"id": "macro-01", "version": 1},
            "to": {"id": "teste-sintetico", "version": 1},
            "predicate": "parte_de", "source_ids": [],
        })
        with self.assertRaisesRegex(ValueError, "cíclica"):
            assess(self.base, self.proposal)
