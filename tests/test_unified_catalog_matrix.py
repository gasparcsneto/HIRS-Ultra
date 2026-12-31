"""Testes determinísticos da matriz cruzada unificada de catálogos (Lote Accelerated 10)."""
from __future__ import annotations

import copy
import json
import tempfile
import unittest
from pathlib import Path

from scripts import build_unified_catalog_matrix as um

ROOT = Path(__file__).resolve().parent.parent


class UnifiedCatalogMatrixTest(unittest.TestCase):
    def test_determinismo_e_integridade_do_resumo_unificado(self):
        first, comps_first = um.build_unified_summary(ROOT)
        second, _ = um.build_unified_summary(ROOT)

        self.assertEqual(first["schema"], um.SCHEMA_ID)
        self.assertEqual(first["summary_sha256"], second["summary_sha256"])
        self.assertEqual(um.canonical_json(first), um.canonical_json(second))
        self.assertTrue(first["synthetic_data_only"])
        self.assertIn("Abstenção explícita", first["abstention_statement"])
        self.assertEqual(
            first["private_fields_excluded"],
            ["personal_entries.narrative", "personal_profile.alias"],
        )

        # 3 matrizes componentes com digests SHA-256 válidos
        self.assertEqual(len(first["matrices"]), 3)
        self.assertEqual(set(comps_first.keys()), {"protocol_indicator", "skae_lineage", "hmaa_families"})
        for m in first["matrices"]:
            self.assertEqual(len(m["matrix_sha256"]), 64)
            self.assertEqual(m["matrix_sha256"], comps_first[m["matrix_id"]]["matrix_sha256"])

        s = first["summary"]
        self.assertTrue(s["structural_integrity_valid"])
        self.assertEqual(s["structural_errors_count"], 0)
        self.assertEqual(s["protocol_count"], 701)
        self.assertGreater(s["skae_records_total"], 200)
        self.assertEqual(s["hmaa_stimulus_families_total"], 7)
        self.assertGreater(s["ontology_nodes_in_crosswalk"], 50)
        self.assertEqual(
            s["ontology_nodes_in_crosswalk"],
            len(first["construct_crosswalk"]),
        )

    def test_verificacao_offline_aprova_valido_e_rejeita_adulteracao_e_pii(self):
        summary, _ = um.build_unified_summary(ROOT)
        ok = um.verify_unified_summary_payload(summary)
        self.assertTrue(ok["valid"])
        self.assertTrue(ok["hash_match"])
        self.assertEqual(ok["errors"], [])

        # Adulteração de contagem quebra o digest
        tampered = copy.deepcopy(summary)
        tampered["summary"]["protocol_count"] = 999
        bad = um.verify_unified_summary_payload(tampered)
        self.assertFalse(bad["valid"])
        self.assertFalse(bad["hash_match"])

        # Presença de chave privada proibida é rejeitada mesmo com hash recalculado
        pii = copy.deepcopy(summary)
        pii["extra"] = {"personal_entries.narrative": "sentinela-privada"}
        without_hash = {k: v for k, v in pii.items() if k != "summary_sha256"}
        pii["summary_sha256"] = um.sha256_canonical(without_hash)
        bad_pii = um.verify_unified_summary_payload(pii)
        self.assertFalse(bad_pii["valid"])
        self.assertTrue(any("privadas" in e for e in bad_pii["errors"]))

    def test_filtros_csv_html_csp_e_cli_bundle_verify(self):
        filtered, _ = um.build_unified_summary(ROOT, coverage="protocolo_e_skae")
        self.assertTrue(
            all(r["coverage_category"] == "protocolo_e_skae" for r in filtered["construct_crosswalk"])
        )

        csv_text = um.render_csv(filtered)
        self.assertTrue(csv_text.startswith("\ufeffnode_id,label,kind,"))
        self.assertNotIn("narrative", csv_text.lower())
        self.assertNotIn("alias", csv_text.lower())

        html_text = um.render_html(filtered)
        self.assertIn("Matriz Cruzada Unificada", html_text)
        self.assertNotIn("<script", html_text.lower())
        self.assertNotIn("style=", html_text.lower())

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            rc = um.main([
                "--root", str(ROOT),
                "--bundle-dir", str(tmp_path / "bundle"),
                "--json-out", str(tmp_path / "summary.json"),
                "--csv-out", str(tmp_path / "summary.csv"),
                "--html-out", str(tmp_path / "summary.html"),
            ])
            self.assertEqual(rc, 0)
            self.assertTrue((tmp_path / "bundle" / "unified-matrix-summary.json").exists())
            self.assertTrue((tmp_path / "bundle" / "protocol_indicator-matrix.json").exists())
            self.assertTrue((tmp_path / "bundle" / "skae_lineage-matrix.json").exists())
            self.assertTrue((tmp_path / "bundle" / "hmaa_families-matrix.json").exists())
            rc_ver = um.main(["--verify", str(tmp_path / "summary.json")])
            self.assertEqual(rc_ver, 0)

            # Verifica que arquivo adulterado retorna código 1
            raw = json.loads((tmp_path / "summary.json").read_text(encoding="utf-8"))
            raw["summary"]["protocol_count"] = 0
            bad_path = tmp_path / "bad.json"
            bad_path.write_text(json.dumps(raw), encoding="utf-8")
            self.assertEqual(um.main(["--verify", str(bad_path)]), 1)


if __name__ == "__main__":
    unittest.main()
