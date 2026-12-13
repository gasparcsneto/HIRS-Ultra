import json
import sqlite3
import unittest
from urllib.parse import parse_qs, urlsplit

from scripts import sire_review, sire_search, skae, skae_ota


class KnowledgeAcquisitionTest(unittest.TestCase):
    def setUp(self):
        self.conn = sqlite3.connect(":memory:")
        self.addCleanup(self.conn.close)
        self.conn.executescript(skae.SCHEMA)

    def test_catalog_has_public_source_links_and_valid_construct_mapping(self):
        catalog = skae.catalog()
        candidates = sire_search.load(skae.ROOT / "catalog/skae-instruments.json")["candidates"]
        self.assertEqual(len(catalog["plans"]), 285)
        self.assertEqual(len({row["source"] for row in candidates}), len(candidates))
        self.assertTrue(all(row["source"].startswith("https://www.ipip.ori.org/") for row in candidates))
        self.assertTrue(all(row["status"] == "triagem_bibliografica" for row in candidates))
        self.assertEqual(catalog["plans"]["ipip-bfas"]["construct_ids"], ["bfas-aspectos"])
        ota = sire_search.load(skae.ROOT / "catalog/skae-ota.json")["candidates"]
        self.assertEqual(len({sire_search.title_key(row["title"]) for row in ota}), 100)
        self.assertEqual(len({row["source"] for row in ota}), 100)
        self.assertTrue(all(row["kind"] == "instrumento" for row in ota))
        self.assertEqual(catalog["plans"]["ota-22435"]["construct_ids"], ["erq-regulacao-emocional"])
        official = {key: plan for key, plan in catalog["plans"].items()
                    if key.startswith(("nih-toolbox-", "phenx-"))}
        self.assertEqual(len(official), 40)
        self.assertEqual(len({plan["source"] for plan in official.values()}), len(official))
        self.assertTrue(all(urlsplit(plan["source"]).hostname in {"nihtoolbox.org", "phenxtoolkit.org"}
                            and plan["rights"] == "pendente" for plan in official.values()))
        self.assertEqual(official["phenx-590101"]["kind"], "familia")
        self.assertEqual(official["phenx-661901"]["kind"], "versao")
        plans = catalog["plans"]
        self.assertTrue(plans["rothbart-atq-standard"]["dossier"])
        self.assertEqual(plans["rothbart-atq-standard"]["rights"], "pendente")
        self.assertEqual(plans["rothbart-atq-short"]["kind"], "versao")
        self.assertEqual(plans["rothbart-atq-short"]["source"], plans["rothbart-atq-standard"]["source"])
        self.assertEqual(plans["parker-temperament-personality-ptbr"]["construct_ids"], [])


    def test_reconciliation_preserves_editions_and_refuses_implicit_merges(self):
        manifest = skae.catalog()
        summary = manifest["reconciliation"]
        records = summary["records"]
        self.assertEqual(summary["distinct_traceable"], 226)
        self.assertEqual(summary["documented_identities"], 226)
        self.assertEqual(summary["provisional_identities"], 0)
        self.assertEqual(records["eros-pt-pt-2023"]["parent"], "eros-en-2011")
        self.assertEqual(records["eros-pt-pt-2023"]["canonical_id"], records["eros-en-2011"]["canonical_id"])
        self.assertEqual(records["eros-pt-pt-2023"]["relation"], "traducao")
        self.assertEqual(manifest["plans"]["eros-pt-pt-2023"]["rights"], "pendente")
        self.assertEqual(manifest["plans"]["eros-pt-pt-2023"]["language"], "pt-PT")
        self.assertEqual(records["maia2-en-2018"]["canonical_id"], "inst-maia")
        self.assertEqual(manifest["plans"]["maia2-en-2018"]["rights"], "confirmado")
        self.assertEqual(records["csip-ptbr-2023"]["parent"], "csip-en-2018")
        self.assertEqual(records["csip-en-2018"]["canonical_id"], records["ota-16856"]["canonical_id"])
        self.assertEqual(records["csip-ptbr-2023"]["canonical_id"], "inst-ota-16856")
        self.assertEqual(manifest["plans"]["csip-ptbr-2023"]["language"], "pt-BR")
        self.assertEqual(manifest["plans"]["csip-ptbr-2023"]["rights"], "pendente")
        self.assertEqual(records["bis11-ptbr-adultos-2015"]["parent"], "bis11-en-1995")
        self.assertEqual(records["bis11-ptbr-adultos-2015"]["canonical_id"], "inst-bis11-barratt")
        self.assertEqual(manifest["plans"]["bis11-ptbr-adultos-2015"]["language"], "pt-BR")
        self.assertEqual(records["cse-en-1992"]["canonical_id"], "inst-luhtanen-crocker-cse")
        self.assertEqual(manifest["plans"]["cse-en-1992"]["construct_ids"], ["cse-autoestima-coletiva"])
        self.assertEqual(manifest["plans"]["cse-en-1992"]["rights"], "pendente")
        self.assertEqual(records["ders-16-bjureberg-2016"]["relation"], "forma_curta")
        self.assertEqual(records["ders-16-ptbr-miguel-2017"]["parent"], "ders-16-bjureberg-2016")
        self.assertEqual(records["ders-36-ptbr-miguel-2017"]["parent"], "ders-36-en-gratz-2004")
        self.assertEqual(records["ders-ptbr-cancian-2019"]["canonical_id"], "inst-gratz-roemer-ders")
        self.assertEqual(records["ptq-en-ehring-2011"]["parent"], "ptq-de-ehring-2011")
        self.assertEqual(manifest["plans"]["ptq-de-ehring-2011"]["language"], "de")
        self.assertEqual(manifest["plans"]["ptq-en-ehring-2011"]["rights"], "pendente")
        mmq = "mmq-ptbr-simon-2016"
        self.assertEqual(records[mmq]["parent"], "troyer-rich-mmq-2002")
        self.assertEqual(records[mmq]["canonical_id"], records["troyer-rich-mmq-2002"]["canonical_id"])
        self.assertEqual(records[mmq]["relation"], "traducao")
        self.assertEqual(manifest["plans"][mmq]["language"], "pt-BR")
        self.assertEqual(manifest["plans"][mmq]["rights"], "pendente")
        self.assertEqual(manifest["plans"][mmq]["construct_ids"], [
            "mmq183-satisfacao-com-memoria", "mmq183-habilidade-memoria-percebida",
            "mmq183-estrategias-memoria-declaradas",
        ])
        mia = "mia-ptbr-yassuda-2005"
        self.assertEqual(records[mia]["parent"], "mia-en-dixon-1988")
        self.assertEqual(records[mia]["canonical_id"], records["mia-en-dixon-1988"]["canonical_id"])
        self.assertNotEqual(records[mia]["canonical_id"], records[mmq]["canonical_id"])
        self.assertEqual(manifest["plans"][mia]["language"], "pt-BR")
        self.assertEqual(manifest["plans"][mia]["rights"], "pendente")
        self.assertEqual(manifest["plans"][mia]["construct_ids"], [
            "mia185-mudanca-percebida-da-memoria", "mia185-controle-percebido-da-memoria",
            "mia185-importancia-de-meta-da-memoria", "mia185-preocupacao-em-situacao-de-memoria",
            "mia185-conhecimento-de-exigencias-da-memoria",
        ])
        original_pss = "pss10-en-cohen-williamson-1988"
        search_plans = sire_search.load(skae.ROOT / "catalog/sire-search.json")["plans"]
        self.assertEqual(records["phenx-180801"]["parent"], original_pss)
        self.assertEqual(records[original_pss]["canonical_id"], records["phenx-180801"]["canonical_id"])
        for pss, doi in (("pss10-ptbr-reis-2010", "10.1177/1359105309346343"),
                         ("pss10-ptbr-luft-2007", "10.1590/s0034-89102007000400015")):
            self.assertEqual(records[pss]["parent"], original_pss)
            self.assertEqual(records[pss]["canonical_id"], records[original_pss]["canonical_id"])
            self.assertEqual(records[pss]["relation"], "traducao")
            self.assertEqual(manifest["plans"][pss]["language"], "pt-BR")
            self.assertEqual(manifest["plans"][pss]["rights"], "pendente")
            self.assertTrue(manifest["plans"][pss]["dossier"])
            self.assertEqual(search_plans[pss]["doi"], [doi])
        self.assertEqual(records["gcos-en-deci-ryan-1985"]["canonical_id"], "inst-deci-ryan-gcos")
        self.assertEqual(records["ota-fahw-breve"]["parent"], "ota-14690")
        self.assertIsNone(records["ota-6575"]["canonical_id"])
        self.assertEqual(records["ota-3094"]["canonical_id"], "inst-delta-9")
        self.assertEqual(manifest["plans"]["troyer-rich-mmq-2002"]["rights"], "pendente")
        self.assertEqual(records["cerq-short-en-2006"]["parent"], "cerq-en-2001")
        self.assertEqual(records["ota-sea-k-6890"]["parent"], "ota-6890")
        self.assertEqual(manifest["plans"]["gdms-en-1995"]["rights"], "pendente")
        self.assertEqual(records["ota-22435"]["canonical_id"], records["erq-ptbr"]["canonical_id"])
        self.assertEqual(records["soto-john-bfi2-s"]["parent"], "soto-john-bfi2")
        self.assertNotEqual(records["soto-john-bfi2-s"]["parent"], "bfi-original-ptbr-2022")
        self.assertNotEqual(records["bfi-original-ptbr-2022"]["canonical_id"], records["ipip-bffm-50-en"]["canonical_id"])
        self.assertIsNone(records["psytoolkit"]["canonical_id"])
        self.assertEqual(records["sses-ptbr-2021"]["parent"], "ota-22295")
        self.assertEqual(records["imi-teq-ptbr-2024"]["parent"], "sdt-imi")
        self.assertEqual(records["imi-teq-ptbr-2024"]["canonical_id"], records["sdt-imi"]["canonical_id"])
        self.assertEqual(records["nih-toolbox-ravlt"]["relation"], "implementacao")
        self.assertEqual(records["phenx-180801"]["relation"], "implementacao")
        self.assertEqual(records["ota-12937"]["canonical_id"], "inst-psq")
        self.assertNotEqual(records["ota-12937"]["canonical_id"], records["phenx-180801"]["canonical_id"])
        self.assertEqual(manifest["plans"]["ota-12937"]["rights"], "pendente")
        self.assertEqual(records["mdmq-ptbr-2018"]["relation"], "traducao_de_forma_curta")
        self.assertEqual(manifest["plans"]["mdmq-ptbr-2018"]["rights"], "pendente")
        self.assertNotEqual(records["ipip-bfas"]["canonical_id"], records["soto-john-bfi2"]["canonical_id"])
        self.assertEqual(records["sses-ptbr-2021"]["canonical_id"], records["ota-22295"]["canonical_id"])
        self.assertNotEqual(records["ipip-mini-ipip6"]["canonical_id"], records["mini-ipip-20-en"]["canonical_id"])
        self.assertNotEqual(records["ipip-via-r-core"]["canonical_id"], records["ipip-via-r"]["canonical_id"])
        same_title = dict(kind="instrumento", edition="Título sintético")
        empty = {"version": "1.0.0", "identities": {}, "records": {}}
        duplicates = skae.reconciliation({"a": same_title, "b": same_title}, empty)
        self.assertEqual(duplicates["possible_title_overlap"], [["a", "b"]])
        self.assertEqual(duplicates["distinct_traceable"], 0)
        lineage = sire_search.load(skae.ROOT / "catalog/skae-lineage.json")
        lineage["records"]["soto-john-bfi2"]["parent"] = "soto-john-bfi2-s"
        with self.assertRaisesRegex(ValueError, "ciclo"):
            skae.reconciliation(manifest["plans"], lineage)

    def test_review_priority_does_not_authorize_any_candidate(self):
        plans = skae.catalog()["plans"]
        priorities = skae.priorities(plans, {"macro-12"})
        self.assertEqual(priorities[0]["id"], "rosenberg-epm-ptbr")
        self.assertIn("ota-6555", {row["id"] for row in priorities})
        self.assertTrue(all(row["application"] == "bloqueada" for row in priorities))

    def test_datacite_intake_rejects_document_and_wrong_edition_metadata(self):
        selected = {"repository": "gesis.psycharc", "candidates": [{
            "source": "https://doi.org/10.23668/psycharchives.99999999",
            "title": "Instrumento sintético", "language": "en", "publication_year": 2026,
        }]}
        record = {"id": "10.23668/psycharchives.99999999",
                  "attributes": {"types": {"resourceType": "test"}, "titles": [{"title": "Instrumento sintético"}],
                                 "language": "en", "publicationYear": 2026},
                  "relationships": {"client": {"data": {"id": "gesis.psycharc"}}}}
        self.assertEqual(skae_ota.compare(selected, [{"data": [record]}])["matched"], 1)
        record["attributes"]["types"]["resourceType"] = "review"
        with self.assertRaisesRegex(ValueError, "divergentes"):
            skae_ota.compare(selected, [{"data": [record]}])

    def test_page_cache_retries_after_provider_delay_and_resumes_at_cursor(self):
        observed = []
        clock = [100.0]

        def sleep(delta):
            clock[0] += delta

        def fake_crossref(url):
            cursor = parse_qs(urlsplit(url).query)["cursor"][0]
            observed.append(cursor)
            if observed == ["*", "proxima"]:
                return 429, None, "7"
            count = skae.PAGE_SIZE if cursor == "*" else 2
            data = [{"DOI": f"10.99999/{i}", "title": [f"Artigo sintético {i}"]} for i in range(count)]
            return 200, {"message": {"items": data, "next-cursor": "proxima"}}, None

        collect = lambda: skae.collect(self.conn, "crossref", "fixture", "teste", 3,
                                       get=fake_crossref, clock=lambda: clock[0], sleep=sleep)
        pages, _, status = collect()
        self.assertEqual(len(pages), 1)
        self.assertEqual(status, "falha_temporaria")
        self.assertEqual(collect()[2], "aguarda_provedor")
        self.assertEqual(observed, ["*", "proxima"])
        clock[0] += 8
        pages, items, status = collect()
        self.assertEqual(status, "esgotado")
        self.assertEqual(len(pages), 2)
        self.assertEqual(len(sire_search.group_records(items)), skae.PAGE_SIZE)
        collect()
        self.assertEqual(observed, ["*", "proxima", "proxima"])
        self.assertEqual(self.conn.execute("SELECT count(*) FROM failures").fetchone()[0], 0)

    def test_europe_pmc_cursor_and_review_queue_preserve_evidence(self):
        def europe(url):
            self.assertEqual(parse_qs(urlsplit(url).query)["cursorMark"], ["*"])
            return 200, {"resultList": {"result": [{"source": "MED", "id": "0", "title": "Estudo teste"}]}}, None

        _, records, _ = skae.collect(self.conn, "europe_pmc", "test2", "teste", 2, get=europe)
        batch = {"manifest_sha256": "sintetico", "entries": [
            {"instrument": "teste", "plan": {"edition": "Sintética", "dossier": True},
             "references": sire_search.group_records(records)}
        ]}
        token = sire_search.digest(batch)
        self.conn.execute("INSERT INTO batches VALUES (?,?)", (token, json.dumps(batch)))
        form = skae.queue(self.conn, batch, token)
        form["records"][0].update(
            kind="primario", match="exata", match_reason="Caso simulado.",
            methods={"design": "sintético", "sample": "simulada", "limitations": "fixture"},
            qualified_review={"role": "metodologia", "identifier": "teste-aberto"},
            evidence=[{"domain": "validade", "direction": direction, "locator": "Tabela",
                       "finding": "Síntese sintética."} for direction in sorted(sire_review.DIRECTIONS)],
        )
        imported = skae.import_batch(self.conn, batch, token, form)
        self.assertEqual(len(imported["records"][0]["evidence"]), 3)
        self.assertEqual(skae.queue(self.conn, batch, token)["records"], [])
        batch["entries"][0]["plan"]["dossier"] = False
        form["snapshot_sha256"] = sire_search.digest(batch)
        with self.assertRaisesRegex(ValueError, "dossiê"):
            skae.import_batch(self.conn, batch, token, form)
