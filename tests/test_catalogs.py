import json
import unittest
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

ROOT = Path(__file__).resolve().parents[1]


def read(relative_path):
    return json.loads((ROOT / relative_path).read_text(encoding="utf-8"))


class CatalogTest(unittest.TestCase):
    def test_catalogs_match_versioned_contracts(self):
        for name in ("ontology", "registry", "questionnaire"):
            with self.subTest(name=name):
                schema = read(f"schemas/{name}.schema.json")
                Draft202012Validator.check_schema(schema)
                Draft202012Validator(schema, format_checker=FormatChecker()).validate(
                    read(f"catalog/{name}.json")
                )

    def test_ontology_has_50_candidates_and_resolved_references(self):
        ontology = read("catalog/ontology.json")
        nodes = {(node["id"], node["version"]) for node in ontology["nodes"]}
        sources = {source["id"] for source in ontology["sources"]}
        self.assertEqual(len(nodes), len(ontology["nodes"]))
        self.assertEqual(len(sources), len(ontology["sources"]))
        macros = [node for node in ontology["nodes"] if node["kind"] == "macrodominio"]
        self.assertEqual(len({macro["id"] for macro in macros}), 50)
        self.assertTrue(all(macro["status"] == "candidato" for macro in macros))
        for record in ontology["nodes"] + ontology["relations"]:
            self.assertLessEqual(set(record["source_ids"]), sources)
        for relation in ontology["relations"]:
            for endpoint in (relation["from"], relation["to"]):
                self.assertIn((endpoint["id"], endpoint["version"]), nodes)

    def test_fixture_is_separate_and_scoreable(self):
        registry = read("catalog/registry.json")
        survey = read("catalog/questionnaire.json")
        self.assertEqual(registry["instruments"], [])
        self.assertEqual(len(registry["development_fixtures"]), 1)
        entry = registry["development_fixtures"][0]
        self.assertEqual((entry["id"], entry["version"]), (survey["id"], survey["version"]))
        self.assertEqual(entry["scoring"]["method"], "contagem_exata")
        ids = [item["id"] for item in survey["items"]]
        self.assertEqual(ids, sorted(set(ids)))
        for item in survey["items"]:
            self.assertIn(item["shapes"].count("circulo"), item["options"])

    def test_all_issue_modules_and_curriculum_are_preserved(self):
        actual = [module["id"] for module in read("catalog/modules.json")]
        expected = """
        CORE ONTOLOGY PSYCHOMETRICS NUANCES COGNITION DIGITAL LANGUAGE BEHAVIOR
        IDENTITY EXPERIMENTS GRAPH BAYESIAN DYNAMICS CONTEXT LONGITUDINAL MULTIAGENT
        VALIDATION EVIDENCE RESEARCH ACADEMY PRIVACY AUDIT REPORT DASHBOARD
        """.split()
        self.assertEqual(sorted(actual), sorted(expected))
        self.assertEqual(len(read("catalog/curriculum.json")), 7)
