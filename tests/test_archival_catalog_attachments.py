"""Testes do envelope archival-catalog-attachment-bundle/v1 (Lote Accelerated 11)."""
from __future__ import annotations

import copy
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "tests"))

import build_curriculum_matrix as bcm  # noqa: E402
import build_unified_catalog_matrix as bucm  # noqa: E402
import verify_archival_catalog_attachments as vaca  # noqa: E402
import verify_consolidated_dossier as vcd  # noqa: E402
from test_verify_consolidated_dossier import (  # noqa: E402
    RUST_VECTOR_MANIFEST_SHA256,
    RUST_VECTOR_MASTER_SHA256,
    build_canonical_api_snapshot,
)

SCRIPT = ROOT / "scripts" / "verify_archival_catalog_attachments.py"


def archival_manifest() -> dict:
    base = build_canonical_api_snapshot()
    return {
        "version": "1.0.0",
        "schema": "hirs-ultra.evidence.archival-dossier-manifest/v1",
        "ontology_release": base["ontology_release"],
        "generated_at": base["generated_at"],
        "total_domains": len(base["domains"]),
        "populated_domains": len(base["domains"]),
        "empty_domains": 0,
        "total_tables": len(base["table_counts"]),
        "master_sha256": RUST_VECTOR_MASTER_SHA256,
        "component_digests": [
            {"component_key": "consolidated_dossier_master", "phase_code": "HICP", "sha256": RUST_VECTOR_MASTER_SHA256},
            {"component_key": "hicg_governance", "phase_code": "HICG", "sha256": "a" * 64},
            {"component_key": "hisi_structural_integrity", "phase_code": "HISI", "sha256": "b" * 64},
            {"component_key": "hiac_atlas_coverage", "phase_code": "HIAC", "sha256": "c" * 64},
        ],
        "table_counts": base["table_counts"],
        "integrity_hygiene": base["integrity_hygiene"],
        "domains": base["domains"],
        "privacy_guarantees": {
            "personal_entries_narrative_read": False,
            "personal_profile_alias_read": False,
            "redacted_fields": ["personal_entries.narrative", "personal_profile.alias"],
        },
        "manifest_sha256": RUST_VECTOR_MANIFEST_SHA256,
        "abstention": "Manifesto arquivável estritamente descritivo.",
    }


def archival_bundle() -> dict:
    m = archival_manifest()
    return {
        "schema": "hirs-ultra.analysis.archival-dossier-bundle/v1",
        "version": "1.0.0",
        "exported_at": "2026-12-31T18:00:00.000Z",
        "ontology_release": m["ontology_release"],
        "manifest": m,
    }


class EnvelopeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.unified, _ = bucm.build_unified_summary()
        cls.curriculum = bcm.build_matrix(*bcm.load_inputs(ROOT / "catalog"))

    def envelope(self, attachments=None) -> dict:
        atts = copy.deepcopy(attachments if attachments is not None else [self.unified, self.curriculum])
        return vaca.build_envelope(archival_bundle(), atts, "2026-12-31T18:00:00.000Z")

    def test_fixture_interna_e_valida_no_verificador_existente(self) -> None:
        self.assertTrue(vcd.verify_snapshot(archival_bundle())["self_integrity_valid"])

    def test_envelope_valido_com_dois_anexos(self) -> None:
        env = self.envelope()
        self.assertEqual(env["schema"], vaca.ENVELOPE_SCHEMA)
        self.assertEqual(env["archival_bundle"], archival_bundle())
        self.assertEqual([e["attachment_kind"] for e in env["catalog_attachments"]], ["curriculum_matrix", "unified_matrix_summary"])
        res = vaca.verify_envelope(env)
        self.assertTrue(res["valid"], res["errors"])
        self.assertEqual(res["attachment_count"], 2)
        self.assertTrue(res["archival_bundle_verification"]["self_integrity_valid"])

    def test_envelope_deterministico(self) -> None:
        a = self.envelope([self.unified, self.curriculum])
        b = self.envelope([self.curriculum, self.unified])
        self.assertEqual(vaca.canonical_json(a), vaca.canonical_json(b))

    def test_detecta_anexo_adulterado(self) -> None:
        env = self.envelope()
        target = next(e for e in env["catalog_attachments"] if e["attachment_kind"] == "unified_matrix_summary")
        target["artifact"]["summary"]["protocol_count"] = 999
        res = vaca.verify_envelope(env)
        self.assertFalse(res["valid"])

    def test_detecta_indice_adulterado(self) -> None:
        env = self.envelope()
        env["attachment_index_sha256"] = "0" * 64
        self.assertFalse(vaca.verify_envelope(env)["valid"])

    def test_detecta_pacote_interno_adulterado(self) -> None:
        env = self.envelope()
        env["archival_bundle"]["manifest"]["domains"][0]["record_count"] += 1
        self.assertFalse(vaca.verify_envelope(env)["valid"])

    def test_rejeita_esquema_nao_anexavel_e_duplicado(self) -> None:
        with self.assertRaises(vaca.EnvelopeUsageError):
            vaca.build_envelope(archival_bundle(), [{"schema": "outro/v1"}], "x")
        with self.assertRaises(vaca.EnvelopeUsageError):
            vaca.build_envelope(archival_bundle(), [self.unified, copy.deepcopy(self.unified)], "x")
        with self.assertRaises(vaca.EnvelopeUsageError):
            vaca.build_envelope(archival_bundle(), [], "x")

    def test_rejeita_campo_privado(self) -> None:
        bad = copy.deepcopy(self.curriculum)
        bad["personal_profile.alias"] = "x"
        bad["matrix_sha256"] = bcm.sha256_canonical({k: v for k, v in bad.items() if k != "matrix_sha256"})
        check = vaca.verify_attachment(bad, "curriculo")
        self.assertFalse(check["privacy_ok"])

    def test_comparacao_descritiva_de_anexos(self) -> None:
        env_both = self.envelope()
        env_one = self.envelope([self.unified])
        rep = vaca.compare_attachments(env_both, env_one)
        rows = {r["attachment_kind"]: r["status"] for r in rep["rows"]}
        self.assertEqual(rows["unified_matrix_summary"], "presente_identico")
        self.assertEqual(rows["curriculum_matrix"], "ausente_em_b")
        rep2 = vaca.compare_attachments(archival_bundle(), env_both)
        rows2 = {r["attachment_kind"]: r["status"] for r in rep2["rows"]}
        self.assertEqual(rows2["curriculum_matrix"], "ausente_em_a")
        self.assertFalse(rep2["a"]["envelope"])
        self.assertEqual(rep["schema"], "hirs-ultra.analysis.snapshot-catalog-attachment-comparison/v1")

    def test_cli_codigos_de_saida(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            ok = Path(tmp) / "ok.json"
            ok.write_text(json.dumps(self.envelope()), encoding="utf-8")
            p = subprocess.run([sys.executable, str(SCRIPT), str(ok), "--json"], capture_output=True, text=True)
            self.assertEqual(p.returncode, 0, p.stderr)
            self.assertTrue(json.loads(p.stdout)["valid"])
            bad_env = self.envelope()
            bad_env["attachment_index_sha256"] = "f" * 64
            bad = Path(tmp) / "bad.json"
            bad.write_text(json.dumps(bad_env), encoding="utf-8")
            p = subprocess.run([sys.executable, str(SCRIPT), str(bad)], capture_output=True, text=True)
            self.assertEqual(p.returncode, 1)
            plain = Path(tmp) / "plain.json"
            plain.write_text(json.dumps(archival_bundle()), encoding="utf-8")
            p = subprocess.run([sys.executable, str(SCRIPT), str(plain)], capture_output=True, text=True)
            self.assertEqual(p.returncode, 2)
            p = subprocess.run([sys.executable, str(SCRIPT), "--compare", str(ok), str(plain), "--json"], capture_output=True, text=True)
            self.assertEqual(p.returncode, 0, p.stderr)

    def test_pacote_v1_continua_aceito_pelo_verificador_existente(self) -> None:
        res = vcd.verify_snapshot(archival_bundle())
        self.assertTrue(res["self_integrity_valid"])
        self.assertEqual(res["claimed_manifest_sha256"], RUST_VECTOR_MANIFEST_SHA256)


class EnvelopeUnifiedV2Test(unittest.TestCase):
    """Lote Accelerated 13: o resumo unified-matrix-summary/v2 também pode ser anexado."""

    def test_resumo_v2_anexavel_e_v1_continua_aceito(self) -> None:
        v1, _ = bucm.build_unified_summary()
        v2, _ = bucm.build_unified_summary_v2()
        curriculum = bcm.build_matrix(*bcm.load_inputs(ROOT / "catalog"))
        env_v1 = vaca.build_envelope(archival_bundle(), [v1, curriculum], "2026-12-31T18:00:00.000Z")
        self.assertTrue(vaca.verify_envelope(env_v1)["valid"])
        env_v2 = vaca.build_envelope(archival_bundle(), [v2, curriculum], "2026-12-31T18:00:00.000Z")
        res = vaca.verify_envelope(env_v2)
        self.assertTrue(res["valid"], res["errors"])
        schemas = {e["attachment_kind"]: e["schema"] for e in env_v2["catalog_attachments"]}
        self.assertEqual(schemas["unified_matrix_summary"], "hirs-ultra.catalog.unified-matrix-summary/v2")
        with self.assertRaises(vaca.EnvelopeUsageError):
            vaca.build_envelope(archival_bundle(), [v1, v2], "2026-12-31T18:00:00.000Z")



class EnvelopeUnifiedV3Test(unittest.TestCase):
    """Lote Accelerated 31: o resumo unified-matrix-summary/v3 também pode ser anexado."""

    def test_resumo_v3_anexavel_e_duplicidade_rejeitada(self) -> None:
        v2, _ = bucm.build_unified_summary_v2()
        v3, _ = bucm.build_unified_summary_v3()
        curriculum = bcm.build_matrix(*bcm.load_inputs(ROOT / "catalog"))
        env_v3 = vaca.build_envelope(archival_bundle(), [v3, curriculum], "2027-01-02T20:00:00.000Z")
        res = vaca.verify_envelope(env_v3)
        self.assertTrue(res["valid"], res["errors"])
        schemas = {e["attachment_kind"]: e["schema"] for e in env_v3["catalog_attachments"]}
        self.assertEqual(schemas["unified_matrix_summary"], "hirs-ultra.catalog.unified-matrix-summary/v3")
        with self.assertRaises(vaca.EnvelopeUsageError):
            vaca.build_envelope(archival_bundle(), [v2, v3], "2027-01-02T20:00:00.000Z")


if __name__ == "__main__":
    unittest.main()
