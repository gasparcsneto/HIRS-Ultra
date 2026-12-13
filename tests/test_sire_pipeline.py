import copy
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from scripts.sire_review import assess, store_batch, template
from scripts.sire_search import API, ROOT, clean_doi, discover, group_records, load, record, resolve


class BibliographyPipeline(TestCase):
    def setUp(self):
        self.plans = {"version": "1.0.0", "plans": {"simulado": {"query": "instrumento sintético", "doi": ["10.99999/teste"]}}}
        self.catalog = {"version": "0.0.1", "dossiers": [{"id": "simulado", "edition": "versão sintética"}]}

    def lookup(self, url, method="GET"):
        if url.startswith("https://doi.org/"):
            self.assertEqual(method, "HEAD")
            return 302, None
        if url.startswith(API["crossref"] + "/"):
            return 200, {"message": {"DOI": "10.99999/TESTE"}}
        if url.startswith(API["crossref"] + "?"):
            return 200, {"message": {"items": [
                {"title": ["Estudo sintético"], "DOI": "10.99999/TESTE", "type": "journal-article",
                 "license": [{"URL": "https://example.invalid/licenca", "content-version": "vor"}]},
            ]}}
        if url.startswith(API["europe_pmc"] + "?"):
            return 200, {"resultList": {"result": [
                {"title": "Estudo sintético", "doi": "10.99999/teste", "source": "MED",
                 "id": "0000", "pubType": "Journal Article; Validation Study"},
            ]}}
        if url.startswith(API["openalex"] + "?"):
            return 200, {"results": [
                {"display_name": "Estudo sintético", "doi": "https://doi.org/10.99999/teste",
                 "id": "https://openalex.org/W0000", "type": "article",
                 "open_access": {"is_oa": True, "oa_status": "green"},
                 "best_oa_location": {"version": "submittedVersion", "license": "cc-by",
                                      "landing_page_url": "https://example.invalid/arquivo-restrito"}},
            ]}
        self.fail(f"Unexpected endpoint: {url}")

    def snapshot(self):
        return discover(self.plans, ["simulado"], sorted(API), get=self.lookup)

    def test_plans_follow_catalog_without_public_queries_from_participant(self):
        plans = load(ROOT / "catalog/sire-search.json")
        known = {item["id"] for item in load(ROOT / "catalog/sire.json")["dossiers"]}
        self.assertEqual(set(plans["plans"]), known)
        self.assertTrue(all(clean_doi(doi) for plan in plans["plans"].values() for doi in plan["doi"]))

    def test_legacy_wiley_doi_resolves_with_path_encoding(self):
        public_doi = "10.1002/1097-4679(199511)51:6<768::AID-JCLP2270510607>3.0.CO;2-1"
        doi = clean_doi(public_doi)
        self.assertEqual(doi, public_doi.lower())
        self.assertIsNone(clean_doi("10.1002/registro<sem-formato-wiley>"))
        seen = []

        def lookup(url, method="GET"):
            self.assertNotIn("<", url)
            self.assertNotIn(">", url)
            self.assertIn("%3C768%3A%3Aaid-", url)
            seen.append(method)
            return (302, None) if method == "HEAD" else (200, {"message": {"DOI": public_doi}})

        resolved, _ = resolve(doi, lookup)
        self.assertEqual(seen, ["HEAD", "GET"])
        self.assertTrue(resolved["doi_correspondente_no_crossref"])
        self.assertEqual(resolved["conteudo"], "pendente")

    def test_discovery_merges_doi_with_provenance_and_keeps_content_pending(self):
        entry = self.snapshot()["entries"][0]
        self.assertEqual(len(entry["references"]), 1)
        self.assertEqual(len(entry["references"][0]["origens"]), 3)
        self.assertEqual(entry["references"][0]["origens"][1]["study_hint"], "possivel_estudo_primario")
        self.assertEqual(entry["references"][0]["conteudo"], "pendente")
        self.assertEqual(entry["doi_checks"][0]["resolucao"], "rota_registrada")
        self.assertTrue(entry["doi_checks"][0]["doi_correspondente_no_crossref"])
        self.assertEqual(entry["doi_checks"][0]["conteudo"], "pendente")
        acquisition = next(row for row in entry["references"][0]["origens"] if row["provider"] == "openalex")
        self.assertEqual(acquisition["reported_access"], {
            "open": True, "status": "green", "version": "submittedVersion",
            "license_label": "cc-by", "landing_page": "https://example.invalid/arquivo-restrito",
            "full_text_checked": False,
        })
        self.assertEqual(acquisition["article_licenses"], [])

    def test_conflicting_dois_are_not_merged_and_provider_failure_is_explicit(self):
        records = [record("crossref", "10.99999/a", "Título", None, "a", []),
                   record("crossref", "10.99999/b", "Título", None, "b", []),
                   record("europe_pmc", None, "Título", None, "c", [])]
        self.assertEqual(len(group_records(records)), 3)
        self.assertEqual(group_records([records[0], records[2]])[0]["origens"][1]["vinculo"], "titulo_provisorio")
        unavailable = discover(self.plans, ["simulado"], ["crossref"], get=lambda *args: (429, None))
        self.assertEqual(unavailable["entries"][0]["providers"][0]["http_status"], 429)
        self.assertEqual(unavailable["entries"][0]["doi_checks"][0]["resolucao"], "nao_confirmado")

    def test_review_binds_snapshot_edition_and_records_conflicting_evidence(self):
        snapshot = self.snapshot()
        review = template(snapshot, self.catalog)
        with self.assertRaises(ValueError):
            assess(snapshot, self.catalog, review)
        row = review["records"][0]
        row.update(
            kind="primario", match="exata", match_reason="Edição da simulação coincide.",
            methods={"design": "Sintético", "sample": "Sem participante", "limitations": "Demonstração"},
            evidence=[
                {"domain": "validade", "direction": label, "locator": "Tabela de teste", "finding": "Observação sintética"}
                for label in ("favoravel", "contraria")
            ],
            qualified_review={"role": "metodologia", "identifier": "revisor-sintetico"},
        )
        stored = assess(snapshot, self.catalog, review)
        self.assertEqual(len(stored["records"][0]["evidence"]), 2)
        with TemporaryDirectory() as temp:
            token = stored["review_sha256"]
            name = store_batch(Path(temp), token, "sintético")
            with self.assertRaises(FileExistsError):
                store_batch(Path(temp), token, "substituir")
            self.assertEqual((Path(temp) / name).read_text(), "sintético")
        mismatch = copy.deepcopy(review)
        mismatch["records"][0]["match"] = "parcial"
        with self.assertRaises(ValueError):
            assess(snapshot, self.catalog, mismatch)
        snapshot["entries"][0]["query"] = "outro"
        with self.assertRaises(ValueError):
            assess(snapshot, self.catalog, review)
