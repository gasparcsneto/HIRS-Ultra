import copy
import unittest

from scripts import tpae


class AdaptationContractTest(unittest.TestCase):
    def manifest(self):
        doc = {
            "instrument": "fixture", "original_edition": "Edição sintética", "version": "1.0.0",
            "source_language": "de", "target_language": "pt-BR", "purpose": "pesquisa", "synthetic": True,
            "source": {"content": "a" * 64, "response": "b" * 64, "scoring": "c" * 64},
        }
        self.binding = tpae.digest(doc)
        doc["rights"] = {
            right: {"status": "confirmado", "source": "https://example.org/rights",
                    "scope": "pesquisa", "reviewer": "sintetico", "binding": self.binding}
            for right in ("translation", "reproduction")
        }
        doc["steps"] = {}
        return doc

    def fill(self, doc):
        inputs = [["a"], ["a"], ["1", "2"], ["3"], ["3", "4"], ["5"], ["5", "6"]]
        evidence = {
            "location": "https://example.org/review", "method_families": {
                method: {"artifact": "f" * 64, "finding": "favoravel"}
                for method in ("fatorial_confirmatoria", "confiabilidade", "validade")
            },
            "semantic": True, "conceptual": True, "cultural": True,
            "response": True, "scoring": True, "outcome": "simulacao",
        }
        for index, name in enumerate(tpae.STEPS, 1):
            doc["steps"][name] = {
                "actor": f"papel-{index}", "role": "humano_habilitado" if name in tpae.HUMAN_ONLY else "ia",
                "policy": self.binding, "inputs": [id * 64 for id in inputs[index - 1]],
                "output": str(index) * 64, "response": "b" * 64, "scoring": "c" * 64,
                "evidence": copy.deepcopy(evidence) if name in ("equivalencia", "piloto", "validacao") else None,
            }
        return doc

    def test_rights_are_required_before_translation_and_bound_to_edition(self):
        doc = self.manifest()
        doc["rights"]["translation"]["status"] = "pendente"
        self.assertEqual(tpae.verify(doc, {"fixture"})["stage"], "direitos")
        with self.assertRaisesRegex(ValueError, "direitos"):
            tpae.verify(self.fill(doc), {"fixture"})
        doc = self.fill(self.manifest())
        doc["original_edition"] = "Outra edição"
        with self.assertRaisesRegex(ValueError, "direitos"):
            tpae.verify(doc, {"fixture"})

    def test_workflow_distinguishes_adaptation_simulation_and_application(self):
        doc = self.fill(self.manifest())
        result = tpae.verify(doc, {"fixture"})
        self.assertEqual(result["status"], "simulacao_de_validacao")
        self.assertFalse(result["application_authorized"])
        del doc["steps"]["validacao"], doc["steps"]["piloto"]
        self.assertEqual(tpae.verify(doc, {"fixture"})["status"], "adaptada_revisada")
        del doc["steps"]["equivalencia"], doc["steps"]["retrotraducao"]
        self.assertEqual(tpae.verify(doc, {"fixture"})["status"], "preliminar")

    def test_rejects_unblinded_translation_changed_scoring_and_ai_approval(self):
        for step, key, value in [
            ("direta_b", "inputs", ["1" * 64]),
            ("reconciliacao", "scoring", "e" * 64),
            ("validacao", "role", "ia"),
        ]:
            with self.subTest(step=step):
                doc = self.fill(self.manifest())
                doc["steps"][step][key] = value
                with self.assertRaisesRegex(ValueError, "independência"):
                    tpae.verify(doc, {"fixture"})
