import copy
import json
import tempfile
import unittest
from pathlib import Path

from scripts import build_hmaa_family_matrix as mod

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "catalog"


def _walk_keys(value):
    if isinstance(value, dict):
        for key, item in value.items():
            yield key
            yield from _walk_keys(item)
    elif isinstance(value, list):
        for item in value:
            yield from _walk_keys(item)


class TestHmaaFamilyMatrix(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.catalogs, cls.digests, cls.protocols, cls.ontology = mod.load_inputs(CATALOG)
        cls.matrix = mod.build_matrix(
            cls.catalogs, cls.protocols, cls.ontology, source_digests=cls.digests
        )
        cls.families = {f["family_id"]: f for f in cls.matrix["families"]}

    def test_schema_sources_and_descriptive_summary(self) -> None:
        m = self.matrix
        self.assertEqual(m["schema"], "hirs-ultra.catalog.hmaa-family-matrix/v1")
        self.assertEqual(
            [f["family_id"] for f in m["families"]],
            [name[: -len(".json")] for name in mod.FAMILY_FILES],
        )
        self.assertTrue(all(src["present"] for src in m["source_catalogs"]))
        for src in m["source_catalogs"]:
            name = Path(src["catalog_file"]).name
            self.assertEqual(src["source_sha256"], mod.sha256_bytes((CATALOG / name).read_bytes()))
        summary = m["summary"]
        self.assertEqual(summary["family_count"], 7)
        self.assertEqual(summary["protocols_total"], len(self.protocols["activities"]))
        self.assertEqual(
            summary["units_by_family"]["hmaa-binary-stimuli"],
            len(self.catalogs["hmaa-binary-stimuli.json"]),
        )
        self.assertEqual(
            summary["units_by_family"]["hmaa-guide-family"],
            len(self.catalogs["hmaa-guide-family.json"]["variants"]),
        )
        self.assertEqual(
            summary["units_by_family"]["hmaa-visual-structure"],
            len(self.catalogs["hmaa-visual-structure.json"]),
        )
        self.assertEqual(summary["unit_count_total"], sum(summary["units_by_family"].values()))
        self.assertEqual(m["private_fields_excluded"], ["personal_entries.narrative", "personal_profile.alias"])
        self.assertIn("estritamente descritiva", m["abstention_statement"])

    def test_deterministic_canonical_sha256(self) -> None:
        again = mod.build_matrix(self.catalogs, self.protocols, self.ontology, source_digests=self.digests)
        self.assertEqual(self.matrix["matrix_sha256"], again["matrix_sha256"])
        base = {k: v for k, v in self.matrix.items() if k != "matrix_sha256"}
        self.assertEqual(self.matrix["matrix_sha256"], mod.sha256_canonical(base))
        reordered = copy.deepcopy(self.catalogs)
        binary = reordered["hmaa-binary-stimuli.json"]
        reordered["hmaa-binary-stimuli.json"] = dict(reversed(list(binary.items())))
        shuffled = mod.build_matrix(reordered, self.protocols, self.ontology, source_digests=self.digests)
        self.assertEqual(self.matrix["matrix_sha256"], shuffled["matrix_sha256"])

    def test_links_use_only_declared_catalog_fields(self) -> None:
        activities = {a["id"]: a for a in self.protocols["activities"]}
        by_experiment = {}
        for a in self.protocols["activities"]:
            experiment = a["protocol"]["execution"].get("experiment")
            if experiment:
                by_experiment.setdefault(experiment, []).append(a["id"])

        binary = self.families["hmaa-binary-stimuli"]
        for unit in binary["units"]:
            self.assertIn(unit["unit_id"], self.catalogs["hmaa-binary-stimuli.json"])
            self.assertEqual(
                sorted(r["protocol_id"] for r in unit["linked_protocols"]),
                sorted(by_experiment.get(unit["unit_id"], [])),
            )
            self.assertEqual(
                unit["declared_indicator"]["id"],
                self.catalogs["hmaa-binary-stimuli.json"][unit["unit_id"]]["indicator"],
            )

        guide = self.families["hmaa-guide-family"]
        variant_ids = {v["id"] for v in self.catalogs["hmaa-guide-family.json"]["variants"]}
        self.assertEqual({u["unit_id"] for u in guide["units"]}, variant_ids)
        for unit in guide["units"]:
            expected = [unit["unit_id"]] if unit["unit_id"] in activities else []
            self.assertEqual([r["protocol_id"] for r in unit["linked_protocols"]], expected)

        for family_id in (
            "hmaa-prior-list-intrusion",
            "hmaa-simple-cue",
            "hmaa-spatial-reordering",
            "hmaa-verbal-interference",
        ):
            family = self.families[family_id]
            indicator = self.catalogs[f"{family_id}.json"]["indicator"]
            expected = sorted(
                a["id"] for a in self.protocols["activities"] if a["protocol"]["atlas_node"] == indicator
            )
            self.assertEqual(family["cross_references"]["linked_protocol_ids"], expected)
            self.assertEqual(family["cross_references"]["protocol_link_basis"], mod.LINK_INDICATOR_ATLAS)
            self.assertTrue(expected)

        visual = self.families["hmaa-visual-structure"]
        self.assertEqual(visual["cross_references"]["linked_protocol_ids"], [])
        self.assertEqual(visual["cross_references"]["protocol_link_basis"], mod.LINK_NONE_DECLARED)
        self.assertIn("hmaa-visual-structure", self.matrix["summary"]["families_without_declared_protocol_link"])

        linked = set()
        for family in self.matrix["families"]:
            linked.update(family["cross_references"]["linked_protocol_ids"])
        self.assertTrue(linked <= set(activities))
        experiments = {
            a["id"] for a in self.protocols["activities"] if a["protocol"]["execution"]["mode"] == "experimento"
        }
        summary = self.matrix["summary"]
        self.assertEqual(summary["experiment_protocols_total"], len(experiments))
        self.assertEqual(
            summary["experiment_protocols_linked_by_declared_fields"]
            + len(summary["experiment_protocols_without_declared_family_link"]),
            len(experiments),
        )
        for item in summary["experiment_protocols_without_declared_family_link"]:
            self.assertIn(item["protocol_id"], experiments)
            self.assertNotIn(item["protocol_id"], linked)

    def test_ontology_references_and_parameter_dimensions(self) -> None:
        node_ids = {n["id"] for n in self.ontology["nodes"]}
        source_ids = {s["id"] for s in self.ontology["sources"]}
        for family in self.matrix["families"]:
            for unit in family["units"]:
                indicator = unit.get("declared_indicator")
                if indicator:
                    self.assertEqual(indicator["in_ontology"], indicator["id"] in node_ids)
                for ref in unit.get("linked_protocols", []):
                    self.assertIn(ref["protocol_id"], {a["id"] for a in self.protocols["activities"]})
                    for macro in ref["macrodominio_ids"]:
                        self.assertIn(macro, node_ids)
        guide = self.families["hmaa-guide-family"]
        self.assertEqual(guide["cross_references"]["sources_missing_in_ontology_sources"], sorted(
            {v["source"] for v in self.catalogs["hmaa-guide-family.json"]["variants"]} - source_ids
        ))
        binary_dims = {d["name"]: d for d in self.families["hmaa-binary-stimuli"]["parameter_dimensions"]}
        declared = {k for t in self.catalogs["hmaa-binary-stimuli.json"].values() for k in t}
        self.assertEqual(set(binary_dims), declared)
        self.assertEqual(binary_dims["indicator"]["present_in_units"], len(self.catalogs["hmaa-binary-stimuli.json"]))
        visual_dims = {d["name"] for d in self.families["hmaa-visual-structure"]["parameter_dimensions"]}
        self.assertEqual(visual_dims, {k for item in self.catalogs["hmaa-visual-structure.json"] for k in item})

    def test_private_fields_are_structurally_excluded(self) -> None:
        catalogs = copy.deepcopy(self.catalogs)
        catalogs["hmaa-simple-cue.json"]["alias"] = "SENTINELA_LANE_A_ALIAS"
        catalogs["hmaa-simple-cue.json"]["personal_profile"] = {"alias": "SENTINELA_LANE_A_ALIAS"}
        catalogs["hmaa-guide-family.json"]["variants"][0]["narrative"] = "SENTINELA_LANE_A_NARRATIVA"
        catalogs["hmaa-guide-family.json"]["variants"][0]["personal_entries"] = {"narrative": "SENTINELA_LANE_A_NARRATIVA"}
        catalogs["hmaa-visual-structure.json"][0]["narrative"] = "SENTINELA_LANE_A_NARRATIVA"
        matrix = mod.build_matrix(catalogs, self.protocols, self.ontology, source_digests=self.digests)
        blob = json.dumps(matrix, ensure_ascii=False) + mod.render_csv(matrix) + mod.render_html(matrix)
        self.assertNotIn("SENTINELA_LANE_A_ALIAS", blob)
        self.assertNotIn("SENTINELA_LANE_A_NARRATIVA", blob)
        keys = set(_walk_keys(matrix))
        self.assertFalse(keys & {"narrative", "alias", "personal_entries", "personal_profile"})

    def test_family_filter(self) -> None:
        filtered = mod.build_matrix(
            self.catalogs, self.protocols, self.ontology, source_digests=self.digests, familia="hmaa-guide-family"
        )
        self.assertEqual([f["family_id"] for f in filtered["families"]], ["hmaa-guide-family"])
        self.assertEqual(filtered["filters"]["familia"], "hmaa-guide-family")
        self.assertEqual(
            filtered["families"][0]["units"],
            self.families["hmaa-guide-family"]["units"],
        )
        self.assertNotEqual(filtered["matrix_sha256"], self.matrix["matrix_sha256"])

    def test_csv_html_exports_and_cli(self) -> None:
        csv_text = mod.render_csv(self.matrix)
        self.assertTrue(csv_text.startswith("\ufefffamily_id,unit_id,"))
        lines = [ln for ln in csv_text.splitlines() if ln.strip()]
        self.assertEqual(len(lines), self.matrix["summary"]["unit_count_total"] + 1)

        html_text = mod.render_html(self.matrix)
        self.assertIn("<!doctype html>", html_text)
        self.assertIn(self.matrix["matrix_sha256"], html_text)
        self.assertIn("estritamente descritiva", html_text)
        self.assertNotIn("style=", html_text)
        self.assertNotIn("<script", html_text)
        self.assertNotIn("http://", html_text)
        self.assertNotIn("https://", html_text)

        with tempfile.TemporaryDirectory() as tmp:
            jpath = Path(tmp) / "matrix.json"
            cpath = Path(tmp) / "matrix.csv"
            hpath = Path(tmp) / "matrix.html"
            rc = mod.main([
                "--familia", "hmaa-spatial-reordering",
                "--output-json", str(jpath),
                "--output-csv", str(cpath),
                "--output-html", str(hpath),
            ])
            self.assertEqual(rc, 0)
            loaded = json.loads(jpath.read_text(encoding="utf-8"))
            self.assertEqual(loaded["filters"]["familia"], "hmaa-spatial-reordering")
            self.assertEqual(loaded["summary"]["family_count"], 1)
            self.assertTrue(cpath.read_text(encoding="utf-8").startswith("\ufefffamily_id,"))
            self.assertIn(loaded["matrix_sha256"], hpath.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
