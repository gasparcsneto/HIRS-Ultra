import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from scripts import audit_scientific_references as mod
from scripts import verify_consolidated_dossier as verifier

ROOT = Path(__file__).resolve().parents[1]


class ScientificReferencesAuditTest(unittest.TestCase):
    def test_real_catalog_passes_deterministically_and_verifies_offline(self):
        r1 = mod.audit_scientific_references(ROOT / "catalog")
        r2 = mod.audit_scientific_references(ROOT / "catalog")
        self.assertEqual(r1["schema"], "hirs-ultra.analysis.scientific-reference-audit/v1")
        self.assertTrue(r1["summary"]["structural_integrity_valid"], r1["structural_errors"])
        self.assertEqual(r1["summary"]["structural_errors_count"], 0)
        self.assertEqual(r1["audit_sha256"], r2["audit_sha256"])
        self.assertGreaterEqual(r1["summary"]["source_files_scanned"], 50)
        self.assertGreaterEqual(r1["summary"]["ontology_unique_source_ids"], 190)
        self.assertGreaterEqual(r1["summary"]["sire_dossiers_audited"], 40)
        self.assertIn("personal_entries.narrative", r1["private_fields_excluded"])
        self.assertIn("personal_profile.alias", r1["private_fields_excluded"])
        self.assertIn("abstém-se", r1["abstention_statement"])

        # Cross-verify with verify_consolidated_dossier.verify_catalog_audit
        v = verifier.verify_catalog_audit(r1)
        self.assertTrue(v["catalog_audit_valid"], v["errors"])
        self.assertTrue(v["hash_match"])
        self.assertEqual(v["declared_audit_sha256"], r1["audit_sha256"])

        # Tamper detection
        tampered = json.loads(json.dumps(r1))
        tampered["summary"]["ontology_sources_total"] += 1
        vt = verifier.verify_catalog_audit(tampered)
        self.assertFalse(vt["catalog_audit_valid"])
        self.assertFalse(vt["hash_match"])

    def test_detects_invalid_url_date_conflicts_and_shared_doi(self):
        with tempfile.TemporaryDirectory() as tmp:
            cat = Path(tmp)
            (cat / "sources").mkdir()
            (cat / "sources" / "a.json").write_text(json.dumps([
                {
                    "id": "src-1",
                    "citation": "Autor (2020). Estudo sintético A.",
                    "locator": "https://doi.org/10.1000/synthetic.1",
                    "accessed_on": "2026-12-30",
                },
                {
                    "id": "src-bad",
                    "citation": "",
                    "locator": "not-a-url",
                    "accessed_on": "2026-99-99",
                },
            ]), encoding="utf-8")
            (cat / "sources" / "b.json").write_text(json.dumps([
                {
                    "id": "src-1",
                    "citation": "Autor (2020). Citação conflitante.",
                    "locator": "https://doi.org/10.1000/synthetic.other",
                    "accessed_on": "2026-12-30",
                },
            ]), encoding="utf-8")
            (cat / "ontology.json").write_text(json.dumps({
                "sources": [
                    {
                        "id": "src-1",
                        "citation": "Autor (2020). Estudo sintético A.",
                        "locator": "https://doi.org/10.1000/synthetic.1",
                        "accessed_on": "2026-12-30",
                    },
                    {
                        "id": "src-1-alias",
                        "citation": "Autor (2020). Estudo sintético A (entrada 2).",
                        "locator": "https://doi.org/10.1000/SYNTHETIC.1",
                        "accessed_on": "2026-12-30",
                    },
                ],
                "nodes": [{"id": "n1", "version": 1, "source_ids": ["src-1"]}],
                "relations": [],
            }), encoding="utf-8")
            (cat / "registry.json").write_text(json.dumps({"instruments": []}), encoding="utf-8")
            (cat / "reading.json").write_text(json.dumps([]), encoding="utf-8")
            (cat / "sire.json").write_text(json.dumps({"dossiers": []}), encoding="utf-8")

            report = mod.audit_scientific_references(cat)
            self.assertFalse(report["summary"]["structural_integrity_valid"])
            self.assertEqual(report["summary"]["duplicate_source_ids_across_files_count"], 1)
            self.assertEqual(report["summary"]["conflicting_source_ids_across_files_count"], 1)
            self.assertEqual(report["summary"]["shared_normalized_locators_count"], 1)
            self.assertEqual(report["summary"]["unused_ontology_source_ids_count"], 1)
            self.assertEqual(len(report["catalog_sources_audit"]["invalid_entries"]), 1)

    def test_cli_json_and_html_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            html_out = Path(tmp) / "refs.html"
            proc = subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "audit_scientific_references.py"),
                 "--json", "--html-report", str(html_out)],
                cwd=ROOT, capture_output=True, text=True,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            data = json.loads(proc.stdout)
            self.assertTrue(data["summary"]["structural_integrity_valid"])
            html_text = html_out.read_text(encoding="utf-8")
            self.assertIn(data["audit_sha256"], html_text)
            self.assertNotIn("<script", html_text.lower())


class IntentionalUnusedSourcesAndProvenanceTest(unittest.TestCase):
    """Lote Accelerated 30: decisão do proprietário de 2027-01-02 sobre as 3 fontes sem referência."""

    LINKS = {
        "nih-pattern-comparison": ["nih-comparacao-correta-indicador", "nih-velocidade-comparacao-visual"],
        "nih-toolbox-motor-domain-index-2026": [
            "nih-tbm-destreza", "nih-tbm-equilibrio", "nih-tbm-forca", "nih-tbm-locomocao", "nih-tbm-resistencia"],
        "patrick-curtin-tellegen-mpq-bf-2002": [
            "mpq-bf-abs", "mpq-bf-ag", "mpq-bf-con", "mpq-bf-ha", "mpq-bf-recorte-documentado",
            "mpq-bf-sc", "mpq-bf-sp", "mpq-bf-sr"],
    }

    @staticmethod
    def _latest(ontology):
        latest = {}
        for node in ontology["nodes"]:
            if node["id"] not in latest or node["version"] > latest[node["id"]]["version"]:
                latest[node["id"]] = node
        return latest

    def test_three_sources_are_linked_as_additional_provenance_in_revision_two(self):
        ontology = json.loads((ROOT / "catalog" / "ontology.json").read_text(encoding="utf-8"))
        self.assertEqual(ontology["release"], "0.201.0")
        latest = self._latest(ontology)
        for sid, targets in self.LINKS.items():
            citing = sorted(nid for nid, node in latest.items() if sid in node.get("source_ids", []))
            self.assertEqual(citing, targets, sid)
            for nid in targets:
                node = latest[nid]
                self.assertEqual(node["version"], 2, nid)
                previous = [n for n in ontology["nodes"] if n["id"] == nid and n["version"] == 1]
                self.assertEqual(len(previous), 1, nid)
                self.assertEqual(node["source_ids"], previous[0]["source_ids"] + [sid], nid)
                for key in ("label", "definition", "kind", "status", "language"):
                    self.assertEqual(node.get(key), previous[0].get(key), f"{nid}: {key}")

    def test_revision_batch_reissues_relations_for_revised_nodes(self):
        catalog = ROOT / "catalog"
        batch = json.loads((catalog / "ontology-owner-decisions-provenance-batch.json").read_text(encoding="utf-8"))
        self.assertEqual((batch["base_release"], batch["release"]), ("0.200.0", "0.201.0"))
        self.assertEqual(len(batch["nodes"]), 19)
        self.assertTrue(all(node["version"] == 2 for node in batch["nodes"]))
        revised = {node["id"] for node in batch["nodes"]}
        ontology = json.loads((catalog / "ontology.json").read_text(encoding="utf-8"))
        history = ontology["relations"][:-len(batch["relations"])]
        old_touching = [r for r in history if r["from"]["id"] in revised or r["to"]["id"] in revised]
        self.assertEqual(len(batch["relations"]), len(old_touching))
        for old, new in zip(old_touching, batch["relations"]):
            for end in ("from", "to"):
                expected = 2 if old[end]["id"] in revised else old[end]["version"]
                self.assertEqual(new[end], {"id": old[end]["id"], "version": expected})
            self.assertEqual(new["predicate"], old["predicate"])
            self.assertEqual(new["source_ids"], old["source_ids"])

    def test_unused_sources_registry_is_empty_and_records_owner_decision(self):
        registry = json.loads((ROOT / "catalog" / mod.INTENTIONAL_UNUSED_SOURCES_FILE).read_text(encoding="utf-8"))
        self.assertEqual(registry["schema"], mod.INTENTIONAL_UNUSED_SOURCES_SCHEMA)
        self.assertEqual(registry["decision_note"], "decisão do proprietário")
        self.assertEqual(registry["decided_on"], "2027-01-02")
        self.assertEqual(registry["entries"], [])

    def test_real_catalog_has_zero_unused_and_zero_unreviewed_sources(self):
        report = mod.audit_scientific_references(ROOT / "catalog")
        s = report["summary"]
        self.assertEqual(s["unused_ontology_source_ids_count"], 0)
        self.assertEqual(s["intentional_unused_ontology_source_ids_count"], 0)
        self.assertEqual(s["unreviewed_unused_ontology_source_ids_count"], 0)
        self.assertEqual(report["ontology_sources_audit"]["intentional_unused_sources_registry"]["unmatched_entries"], [])
        self.assertEqual(report["version"], "1.2.0")

    def _catalog_with_unused(self, tmp, registry=None):
        cat = Path(tmp)
        (cat / "sources").mkdir()
        (cat / "sources" / "a.json").write_text("[]", encoding="utf-8")
        (cat / "ontology.json").write_text(json.dumps({
            "sources": [
                {"id": "sint-usada", "citation": "Fonte sintética usada.", "locator": "https://example.org/a", "accessed_on": "2026-12-30"},
                {"id": "sint-contexto", "citation": "Fonte sintética de contexto.", "locator": "https://example.org/b", "accessed_on": "2026-12-30"},
                {"id": "sint-sem-revisao", "citation": "Fonte sintética sem revisão.", "locator": "https://example.org/c", "accessed_on": "2026-12-30"},
            ],
            "nodes": [{"id": "n1", "version": 1, "source_ids": ["sint-usada"]}],
            "relations": [],
        }), encoding="utf-8")
        (cat / "registry.json").write_text(json.dumps({"instruments": []}), encoding="utf-8")
        (cat / "reading.json").write_text("[]", encoding="utf-8")
        (cat / "sire.json").write_text(json.dumps({"dossiers": []}), encoding="utf-8")
        if registry is not None:
            (cat / mod.INTENTIONAL_UNUSED_SOURCES_FILE).write_text(
                registry if isinstance(registry, str) else json.dumps(registry), encoding="utf-8")
        return cat

    @staticmethod
    def _registry(source_ids):
        return {
            "schema": mod.INTENTIONAL_UNUSED_SOURCES_SCHEMA,
            "version": "1.0.0",
            "decision_note": "decisão do proprietário",
            "decided_on": "2027-01-02",
            "entries": [{"source_id": sid, "reason": "fonte de contexto intencional"} for sid in source_ids],
        }

    def test_unused_sources_are_split_into_intentional_and_unreviewed(self):
        with tempfile.TemporaryDirectory() as tmp:
            audit = mod.audit_scientific_references(self._catalog_with_unused(tmp))["ontology_sources_audit"]
            self.assertEqual(audit["unused_source_ids_sample"], ["sint-contexto", "sint-sem-revisao"])
            self.assertEqual([i["source_id"] for i in audit["unreviewed_unused_source_ids"]],
                             ["sint-contexto", "sint-sem-revisao"])
            self.assertFalse(audit["intentional_unused_sources_registry"]["present"])
        with tempfile.TemporaryDirectory() as tmp:
            report = mod.audit_scientific_references(
                self._catalog_with_unused(tmp, self._registry(["sint-contexto", "sint-usada"])))
            audit = report["ontology_sources_audit"]
            self.assertTrue(report["summary"]["structural_integrity_valid"], report["structural_errors"])
            self.assertEqual(audit["intentional_unused_sources"], [{
                "source_id": "sint-contexto",
                "review_status": mod.UNUSED_STATUS_INTENTIONAL,
                "reason": "fonte de contexto intencional",
                "decision_note": "decisão do proprietário",
                "decided_on": "2027-01-02",
            }])
            self.assertEqual([i["source_id"] for i in audit["unreviewed_unused_source_ids"]], ["sint-sem-revisao"])
            self.assertEqual(report["summary"]["unreviewed_unused_ontology_source_ids_count"], 1)
            self.assertEqual(audit["intentional_unused_sources_registry"]["unmatched_entries"], ["sint-usada"])

    def test_invalid_unused_sources_registry_is_reported_as_structural_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            report = mod.audit_scientific_references(self._catalog_with_unused(tmp, "{inválido"))
            self.assertFalse(report["summary"]["structural_integrity_valid"])
            self.assertEqual(report["summary"]["unreviewed_unused_ontology_source_ids_count"], 2)
        with tempfile.TemporaryDirectory() as tmp:
            bad = self._registry(["sint-contexto"])
            bad["schema"] = "outro/v9"
            report = mod.audit_scientific_references(self._catalog_with_unused(tmp, bad))
            self.assertFalse(report["summary"]["structural_integrity_valid"])


if __name__ == "__main__":
    unittest.main()


class IntentionalSharedLocatorsAndMergeTest(unittest.TestCase):
    """Lote Accelerated 29: decisão do proprietário de 2027-01-02 sobre os 6 localizadores compartilhados."""

    REMOVED = ("hexaco-official-facets", "nimh-rdoc-matriz-definicoes")
    SURVIVORS = {
        "hexaco-descricoes": {
            "citation": "Lee e Ashton. Descrições das escalas HEXACO-PI-R.",
            "locator": "https://hexaco.org/scaledescriptions",
            "accessed_on": "2026-12-05",
        },
        "nimh-rdoc-definitions": {
            "citation": "National Institute of Mental Health. Definitions of the RDoC Domains and Constructs. "
            "Rótulos traduzidos e definições de curadoria do HIRS.",
            "locator": "https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/definitions-of-the-rdoc-domains-and-constructs",
            "accessed_on": "2026-12-05",
        },
    }
    INTENTIONAL = {
        "doi:10.3389/fpsyg.2017.00422": ["panadero-revisao-srl-2017-pintrich", "panadero-revisao-srl-2017-zimmerman"],
        "https://selfdeterminationtheory.org/questionnaires": [
            "sdt-acta-descricao-institucional", "sdt-diretorio-aspiracoes-e-condutas-treinador"],
        "https://www.nimh.nih.gov/research/research-funded-by-nimh/rdoc/constructs/auditory-perception": [
            "nimh-rdoc-auditory-perception-behavior-2026", "nimh-rdoc-auditory-perception-paradigms-2026"],
        "https://www.who.int/docs/default-source/classification/icf/icfchecklist.pdf": [
            "oms-cif-checklist-2003", "oms-cif-lista-2-1a"],
    }

    def test_owner_decision_registry_records_four_intentional_pairs(self):
        registry = json.loads((ROOT / "catalog" / "intentional-shared-locators.json").read_text(encoding="utf-8"))
        self.assertEqual(registry["schema"], mod.INTENTIONAL_SHARED_LOCATORS_SCHEMA)
        self.assertEqual(registry["decision_note"], "decisão do proprietário")
        self.assertEqual(registry["decided_on"], "2027-01-02")
        recorded = {e["normalized_locator"]: sorted(e["source_ids"]) for e in registry["entries"]}
        self.assertEqual(recorded, self.INTENTIONAL)
        self.assertTrue(all(e["reason"] == "seções distintas do mesmo documento" for e in registry["entries"]))

    def test_real_catalog_has_zero_unreviewed_and_four_intentional_shared_locators(self):
        report = mod.audit_scientific_references(ROOT / "catalog")
        s = report["summary"]
        self.assertEqual(s["shared_normalized_locators_count"], 4)
        self.assertEqual(s["intentional_shared_normalized_locators_count"], 4)
        self.assertEqual(s["unreviewed_shared_normalized_locators_count"], 0)
        audit = report["ontology_sources_audit"]
        self.assertEqual(audit["unreviewed_shared_normalized_locators"], [])
        observed = {i["normalized_locator"]: i["source_ids"] for i in audit["intentional_shared_normalized_locators"]}
        self.assertEqual(observed, self.INTENTIONAL)
        self.assertTrue(all(i["review_status"] == mod.REVIEW_STATUS_INTENTIONAL
                            for i in audit["intentional_shared_normalized_locators"]))
        self.assertEqual(audit["intentional_shared_locators_registry"]["unmatched_entries"], [])
        self.assertEqual(report["schema"], "hirs-ultra.analysis.scientific-reference-audit/v1")
        self.assertEqual(report["version"], "1.2.0")
        self.assertTrue(verifier.verify_catalog_audit(report)["catalog_audit_valid"])

    def _synthetic_catalog(self, tmp, extra_sources=(), registry=None):
        cat = Path(tmp)
        (cat / "sources").mkdir()
        (cat / "sources" / "a.json").write_text("[]", encoding="utf-8")
        sources = [
            {"id": "sint-a", "citation": "Fonte sintética A.", "locator": "https://example.org/doc", "accessed_on": "2026-12-30"},
            {"id": "sint-b", "citation": "Fonte sintética B.", "locator": "https://example.org/doc#parte-2", "accessed_on": "2026-12-30"},
        ] + list(extra_sources)
        (cat / "ontology.json").write_text(json.dumps({
            "sources": sources,
            "nodes": [{"id": "n1", "version": 1, "source_ids": [s["id"] for s in sources]}],
            "relations": [],
        }), encoding="utf-8")
        (cat / "registry.json").write_text(json.dumps({"instruments": []}), encoding="utf-8")
        (cat / "reading.json").write_text("[]", encoding="utf-8")
        (cat / "sire.json").write_text(json.dumps({"dossiers": []}), encoding="utf-8")
        if registry is not None:
            (cat / mod.INTENTIONAL_SHARED_LOCATORS_FILE).write_text(
                registry if isinstance(registry, str) else json.dumps(registry), encoding="utf-8")
        return cat

    @staticmethod
    def _registry(source_ids):
        return {
            "schema": mod.INTENTIONAL_SHARED_LOCATORS_SCHEMA,
            "version": "1.0.0",
            "decision_note": "decisão do proprietário",
            "decided_on": "2027-01-02",
            "entries": [{"normalized_locator": "https://example.org/doc",
                          "source_ids": source_ids,
                          "reason": "seções distintas do mesmo documento"}],
        }

    def test_recorded_pair_is_intentional_but_new_sharer_or_missing_registry_is_unreviewed(self):
        with tempfile.TemporaryDirectory() as tmp:
            report = mod.audit_scientific_references(self._synthetic_catalog(tmp, registry=self._registry(["sint-a", "sint-b"])))
            s = report["summary"]
            self.assertEqual((s["shared_normalized_locators_count"], s["intentional_shared_normalized_locators_count"],
                              s["unreviewed_shared_normalized_locators_count"]), (1, 1, 0))
            self.assertTrue(s["structural_integrity_valid"], report["structural_errors"])
        with tempfile.TemporaryDirectory() as tmp:
            extra = [{"id": "sint-c", "citation": "Fonte sintética C.", "locator": "https://example.org/doc",
                      "accessed_on": "2026-12-30"}]
            report = mod.audit_scientific_references(
                self._synthetic_catalog(tmp, extra_sources=extra, registry=self._registry(["sint-a", "sint-b"])))
            s = report["summary"]
            self.assertEqual((s["shared_normalized_locators_count"], s["intentional_shared_normalized_locators_count"],
                              s["unreviewed_shared_normalized_locators_count"]), (1, 0, 1))
            unreviewed = report["ontology_sources_audit"]["unreviewed_shared_normalized_locators"]
            self.assertEqual(unreviewed[0]["source_ids"], ["sint-a", "sint-b", "sint-c"])
            self.assertEqual(unreviewed[0]["review_status"], mod.REVIEW_STATUS_UNREVIEWED)
            self.assertEqual(report["ontology_sources_audit"]["intentional_shared_locators_registry"]["unmatched_entries"],
                             ["https://example.org/doc"])
        with tempfile.TemporaryDirectory() as tmp:
            report = mod.audit_scientific_references(self._synthetic_catalog(tmp))
            s = report["summary"]
            self.assertEqual((s["shared_normalized_locators_count"], s["intentional_shared_normalized_locators_count"],
                              s["unreviewed_shared_normalized_locators_count"]), (1, 0, 1))
            self.assertFalse(report["ontology_sources_audit"]["intentional_shared_locators_registry"]["present"])

    def test_invalid_registry_is_reported_as_structural_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            report = mod.audit_scientific_references(self._synthetic_catalog(tmp, registry="{inválido"))
            self.assertFalse(report["summary"]["structural_integrity_valid"])
            self.assertEqual(report["summary"]["unreviewed_shared_normalized_locators_count"], 1)
        with tempfile.TemporaryDirectory() as tmp:
            bad = self._registry(["sint-a", "sint-b"])
            bad["schema"] = "outro/v9"
            report = mod.audit_scientific_references(self._synthetic_catalog(tmp, registry=bad))
            self.assertFalse(report["summary"]["structural_integrity_valid"])

    def test_merged_source_ids_are_removed_and_survivors_keep_their_citation(self):
        ontology = json.loads((ROOT / "catalog" / "ontology.json").read_text(encoding="utf-8"))
        by_id = {s["id"]: s for s in ontology["sources"]}
        for removed in self.REMOVED:
            self.assertNotIn(removed, by_id)
        for sid, expected in self.SURVIVORS.items():
            self.assertEqual({k: by_id[sid][k] for k in expected}, expected)
        for path in sorted((ROOT / "catalog").rglob("*")):
            if path.is_file() and path.suffix in {".json", ".tsv"}:
                text = path.read_text(encoding="utf-8")
                for removed in self.REMOVED:
                    self.assertNotIn(removed, text, f"{path.relative_to(ROOT)} ainda cita {removed}")
        referenced = {sid for rec in ontology["nodes"] + ontology["relations"] for sid in rec.get("source_ids", [])}
        self.assertTrue(set(self.SURVIVORS) <= referenced)
        self.assertTrue(all(len(rec.get("source_ids", [])) == len(set(rec.get("source_ids", [])))
                            for rec in ontology["nodes"] + ontology["relations"]))
