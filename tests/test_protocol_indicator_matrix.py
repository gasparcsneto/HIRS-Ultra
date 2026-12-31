import json
import tempfile
import unittest
from pathlib import Path

from scripts import build_protocol_indicator_matrix as mod

ROOT = Path(__file__).resolve().parents[1]


class TestProtocolIndicatorMatrix(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.protocols = json.loads((ROOT / "catalog" / "hmaa-protocols.json").read_text(encoding="utf-8"))
        cls.ontology = json.loads((ROOT / "catalog" / "ontology.json").read_text(encoding="utf-8"))
        cls.full_matrix = mod.build_matrix(cls.protocols, cls.ontology)

    def test_full_matrix_counts_match_existing_catalogs(self) -> None:
        summary = self.full_matrix["summary"]
        self.assertEqual(self.full_matrix["schema"], mod.SCHEMA_ID)
        self.assertEqual(summary["total_protocols"], len(self.protocols["activities"]))
        self.assertGreater(summary["total_families"], 0)
        self.assertGreater(summary["unique_macrodominios"], 0)
        self.assertGreater(summary["unique_existing_indicators"], 0)
        self.assertEqual(
            self.full_matrix["private_fields_excluded"],
            ["personal_entries.narrative", "personal_profile.alias"],
        )
        self.assertIn("estritamente descritiva", self.full_matrix["abstention_statement"])

    def test_deterministic_sha256_and_no_invented_ids(self) -> None:
        second = mod.build_matrix(self.protocols, self.ontology)
        self.assertEqual(self.full_matrix["matrix_sha256"], second["matrix_sha256"])
        base = {k: v for k, v in self.full_matrix.items() if k != "matrix_sha256"}
        self.assertEqual(self.full_matrix["matrix_sha256"], mod.sha256_canonical(base))

        existing_protocol_ids = {a["id"] for a in self.protocols["activities"]}
        existing_node_ids = {n["id"] for n in self.ontology["nodes"]}
        for row in self.full_matrix["protocols"]:
            self.assertIn(row["protocol_id"], existing_protocol_ids)
            for ind in row["existing_indicator_ids_sample"]:
                self.assertIn(ind, existing_node_ids)

    def test_parameterized_filters_reduce_slice_deterministically(self) -> None:
        filtered = mod.build_matrix(
            self.protocols,
            self.ontology,
            nivel=3,
            metodo="observacao",
            modo="orientado",
        )
        self.assertGreater(filtered["summary"]["total_protocols"], 0)
        self.assertLess(
            filtered["summary"]["total_protocols"],
            self.full_matrix["summary"]["total_protocols"],
        )
        for row in filtered["protocols"]:
            self.assertEqual(row["level"], 3)
            self.assertEqual(row["method"], "observacao")
            self.assertEqual(row["execution_mode"], "orientado")

    def test_csv_and_html_exports_and_cli(self) -> None:
        csv_text = mod.render_csv(self.full_matrix)
        self.assertTrue(csv_text.startswith("\ufeffprotocol_id,title,"))
        lines = [ln for ln in csv_text.splitlines() if ln.strip()]
        self.assertEqual(len(lines), len(self.protocols["activities"]) + 1)

        html_text = mod.render_html(self.full_matrix)
        self.assertIn("<!doctype html>", html_text)
        self.assertIn(self.full_matrix["matrix_sha256"], html_text)
        self.assertNotIn("style=", html_text)
        self.assertNotIn("<script", html_text)

        with tempfile.TemporaryDirectory() as tmp:
            jpath = Path(tmp) / "matrix.json"
            cpath = Path(tmp) / "matrix.csv"
            hpath = Path(tmp) / "matrix.html"
            rc = mod.main([
                "--nivel", "5",
                "--output-json", str(jpath),
                "--output-csv", str(cpath),
                "--output-html", str(hpath),
            ])
            self.assertEqual(rc, 0)
            loaded = json.loads(jpath.read_text(encoding="utf-8"))
            self.assertEqual(loaded["filters"]["nivel"], 5)
            self.assertGreater(loaded["summary"]["total_protocols"], 0)
            self.assertTrue(cpath.read_text(encoding="utf-8").startswith("\ufeffprotocol_id,"))
            self.assertIn(loaded["matrix_sha256"], hpath.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
