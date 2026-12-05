from pathlib import Path
import tempfile
import unittest

from scripts import tpae, tpae_workbench as workbench


class TranslationWorkbenchTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name).resolve()
        self.form = {
            "items": {"ex": "Do not count two blue dots."},
            "labels": {"no": "No", "yes": "Yes"},
            "values": {"no": 0, "yes": 1},
            "scoring": {"rule": "contagem_sintetica"},
        }
        self.manifest = {
            "instrument": "fixture", "original_edition": "Edição didática", "version": "0.1.0",
            "source_language": "en", "target_language": "pt-BR", "purpose": "educacao",
            "synthetic": True, "source": workbench.fingerprint(self.form),
        }
        binding = tpae.digest(self.manifest)
        self.manifest["rights"] = {
            right: {"status": "confirmado", "source": "https://example.org/fixture",
                    "reviewer": "responsável-sintético", "scope": "educacao", "binding": binding}
            for right in ("translation", "reproduction")
        }
        self.manifest["steps"] = {}
        self.allowed = {"fixture"}
        self.source = self.folder / "instrumento.json"
        workbench.write(self.source, self.form, create=True)

    def initialize(self):
        return workbench.initialize(self.source, self.manifest, self.allowed)

    def add_step(self, data, stage, actor, text, role="humano_tradutor"):
        return workbench.record(data, stage, {
            "document": {"items": {"ex": text}, "labels": {"no": "Não", "yes": "Sim"}},
            "actor": actor, "role": role, "response": self.manifest["source"]["response"],
            "scoring": self.manifest["source"]["scoring"],
        }, self.allowed)

    def test_rights_precede_copy_and_file_modes_stay_private(self):
        self.manifest["rights"]["translation"]["status"] = "pendente"
        with self.assertRaisesRegex(ValueError, "pareceres prévios"):
            workbench.initialize(self.folder/"arquivo-inexistente.json", self.manifest, self.allowed)
        self.manifest["rights"]["translation"]["status"] = "confirmado"
        data = self.initialize()
        state = self.folder/"case.json"
        workbench.write(state, data, create=True)
        self.assertEqual(state.stat().st_mode & 0o777, 0o600)
        self.assertEqual(workbench.load_case(self.folder, self.allowed), data)
        with self.assertRaises(FileExistsError):
            workbench.write(state, data, create=True)
        alias = self.folder/"alias.json"
        alias.symlink_to(state)
        with self.assertRaises(OSError):
            workbench.read(alias)

    def test_reconciles_drafts_and_keeps_the_back_translator_blind(self):
        data = self.initialize()
        data = self.add_step(data, "direta_a", "a", "Não conte dois pontos azuis.")
        blind = workbench.package(data, "direta_b")
        self.assertEqual(set(blind["inputs"]), {"original"})
        with self.assertRaisesRegex(ValueError, "independência"):
            self.add_step(data, "direta_b", "a", "Conte 3 pontos.")
        data = self.add_step(data, "direta_b", "b", "Conte 3 pontos.")
        request = workbench.package(data, "reconciliacao")
        self.assertEqual(set(request["inputs"]), {"direta_a", "direta_b"})
        flags = workbench.comparisons(*request["inputs"].values())[0]["flags"]
        self.assertIn("negação a conferir", flags)
        self.assertIn("numeral a conferir", flags)
        data = self.add_step(data, "reconciliacao", "c", "Não conte dois pontos azuis.", "humano_habilitado")
        self.assertEqual(set(workbench.package(data, "retrotraducao")["inputs"]), {"reconciliacao"})
        self.assertFalse(tpae.verify(data["manifest"], self.allowed)["application_authorized"])

    def test_rejects_changed_identifiers_and_response_contract(self):
        data = self.initialize()
        proposal = {
            "actor": "a", "role": "humano_tradutor",
            "document": {"items": {"outro": "Leia o cartão."}, "labels": {"no": "Não", "yes": "Sim"}},
            "response": self.manifest["source"]["response"], "scoring": self.manifest["source"]["scoring"],
        }
        with self.assertRaisesRegex(ValueError, "identificadores"):
            workbench.record(data, "direta_a", proposal, self.allowed)
        proposal["document"]["items"] = {"ex": "Leia o cartão."}
        proposal["response"] = "f" * 64
        with self.assertRaisesRegex(ValueError, "escala"):
            workbench.record(data, "direta_a", proposal, self.allowed)

    def test_status_preserves_draft_and_exposes_only_workflow_metadata(self):
        data = self.add_step(self.initialize(), "direta_a", "a", "Rascunho sintético.")
        self.assertEqual(workbench.status(data, self.allowed), {
            "edition": "0.1.0", "stage": "direta_b", "recorded_stages": ["direta_a"],
            "ready_for_specialist_review": False, "application_authorized": False,
        })
        self.assertEqual(data["artifacts"]["direta_a"]["document"]["items"]["ex"], "Rascunho sintético.")

    def test_handoff_keeps_two_translations_blind_and_stops_at_external_pilot(self):
        data = self.add_step(self.initialize(), "direta_a", "a", "Não conte dois pontos azuis.")
        self.assertEqual(set(workbench.handoff(data, self.allowed)["inputs"]), {"original"})
        self.assertNotIn("Não conte", str(workbench.handoff(data, self.allowed)))
        data = self.add_step(data, "direta_b", "b", "Não some dois pontos azuis.")
        self.assertEqual(set(workbench.handoff(data, self.allowed)["inputs"]), {"direta_a", "direta_b"})
        data = self.add_step(data, "reconciliacao", "c", "Não conte dois pontos azuis.", "humano_habilitado")
        self.assertEqual(set(workbench.handoff(data, self.allowed)["inputs"]), {"reconciliacao"})
        data = self.add_step(data, "retrotraducao", "d", "Do not count two blue dots.")
        self.assertEqual(set(workbench.handoff(data, self.allowed)["inputs"]), {"original", "reconciliacao", "retrotraducao"})
        decisions = {key: {"decision": "preservada", "reason": "Revisão estritamente sintética."}
                     for key in ("items.ex", "labels.no", "labels.yes")}
        evidence = {"location": "https://example.org/pilot", "method_families": {
            "validade": {"artifact": "a" * 64, "finding": "inconclusivo"},
        }, "semantic": True, "conceptual": True, "cultural": True,
           "response": True, "scoring": True, "outcome": "simulacao"}
        proposal = {"actor": "e", "role": "ia", "document": {"decisions": decisions, "evidence": evidence},
                    "response": self.manifest["source"]["response"], "scoring": self.manifest["source"]["scoring"]}
        with self.assertRaisesRegex(ValueError, "independência"):
            workbench.record(data, "equivalencia", proposal, self.allowed)
        proposal["role"] = "humano_habilitado"
        before = tpae.digest(data)
        revised = workbench.record(data, "equivalencia", proposal, self.allowed)
        self.assertEqual(tpae.digest(data), before)
        self.assertEqual(workbench.status(revised, self.allowed)["stage"], "piloto")
        self.assertFalse(workbench.status(revised, self.allowed)["application_authorized"])
        with self.assertRaisesRegex(ValueError, "protocolo humano externo"):
            workbench.handoff(revised, self.allowed)
