import json
import tempfile
import unittest
from pathlib import Path

from scripts import build_skae_lineage_matrix as mod


class SkaeLineageMatrixTests(unittest.TestCase):
    def test_deterministic_full_matrix_and_sha256_stability(self):
        first = mod.build_matrix()
        second = mod.build_matrix()
        self.assertEqual(first["schema"], mod.SCHEMA_ID)
        self.assertEqual(first["matrix_sha256"], second["matrix_sha256"])
        self.assertEqual(mod.canonical_json(first), mod.canonical_json(second))
        resumo = first["resumo"]
        self.assertGreater(resumo["total_registros_catalogo"], 250)
        self.assertEqual(resumo["registros_filtrados"], resumo["total_registros_catalogo"])
        self.assertGreater(resumo["familias_canonicas_filtradas"], 200)
        self.assertGreater(resumo["familias_com_multiplos_membros"], 10)
        self.assertEqual(
            first["campos_privados_excluidos"],
            ["personal_entries.narrative", "personal_profile.alias"],
        )
        self.assertIn("não equivale a validação", first["abstencao_inferencia"].lower())

    def test_parameterized_filters_relation_language_and_catalog(self):
        pt_trad = mod.build_matrix(relation="traducao", language="pt-BR")
        self.assertGreater(pt_trad["resumo"]["registros_filtrados"], 0)
        for row in pt_trad["registros"]:
            self.assertEqual(row["relation"], "traducao")
            self.assertEqual(row["language"], "pt-BR")
            self.assertEqual(row["lineage_status"], "vinculado")

        ota_only = mod.build_matrix(source_catalog="skae_ota")
        self.assertEqual(ota_only["resumo"]["registros_filtrados"], 100)
        self.assertTrue(all(r["source_catalog"] == "skae_ota" for r in ota_only["registros"]))

        unlinked = mod.build_matrix(lineage_status="sem_linhagem_canonica")
        self.assertGreater(unlinked["resumo"]["registros_filtrados"], 0)
        self.assertEqual(unlinked["resumo"]["familias_canonicas_filtradas"], 0)
        self.assertTrue(all(r["canonical_id"] is None for r in unlinked["registros"]))

    def test_filter_by_canonical_id_and_query(self):
        bffm = mod.build_matrix(canonical_id="inst-ipip-bffm")
        self.assertEqual(bffm["resumo"]["familias_canonicas_filtradas"], 1)
        self.assertEqual(bffm["familias"][0]["canonical_id"], "inst-ipip-bffm")
        self.assertGreaterEqual(bffm["resumo"]["registros_filtrados"], 1)

        searched = mod.build_matrix(query="who-5")
        self.assertGreaterEqual(searched["resumo"]["registros_filtrados"], 1)
        self.assertTrue(any("who-5" in r["id"].lower() for r in searched["registros"]))

    def test_csv_and_html_outputs_are_csp_safe(self):
        matrix = mod.build_matrix(relation="forma_curta")
        csv_text = mod.render_csv(matrix)
        lines = [line for line in csv_text.splitlines() if line]
        self.assertEqual(len(lines), matrix["resumo"]["registros_filtrados"] + 1)
        self.assertTrue(lines[0].startswith("id,title,source_catalog,lineage_status,"))

        html_text = mod.render_html(matrix)
        self.assertIn(matrix["matrix_sha256"], html_text)
        self.assertNotIn("style=", html_text.lower())
        self.assertNotIn("<script", html_text.lower())
        self.assertIn("Matriz descritiva de linhagem e instrumentos SKAE", html_text)

    def test_cli_export_and_offline_verify_matrix(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            json_out = tmp_path / "skae-matrix.json"
            csv_out = tmp_path / "skae-matrix.csv"
            html_out = tmp_path / "skae-matrix.html"

            rc = mod.main(
                [
                    "--relation",
                    "traducao",
                    "--json-out",
                    str(json_out),
                    "--csv-out",
                    str(csv_out),
                    "--html-out",
                    str(html_out),
                ]
            )
            self.assertEqual(rc, 0)
            self.assertTrue(json_out.exists() and csv_out.exists() and html_out.exists())

            verified = mod.verify_matrix_file(json_out)
            self.assertTrue(verified["valid"])
            self.assertEqual(verified["declared_sha256"], verified["recomputed_sha256"])

            # Detect tampering
            tampered = json.loads(json_out.read_text(encoding="utf-8"))
            tampered["resumo"]["registros_filtrados"] = 999999
            tampered_path = tmp_path / "tampered.json"
            tampered_path.write_text(json.dumps(tampered), encoding="utf-8")
            check_tampered = mod.verify_matrix_file(tampered_path)
            self.assertFalse(check_tampered["valid"])
            self.assertEqual(mod.main(["--verify-matrix", str(tampered_path)]), 1)


if __name__ == "__main__":
    unittest.main()
