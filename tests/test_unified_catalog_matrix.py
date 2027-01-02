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



class UnifiedCatalogMatrixV2CurriculumTest(unittest.TestCase):
    """Lote Accelerated 13: resumo unified-matrix-summary/v2 com a matriz de currículo."""

    def test_v1_permanece_inalterado_por_padrao(self):
        v1, comps = um.build_unified_summary(ROOT)
        self.assertEqual(v1["schema"], "hirs-ultra.catalog.unified-matrix-summary/v1")
        self.assertEqual(v1["version"], "1.0.0")
        self.assertEqual(len(v1["matrices"]), 3)
        self.assertNotIn("curriculum_matrix_counts", v1["summary"])
        self.assertEqual(set(comps), {"protocol_indicator", "skae_lineage", "hmaa_families"})
        self.assertTrue(um.verify_unified_summary_payload(v1)["valid"])

    def test_v2_inclui_matriz_de_curriculo_e_preserva_cruzamento_v1(self):
        from scripts import build_curriculum_matrix as cm

        v1, _ = um.build_unified_summary(ROOT)
        v2, comps = um.build_unified_summary_v2(ROOT)
        again, _ = um.build_unified_summary_v2(ROOT)
        self.assertEqual(v2["schema"], "hirs-ultra.catalog.unified-matrix-summary/v2")
        self.assertEqual(v2["version"], "2.0.0")
        self.assertEqual(um.canonical_json(v2), um.canonical_json(again))
        self.assertEqual(v2["construct_crosswalk"], v1["construct_crosswalk"])
        self.assertEqual(v2["filters"], v1["filters"])
        self.assertEqual(v2["matrices"][:3], v1["matrices"])
        self.assertEqual(len(v2["matrices"]), 4)
        ref = v2["matrices"][3]
        self.assertEqual(ref["matrix_id"], um.CURRICULUM_MATRIX_ID)
        self.assertEqual(ref["schema"], cm.SCHEMA_ID)
        primary, targets = cm.load_inputs(ROOT / "catalog")
        curriculum = cm.build_matrix(primary, targets)
        self.assertEqual(ref["matrix_sha256"], curriculum["matrix_sha256"])
        self.assertEqual(ref["total_items"], curriculum["summary"]["entries_total"])
        self.assertNotIn("total_families", ref)
        self.assertEqual(v2["summary"]["matrices_total"], 4)
        self.assertEqual(
            v2["summary"]["curriculum_matrix_counts"]["entries_total"],
            curriculum["summary"]["entries_total"],
        )
        self.assertIn("Abstenção explícita", v2["abstention_statement"])
        self.assertEqual(
            v2["private_fields_excluded"],
            ["personal_entries.narrative", "personal_profile.alias"],
        )
        text = um.canonical_json(v2)
        self.assertNotIn('"narrative"', text)
        self.assertNotIn('"alias"', text)
        result = um.verify_unified_summary_payload(v2)
        self.assertTrue(result["valid"], result["errors"])
        self.assertEqual(result["detected_schema"], um.SCHEMA_ID_V2)

    def test_v2_adulterado_ou_sem_componente_de_curriculo_e_rejeitado(self):
        v2, _ = um.build_unified_summary_v2(ROOT)
        tampered = copy.deepcopy(v2)
        tampered["matrices"][3]["matrix_sha256"] = "0" * 64
        self.assertFalse(um.verify_unified_summary_payload(tampered)["valid"])

        missing = copy.deepcopy(v2)
        missing["matrices"] = missing["matrices"][:3]
        base = {k: v for k, v in missing.items() if k != "summary_sha256"}
        missing["summary_sha256"] = um.sha256_canonical(base)
        result = um.verify_unified_summary_payload(missing)
        self.assertFalse(result["valid"])
        self.assertTrue(any(um.CURRICULUM_MATRIX_ID in e for e in result["errors"]))

        wrong_version = copy.deepcopy(v2)
        wrong_version["version"] = "1.0.0"
        base = {k: v for k, v in wrong_version.items() if k != "summary_sha256"}
        wrong_version["summary_sha256"] = um.sha256_canonical(base)
        self.assertFalse(um.verify_unified_summary_payload(wrong_version)["valid"])

        unknown = copy.deepcopy(v2)
        unknown["schema"] = "hirs-ultra.catalog.unified-matrix-summary/v99"
        self.assertFalse(um.verify_unified_summary_payload(unknown)["valid"])

    def test_cli_v2_gera_bundle_e_html_sem_estilo_inline(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            rc = um.main([
                "--root", str(ROOT),
                "--include-curriculum",
                "--bundle-dir", str(tmp_path / "bundle"),
                "--json-out", str(tmp_path / "v2.json"),
                "--html-out", str(tmp_path / "v2.html"),
            ])
            self.assertEqual(rc, 0)
            self.assertTrue((tmp_path / "bundle" / "curriculum_questionnaire_curation-matrix.json").exists())
            payload = json.loads((tmp_path / "v2.json").read_text(encoding="utf-8"))
            self.assertEqual(payload["schema"], um.SCHEMA_ID_V2)
            self.assertEqual(um.main(["--verify", str(tmp_path / "v2.json")]), 0)
            html_text = (tmp_path / "v2.html").read_text(encoding="utf-8")
            self.assertIn("Matriz de currículo, questionário e curadoria:", html_text)
            self.assertNotIn("style=", html_text.lower())
            self.assertNotIn("<script", html_text.lower())



class UnifiedCatalogMatrixV3Test(unittest.TestCase):
    """Lote Accelerated 31: resumo unified-matrix-summary/v3 com cruzamento estrutural currículo ↔ ontologia."""

    def test_v1_e_v2_permanecem_byte_a_byte_identicos(self):
        import hashlib

        v1, _ = um.build_unified_summary(ROOT)
        v2, _ = um.build_unified_summary_v2(ROOT)
        h = lambda s: hashlib.sha256(s.encode("utf-8")).hexdigest()

        # Digests de referência da main (375b87af) antes do Lote 31
        self.assertEqual(v1["summary_sha256"], "bee76a70a13f484502c6aab4d3f11f2429729b2dbd771e9ce0a7bbce255d66b4")
        self.assertEqual(h(json.dumps(v1, ensure_ascii=False, indent=2) + "\n"), "be04c27ddfc8604d4977d180b1cdcd29d7ee3f7491ba01699889d61233b2f5a6")
        self.assertEqual(h(um.render_csv(v1)), "8d8e58666a89cbe2dd6d5ef1d0851be7c5c1ffe190359d706006ddcbba904003")
        self.assertEqual(h(um.render_html(v1)), "784fcb39642ecec0c992d9a5607978239726c96ea4b198fb160a7f219037a2a3")

        self.assertEqual(v2["summary_sha256"], "0a38569ad6d2c0a8e737ff7e1085aba4b37945edf1c512d8d322152ab88c5a25")
        self.assertEqual(h(json.dumps(v2, ensure_ascii=False, indent=2) + "\n"), "97857ea30ac103f8597894b65d0282170677a44e679a77c46feb0ec845998f4e")
        self.assertEqual(h(um.render_csv(v2)), "8d8e58666a89cbe2dd6d5ef1d0851be7c5c1ffe190359d706006ddcbba904003")
        self.assertEqual(h(um.render_html(v2)), "8fa64c4ed8490d73b537b8fe6bd97085599e0e607a8e0ab19cc8b9de86e3e61b")

    def test_v3_cruza_somente_vinculos_declarados_e_marca_11_como_nao_declarado(self):
        v2, _ = um.build_unified_summary_v2(ROOT)
        v3, comps = um.build_unified_summary_v3(ROOT)
        again, _ = um.build_unified_summary_v3(ROOT)

        self.assertEqual(v3["schema"], um.SCHEMA_ID_V3)
        self.assertEqual(v3["version"], um.SCHEMA_VERSION_V3)
        self.assertEqual(um.canonical_json(v3), um.canonical_json(again))
        self.assertEqual(v3["construct_crosswalk"], v2["construct_crosswalk"])
        self.assertEqual(v3["matrices"], v2["matrices"])
        self.assertEqual(set(comps), {"protocol_indicator", "skae_lineage", "hmaa_families", um.CURRICULUM_MATRIX_ID})

        coc = v3["curriculum_ontology_crosswalk"]
        self.assertEqual(coc["source_matrix_id"], um.CURRICULUM_MATRIX_ID)
        self.assertEqual(coc["source_matrix_sha256"], v3["matrices"][3]["matrix_sha256"])
        self.assertIn("campos estruturais", coc["linkage_policy"].lower())

        cs = coc["summary"]
        self.assertEqual(cs["entries_total"], 57)
        self.assertEqual(cs["entries_with_declared_links"], 46)
        self.assertEqual(cs["entries_without_declared_links"], 11)
        self.assertEqual(cs["entries_with_ontology_links"], 38)
        self.assertEqual(cs["entries_with_non_ontology_links_only"], 8)
        self.assertEqual(cs["ontology_references_total"], 198)
        self.assertEqual(cs["resolved_ontology_references"], 198)
        self.assertEqual(cs["unresolved_ontology_references"], 0)
        self.assertEqual(cs["distinct_ontology_nodes_linked"], 136)
        self.assertEqual(cs["nodes_also_in_construct_crosswalk"], 101)
        self.assertEqual(cs["nodes_only_in_curriculum_matrix"], 35)
        self.assertEqual(cs["unlinked_entries_status"], "não declarado")

        self.assertEqual(len(coc["nodes"]), 136)
        self.assertEqual(len(coc["entries"]), 57)
        self.assertEqual(coc["unlinked_entries"]["status"], "não declarado")
        self.assertEqual(coc["unlinked_entries"]["count"], 11)
        self.assertEqual(len(coc["unlinked_entries"]["entries"]), 11)

        # As 11 entradas sem vínculo (7 curriculum.json + 4 questionnaire.json) ficam como "não declarado"
        unlinked_set = set(coc["unlinked_entries"]["entries"])
        self.assertEqual(sum(1 for e in unlinked_set if e.startswith("curriculum.json:")), 7)
        self.assertEqual(sum(1 for e in unlinked_set if e.startswith("questionnaire.json:$.items[")), 4)
        for rec in coc["entries"]:
            if rec["entry"] in unlinked_set:
                self.assertEqual(rec["link_status"], "não declarado")
                self.assertEqual(rec["ontology_link_status"], "não declarado")
                self.assertEqual(rec["linked_catalogs"], "não declarado")
                self.assertEqual(rec["ontology_node_ids"], "não declarado")
                self.assertEqual(rec["ontology_reference_count"], 0)

        self.assertIn("Abstenção explícita", v3["abstention_statement"])
        text = um.canonical_json(v3)
        self.assertNotIn('"narrative"', text)
        self.assertNotIn('"alias"', text)
        ver = um.verify_unified_summary_payload(v3)
        self.assertTrue(ver["valid"], ver["errors"])
        self.assertEqual(ver["detected_schema"], um.SCHEMA_ID_V3)

    def test_v3_rejeita_adulteracao_inferencia_e_digest_divergente(self):
        v3, _ = um.build_unified_summary_v3(ROOT)

        # Adulteração direta quebra summary_sha256
        tampered = copy.deepcopy(v3)
        tampered["summary"]["curriculum_ontology_crosswalk_counts"]["distinct_ontology_nodes_linked"] = 999
        self.assertFalse(um.verify_unified_summary_payload(tampered)["valid"])

        # Tentar inferir vínculo para uma entrada sem vínculo é rejeitado mesmo com hash recalculado
        inferred = copy.deepcopy(v3)
        for rec in inferred["curriculum_ontology_crosswalk"]["entries"]:
            if rec["entry"] == "curriculum.json:$[0]":
                rec["ontology_link_status"] = "declarado"
                rec["ontology_node_ids"] = ["bffm-extroversao"]
                break
        base = {k: v for k, v in inferred.items() if k != "summary_sha256"}
        inferred["summary_sha256"] = um.sha256_canonical(base)
        res = um.verify_unified_summary_payload(inferred)
        self.assertFalse(res["valid"])
        self.assertTrue(any("não declarado" in e for e in res["errors"]))

        # source_matrix_sha256 divergente da matriz componente é rejeitado
        wrong_sha = copy.deepcopy(v3)
        wrong_sha["curriculum_ontology_crosswalk"]["source_matrix_sha256"] = "0" * 64
        base = {k: v for k, v in wrong_sha.items() if k != "summary_sha256"}
        wrong_sha["summary_sha256"] = um.sha256_canonical(base)
        res_sha = um.verify_unified_summary_payload(wrong_sha)
        self.assertFalse(res_sha["valid"])
        self.assertTrue(any("source_matrix_sha256" in e for e in res_sha["errors"]))

        # Versão errada é rejeitada
        wrong_ver = copy.deepcopy(v3)
        wrong_ver["version"] = "2.0.0"
        base = {k: v for k, v in wrong_ver.items() if k != "summary_sha256"}
        wrong_ver["summary_sha256"] = um.sha256_canonical(base)
        self.assertFalse(um.verify_unified_summary_payload(wrong_ver)["valid"])

    def test_cli_v3_gera_bundle_html_e_verifica(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            rc = um.main([
                "--root", str(ROOT),
                "--cross-curriculum-ontology",
                "--bundle-dir", str(tmp_path / "bundle"),
                "--json-out", str(tmp_path / "v3.json"),
                "--csv-out", str(tmp_path / "v3.csv"),
                "--html-out", str(tmp_path / "v3.html"),
            ])
            self.assertEqual(rc, 0)
            payload = json.loads((tmp_path / "v3.json").read_text(encoding="utf-8"))
            self.assertEqual(payload["schema"], um.SCHEMA_ID_V3)
            self.assertEqual(um.main(["--verify", str(tmp_path / "v3.json")]), 0)
            html_text = (tmp_path / "v3.html").read_text(encoding="utf-8")
            self.assertIn("Cruzamento estrutural currículo ↔ ontologia:", html_text)
            self.assertIn("não declarado", html_text)
            self.assertNotIn("style=", html_text.lower())
            self.assertNotIn("<script", html_text.lower())


if __name__ == "__main__":
    unittest.main()
