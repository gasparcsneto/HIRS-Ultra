import csv
from concurrent.futures import ProcessPoolExecutor
from copy import deepcopy
from functools import cache
from hashlib import sha256
import unittest
from unittest.mock import patch

from scripts import acquire_ontology as acquire, atus_ontology as atus, classify_ontology as classes, review_ontology as review, tpae
from scripts.audit_scientific_coverage import containing_macros, current_graph


def preceding(release, batch):
    return dict(release, release=batch["base_release"], **{
        key: release[key][:-len(batch[key])] if batch[key] else release[key]
        for key in ("nodes", "relations", "sources")
    })


def reviewed_sheet_classes(folder):
    # These sheets supplied historical nodes before the transverse class manifest.
    historical = {
        "hio-cobertura-ampliada.tsv", "hio-indicadores-afeto-metas.tsv",
        "hio-indicadores-afeto-valores.tsv", "hio-indicadores-chc-2014.tsv",
        "hio-indicadores-situados.tsv", "hio-indicadores-sociais-identidade.tsv",
        "hio-observaveis-conceituais.tsv", "hio-observaveis-macrodominios.tsv",
        "hio-observaveis-planos-contextos.tsv",
    }
    # The second published revision names short auditory retention explicitly.
    declared = {("chc21-ga-um", 2): "capacidade_cognitiva"}
    # Lote Accelerated 30: a edição 0.201.0 publicou a revisão 2 destes nós (proveniência
    # adicional decidida pelo proprietário em 2027-01-02), com a mesma classe da ficha.
    declared.update({
        (identifier, 2): "agrupamento" for identifier in (
            "nih-tbm-destreza", "nih-tbm-forca", "nih-tbm-equilibrio", "nih-tbm-locomocao",
            "nih-tbm-resistencia", "mpq-bf-recorte-documentado",
        )
    })
    declared.update({
        (f"mpq-bf-{code}", 2): "faceta" for code in ("sp", "sr", "con", "sc", "ha", "abs", "ag")
    })
    for sheet in sorted(folder.glob("hio-*.tsv")):
        if sheet.name in historical:
            continue
        with sheet.open(encoding="utf-8", newline="") as stream:
            columns = set(next(csv.reader(stream, delimiter="\t"), ()))
        if not {"id", "class", "version"} <= columns:
            continue
        for identifier, (revision, name) in classes.overrides(sheet).items():
            prior = declared.setdefault((identifier, revision), name)
            if prior != name:
                raise ValueError(f"Classificação divergente em {sheet.name}: {identifier} v{revision}")
    return {identifier: (revision, declared[identifier, revision])
            for identifier, revision in sorted(declared)}


@cache
def atlas_fixtures(catalog):
    published = review.load(catalog / "ontology.json")
    files = list(catalog.glob("ontology-*-batch.json"))
    extensions = {batch["release"]: batch for batch in map(review.load, files)}
    if len(files) != len(extensions):
        raise ValueError("O histórico contém lotes com a mesma edição.")
    return published, extensions


def fixture_digest(value):
    return sha256(review.canonical(value).encode("utf-8")).hexdigest()


class OntologyExpansionTest(unittest.TestCase):
    def atlas_release(self, catalog, target):
        published, available = atlas_fixtures(catalog)
        extensions = available.copy()
        while published["release"] != target:
            extension = extensions.pop(published["release"])
            archive = None
            if published["release"] == "0.8.0":
                archive = review.load(catalog / "sources/hio-0.8-legacy-onet-history.json")
                self.assertEqual(fixture_digest(published), archive["release_sha256"])
                sizes = archive["supplement"]["tail_counts"]
                tail = {key: published[key][-length:] for key, length in sizes.items()}
                self.assertEqual(fixture_digest(tail), archive["supplement"]["sha256"])
                published = dict(published, **{key: published[key][:-length] for key, length in sizes.items()})
            for key in ("nodes", "relations", "sources"):
                if extension[key]:
                    self.assertEqual(published[key][-len(extension[key]):], extension[key])
            published = preceding(published, extension)
            if archive:
                self.assertEqual(published["release"], archive["base_release"])
                self.assertEqual(fixture_digest(published), archive["base_sha256"])
        return deepcopy(published)

    def test_legacy_atlas_replay_distinguishes_reviewed_and_onet_additions(self):
        catalog = review.ROOT / "catalog"
        base = self.atlas_release(catalog, "0.7.0")
        published = self.atlas_release(catalog, "0.8.0")
        archive = review.load(catalog / "sources/hio-0.8-legacy-onet-history.json")
        self.assertEqual(fixture_digest(base), archive["base_sha256"])
        self.assertEqual(fixture_digest(published), archive["release_sha256"])
        self.assertFalse(any(node["id"].startswith("onet-") for node in base["nodes"]))
        reviewed = review.load(catalog / "ontology-reviewed-batch.json")
        head = review.expand_batch(base, reviewed)
        for key, length in archive["supplement"]["tail_counts"].items():
            self.assertEqual(published[key][:-length], head[key])
        self.assertEqual(published["sources"][-1]["id"], archive["supplement"]["source_id"])

    def multimethod_base(self, catalog):
        batch = review.load(catalog / "ontology-multimethod-batch.json")
        return preceding(self.atlas_release(catalog, batch["release"]), batch)

    def test_rdoc_referent_overlaps_preserve_operational_coverage(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-rdoc-referent-overlap-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(current_graph(release), current_graph(base))
        self.assertEqual(review.assess(base, release)["sobreposicoes_propostas"], [
            ["rdoc23-mentalizacao", "rdoc-compreensao-estados-mentais"],
            ["rdoc23-animacidade", "rdoc-percepcao-animacidade"],
            ["rdoc21-erro-previsao", "rdoc-erro-predicao-recompensa"],
        ])
        self.assertEqual(len(batch["relations"]), 3)

    def test_bffm_descriptions_preserve_current_graph_and_historical_pointers(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-bffm-definitions-revision-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        old, old_parents, old_indicators = current_graph(base)
        current, parents, indicators = current_graph(release)
        self.assertEqual(current.keys(), old.keys())
        self.assertEqual((parents, indicators), (old_parents, old_indicators))
        revised = {record["id"] for record in batch["nodes"]}
        self.assertEqual(revised, {"marcadores-cinco-grandes"} | {key for key in old if key.startswith("bffm-")})
        for key in revised:
            description = current[key]["definition"]
            self.assertTrue(description.strip())
            self.assertEqual(current[key], dict(old[key], version=2, definition=description))
        incident = [edge for edge in base["relations"] if any(edge[side]["id"] in revised for side in ("from", "to"))]
        self.assertEqual(len(incident), 28)
        self.assertEqual(batch["relations"], [
            edge | {side: dict(edge[side], version=2) for side in ("from", "to") if edge[side]["id"] in revised}
            for edge in incident
        ])

    def test_self_regulated_learning_phases_keep_observations_in_their_windows(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-aprendizagem-autorregulada-zimmerman.tsv"
        source_sheet = catalog / "sources/hio-aprendizagem-autorregulada-zimmerman-fontes.json"
        batch = review.load(catalog / "ontology-zimmerman-self-regulation-phases-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, review.load(source_sheet), batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, observations = current_graph(release)
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        for concept, indicator, phase, window in (
            ("planejar-estrategia", "hirs114-plano-de-estrategia-anterior-com-fonte", "antecipacao", "Antes"),
            ("monitorar-progresso", "hirs114-cotejo-de-progresso-com-criterio-durante", "realizacao", "Durante"),
            ("avaliar-desempenho", "hirs114-criterio-e-julgamento-depois-de-executar", "autorreflexao", "Após"),
        ):
            node = f"zimmerman-srl-{concept}"
            self.assertEqual(parents[node], {f"zimmerman-srl-{phase}"})
            self.assertEqual(observations[node], {indicator: {"panadero-revisao-srl-2017-zimmerman"}})
            self.assertTrue(guides[indicator]["window"].startswith(window))
            self.assertIn("origem comum", guides[indicator]["limitation"])

    def test_social_allocation_curates_distinct_criteria_and_provenance(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-criterios-de-alocacao-social.tsv"
        sources = review.load(catalog / "sources/hio-criterios-de-alocacao-social-fontes.json")
        batch = review.load(catalog / "ontology-social-allocation-criteria-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, observations = current_graph(release)
        self.assertEqual(parents["svo-alocacao-em-diades"], {"macro-29"})
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        for criterion, observation in (
            ("privilegiar-resultado-proprio", "resultado-proprio-invocado-em-alocacao"),
            ("privilegiar-resultado-alheio", "resultado-alheio-invocado-em-alocacao"),
            ("privilegiar-resultado-conjunto", "total-conjunto-invocado-em-alocacao"),
            ("reduzir-diferenca-na-distribuicao", "diferenca-menor-invocada-em-alocacao"),
            ("ampliar-vantagem-relativa", "vantagem-relativa-invocada-em-alocacao"),
        ):
            node, indicator = f"svo-{criterion}", f"hirs117-{observation}"
            self.assertEqual(parents[node], {"svo-orientacao-de-valor-social"})
            self.assertEqual(observations[node], {indicator: {sources[0]["id"]}})
            self.assertIn("hipotética", guides[indicator]["limitation"])

    def test_rdoc_behavior_examples_preserve_scope_and_separate_actions(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-comportamentos-de-comunicacao-e-acao-rdoc.tsv"
        sources = review.load(catalog / "sources/hio-comportamentos-de-comunicacao-e-acao-rdoc-fontes.json")
        batch = review.load(catalog / "ontology-rdoc-pragmatics-action-behavior-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, observations = current_graph(release)
        self.assertEqual(parents["rdoc-recepcao-pragmatica-em-comunicacao"], {"macro-25"})
        operational_sources = {row["id"]: row["source_ids"][0] for row in batch["nodes"] if row["kind"] == "indicador"}
        for edge in batch["relations"]:
            if edge["predicate"] == "operacionaliza":
                indicator = edge["from"]["id"]
                self.assertEqual(observations[edge["to"]["id"]], {indicator: {operational_sources[indicator]}})
        self.assertEqual(parents["rdoc-correspondencia-espontanea-de-movimento"], {"rdoc-percepcao-outros"})
        self.assertEqual(parents["rdoc-reproduzir-acao-observada-com-demonstracao"], {"rdoc-percepcao-outros"})
        self.assertEqual(len(operational_sources), 7)

    def operational_base(self, catalog):
        return preceding(self.multimethod_base(catalog), review.load(catalog / "ontology-operational-coverage-batch.json"))

    def test_pintrich_context_sources_keep_actions_and_judgments_separate(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-regulacao-da-atividade-e-do-contexto-pintrich.tsv"
        sources = review.load(catalog / "sources/hio-regulacao-da-atividade-e-do-contexto-pintrich-fontes.json")
        batch = review.load(catalog / "ontology-pintrich-context-behavior-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, observations = current_graph(release)
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        for concept, indicator, area, window_start in (
            ("ajustar-esforco-durante-tarefa", "esforco-alterado-entre-etapas-de-estudo", "comportamento", "Durante"),
            ("buscar-auxilio-em-tarefa", "pedido-de-auxilio-executado-em-tarefa", "comportamento", "No ponto"),
            ("monitorar-mudancas-nas-condicoes", "condicoes-antes-e-depois-de-alteracao-percebida", "contexto", "Em torno"),
            ("mudar-ou-renegociar-tarefa", "solicitacao-de-mudanca-na-tarefa-e-desfecho", "contexto", "Do momento"),
            ("avaliar-condicoes-do-contexto", "juizo-do-ambiente-com-criterio-depois", "contexto", "Após"),
        ):
            node, observable = f"pintrich-srl-{concept}", f"hirs116-{indicator}"
            self.assertEqual(parents[node], {f"pintrich-srl-regulacao-do-{area}"})
            self.assertEqual(observations[node], {observable: {sources[0]["id"]}})
            self.assertTrue(guides[observable]["window"].startswith(window_start))

    def test_pintrich_motivation_and_affect_keep_phase_and_evidence_boundaries(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-regulacao-da-motivacao-e-do-afeto-pintrich.tsv"
        batch = review.load(catalog / "ontology-pintrich-motivation-affect-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, observations = current_graph(release)
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        group = "pintrich-srl-regulacao-motivacao-afeto"
        self.assertEqual(parents[group], {"macro-18"})
        for concept, indicator, phase in (
            ("juizo-de-eficacia-pre-tarefa", "acao-de-estudo-que-a-pessoa-espera-realizar-sob-condicoes", "Antes"),
            ("acompanhar-motivacao-afeto", "disposicao-e-afeto-relatados-em-marco-intermediario", "Num marco"),
            ("adaptar-estrategia-para-motivacao-afeto", "objetivo-de-regular-e-ajuste-realizado-durante-estudo", "Da escolha"),
            ("reacao-afetiva-ao-encerrar", "afeto-depois-do-encerramento-com-desfecho-referido", "Após"),
            ("atribuicao-na-reflexao", "explicacao-atribuida-e-apoio-referido-apos-estudo", "Na reflexão"),
        ):
            node = f"pintrich-srl-{concept}"
            observable = f"hirs119-{indicator}"
            self.assertEqual(parents[node], {group})
            self.assertEqual(observations[node], {observable: {"panadero-revisao-srl-2017-pintrich"}})
            self.assertTrue(guides[observable]["window"].startswith(phase))

    def test_bcto_methods_keep_source_hierarchy_and_descriptive_observables(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-metodos-bcto-v20261110.tsv"
        sources = review.load(catalog / "sources/hio-metodos-bcto-v20261110-fontes.json")
        batch = review.load(catalog / "ontology-bcto-methods-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, operational = current_graph(release)
        guide = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        method_class = classes.overrides(sheet)
        with sheet.open(encoding="utf-8", newline="") as stream:
            imported = list(csv.DictReader(stream, delimiter="\t"))
        self.assertEqual(sum(row["kind"] == "subdominio" for row in imported), 6)
        self.assertEqual(sum(row["kind"] == "faceta" for row in imported), 40)
        self.assertEqual(sum(row["kind"] == "indicador" for row in imported), 14)
        for row in imported:
            identifier = row["id"]
            if row["natureza"] == "classe_da_ontologia":
                self.assertTrue(row["source_iri"].endswith("BCIO_" + identifier.removeprefix("bcto-")))
                self.assertEqual(parents[identifier], {row["parent"]})
                expected = "agrupamento" if row["kind"] == "subdominio" else "atividade"
                self.assertEqual(method_class[identifier], (1, expected))
                if row["parent"].startswith("bcto-"):
                    self.assertTrue(row["source_parent_iri"].endswith("BCIO_" + row["parent"].removeprefix("bcto-")))
            else:
                self.assertEqual(row["natureza"], "operacionalizacao_hirs")
                self.assertEqual(operational[row["parent"]][identifier], {sources[0]["id"]})
                self.assertTrue(all(guide[identifier][field].strip() for field in ("method", "context", "window", "limitation")))

    def test_bcto_guidance_and_practice_keep_primary_classes_and_first_observables_separate(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-procedimentos-de-orientacao-e-pratica-bcto.tsv"
        batch = review.load(catalog / "ontology-bcto-guidance-and-practice-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, operational = current_graph(release)
        source = "bcto-hbcp-2026-11-10"
        prefix = "http://humanbehaviourchange.org/ontology/BCIO_"
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        with sheet.open(encoding="utf-8", newline="") as stream:
            rows = {row["id"]: row for row in csv.DictReader(stream, delimiter="\t")}
        class_by_node = classes.overrides(sheet)
        groups = {"007050": "macro-25", "007168": "macro-18", "007239": "macro-09"}
        procedures = {
            "007051": ("007050", "acordo-explicito-sobre-execucao"),
            "007055": ("007050", "amostra-observavel-da-execucao"),
            "007058": ("007050", None),
            "007094": ("007168", "repeticao-recomendada-para-execucao"),
            "007099": ("007168", "conduta-recomendada-em-contexto-semelhante"),
            "007138": ("007239", "convite-ao-ensaio-imaginado-de-execucao"),
            "007139": ("007239", "convite-a-relembrar-execucao-anterior"),
        }
        self.assertEqual({node["id"] for node in batch["nodes"]}, rows.keys())
        self.assertEqual(len(rows), 16)
        for code, macro in groups.items():
            identifier = f"bcto-{code}"
            self.assertEqual(class_by_node[identifier], (1, "agrupamento"))
            self.assertEqual(rows[identifier]["source_iri"], prefix + code)
            self.assertEqual(rows[identifier]["source_parent_iri"], prefix + "033000")
            self.assertEqual(parents[identifier], {macro})
            self.assertFalse(operational.get(identifier))
        for code, (parent, observable) in procedures.items():
            identifier = f"bcto-{code}"
            self.assertEqual(class_by_node[identifier], (1, "atividade"))
            self.assertEqual(rows[identifier]["source_iri"], prefix + code)
            self.assertEqual(rows[identifier]["source_parent_iri"], prefix + parent)
            self.assertEqual(parents[identifier], {f"bcto-{parent}"})
            if observable is None:
                self.assertFalse(operational.get(identifier))
                continue
            indicator = f"hirs198-{observable}"
            self.assertEqual(class_by_node[indicator], (1, "indicador"))
            self.assertEqual(rows[indicator]["source_iri"], "-")
            self.assertEqual(rows[indicator]["source_parent_iri"], prefix + code)
            self.assertEqual(operational[identifier], {indicator: {source}})
            self.assertEqual(guides[indicator]["method"], rows[indicator]["operationalization"])
            self.assertIn("fictíci", guides[indicator]["context"].lower())
            for condition in ("ausência", "recusa"):
                self.assertIn(condition, guides[indicator]["limitation"])

    def test_bcto_contextual_referents_keep_distinct_documentary_operations(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-referentes-e-pistas-bcto.tsv"
        batch = review.load(catalog / "ontology-bcto-situated-referents-and-cues-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        current, parents, operational = current_graph(release)
        _, _, previous = current_graph(base)
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        source = "bcto-hbcp-2026-11-10"
        prefix = "http://humanbehaviourchange.org/ontology/BCIO_"
        with sheet.open(encoding="utf-8", newline="") as stream:
            rows = {row["id"]: row for row in csv.DictReader(stream, delimiter="\t")}
        group_parents = {
            "007062": ("macro-22", "033000"), "007072": ("macro-26", "033000"),
            "007079": ("macro-38", "007090"), "007173": ("macro-38", "033000"),
        }
        procedure_parents = {
            "007069": "007062", "007070": "007062", "007073": "007072", "007074": "007072",
            "050990": "007072", "051019": "007072", "007080": "007079", "007081": "007079",
            "007174": "007173",
        }
        self.assertEqual(len(rows), 22)
        self.assertNotIn("bcto-007023", current)
        self.assertNotIn("bcto-007027", current)
        self.assertIn("hirs172-conteudo-e-momento-da-devolutiva-da-execucao", current)
        for code, (macro, parent_iri) in group_parents.items():
            identifier = f"bcto-{code}"
            self.assertEqual(parents[identifier], {macro})
            self.assertEqual(rows[identifier]["source_parent_iri"], prefix + parent_iri)
            self.assertFalse(operational.get(identifier))
        operations = set()
        for code, parent in procedure_parents.items():
            identifier = f"bcto-{code}"
            self.assertFalse(previous.get(identifier))
            self.assertEqual(parents[identifier], {f"bcto-{parent}"})
            self.assertEqual(rows[identifier]["source_iri"], prefix + code)
            self.assertEqual(rows[identifier]["source_parent_iri"], prefix + parent)
            self.assertEqual(rows[identifier]["class"], "atividade")
            self.assertEqual(len(operational[identifier]), 1)
            indicator, sources = next(iter(operational[identifier].items()))
            self.assertEqual(sources, {source})
            self.assertEqual(rows[indicator]["source_parent_iri"], prefix + code)
            guide = guides[indicator]
            self.assertEqual(guide["method"], rows[indicator]["operationalization"])
            self.assertIn("recusa", guide["limitation"])
            operations.add(guide["method"])
        self.assertEqual(len(operations), len(procedure_parents))

    def test_piaac_task_conditions_replay_as_context_and_documentary_observables(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-condicoes-documentais-piaac-c2.tsv"
        batch = review.load(catalog / "ontology-piaac-adaptive-task-contexts-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(base["sources"], release["sources"])
        source = "ocde-piaac-c2-2021-problema"
        self.assertIn("851a0285923d56548516bdbf6ab4ba16d44ec6a0d04593a2c4b697a0f1e291a5",
                      next(row["citation"] for row in base["sources"] if row["id"] == source))
        old_nodes, _, old_operational = current_graph(base)
        nodes, parents, operational = current_graph(release)
        self.assertEqual({key: nodes[key] for key in old_nodes}, old_nodes)
        self.assertEqual(len(operational) - len(old_operational), 9)
        self.assertEqual({edge["predicate"] for edge in batch["relations"]}, {"parte_de", "operacionaliza"})
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        classes_by_node = classes.overrides(sheet)
        with sheet.open(encoding="utf-8", newline="") as stream:
            rows = {row["id"]: row for row in csv.DictReader(stream, delimiter="\t")}
        groups = {"1": "configuracao-documental", "2": "dinamica-documental", "3": "ambiente-informacional-documental"}
        for name in groups.values():
            identifier = f"piaac-c2-{name}"
            self.assertEqual(parents[identifier], {"macro-21"})
            self.assertFalse(operational.get(identifier))
            self.assertEqual(classes_by_node[identifier], (1, "agrupamento"))
        pairs = {
            "1a": "elementos-relacoes-operacoes", "1b": "operadores-acessiveis", "1c": "interdependencia-de-elementos",
            "1d": "metas-paralelas", "2a": "alteracao-e-relevancia", "2c": "frequencia-de-alteracoes",
            "2d": "impasse-de-plano", "3b": "proporcao-informacao-irrelevante", "3d": "fontes-disponiveis",
        }
        self.assertEqual(len(rows), 21)
        methods = set()
        for code, suffix in pairs.items():
            target, indicator = f"piaac-c2-tarefa-{suffix}", f"hirs200-piaac-{suffix}"
            self.assertEqual(parents[target], {"piaac-c2-" + groups[code[0]]})
            self.assertEqual(operational[target], {indicator: {source}})
            self.assertEqual(classes_by_node[target], (1, "contexto"))
            self.assertEqual(classes_by_node[indicator], (1, "indicador"))
            self.assertEqual(rows[target]["source_descriptor"], code)
            self.assertEqual(rows[indicator]["source_descriptor"], code)
            negative = rows[indicator]["case_negative"]
            self.assertIn(negative, guides[indicator]["limitation"])
            self.assertIn("omissão e recusa", guides[indicator]["limitation"])
            self.assertEqual(guides[indicator]["method"], rows[indicator]["operationalization"])
            methods.add(guides[indicator]["method"])
        self.assertEqual(len(methods), 9)

    def test_bcio_moa_referents_keep_goals_motives_and_contexts_distinct(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-referentes-bcio-moa-v20261110.tsv"
        sources = review.load(catalog / "sources/hio-referentes-bcio-moa-v20261110-fontes.json")
        batch = review.load(catalog / "ontology-bcio-moa-referents-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        classes_by_id = classes.overrides(sheet)
        self.assertEqual(classes_by_id["bcio-moa-050787"], (1, "contexto"))
        self.assertEqual(classes_by_id["bcio-moa-050574"], (1, "faceta"))
        self.assertEqual(classes_by_id["bcio-moa-050947"], (1, "faceta"))
        nodes, parents, operational = current_graph(release)
        for identifier in ("comb21-automatica", "comb21-reflexiva", "sdt-regulacoes-externa"):
            self.assertIn(identifier, nodes)
        for identifier in ("bcio-moa-006134", "bcio-moa-050318", "bcio-moa-006307"):
            self.assertNotIn(identifier, nodes)
        for identifier, parent, indicator in (
            ("050574", "006049", "meta-documentada-sem-busca-no-periodo"),
            ("050947", "006133", "posicao-contraria-a-aprovacao-esperada-motivo"),
            ("050787", "006001", "condicao-de-apoio-contextual-percebida-e-disponibilidade"),
        ):
            node = f"bcio-moa-{identifier}"
            self.assertEqual(parents[node], {f"bcio-moa-{parent}"})
            self.assertEqual(operational[node], {f"hirs121-{indicator}": {sources[0]["id"]}})
        self.assertTrue({edge["predicate"] for edge in batch["relations"]} <= {"parte_de", "operacionaliza", "sobrepoe"})

    def test_bcio_moa_beliefs_keep_consequence_plausibility_and_capability_distinct(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-crencas-de-consequencia-e-capacidade-bcio.tsv"
        batch = review.load(catalog / "ontology-bcio-moa-beliefs-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, observations = current_graph(release)
        mapping = classes.overrides(sheet)
        source = "bcio-moa-hbcp-2026-11-10"
        for code, group, suffix in (
            ("006020", "006019", "mudanca-social-esperada-de-uma-acao"),
            ("006033", "006019", "intervalo-esperado-ate-consequencia"),
            ("050221", "006024", "plausibilidade-de-mudanca-social-fixada"),
            ("006044", "006154", "capacidade-declarada-na-presenca-de-barreira-ou-apoio"),
            ("050584", "006154", "capacidade-declarada-para-retomar-apos-uma-lacuna"),
        ):
            node = f"bcio-moa-{code}"
            self.assertEqual(mapping[node], (1, "crenca"))
            self.assertEqual(parents[node], {f"bcio-moa-{group}"})
            self.assertEqual(observations[node], {f"hirs131-{suffix}": {source}})
        for code in ("050219", "050604", "006025", "050594"):
            self.assertFalse(observations.get(f"bcio-moa-{code}"))
        self.assertTrue({edge["predicate"] for edge in batch["relations"]} <= {"parte_de", "operacionaliza", "sobrepoe"})

    def test_ab5c_situated_observations_fill_facet_gaps_with_one_unique_referent(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-indicadores-observacionais-em-facetas-ab5c.tsv"
        batch = review.load(catalog / "ontology-ab5c-situated-gaps-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        nodes, parents, previous = current_graph(base)
        _, _, current = current_graph(release)
        methods = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        self.assertEqual(len(batch["nodes"]), 14)
        self.assertEqual(len(batch["relations"]), 14)
        for edge in batch["relations"]:
            target = edge["to"]["id"]
            indicator = edge["from"]["id"]
            self.assertEqual(nodes[target]["kind"], "faceta")
            self.assertEqual(len(parents[target]), 1)
            self.assertFalse(previous.get(target))
            self.assertEqual(current[target], {indicator: {"ipip-ab5c-preliminar"}})
            self.assertTrue(all(methods[indicator][field].strip() for field in ("method", "context", "window", "limitation")))

    def test_piaac_operations_preserve_chapter_and_scope_boundaries(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-competencias-adultas-piaac-c2.tsv"
        sources = review.load(catalog / "sources/hio-competencias-adultas-piaac-c2-fontes.json")
        batch = review.load(catalog / "ontology-piaac-adult-skills-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual({item["locator"].split("#")[1] for item in sources},
                         {"section-d1e5474", "section-d1e11731", "chapter-d1e20777"})
        self.assertTrue(all("10.1787/4bc2342d-en" in item["citation"] for item in sources))
        self.assertEqual(sum(node["kind"] == "faceta" for node in batch["nodes"]), 21)
        self.assertEqual(sum(node["kind"] == "indicador" for node in batch["nodes"]), 18)
        _, parents, observed = current_graph(release)
        self.assertEqual(parents["piaac-c2-leitura"], {"macro-24"})
        self.assertEqual(parents["piaac-c2-numeracia"], {"macro-20"})
        self.assertEqual(parents["piaac-c2-problema"], {"macro-21"})
        self.assertEqual(parents["piaac-c2-metacognicao"], {"macro-14"})
        for suffix in ("problema-recuperacao-de-conhecimento",
                       "metacognicao-meta-delimitada", "metacognicao-reflexao-entre-instancias"):
            self.assertFalse(observed.get(f"piaac-c2-{suffix}"))
        self.assertEqual(observed["piaac-c2-metacognicao-ajuste-ante-a-mudanca"],
                         {"hirs134-piaac-metacognicao-ajuste-ante-a-mudanca": {"ocde-piaac-c2-2021-problema"}})

    def test_mfoem_situated_affect_distinguishes_state_and_causal_attribution(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-avaliacoes-e-afetos-situados-mfoem.tsv"
        batch = review.load(catalog / "ontology-mfoem-situated-affects-and-appraisal-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        mapping = classes.overrides(sheet)
        _, parents, observations = current_graph(release)
        self.assertEqual(parents["obo-mfoem-000019"], {"obo-mfoem-000001"})
        self.assertEqual(parents["obo-mfoem-000077"], {"obo-mfoem-000075"})
        self.assertEqual(mapping["obo-mfoem-000041"], (1, "estado"))
        self.assertEqual(mapping["obo-mfoem-000077"], (1, "crenca"))
        source = "obo-mfoem-2025-07-31"
        self.assertEqual(observations["obo-mfoem-000077"],
                         {"hirs139-acaso-citado-e-informacao-que-falta": {source}})
        for code in ("000021", "000022", "000023", "000053", "000055", "000081", "000191", "000192"):
            self.assertFalse(observations.get(f"obo-mfoem-{code}"))
        self.assertTrue({edge["predicate"] for edge in batch["relations"]} <= {"parte_de", "operacionaliza", "sobrepoe"})

    def test_mf_processes_and_dispositions_preserve_observational_limits(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-processos-e-disposicoes-na-ontologia-mf.tsv"
        batch = review.load(catalog / "ontology-mf-processes-and-dispositions-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, observations = current_graph(release)
        self.assertEqual(parents["obo-mf-0000002"], {"obo-mf-0000020"})
        self.assertEqual(parents["obo-mf-0000070"], {"obo-mf-0000033"})
        mapping = classes.overrides(sheet)
        self.assertEqual(mapping["obo-mf-0000058"], (1, "relacao"))
        self.assertEqual(mapping["obo-mf-0000069"], (1, "condicao_funcional"))
        for code in ("0000058", "0000069", "0000070", "0000076"):
            self.assertFalse(observations.get(f"obo-mf-{code}"))
        self.assertEqual(sum(node["kind"] == "indicador" for node in batch["nodes"]), 14)
        self.assertTrue({edge["predicate"] for edge in batch["relations"]} <= {"parte_de", "operacionaliza", "sobrepoe"})

    def test_situated_atq_and_creativity_indicators_reuse_existing_targets(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-sinais-situados-de-atencao-criatividade-e-afeto.tsv"
        batch = review.load(catalog / "ontology-atq-and-creativity-observations-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertFalse(batch["sources"])
        self.assertEqual({node["kind"] for node in batch["nodes"]}, {"indicador"})
        self.assertEqual({edge["predicate"] for edge in batch["relations"]}, {"operacionaliza"})
        self.assertEqual(len({edge["to"]["id"] for edge in batch["relations"]}), 11)
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        with sheet.open(encoding="utf-8", newline="") as stream:
            for row in csv.DictReader(stream, delimiter="\t"):
                self.assertEqual(guides[row["id"]], {key: row[key] for key in ("method", "context", "window", "limitation")})

    def test_cognitive_atlas_selection_preserves_provenance_and_observation_limits(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-cognitive-atlas-processos.tsv"
        sources = review.load(catalog / "sources/hio-cognitive-atlas-processos-fontes.json")
        batch = review.load(catalog / "ontology-cognitive-atlas-processes-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        with sheet.open(encoding="utf-8", newline="") as stream:
            rows = list(csv.DictReader(stream, delimiter="\t"))
        terms = {row["source_concept_id"]: row for row in rows if row["natureza"] == "conceito_indexado"}
        self.assertEqual(len(terms), 17)
        self.assertTrue(all(key.startswith("trm_") for key in terms))
        _, _, observations = current_graph(release)
        for key in ("trm_4a3fd79d0b972", "trm_500d8626d0770", "trm_4fea25630ffb5"):
            self.assertFalse(observations.get(terms[key]["id"]))
        mechanisms = {edge["predicate"] for edge in batch["relations"]}
        self.assertEqual(mechanisms, {"parte_de", "operacionaliza", "sobrepoe"})
        self.assertEqual(sum(edge["predicate"] == "operacionaliza" for edge in batch["relations"]), 11)

    def test_narrative_reconciliation_keeps_versions_and_direct_indicators_distinct(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-regulacao-apoio-e-contexto-narrativo.tsv"
        batch = review.load(catalog / "ontology-situated-regulation-and-narrative-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        new_indicators = classes.batch(base, sheet, [], batch["release"])
        narrative = batch["relations"][len(new_indicators["relations"]):]
        self.assertEqual(new_indicators, batch | {"relations": batch["relations"][:-3]})
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(current_graph(release), current_graph(review.expand_batch(base, new_indicators)))
        self.assertEqual([(edge["from"]["id"], edge["to"]["id"], edge["predicate"]) for edge in narrative], [
            ("narrativa-identidade-contaminacao", "ni-contaminacao", "equivalencia_candidata"),
            ("narrativa-identidade-redencao", "ni-redencao", "sobrepoe"),
            ("narrativa-identidade-significado", "ni-significado", "sobrepoe"),
        ])
        self.assertTrue(all(edge["source_ids"] == ["mcadams-mclean-2013"] for edge in narrative))

    def test_cognitive_atlas_followup_keeps_causal_and_theoretical_claims_bounded(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-cognitive-atlas-memoria-linguagem-e-aprendizagem.tsv"
        batch = review.load(catalog / "ontology-cognitive-atlas-memory-and-language-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, _, observations = current_graph(release)
        self.assertEqual(set(observations["cogatlas-trm-4a3fd79d0adab"]),
                         {"hirs144-intrusao-de-material-anterior-na-recordacao"})
        self.assertEqual(set(observations["cogatlas-trm-4a3fd79d0afab"]),
                         {"hirs144-recordacao-apos-material-posterior"})
        for theoretical in ("trm-4a3fd79d0b2b4", "trm-4a3fd79d0ac61", "trm-4a3fd79d0b779"):
            self.assertFalse(observations.get(f"cogatlas-{theoretical}"))
        self.assertEqual(sum(node["kind"] == "faceta" for node in batch["nodes"]), 19)
        self.assertEqual(sum(edge["predicate"] == "operacionaliza" for edge in batch["relations"]), 13)
        self.assertTrue({edge["predicate"] for edge in batch["relations"]} <= {"parte_de", "operacionaliza", "sobrepoe"})

    def test_complementary_observations_preserve_own_indicator_and_consent(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-artefatos-e-observacao-complementar.tsv"
        batch = review.load(catalog / "ontology-complementary-artifact-observations-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        _, _, old_observations = current_graph(base)
        _, _, observations = current_graph(release)
        activities = {row["protocol"]["atlas_node"]: row
                      for row in review.load(catalog / "hmaa-protocols.json")["activities"]}
        for edge in batch["relations"]:
            target, new_key = edge["to"]["id"], edge["from"]["id"]
            self.assertEqual(set(observations[target]), {*old_observations[target], new_key})
            old_key, = old_observations[target]
            self.assertEqual((activities[old_key]["method"], activities[new_key]["method"]), ("reflexao", "observacao"))
            self.assertNotEqual(activities[old_key]["protocol"]["consent"], activities[new_key]["protocol"]["consent"])

    def test_bcio_distinguishes_capability_occurrence_and_attributed_consequence(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-autorregulacao-metas-e-papeis-bcio.tsv"
        batch = review.load(catalog / "ontology-bcio-regulation-goals-and-roles-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        curated = classes.overrides(sheet)
        _, parents, observations = current_graph(release)
        for code in ("006006", "006007", "006008", "006134"):
            self.assertFalse(observations.get(f"bcio-moa-{code}"))
        self.assertEqual(parents["bcio-moa-006104"], {"bcio-moa-006103"})
        self.assertEqual(parents["bcio-moa-006021"], {"bcio-moa-050217"})
        self.assertEqual(curated["bcio-moa-006140"], (1, "crenca"))
        self.assertEqual(curated["bcio-moa-006082"], (1, "contexto"))
        self.assertNotEqual(observations["bcio-moa-006114"], observations["bcio-moa-006096"])
        self.assertEqual(sum(edge["predicate"] == "operacionaliza" for edge in batch["relations"]), 11)

    def test_tci_r_catalogues_documented_facets_with_descriptive_observations(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-tci-r-facetas-e-observaveis.tsv"
        sources = review.load(catalog / "sources/hio-tci-r-facetas-fontes.json")
        batch = review.load(catalog / "ontology-tci-r-facets-and-observations-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        with sheet.open(encoding="utf-8", newline="") as stream:
            rows = list(csv.DictReader(stream, delimiter="\t"))
        codes = {row["source_code"] for row in rows if row["natureza"] == "faceta_identificada_na_edicao"}
        limits = {"NS":4, "HA":4, "RD":4, "PS":4, "SD":5, "CO":5, "ST":3}
        self.assertEqual(codes, {f"{prefix}{item}" for prefix, limit in limits.items() for item in range(1, limit + 1)})
        self.assertEqual(sum(edge["predicate"] == "operacionaliza" for edge in batch["relations"]), 12)
        for row in review.load(catalog / "hmaa-protocols.json")["activities"]:
            if row["protocol"]["atlas_node"].startswith("hirs147-"):
                self.assertEqual(row["eligibility"], "protocolo_descritivo_original")

    def test_mpq_bf_preserves_facet_identifiers_and_only_candidate_relationships(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-mpq-bf-facetas-e-observaveis.tsv"
        sources = review.load(catalog / "sources/hio-mpq-bf-facetas-fontes.json")
        batch = review.load(catalog / "ontology-mpq-bf-documented-facets-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        with sheet.open(encoding="utf-8", newline="") as stream:
            rows = list(csv.DictReader(stream, delimiter="\t"))
        facets = {row["source_code"]: row["id"] for row in rows if row["natureza"] == "faceta_identificada_na_edicao"}
        self.assertEqual(set(facets), {"SP", "SR", "CON", "SC", "HA", "ABS", "AG"})
        direct = [edge["to"]["id"] for edge in batch["relations"] if edge["predicate"] == "operacionaliza"]
        self.assertCountEqual(direct, facets.values())
        self.assertEqual({edge["predicate"] for edge in batch["relations"]}, {"parte_de", "sobrepoe", "operacionaliza"})

    def test_identity_reconsideration_separates_declared_option_from_change_record(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-inferencia-tempo-e-compromisso.tsv"
        sources = review.load(catalog / "sources/hio-inferencia-tempo-e-compromisso-fontes.json")
        batch = review.load(catalog / "ontology-inference-time-and-identity-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, _, observations = current_graph(release)
        pair = observations["crocetti-reconsideracao-de-compromisso"]
        self.assertEqual(set(pair), {
            "hirs149-alternativa-para-compromisso-vigente", "hirs149-continuidade-ou-substituicao-entre-ocasioes",
        })
        activities = review.load(catalog / "hmaa-protocols.json")["activities"]
        chosen = {row["protocol"]["atlas_node"]: row for row in activities if row["protocol"]["atlas_node"] in pair}
        self.assertEqual({row["method"] for row in chosen.values()}, {"observacao", "reflexao"})
        self.assertEqual(len({row["protocol"]["consent"] for row in chosen.values()}), 2)
        self.assertEqual({edge["predicate"] for edge in batch["relations"]}, {"parte_de", "sobrepoe", "operacionaliza"})

    def test_mfoem_affective_referents_keep_documentary_and_declared_records_separate(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-mfoem-afetos-e-referentes.tsv"
        batch = review.load(catalog / "ontology-situated-affect-and-appraisal-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, _, observations = current_graph(release)
        self.assertEqual(set(observations["obo-mfoem-000032"]),
                         {"hirs150-expectativa-documentada-e-desfecho-divergente"})
        self.assertFalse(observations.get("obo-mfoem-000007"))
        self.assertFalse(observations.get("obo-mfoem-000009"))
        self.assertEqual(sum(edge["predicate"] == "operacionaliza" for edge in batch["relations"]), 13)
        variants = review.load(catalog / "hmaa-guide-family.json")["variants"]
        matched = next(row for row in variants if row["id"] == "conferir_desfecho_com_previsao_escrita")
        self.assertEqual(matched["method"], "observacao")
        self.assertEqual(matched["prompts"][-1]["observable"], "Valência declarada ou omissão")

    def test_eros_keeps_target_and_direction_separate_from_recorded_outcome(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-eros-alvo-e-direcao.tsv"
        sources = review.load(catalog / "sources/hio-eros-alvo-e-direcao-fontes.json")
        batch = review.load(catalog / "ontology-eros-target-and-direction-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        with sheet.open(encoding="utf-8", newline="") as stream:
            rows = list(csv.DictReader(stream, delimiter="\t"))
        self.assertEqual({row["facet_key"] for row in rows if row["natureza"] == "dimensao_do_modelo"}, {
            "intrinsic_affect_improving", "intrinsic_affect_worsening", "extrinsic_affect_improving", "extrinsic_affect_worsening",
        })
        guides = review.load(catalog / "hmaa-guide-family.json")["variants"]
        active = {row["characteristic"]["id"] for row in guides if row["indicator"]["id"].startswith("hirs151-")}
        self.assertEqual(active, {"eros-melhora-afetiva-propria", "eros-melhora-afetiva-alheia", "ierq-buscar-conforto"})
        dossiers = review.load(catalog / "sire.json")["dossiers"]
        eros = [row for row in dossiers if row["id"].startswith("eros-")]
        self.assertEqual(len(eros), 2)
        self.assertTrue(all(row["fields"]["application"]["status"] == "restrito" for row in eros))
        self.assertTrue(all(row["fields"]["pt_br"]["status"] == "pendente" for row in eros))

    def test_maia2_separates_rights_and_interoceptive_records_from_application(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-maia2-dimensoes-e-observaveis.tsv"
        sources = review.load(catalog / "sources/hio-maia2-dimensoes-fontes.json")
        batch = review.load(catalog / "ontology-maia2-interoceptive-experience-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        with sheet.open(encoding="utf-8", newline="") as stream:
            rows = list(csv.DictReader(stream, delimiter="\t"))
        self.assertEqual({row["facet_key"] for row in rows if row["natureza"] == "dimensao_do_modelo"}, {
            "Noticing", "Not-Distracting", "Not-Worrying", "Attention Regulation",
            "Emotional Awareness", "Self-Regulation", "Body Listening", "Trusting",
        })
        self.assertEqual(sum(edge["predicate"] == "operacionaliza" for edge in batch["relations"]), 8)
        dossiers = review.load(catalog / "sire.json")["dossiers"]
        fields = next(row["fields"] for row in dossiers if row["id"] == "maia2-en-2018")
        self.assertEqual(fields["reproduction"]["status"], "confirmado")
        self.assertEqual(fields["application"]["status"], "restrito")
        self.assertEqual(fields["pt_br"]["status"], "pendente")

    def test_bcio_appraisal_distinguishes_source_credibility_from_verified_content(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-julgamentos-para-agir-e-comunicar-bcio.tsv"
        batch = review.load(catalog / "ontology-bcio-action-message-and-risk-appraisals-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, _, observations = current_graph(release)
        self.assertEqual(set(observations["bcio-moa-006142"]),
                         {"hirs153-origem-da-mensagem-e-indicio-de-credibilidade"})
        self.assertEqual(set(observations["bcio-moa-006143"]),
                         {"hirs153-alegacao-e-fonte-de-verificacao-posterior"})
        self.assertFalse(observations.get("bcio-moa-006305"))
        self.assertEqual(sum(edge["predicate"] == "operacionaliza" for edge in batch["relations"]), 18)

    def test_csip_sectors_and_brazilian_edition_keep_observations_and_application_separate(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-csip-setores-e-observaveis.tsv"
        sources = review.load(catalog / "sources/hio-csip-setores-fontes.json")
        batch = review.load(catalog / "ontology-csip-interpersonal-difficulty-sectors-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        with sheet.open(encoding="utf-8", newline="") as stream:
            rows = list(csv.DictReader(stream, delimiter="\t"))
        self.assertEqual({row["source_code"] for row in rows if row["natureza"] == "setor_documentado"},
                         {"PA", "BC", "DE", "FG", "HI", "JK", "LM", "NO"})
        self.assertEqual(sum(edge["predicate"] == "operacionaliza" for edge in batch["relations"]), 8)
        dossiers = review.load(catalog / "sire.json")["dossiers"]
        brazilian = next(row["fields"] for row in dossiers if row["id"] == "csip-ptbr-2023")
        self.assertEqual(brazilian["pt_br"]["status"], "confirmado")
        self.assertEqual(brazilian["reproduction"]["status"], "pendente")
        self.assertEqual(brazilian["application"]["status"], "restrito")

    def test_bis11_keeps_original_and_brazilian_factor_structures_distinct(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-bis11-modelos-e-observaveis.tsv"
        sources = review.load(catalog / "sources/hio-bis11-modelos-fontes.json")
        batch = review.load(catalog / "ontology-bis11-edition-specific-factor-structures-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        with sheet.open(encoding="utf-8", newline="") as stream:
            rows = list(csv.DictReader(stream, delimiter="\t"))
        dimensions = [row for row in rows if row["natureza"] == "dimensao_documentada"]
        self.assertEqual(sum(row["parent"] == "bis11-recorte-original" for row in dimensions), 3)
        self.assertEqual(sum(row["parent"] == "bis11-analise-brasileira" for row in dimensions), 2)
        self.assertEqual(sum(row["natureza"] == "faceta_documentada" for row in rows), 6)
        dossiers = review.load(catalog / "sire.json")["dossiers"]
        br = next(row for row in dossiers if row["id"] == "bis11-ptbr-adultos-2015")
        self.assertEqual(br["fields"]["application"]["status"], "restrito")
        self.assertIn("10.1590/1516-4446-2019-0002", {ref["doi"] for ref in br["references"]})

    def test_social_identity_preserves_hierarchy_and_candidate_overlaps(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-identificacao-e-autoestima-grupais.tsv"
        sources = review.load(catalog / "sources/hio-identificacao-e-autoestima-grupais-fontes.json")
        batch = review.load(catalog / "ontology-social-identity-distinct-evaluations-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        generated = classes.batch(base, sheet, sources, batch["release"])
        self.assertEqual(generated["nodes"], batch["nodes"])
        self.assertEqual(generated["relations"], batch["relations"][:-5])
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual({(edge["from"]["id"], edge["to"]["id"]) for edge in batch["relations"][-5:]}, {
            ("grupo-autodefinicao", "leach-autodefinicao-nivel-grupal"),
            ("grupo-homogeneidade", "leach-autodefinicao-nivel-grupal"),
            ("grupo-solidariedade", "leach-investimento-nivel-grupal"),
            ("grupo-satisfacao", "leach-investimento-nivel-grupal"),
            ("grupo-centralidade", "leach-investimento-nivel-grupal"),
        })
        self.assertTrue(all(edge["predicate"] == "parte_de" for edge in batch["relations"][-5:]))
        self.assertTrue(any(edge["predicate"] == "sobrepoe"
                            and edge["from"]["id"] == "cse-importancia-para-identidade"
                            and edge["to"]["id"] == "grupo-centralidade" for edge in batch["relations"]))
        _, _, observations = current_graph(release)
        self.assertEqual(set(observations["cse-avaliacao-como-integrante"]),
                         {"hirs156-autoavaliacao-do-papel-em-episodio"})
        self.assertEqual(set(observations["cse-estima-publica-percebida"]),
                         {"hirs156-expectativa-sobre-avaliacao-externa"})
        self.assertNotIn("cse-importancia-para-identidade", observations)

    def test_ders_preserves_conceptual_observations_and_distinguishes_editions(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-ders-edicoes-e-episodios.tsv"
        sources = review.load(catalog / "sources/hio-ders-edicoes-e-episodios-fontes.json")
        batch = review.load(catalog / "ontology-ders-edition-specific-facets-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        awareness = "ders-dificuldade-de-consciencia"
        records = {entry["id"]: set(entry["construct_ids"])
                   for entry in review.load(catalog / "curation.json")["candidates"]}
        for suffix in ("-en-gratz-2004", "-ptbr-miguel-2017"):
            self.assertIn(awareness, records["ders-36" + suffix])
        for key in ("ders-16-bjureberg-2016", "ders-16-ptbr-miguel-2017"):
            self.assertEqual(records[key], records["ders-36-en-gratz-2004"] - {awareness})
        self.assertFalse(any(edge["predicate"] == "operacionaliza"
                             and edge["to"]["id"] == awareness for edge in batch["relations"]))
        extra = [item for item in review.load(catalog / "sire.json")["dossiers"] if item["id"].startswith("ders-")]
        self.assertEqual(len(extra), 5)
        self.assertTrue(all(item["fields"]["application"]["status"] == "restrito" for item in extra))

    def test_motivational_orientations_and_repetition_keep_levels_and_operations(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-orientacoes-motivacionais-e-perseveracao.tsv"
        sources = review.load(catalog / "sources/hio-orientacoes-motivacionais-e-perseveracao-fontes.json")
        batch = review.load(catalog / "ontology-motivational-orientations-and-repetition-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, operations = current_graph(release)
        factors = {name for name, scopes in parents.items() if "ptq-pensamento-negativo-repetitivo" in scopes}
        self.assertEqual(factors, {"ptq-qualidades-centrais", "ptq-pouco-produtivo-percebido", "ptq-ocupacao-mental-percebida"})
        self.assertNotIn("ptq-pensamento-negativo-repetitivo", operations)
        self.assertEqual(set(operations["ptq-intrusividade"]), {"hirs158-inicio-procurado-ou-espontaneo"})
        self.assertEqual(set(operations["ptq-repetitividade"]), {"hirs158-retomadas-de-um-assunto-na-janela"})
        orientations = {name for name, scopes in parents.items() if "gcos-orientacoes-causalidade" in scopes}
        self.assertEqual(orientations, {"gcos-orientacao-autonoma", "gcos-orientacao-controlada", "gcos-orientacao-impessoal"})
        entries = [x for x in review.load(catalog / "sire.json")["dossiers"] if x["id"].startswith(("gcos-", "ptq-"))]
        self.assertEqual(len(entries), 3)
        self.assertTrue(all(x["fields"]["application"]["status"] == "restrito" for x in entries))

    def test_reading_and_writing_keep_distinct_operations_and_orientation_references(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-observaveis-leitura-escrita-e-orientacao.tsv"
        batch = review.load(catalog / "ontology-reading-writing-and-orientation-observables-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, observations = current_graph(release)
        expected = {
            "chc21-glr-recuperar-fo": "respostas-distintas-em-janela-conhecida",
            "chc21-grw-rd": "releituras-em-formas-inventadas",
            "chc21-grw-sg": "grafia-previa-e-fonte-de-revisao",
            "chc21-grw-wa": "elementos-planejados-e-incluidos-no-texto",
            "chc21-grw-ws": "unidades-escritas-em-intervalo-registrado",
        }
        for target, detail in expected.items():
            self.assertEqual(observations[target], {f"hirs159-{detail}": {"mcgrew-chc-codebook-2014"}})
        self.assertEqual(parents["obo-mf-0000009"], {"mf-referenciais-de-orientacao-visual"})
        self.assertEqual(observations["obo-mf-0000009"], {
            "hirs159-orientacao-com-dois-referenciais": {"obo-mf-2025-07-08"},
        })
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        self.assertIn("borda da mesa", guides["hirs159-orientacao-com-dois-referenciais"]["context"])
        self.assertIn("meio de escrita", guides["hirs159-unidades-escritas-em-intervalo-registrado"]["limitation"])

    def test_mfoem_observations_distinguish_mood_episode_and_referent(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-humor-e-referentes-de-experiencia-mfoem.tsv"
        batch = review.load(catalog / "ontology-mfoem-mood-social-and-sensation-observables-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, _, observations = current_graph(release)
        pairs = {
            "000038": "prazer-referido-a-contato-e-acao",
            "000111": "inquietacao-e-acao-realizada",
            "000114": "calma-e-condicao-de-movimento",
            "000198": "bem-estar-geral-e-episodio-localizado",
            "000216": "desalento-ao-longo-de-janela",
            "000122": "local-e-momento-de-sensacao-estomacal",
        }
        for code, detail in pairs.items():
            self.assertEqual(observations[f"obo-mfoem-{code}"], {f"hirs160-{detail}": {"obo-mfoem-2025-07-31"}})
        self.assertTrue(all(row["kind"] == "indicador" for row in batch["nodes"]))
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        self.assertIn("coexistir", guides["hirs160-calma-e-condicao-de-movimento"]["limitation"])
        self.assertIn("compartilhar origem", guides["hirs160-bem-estar-geral-e-episodio-localizado"]["limitation"])

    def test_mfoem_visible_behavior_keeps_emotion_unassigned(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-expressao-movimento-e-fala-mfoem.tsv"
        batch = review.load(catalog / "ontology-mfoem-observable-expression-and-movement-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        links = [edge for edge in batch["relations"] if edge["predicate"] == "operacionaliza"]
        paths = review.load(catalog / "ontology-scientific-classes.json")["nodes"]
        self.assertEqual(len(links), 8)
        self.assertEqual(len({edge["to"]["id"] for edge in links}), 8)
        self.assertTrue(all(paths[edge["to"]["id"]]["class"] == "comportamento" for edge in links))
        fields = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        self.assertIn("emoção", fields["hirs161-sorriso-visivel-e-fronteiras-do-trecho"]["limitation"])
        self.assertIn("áudio inacessível", fields["hirs161-trecho-audivel-sem-enunciado"]["limitation"])

    def test_rdoc_cognitive_behavior_keeps_episode_reports_and_responses_distinct(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-observacoes-cognitivas-rdoc-behavior.tsv"
        sources = review.load(catalog / "sources/hio-observacoes-cognitivas-rdoc-behavior-fontes.json")
        batch = review.load(catalog / "ontology-rdoc-cognitive-behavior-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual({source["locator"].rsplit("#", 1)[-1] for source in sources},
                         {"behavior_200", "behavior_205", "behavior_282"})
        _, parents, observations = current_graph(release)
        classifications = classes.overrides(sheet)
        self.assertEqual(classifications["rdoc-atencao-lapso-percebido-na-tarefa"], (1, "estado"))
        self.assertEqual(classifications["rdoc-atencao-continuidade-de-deteccao"], (1, "comportamento"))
        for node, target, indicator in (
            ("rdoc-atencao-continuidade-de-deteccao", "rdoc21-atencao", "hirs122-respostas-a-alvos-e-ausencias-em-blocos"),
            ("rdoc-memoria-familiaridade-percebida", "rdoc20-memoria-declarativa", "hirs122-familiaridade-relatada-com-origem-separada"),
            ("rdoc-meta-acao-concorrente-referida", "rdoc-operacoes-de-controle-da-meta", "hirs122-acao-concorrente-e-meta-vigente-em-campos-proprios"),
        ):
            self.assertEqual(parents[node], {target})
            self.assertEqual(set(observations[node]), {indicator})

    def test_obo_affect_curations_keep_experience_and_expression_distinct(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-experiencia-afetiva-e-funcionamento-obo.tsv"
        sources = review.load(catalog / "sources/hio-experiencia-afetiva-e-funcionamento-obo-fontes.json")
        batch = review.load(catalog / "ontology-obo-affect-and-experience-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual({entry["id"] for entry in sources}, {"obo-mfoem-2025-07-31", "obo-mf-2025-07-08"})
        categories = classes.overrides(sheet)
        _, parents, observations = current_graph(release)
        for record, parent, family, observable in (
            ("obo-mfoem-000223", "obo-mfoem-000006", "estado", "impulso-de-acao-relatado-e-execucao-separada"),
            ("obo-mfoem-000219", "obo-mfoem-000193", "estado", "entusiasmo-difuso-e-ocasiao-referida"),
            ("obo-mfoem-000160", "obo-mfoem-000152", "comportamento", "contorno-de-fala-referido-e-ocasiao"),
            ("obo-mf-0000072", "obo-mf-0000101", "faceta", "tempo-vivido-e-tempo-cronometrado-em-campos-proprios"),
        ):
            self.assertEqual(categories[record], (1, family))
            self.assertEqual(parents[record], {parent})
            self.assertEqual(set(observations[record]), {f"hirs123-{observable}"})
        self.assertEqual(set(observations["obo-mfoem-000152"]), {"hirs123-volume-da-propria-fala-em-relacao-a-referencia"})

    def test_rdoc_perception_sources_preserve_modality_and_behavioral_evidence(self):
        catalog = review.ROOT / "catalog"
        sheet = catalog / "sources/hio-percepcao-visual-e-auditiva-rdoc-behavior.tsv"
        sources = review.load(catalog / "sources/hio-percepcao-visual-e-auditiva-rdoc-behavior-fontes.json")
        batch = review.load(catalog / "ontology-rdoc-perception-behavior-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        source_map = {source["id"]: source for source in sources}
        self.assertEqual({source["locator"].split("#")[1] for source in sources}, {"behavior_202", "behavior_203"})
        classifications = classes.overrides(sheet)
        _, parents, observations = current_graph(release)
        for node in batch["nodes"]:
            if node["kind"] != "faceta":
                continue
            source_id, = node["source_ids"]
            modality = "visual" if "visual-perception" in source_map[source_id]["locator"] else "auditiva"
            self.assertEqual(parents[node["id"]], {f"rdoc-percepcao-{modality}"})
            self.assertEqual(classifications[node["id"]], (1, "comportamento"))
            self.assertEqual(set(observations[node["id"]]), {node["id"].replace("rdoc-", "hirs124-", 1)})
        self.assertEqual(sum(node["kind"] == "indicador" for node in batch["nodes"]), 8)

    def test_ab5c_gaps_add_candidate_observations_to_existing_facets(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-ab5c-observable-gaps-batch.json")
        sheet = catalog / "sources/hio-observaveis-situados-ab5c.tsv"
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual({row["kind"] for row in batch["nodes"]}, {"indicador"})
        self.assertEqual(len(batch["nodes"]), 18)
        _, _, before = current_graph(base)
        selected_facets = {edge["to"]["id"] for edge in batch["relations"]}
        self.assertEqual(len(selected_facets), 18)
        self.assertTrue(all(facet.startswith("ab5c-") and not before.get(facet) for facet in selected_facets))
        self.assertTrue(all(link["source_ids"] == ["ipip-ab5c-preliminar"] for link in batch["relations"]))

    def test_obo_operations_keep_language_capabilities_and_appraisals_distinct(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-obo-operations-and-appraisal-batch.json")
        sheet = catalog / "sources/hio-operacoes-comunicacao-e-avaliacao-obo.tsv"
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(sum(node["kind"] == "subdominio" for node in batch["nodes"]), 10)
        self.assertEqual(sum(node["kind"] == "indicador" for node in batch["nodes"]), 26)
        classifications = classes.overrides(sheet)
        _, parents, observations = current_graph(release)
        self.assertEqual(parents["obo-mf-0000090"], {"obo-mf-0000086"})
        self.assertEqual(parents["obo-mf-0000087"], {"obo-mf-0000089"})
        self.assertEqual(classifications["obo-mf-0000051"], (1, "capacidade_cognitiva"))
        self.assertEqual(classifications["obo-mf-0000046"], (1, "indeterminado"))
        self.assertEqual(classifications["obo-mfoem-000082"], (1, "crenca"))
        self.assertEqual(set(observations["obo-mfoem-000059"]), {"hirs126-pista-precedente-e-previsibilidade-declarada"})
        self.assertEqual(set(observations["obo-mfoem-000060"]), {"hirs126-expectativa-previa-e-evento-registrado"})

    def test_nih_emotion_and_motor_groupings_keep_catalogue_and_observations_distinct(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-nih-emotion-and-motor-batch.json")
        sheet = catalog / "sources/hio-dominios-afetivo-e-motor-nih-toolbox.tsv"
        sources = review.load(catalog / "sources/hio-dominios-afetivo-e-motor-nih-toolbox-fontes.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        groups = {n["id"] for n in batch["nodes"] if n["kind"] == "subdominio"}
        self.assertEqual(sum(identifier.startswith("nih-tbe-") for identifier in groups), 4)
        self.assertEqual(sum(identifier.startswith("nih-tbm-") for identifier in groups), 5)
        _, parents, observations = current_graph(release)
        self.assertEqual(parents["nih-tbe-autoeficacia"], {"nih-tbe-estresse-e-autoeficacia"})
        self.assertEqual(set(observations["nih-tbe-autoeficacia"]), {"hirs127-confianca-previa-acao-e-execucao-registrada"})
        self.assertEqual(set(observations["nih-tbm-forca"]), {"hirs127-carga-usual-e-apoio-na-acao-registrada"})
        self.assertTrue(all(edge["predicate"] in {"parte_de", "operacionaliza", "sobrepoe"} for edge in batch["relations"]))
        self.assertEqual(sum(n["kind"] == "indicador" for n in batch["nodes"]), 17)

    def test_auditory_comparison_uses_a_distinct_discrimination_observable(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-rdoc-auditory-discrimination-batch.json")
        sheet = catalog / "sources/hio-discriminacao-auditiva-pareada-rdoc.tsv"
        sources = review.load(catalog / "sources/hio-discriminacao-auditiva-pareada-rdoc-fontes.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, parents, operations = current_graph(release)
        target = "rdoc-discriminacao-pareada-de-altura-sonora"
        self.assertEqual(parents[target], {"rdoc-percepcao-auditiva"})
        self.assertEqual(set(operations[target]), {"hirs128-resposta-a-repeticao-ou-mudanca-de-altura"})
        self.assertTrue(sources[0]["locator"].endswith("#paradigm_203"))

    def test_spi27_catalogues_all_source_factors_and_limits_sensitive_collection(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-sapa-spi27-completion-batch.json")
        sheet = catalog / "sources/hio-fatores-e-observaveis-spi27.tsv"
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, [], batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        nodes, parents, observations = current_graph(release)
        group = {identifier for identifier, values in parents.items()
                 if "sapa-fatores-estreitos" in values and nodes[identifier]["kind"] == "faceta"}
        self.assertEqual(len(group), 27)
        self.assertEqual(len([node for node in batch["nodes"] if node["kind"] == "indicador"]), 19)
        self.assertFalse(observations.get("sapa-spi27-orientacao-conservadora"))
        self.assertFalse(observations.get("sapa-spi27-autoritarismo"))
        self.assertEqual(set(observations["sapa-spi27-criatividade"]), {"hirs129-alternativa-produzida-e-criterio-local-de-novidade"})

    def test_recurrent_prediction_keeps_an_existing_construct_and_direct_provenance(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-rdoc-recurrent-symbol-prediction-batch.json")
        sheet = catalog / "sources/hio-previsao-de-simbolos-com-retorno.tsv"
        sources = review.load(catalog / "sources/hio-previsao-de-simbolos-com-retorno-fontes.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        self.assertEqual(classes.batch(base, sheet, sources, batch["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual([node["kind"] for node in batch["nodes"]], ["indicador"])
        _, _, observations = current_graph(release)
        self.assertIn("hirs130-previsao-de-simbolos-em-trechos-recorrentes",
                      observations["rdoc-aprendizagem-reforco-probabilistico"])
        self.assertTrue(sources[0]["locator"].endswith("#paradigm_474"))

    def cognitive_base(self, catalog):
        return preceding(self.operational_base(catalog), review.load(catalog / "ontology-cognitive-operation-batch.json"))

    def situated_base(self, catalog):
        return preceding(self.cognitive_base(catalog), review.load(catalog / "ontology-situated-observation-batch.json"))

    def learning_base(self, catalog):
        return preceding(self.situated_base(catalog), review.load(catalog / "ontology-learning-trust-batch.json"))

    def regulation_base(self, catalog):
        return preceding(self.learning_base(catalog), review.load(catalog / "ontology-regulation-batch.json"))

    def integration_base(self, catalog):
        return preceding(self.regulation_base(catalog), review.load(catalog / "ontology-integrated-batch.json"))

    def process_base(self, catalog):
        return preceding(self.integration_base(catalog), review.load(catalog / "ontology-processes-batch.json"))

    def test_imports_stable_source_hierarchy_and_ignores_occupational_rank_artifacts(self):
        base = review.load(review.ROOT / "catalog/ontology.json")
        base["sources"] = [source for source in base["sources"] if source["id"] != acquire.SOURCE["id"]]
        base["nodes"] = [node for node in base["nodes"] if not node["id"].startswith("onet-")]
        base["relations"] = [edge for edge in base["relations"] if not any(edge[side]["id"].startswith("onet-") for side in ("from", "to"))]
        additions = {"base_release": base["release"], "release": "99.0.0", "sources": [], "nodes": [
            {"id": "synth-indicador", "version": 1, "kind": "indicador", "label": "Indicador sintético de teste",
             "language": "pt-BR", "status": "candidato", "source_ids": []}
        ], "relations": []}
        rows = [
            {"Element ID": "1.B.1", "Element Name": "Group", "Description": "Synthetic"},
            {"Element ID": "1.B.1.a", "Element Name": "A", "Description": "Description A"},
            {"Element ID": "1.B.1.g", "Element Name": "Rank", "Description": "Classification artifact"},
        ]
        with patch.dict(acquire.GROUPS, {"1.B.1": ("Grupo sintético", "macro-07")}, clear=True):
            batch, report = acquire.make_batch(base, rows, additions)
            self.assertEqual([row["id"] for row in batch["nodes"]], [
                "synth-indicador", "onet-1-b-1", "onet-1-b-1-a",
            ])
            self.assertEqual(report["revisoes_adicionadas"], 3)
            with self.assertRaisesRegex(ValueError, "grupos ausentes"):
                acquire.make_batch(base, [], additions)

    def test_descriptor_batch_rebuilds_release_and_retains_operational_provenance(self):
        catalog = review.ROOT / "catalog"
        release = preceding(self.process_base(catalog), review.load(catalog / "ontology-balanced-batch.json"))
        release = preceding(release, review.load(catalog / "ontology-observable-activities-batch.json"))
        extension = review.load(catalog / "ontology-observation-batch.json")
        release = dict(release, release=extension["base_release"], **{
            key: release[key][:-len(extension[key])] for key in ("nodes", "relations", "sources")
        })
        batch = review.load(catalog / "ontology-functioning-batch.json")
        base = dict(release, release=batch["base_release"])
        for key in ("nodes", "relations", "sources"):
            base[key] = release[key][:-len(batch[key])]
        sources = review.load(catalog / "sources/hio-funcionalidade-fontes.json")
        text = (catalog / "sources/hio-funcionalidade.tsv").read_text(encoding="utf-8")
        built = acquire.descriptor_batch(base, sources, text, release["release"])
        self.assertEqual(built, batch)
        self.assertEqual(review.expand_batch(base, built), release)
        self.assertEqual(sum(node["kind"] == "indicador" for node in built["nodes"]), 22)
        rating = review.assess(base, release)
        self.assertGreater(len(rating["sobreposicoes_propostas"]), 0)
        rows = text.splitlines(keepends=True)
        with self.assertRaisesRegex(ValueError, "repetid"):
            acquire.descriptor_batch(base, sources, text + rows[1], release["release"])
        marker = next(row for row in rows if "\tindicador\t" in row)
        incomplete = marker.rstrip("\n").rsplit("\t", 1)[0] + "\t\n"
        with self.assertRaisesRegex(ValueError, "sem descrição operacional"):
            acquire.descriptor_batch(base, sources, text.replace(marker, incomplete), release["release"])

    def test_current_batch_and_operational_guides_are_reproducible(self):
        catalog = review.ROOT / "catalog"
        release = preceding(self.process_base(catalog), review.load(catalog / "ontology-balanced-batch.json"))
        release = preceding(release, review.load(catalog / "ontology-observable-activities-batch.json"))
        batch = review.load(catalog / "ontology-observation-batch.json")
        base = dict(release, release=batch["base_release"])
        for key in ("nodes", "relations", "sources"):
            base[key] = release[key][:-len(batch[key])]
        text = (catalog / "sources/hio-operacionalizacao.tsv").read_text(encoding="utf-8")
        sources = review.load(catalog / "sources/hio-operacionalizacao-fontes.json")
        built = acquire.descriptor_batch(base, sources, text, release["release"])
        self.assertEqual(built, batch)
        self.assertEqual(review.expand_batch(base, built), release)
        guides = review.load(catalog / "ontology-observation-guides.json")
        self.assertEqual(guides["ontology_release"], review.load(catalog / "ontology.json")["release"])
        self.assertTrue({n["id"] for n in batch["nodes"] if n["kind"] == "indicador"} <= guides["indicators"].keys())
        for item in guides["indicators"].values():
            self.assertEqual(set(item), {"method", "context", "window", "limitation"})
            self.assertTrue(all(value.strip() for value in item.values()))

    def test_atlas_batch_matches_the_published_selection(self):
        catalog = review.ROOT / "catalog"
        release = preceding(self.process_base(catalog), review.load(catalog / "ontology-balanced-batch.json"))
        batch = review.load(catalog / "ontology-observable-activities-batch.json")
        prior = preceding(release, batch)
        self.assertEqual(review.expand_batch(prior, batch), release)
        review.assess(prior, release)
        nodes = {node["id"]: node for node in batch["nodes"]}
        indicators = {node["id"] for node in batch["nodes"] if node["kind"] == "indicador"}
        self.assertEqual(indicators, {
            f"atus24-{row['code']}-min" for row in atus.selection("hio-atus-2024.tsv") if not row["parent"]
        })
        self.assertGreaterEqual(len(indicators), 175)
        self.assertTrue(all(nodes[node]["source_ids"] == [atus.ATUS["id"]] for node in indicators))

    def test_scientific_classification_and_balanced_batch_are_reproducible(self):
        # The schema and provenance checks for distinct historical pairs are independent.
        workers = ProcessPoolExecutor(max_workers=2)
        self.addCleanup(workers.shutdown)
        reviews = []

        def verify_pair(before, after):
            if len(reviews) == 2:
                reviews.pop(0).result()
            reviews.append(workers.submit(review.assess, before, after))

        catalog = review.ROOT / "catalog"
        release = self.process_base(catalog)
        batch = review.load(catalog / "ontology-balanced-batch.json")
        prior = preceding(release, batch)
        curated = catalog / "sources/hio-equilibrio.tsv"
        sources = review.load(catalog / "sources/hio-equilibrio-fontes.json")
        self.assertEqual(classes.batch(prior, curated, sources, release["release"]), batch)
        self.assertEqual(review.expand_batch(prior, batch), release)
        verify_pair(prior, release)
        current = self.integration_base(catalog)
        sheet = catalog / "sources/hio-processos.tsv"
        extension = review.load(catalog / "ontology-processes-batch.json")
        self.assertEqual(classes.batch(release, sheet, review.load(catalog / "sources/hio-processos-fontes.json"), current["release"]), extension)
        self.assertEqual(review.expand_batch(release, extension), current)
        verify_pair(release, current)
        latest = self.regulation_base(catalog)
        integrated = review.load(catalog / "ontology-integrated-batch.json")
        integrated_sheet = catalog / "sources/hio-integrado.tsv"
        self.assertEqual(classes.batch(current, integrated_sheet,
                         review.load(catalog / "sources/hio-integrado-fontes.json"), latest["release"]), integrated)
        self.assertEqual(review.expand_batch(current, integrated), latest)
        verify_pair(current, latest)
        self.assertEqual(sum(node["kind"] == "subdominio" for node in latest["nodes"]), 200)
        regulation = review.load(catalog / "ontology-regulation-batch.json")
        regulation_sheet = catalog / "sources/hio-regulacao.tsv"
        published = self.learning_base(catalog)
        self.assertEqual(classes.batch(latest, regulation_sheet,
                         review.load(catalog / "sources/hio-regulacao-fontes.json"), published["release"]), regulation)
        self.assertEqual(review.expand_batch(latest, regulation), published)
        verify_pair(latest, published)
        guides = review.load(catalog / "ontology-observation-guides.json")
        self.assertTrue({node["id"] for node in regulation["nodes"] if node["kind"] == "indicador"} <= guides["indicators"].keys())
        latest = self.situated_base(catalog)
        learning = review.load(catalog / "ontology-learning-trust-batch.json")
        learning_sheet = catalog / "sources/hio-aprendizagem-confianca.tsv"
        self.assertEqual(classes.batch(published, learning_sheet,
                         review.load(catalog / "sources/hio-aprendizagem-confianca-fontes.json"), latest["release"]), learning)
        self.assertEqual(review.expand_batch(published, learning), latest)
        verify_pair(published, latest)
        self.assertTrue({node["id"] for node in learning["nodes"] if node["kind"] == "indicador"} <= guides["indicators"].keys())
        batch = review.load(catalog / "ontology-situated-observation-batch.json")
        sheet = catalog / "sources/hio-observacoes-situadas.tsv"
        current = self.cognitive_base(catalog)
        self.assertEqual(classes.batch(latest, sheet,
                         review.load(catalog / "sources/hio-observacoes-situadas-fontes.json"), current["release"]), batch)
        self.assertEqual(review.expand_batch(latest, batch), current)
        verify_pair(latest, current)
        self.assertTrue({node["id"] for node in batch["nodes"] if node["kind"] == "indicador"} <= guides["indicators"].keys())
        latest = self.operational_base(catalog)
        batch = review.load(catalog / "ontology-cognitive-operation-batch.json")
        sheet = catalog / "sources/hio-operacao-cognitiva.tsv"
        self.assertEqual(classes.batch(current, sheet,
                         review.load(catalog / "sources/hio-operacao-cognitiva-fontes.json"), latest["release"]), batch)
        self.assertEqual(review.expand_batch(current, batch), latest)
        verify_pair(current, latest)
        self.assertTrue({node["id"] for node in batch["nodes"] if node["kind"] == "indicador"} <= guides["indicators"].keys())
        current = self.multimethod_base(catalog)
        batch = review.load(catalog / "ontology-operational-coverage-batch.json")
        sheet = catalog / "sources/hio-cobertura-operacional.tsv"
        self.assertEqual(classes.batch(latest, sheet,
                         review.load(catalog / "sources/hio-cobertura-operacional-fontes.json"), current["release"]), batch)
        self.assertEqual(review.expand_batch(latest, batch), current)
        verify_pair(latest, current)
        self.assertTrue({node["id"] for node in batch["nodes"] if node["kind"] == "indicador"} <= guides["indicators"].keys())
        batch = review.load(catalog / "ontology-multimethod-batch.json")
        published = self.atlas_release(catalog, batch["release"])
        sheet = catalog / "sources/hio-multimetodo.tsv"
        self.assertEqual(classes.batch(current, sheet,
                         review.load(catalog / "sources/hio-multimetodo-fontes.json"), published["release"]), batch)
        self.assertEqual(review.expand_batch(current, batch), published)
        verify_pair(current, published)
        self.assertTrue({node["id"] for node in batch["nodes"] if node["kind"] == "indicador"} <= guides["indicators"].keys())
        taxonomy = review.load(catalog / "ontology-documented-taxonomies-batch.json")
        taxonomy_release = self.atlas_release(catalog, taxonomy["release"])
        taxonomy_base = preceding(taxonomy_release, taxonomy)
        taxonomy_sheet = catalog / "sources/hio-taxonomias-documentadas.tsv"
        taxonomy_sources = review.load(catalog / "sources/hio-taxonomias-documentadas-fontes.json")
        self.assertEqual(classes.batch(taxonomy_base, taxonomy_sheet, taxonomy_sources, taxonomy_release["release"]),
                         taxonomy)
        self.assertEqual(review.expand_batch(taxonomy_base, taxonomy), taxonomy_release)
        verify_pair(taxonomy_base, taxonomy_release)
        self.assertEqual(sum(n["kind"] == "subdominio" for n in taxonomy["nodes"]), 5)
        self.assertTrue(all(n["status"] == "candidato" and n["kind"] != "indicador" for n in taxonomy["nodes"]))
        self.assertEqual(len([edge for edge in taxonomy["relations"] if edge["predicate"] == "sobrepoe"]), 3)
        focused = review.load(catalog / "ontology-focused-cognitive-batch.json")
        focused_release = self.atlas_release(catalog, focused["release"])
        focused_base = preceding(focused_release, focused)
        focused_sheet = catalog / "sources/hio-taxonomia-cognitiva-curada.tsv"
        focused_sources = review.load(catalog / "sources/hio-taxonomia-cognitiva-curada-fontes.json")
        self.assertEqual(classes.batch(focused_base, focused_sheet, focused_sources, focused_release["release"]), focused)
        self.assertEqual(review.expand_batch(focused_base, focused), focused_release)
        verify_pair(focused_base, focused_release)
        self.assertTrue(all(node["status"] == "candidato" and node["kind"] != "indicador"
                            for node in focused["nodes"]))
        self.assertNotIn("hexaco-faceta-modestia", {node["id"] for node in focused["nodes"]})
        self.assertEqual({edge["to"]["id"] for edge in focused["relations"]
                          if edge["from"]["id"].startswith("sapa-") and edge["predicate"] == "parte_de"},
                         {"sapa-fatores-estreitos", "macro-01"})
        self.assertTrue(any(edge["predicate"] == "sobrepoe" and edge["to"]["id"] == "scs-autocompaixao"
                            and set(edge["source_ids"]) == {"neff-autocompaixao-teoria-2003", "scs-autocompaixao-origem"}
                            for edge in focused["relations"]))
        primary = review.load(catalog / "ontology-primary-taxonomy-batch.json")
        primary_release = self.atlas_release(catalog, primary["release"])
        primary_base = preceding(primary_release, primary)
        primary_sheet = catalog / "sources/hio-taxonomias-principais.tsv"
        primary_sources = review.load(catalog / "sources/hio-taxonomias-principais-fontes.json")
        self.assertEqual(classes.batch(primary_base, primary_sheet, primary_sources, primary_release["release"]), primary)
        self.assertEqual(review.expand_batch(primary_base, primary), primary_release)
        verify_pair(primary_base, primary_release)
        self.assertTrue(all(node["status"] == "candidato" and node["kind"] != "indicador"
                            for node in primary["nodes"]))
        fcbti = [n["kind"] for n in primary["nodes"] if n["id"].startswith("fcbti-")]
        vignoles = [n["kind"] for n in primary["nodes"] if n["id"].startswith("vignoles-")]
        self.assertEqual(fcbti, ["subdominio", "subdominio"])
        self.assertEqual(vignoles.count("faceta"), 6)
        self.assertTrue(any(edge["predicate"] == "sobrepoe" and edge["to"]["id"] == "caps-padrao-se-entao"
                            and len(edge["source_ids"]) == 2 for edge in primary["relations"]))
        social = review.load(catalog / "ontology-social-temperament-batch.json")
        social_release = self.atlas_release(catalog, social["release"])
        social_base = preceding(social_release, social)
        social_sheet = catalog / "sources/hio-taxonomias-tracos-motivacao.tsv"
        social_sources = review.load(catalog / "sources/hio-taxonomias-tracos-motivacao-fontes.json")
        self.assertEqual(classes.batch(social_base, social_sheet, social_sources, social_release["release"]), social)
        self.assertEqual(review.expand_batch(social_base, social), social_release)
        verify_pair(social_base, social_release)
        self.assertEqual(sum(n["kind"] == "subdominio" for n in social["nodes"]), 7)
        self.assertEqual(sum(n["kind"] == "faceta" for n in social["nodes"]), 21)
        self.assertTrue(all(node["status"] == "candidato" for node in social["nodes"]))
        self.assertTrue(all(edge["predicate"] in {"parte_de", "sobrepoe"} for edge in social["relations"]))
        chc = review.load(catalog / "ontology-chc-2014-complement-batch.json")
        chc_release = self.atlas_release(catalog, chc["release"])
        chc_base = preceding(chc_release, chc)
        chc_sheet = catalog / "sources/hio-chc-2014-complemento.tsv"
        self.assertEqual(classes.batch(chc_base, chc_sheet, [], chc_release["release"]), chc)
        self.assertEqual(review.expand_batch(chc_base, chc), chc_release)
        verify_pair(chc_base, chc_release)
        codes = {n["id"] for n in chc["nodes"]}
        self.assertEqual(len(codes), 10)
        self.assertTrue(all(n["kind"] == "construto" and n["status"] == "candidato" for n in chc["nodes"]))
        self.assertIn("chc21-ga-u1-u9", codes)
        self.assertTrue(codes.isdisjoint({"chc21-ga-u1", "chc21-ga-u9", "chc21-ga-up", "chc21-glr-recuperar-la"}))
        revision = review.load(catalog / "ontology-chc-2014-revision-batch.json")
        revised_release = self.atlas_release(catalog, revision["release"])
        self.assertEqual(review.expand_batch(chc_release, revision), revised_release)
        verify_pair(chc_release, revised_release)
        self.assertEqual({node["id"] for node in revised_release["nodes"]},
                         {node["id"] for node in chc_release["nodes"]})
        um_versions = [node for node in revised_release["nodes"] if node["id"] == "chc21-ga-um"]
        self.assertEqual([node["version"] for node in um_versions], [1, 2])
        self.assertEqual([node["source_ids"] for node in um_versions], [["mcgrew-chc-codebook-2014"]] * 2)
        self.assertEqual({(edge["from"]["version"], edge["to"]["id"], edge["predicate"])
                          for edge in revised_release["relations"] if edge["from"]["id"] == "chc21-ga-um"},
                         {(1, "chc21-ga", "parte_de"), (2, "chc21-ga", "parte_de")})
        social = review.load(catalog / "ontology-social-emotion-learning-batch.json")
        social_release = self.atlas_release(catalog, social["release"])
        social_base = preceding(social_release, social)
        social_sheet = catalog / "sources/hio-taxonomias-sociais-aprendizagem.tsv"
        social_sources = review.load(catalog / "sources/hio-taxonomias-sociais-aprendizagem-fontes.json")
        self.assertEqual(classes.batch(social_base, social_sheet, social_sources, social_release["release"]), social)
        self.assertEqual(review.expand_batch(social_base, social), social_release)
        verify_pair(social_base, social_release)
        self.assertEqual(sum(n["kind"] == "subdominio" for n in social["nodes"]), 8)
        self.assertEqual(sum(n["kind"] in {"construto", "faceta"} for n in social["nodes"]), 26)
        self.assertTrue(all(n["status"] == "candidato" for n in social["nodes"]))
        self.assertTrue(all(edge["predicate"] in {"parte_de", "sobrepoe"} for edge in social["relations"]))
        self.assertEqual(sum(n["id"].startswith("luyckx-") and n["kind"] == "faceta" for n in social["nodes"]), 4)
        affect = review.load(catalog / "ontology-personality-motivation-affect-batch.json")
        affect_release = self.atlas_release(catalog, affect["release"])
        affect_base = preceding(affect_release, affect)
        affect_sheet = catalog / "sources/hio-personalidade-motivacao-afeto.tsv"
        affect_sources = review.load(catalog / "sources/hio-personalidade-motivacao-afeto-fontes.json")
        self.assertEqual(classes.batch(affect_base, affect_sheet, affect_sources, affect_release["release"]), affect)
        self.assertEqual(review.expand_batch(affect_base, affect), affect_release)
        verify_pair(affect_base, affect_release)
        self.assertEqual(sum(n["kind"] == "subdominio" for n in affect["nodes"]), 6)
        self.assertEqual(sum(n["kind"] == "faceta" for n in affect["nodes"]), 32)
        self.assertTrue(all(node["status"] == "candidato" for node in affect["nodes"]))
        self.assertTrue(all(edge["predicate"] in {"parte_de", "sobrepoe"} for edge in affect["relations"]))
        self.assertEqual(
            [edge["to"]["id"] for edge in affect["relations"]
             if edge["from"]["id"] == "hexaco-altruismo-intersticial" and edge["predicate"] == "parte_de"],
            ["hexaco-taxonomia"],
        )
        outcomes = [node for node in affect["nodes"] if node["id"].startswith("pekrun-resultado-")]
        self.assertEqual(len(outcomes), 7)
        self.assertTrue(all(node["source_ids"] == ["pekrun-controle-valor-2024"] for node in outcomes))
        context = review.load(catalog / "ontology-context-taxonomies-coverage-batch.json")
        context_release = self.atlas_release(catalog, context["release"])
        context_base = preceding(context_release, context)
        context_sheet = catalog / "sources/hio-taxonomias-contextos-metacognicao.tsv"
        context_sources = review.load(catalog / "sources/hio-taxonomias-contextos-metacognicao-fontes.json")
        self.assertEqual(classes.batch(context_base, context_sheet, context_sources,
                                       context_release["release"]), context)
        self.assertEqual(review.expand_batch(context_base, context), context_release)
        verify_pair(context_base, context_release)
        context_overrides = classes.overrides(context_sheet)
        self.assertEqual({name for _, name in context_overrides.values()},
                         {"agrupamento", "contexto", "crenca", "faceta", "indicador"})
        kaufman = [node for node in context["nodes"] if node["id"].startswith("kaufman-2012-contexto-")]
        self.assertEqual(len(kaufman), 5)
        self.assertTrue(all(context_overrides[node["id"]] == (1, "contexto") for node in kaufman))
        targets = {edge["to"]["id"] for edge in context["relations"] if edge["predicate"] == "operacionaliza"}
        self.assertEqual(len(targets), sum(node["kind"] == "indicador" for node in context["nodes"]))
        prior_targets = {edge["to"]["id"] for edge in context_base["relations"] if edge["predicate"] == "operacionaliza"}
        self.assertTrue(targets.isdisjoint(prior_targets))
        self.assertTrue(targets.isdisjoint({"schraw-moshman-teoria-tacita", "schraw-moshman-teoria-formal"}))
        self.assertTrue(all(node["status"] == "candidato" for node in context["nodes"]))
        for node in context["nodes"]:
            if node["kind"] == "indicador":
                self.assertTrue(all(guides["indicators"][node["id"]][key].strip()
                                    for key in ("method", "context", "window", "limitation")))
        epistemic = review.load(catalog / "ontology-epistemic-emotions-batch.json")
        epistemic_release = self.atlas_release(catalog, epistemic["release"])
        epistemic_base = preceding(epistemic_release, epistemic)
        epistemic_sheet = catalog / "sources/hio-emocoes-epistemicas.tsv"
        self.assertEqual(epistemic["sources"], [])
        self.assertEqual(classes.batch(epistemic_base, epistemic_sheet, [], epistemic_release["release"]), epistemic)
        self.assertEqual(review.expand_batch(epistemic_base, epistemic), epistemic_release)
        verify_pair(epistemic_base, epistemic_release)
        epistemic_classes = classes.overrides(epistemic_sheet)
        self.assertEqual(epistemic_classes["pekrun-emocoes-epistemicas"], (1, "agrupamento"))
        expected_states = {"pekrun-epistemica-surpresa", "pekrun-epistemica-curiosidade", "pekrun-epistemica-confusao"}
        self.assertEqual({id for id, classification in epistemic_classes.items() if classification == (1, "estado")},
                         expected_states)
        self.assertTrue(all(node["source_ids"] == ["pekrun-controle-valor-2024"]
                            and node["status"] == "candidato" for node in epistemic["nodes"]))
        self.assertEqual({edge["predicate"] for edge in epistemic["relations"]}, {"parte_de", "operacionaliza"})
        operational = [edge for edge in epistemic["relations"] if edge["predicate"] == "operacionaliza"]
        self.assertEqual({edge["to"]["id"] for edge in operational}, expected_states)
        self.assertEqual(len(operational), 3)
        for edge in operational:
            guide = guides["indicators"][edge["from"]["id"]]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
        regulation = review.load(catalog / "ontology-metacognitive-regulation-batch.json")
        regulation_release = self.atlas_release(catalog, regulation["release"])
        regulation_base = preceding(regulation_release, regulation)
        regulation_sheet = catalog / "sources/hio-regulacao-metacognitiva.tsv"
        self.assertEqual(regulation["sources"], [])
        self.assertEqual(classes.batch(regulation_base, regulation_sheet, [], regulation_release["release"]),
                         regulation)
        self.assertEqual(review.expand_batch(regulation_base, regulation), regulation_release)
        verify_pair(regulation_base, regulation_release)
        regulation_classes = classes.overrides(regulation_sheet)
        self.assertEqual(regulation_classes["schraw-moshman-regulacao-cognicao"], (1, "agrupamento"))
        operations = {"schraw-moshman-regulacao-planejamento", "schraw-moshman-regulacao-avaliacao"}
        self.assertEqual({id for id, value in regulation_classes.items() if value == (1, "capacidade_cognitiva")},
                         operations)
        self.assertTrue(all(node["source_ids"] == ["schraw-moshman-teorias-metacognitivas-1995"]
                            and node["status"] == "candidato" for node in regulation["nodes"]))
        overlaps = [edge for edge in regulation["relations"] if edge["predicate"] == "sobrepoe"]
        self.assertEqual([(edge["from"]["id"], edge["to"]["id"]) for edge in overlaps],
                         [("schraw-moshman-regulacao-cognicao", "flavell-monitoramento")])
        self.assertEqual(set(overlaps[0]["source_ids"]),
                         {"schraw-moshman-teorias-metacognitivas-1995", "flavell-monitoramento-1979"})
        observed = [edge for edge in regulation["relations"] if edge["predicate"] == "operacionaliza"]
        self.assertEqual({edge["to"]["id"] for edge in observed}, operations)
        self.assertEqual(len(observed), 2)
        self.assertTrue(all(guides["indicators"][edge["from"]["id"]]["window"].strip() for edge in observed))
        transverse = review.load(catalog / "ontology-balanced-direct-observables-batch.json")
        transverse_release = self.atlas_release(catalog, transverse["release"])
        transverse_base = preceding(transverse_release, transverse)
        transverse_sheet = catalog / "sources/hio-indicadores-operacionais-transversais.tsv"
        self.assertEqual(transverse["sources"], [])
        self.assertEqual(classes.batch(transverse_base, transverse_sheet, [], transverse_release["release"]),
                         transverse)
        self.assertEqual(review.expand_batch(transverse_base, transverse), transverse_release)
        verify_pair(transverse_base, transverse_release)
        transverse_classes = classes.overrides(transverse_sheet)
        self.assertEqual(set(transverse_classes.values()), {(1, "indicador")})
        expected_sources = {
            "onet-2-b-2-i": "onet-content-30-3",
            "cif-d315": "oms-cif-lista-2-1a",
            "ryff-relacoes-positivas": "ryff-bem-estar-revisao-2014",
            "amabile-interesse-tarefa": "amabile-criatividade-componentes-2012",
            "meti-integridade": "hendriks-meti-2015",
            "tpb-norma": "ajzen-planejado-1991",
        }
        previous_targets = {edge["to"]["id"] for edge in transverse_base["relations"]
                            if edge["predicate"] == "operacionaliza"}
        self.assertTrue(set(expected_sources).isdisjoint(previous_targets))
        self.assertEqual(len(transverse["relations"]), len(expected_sources))
        self.assertEqual({edge["to"]["id"]: edge["source_ids"][0] for edge in transverse["relations"]},
                         expected_sources)
        for edge in transverse["relations"]:
            self.assertEqual(edge["predicate"], "operacionaliza")
            self.assertEqual(edge["to"]["version"], 1)
            self.assertTrue(all(guides["indicators"][edge["from"]["id"]][key].strip()
                                for key in ("method", "context", "window", "limitation")))
        self.assertTrue(all(node["kind"] == "indicador" and node["status"] == "candidato"
                            for node in transverse["nodes"]))
        pekrun = review.load(catalog / "ontology-pekrun-social-appraisals-batch.json")
        pekrun_release = self.atlas_release(catalog, pekrun["release"])
        pekrun_base = preceding(pekrun_release, pekrun)
        pekrun_sheet = catalog / "sources/hio-emocoes-sociais-epistemicas.tsv"
        self.assertEqual(pekrun["sources"], [])
        self.assertEqual(classes.batch(pekrun_base, pekrun_sheet, [], pekrun_release["release"]), pekrun)
        self.assertEqual(review.expand_batch(pekrun_base, pekrun), pekrun_release)
        verify_pair(pekrun_base, pekrun_release)
        pekrun_classes = classes.overrides(pekrun_sheet)
        groups = {"pekrun-emocoes-sociais-sobre-si", "pekrun-emocoes-sociais-sobre-outras-pessoas"}
        self.assertEqual({key for key, value in pekrun_classes.items() if value == (1, "agrupamento")}, groups)
        states = {key for key, value in pekrun_classes.items() if value == (1, "estado")}
        self.assertEqual(len(states), 8)
        self.assertEqual({edge["to"]["id"] for edge in pekrun["relations"]
                          if edge["predicate"] == "parte_de" and edge["from"]["id"] in groups},
                         {"macro-27"})
        self.assertEqual({edge["from"]["id"] for edge in pekrun["relations"]
                          if edge["predicate"] == "parte_de" and edge["to"]["id"] == "pekrun-emocoes-epistemicas"},
                         {"pekrun-epistemica-frustracao", "pekrun-epistemica-deleite"})
        self.assertTrue(all(node["source_ids"] == ["pekrun-controle-valor-2024"]
                            and node["status"] == "candidato" for node in pekrun["nodes"]))
        overlaps = {(edge["from"]["id"], edge["to"]["id"]) for edge in pekrun["relations"]
                    if edge["predicate"] == "sobrepoe"}
        self.assertEqual(overlaps, {("pekrun-social-compaixao-situada", "bfi2-compaixao"),
                                    ("pekrun-epistemica-frustracao", "pekrun-atividade-frustracao")})
        operational = [edge for edge in pekrun["relations"] if edge["predicate"] == "operacionaliza"]
        self.assertEqual(len(operational), 8)
        self.assertEqual({edge["to"]["id"] for edge in operational}, states)
        self.assertEqual({edge["from"]["id"] for edge in operational},
                         {key for key, value in pekrun_classes.items() if value == (1, "indicador")})
        for edge in operational:
            guide = guides["indicators"][edge["from"]["id"]]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
        self.assertEqual({edge["predicate"] for edge in pekrun["relations"]},
                         {"parte_de", "sobrepoe", "operacionaliza"})
        balanced = review.load(catalog / "ontology-balanced-values-cognition-batch.json")
        balanced_release = self.atlas_release(catalog, balanced["release"])
        balanced_base = preceding(balanced_release, balanced)
        balanced_sheet = catalog / "sources/hio-indicadores-valores-cognicao.tsv"
        self.assertEqual(balanced["sources"], [])
        self.assertEqual(classes.batch(balanced_base, balanced_sheet, [], balanced_release["release"]), balanced)
        self.assertEqual(review.expand_batch(balanced_base, balanced), balanced_release)
        verify_pair(balanced_base, balanced_release)
        balanced_classes = classes.overrides(balanced_sheet)
        self.assertEqual(set(balanced_classes.values()), {(1, "indicador")})
        expected_targets = {
            "schwartz21-hedonismo": "schwartz-refinado-2012",
            "schwartz21-benevolencia-cuidado": "schwartz-refinado-2012",
            "gollwitzer-meta-assumida": "gollwitzer-intencoes-implementacao-1999",
            "tpb-atitude": "ajzen-planejado-1991",
            "vignoles-eficacia-identitaria": "vignoles-motivos-identidade-2006",
            "vignoles-sentido-identitario": "vignoles-motivos-identidade-2006",
            "ocde-criatividade-cientifica": "ocde-pisa-criatividade",
            "meti-benevolencia": "hendriks-meti-2015",
        }
        already_observed = {edge["to"]["id"] for edge in balanced_base["relations"]
                            if edge["predicate"] == "operacionaliza"}
        self.assertTrue(set(expected_targets).isdisjoint(already_observed))
        self.assertEqual(len(balanced["relations"]), len(expected_targets))
        self.assertEqual({edge["to"]["id"]: edge["source_ids"][0] for edge in balanced["relations"]},
                         expected_targets)
        self.assertEqual({node["id"] for node in balanced["nodes"]}, set(balanced_classes))
        for edge in balanced["relations"]:
            self.assertEqual((edge["predicate"], edge["to"]["version"]), ("operacionaliza", 1))
            guide = guides["indicators"][edge["from"]["id"]]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
        self.assertTrue(all(node["status"] == "candidato" for node in balanced["nodes"]))
        motor = review.load(catalog / "ontology-rdoc-motor-actions-batch.json")
        motor_release = self.atlas_release(catalog, motor["release"])
        motor_base = preceding(motor_release, motor)
        motor_sheet = catalog / "sources/hio-rdoc-acoes-motoras.tsv"
        initial = classes.batch(motor_base, motor_sheet, [], motor_release["release"])
        self.assertEqual(motor["sources"], [])
        self.assertEqual(motor["nodes"][:-1], initial["nodes"])
        self.assertEqual(motor["relations"][:-1], initial["relations"])
        self.assertEqual(review.expand_batch(motor_base, motor), motor_release)
        verify_pair(motor_base, motor_release)
        classifications = classes.overrides(motor_sheet)
        self.assertEqual(classifications, {
            "rdoc-acao-motora-iniciacao": (1, "faceta"),
            "rdoc-acao-motora-inibicao-termino": (1, "faceta"),
            "rdoc-padroes-motores-inatos": (1, "indeterminado"),
        })
        indicator = "rdoc-acao-tempo-inicio"
        initiation = "rdoc-acao-motora-iniciacao"
        self.assertEqual([node["version"] for node in motor_release["nodes"] if node["id"] == indicator],
                         [1, 2])
        self.assertEqual([(edge["from"]["version"], edge["to"]["id"]) for edge in motor_release["relations"]
                          if edge["predicate"] == "operacionaliza" and edge["from"]["id"] == indicator],
                         [(1, "rdoc-acao-motora-planejamento"), (2, initiation)])
        self.assertTrue(any(edge["from"]["id"] == "hirs31-plano-motor" and edge["predicate"] == "operacionaliza"
                            and edge["to"]["id"] == "rdoc-acao-motora-planejamento"
                            for edge in motor_release["relations"]))
        overlap = [(edge["from"]["id"], edge["to"]["id"]) for edge in motor["relations"]
                   if edge["predicate"] == "sobrepoe"]
        self.assertEqual(overlap, [("rdoc-acao-motora-inibicao-termino", "rdoc-inibicao-resposta")])
        self.assertEqual(motor["relations"][-1]["source_ids"], ["nimh-rdoc-definitions"])
        active, _, linked_indicators = current_graph(motor_release)
        self.assertEqual(active[indicator]["version"], 2)
        self.assertEqual(linked_indicators[initiation], {indicator: {"nimh-rdoc-definitions"}})
        self.assertNotIn(indicator, linked_indicators["rdoc-acao-motora-planejamento"])
        self.assertIn("hirs31-plano-motor", linked_indicators["rdoc-acao-motora-planejamento"])
        guide = guides["indicators"][indicator]
        self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
        perceived = review.load(catalog / "ontology-promis-perceived-cognition-batch.json")
        perceived_release = self.atlas_release(catalog, perceived["release"])
        perceived_base = preceding(perceived_release, perceived)
        perceived_sheet = catalog / "sources/hio-cognicao-funcional-percebida.tsv"
        self.assertEqual(perceived["sources"], [])
        self.assertEqual(classes.batch(perceived_base, perceived_sheet, [], perceived_release["release"]),
                         perceived)
        self.assertEqual(review.expand_batch(perceived_base, perceived), perceived_release)
        verify_pair(perceived_base, perceived_release)
        perceived_classes = classes.overrides(perceived_sheet)
        group_contexts = {
            "promis-cognicao-percebida-funcoes": "macro-14",
            "promis-cognicao-percebida-repercussoes": "macro-38",
        }
        self.assertEqual({edge["from"]["id"]: edge["to"]["id"] for edge in perceived["relations"]
                          if edge["predicate"] == "parte_de" and edge["from"]["id"] in group_contexts},
                         group_contexts)
        self.assertEqual({key for key, value in perceived_classes.items() if value == (1, "agrupamento")},
                         set(group_contexts))
        appraisals = {key for key, value in perceived_classes.items() if value == (1, "crenca")}
        self.assertEqual(len(appraisals), 7)
        self.assertTrue(all(node["source_ids"] == ["promis-adult-core-domains"] and node["status"] == "candidato"
                            for node in perceived["nodes"]))
        self.assertEqual({edge["predicate"] for edge in perceived["relations"]}, {"parte_de", "operacionaliza"})
        perceived_edges = [edge for edge in perceived["relations"] if edge["predicate"] == "operacionaliza"]
        self.assertEqual(len(perceived_edges), 5)
        self.assertEqual({edge["to"]["id"] for edge in perceived_edges}, appraisals - {
            "promis-cognicao-percebida-percepcao-notada", "promis-cognicao-percebida-impacto-qualidade-vida",
        })
        for edge in perceived_edges:
            guide = guides["indicators"][edge["from"]["id"]]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
        source_task = review.load(catalog / "ontology-source-attribution-batch.json")
        source_release = self.atlas_release(catalog, source_task["release"])
        source_base = preceding(source_release, source_task)
        self.assertEqual(review.expand_batch(source_base, source_task), source_release)
        verify_pair(source_base, source_release)
        self.assertEqual(source_task["sources"], [])
        experiment_node, = source_task["nodes"]
        relation, = source_task["relations"]
        self.assertEqual(experiment_node["kind"], "indicador")
        self.assertEqual(experiment_node["status"], "candidato")
        self.assertEqual(relation["predicate"], "operacionaliza")
        self.assertEqual(relation["to"], {"id": "johnson-fonte-externa", "version": 1})
        self.assertEqual(relation["from"], {"id": experiment_node["id"], "version": 1})
        self.assertEqual(relation["source_ids"], ["johnson-monitoramento-fonte-1993"])
        _, _, source_indicators = current_graph(source_release)
        self.assertTrue({"hirs30-fonte-externa", experiment_node["id"]}
                        .issubset(source_indicators["johnson-fonte-externa"]))
        sapa = review.load(catalog / "ontology-sapa-visibility-adaptability-batch.json")
        sapa_release = self.atlas_release(catalog, sapa["release"])
        sapa_base = preceding(sapa_release, sapa)
        sapa_sheet = catalog / "sources/hio-sapa-visibilidade-adaptacao.tsv"
        self.assertEqual(sapa["sources"], [])
        self.assertEqual(classes.batch(sapa_base, sapa_sheet, [], sapa_release["release"]), sapa)
        self.assertEqual(review.expand_batch(sapa_base, sapa), sapa_release)
        verify_pair(sapa_base, sapa_release)
        sapa_classes = classes.overrides(sapa_sheet)
        self.assertEqual(sapa_classes, {
            "sapa-preferencia-por-imagem-comum": (1, "preferencia"),
            "sapa-adaptabilidade-percebida": (1, "faceta"),
            "hirs52-imagem-comum-preferida-em-ocasiao": (1, "indicador"),
            "hirs52-ajuste-percebido-a-mudanca-de-rotina": (1, "indicador"),
        })
        self.assertEqual({edge["to"]["id"] for edge in sapa["relations"] if edge["predicate"] == "parte_de"},
                         {"sapa-fatores-estreitos"})
        self.assertTrue(all(node["source_ids"] == ["condon-sapa-spi-preprint-v1"]
                            and node["status"] == "candidato" for node in sapa["nodes"]))
        observed = [edge for edge in sapa["relations"] if edge["predicate"] == "operacionaliza"]
        self.assertEqual({edge["from"]["id"]: edge["to"]["id"] for edge in observed}, {
            "hirs52-imagem-comum-preferida-em-ocasiao": "sapa-preferencia-por-imagem-comum",
            "hirs52-ajuste-percebido-a-mudanca-de-rotina": "sapa-adaptabilidade-percebida",
        })
        for edge in observed:
            guide = guides["indicators"][edge["from"]["id"]]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
        contour = review.load(catalog / "ontology-embedded-contour-batch.json")
        contour_release = self.atlas_release(catalog, contour["release"])
        contour_base = preceding(contour_release, contour)
        self.assertEqual(review.expand_batch(contour_base, contour), contour_release)
        verify_pair(contour_base, contour_release)
        node, = contour["nodes"]
        edge, = contour["relations"]
        self.assertEqual(node["status"], "candidato")
        self.assertEqual(edge["predicate"], "operacionaliza")
        self.assertEqual(edge["to"], {"id": "chc21-gv-cf", "version": 1})
        self.assertEqual(edge["source_ids"], ["mcgrew-chc-codebook-2014"])
        self.assertTrue(guides["indicators"][node["id"]]["limitation"].strip())
        chc = review.load(catalog / "ontology-chc-perception-memory-fluency-batch.json")
        chc_release = self.atlas_release(catalog, chc["release"])
        chc_base = preceding(chc_release, chc)
        chc_sheet = catalog / "sources/hio-observaveis-chc-percepcao-memoria-fluencia.tsv"
        self.assertEqual(classes.batch(chc_base, chc_sheet, [], chc_release["release"]), chc)
        self.assertEqual(review.expand_batch(chc_base, chc), chc_release)
        verify_pair(chc_base, chc_release)
        targets = {
            "hirs54-unidades-de-sentido-lembradas-apos-narrativa": "chc21-glr-aprender-mm",
            "hirs54-associacoes-distintas-para-conceito": "chc21-glr-recuperar-fa",
            "hirs54-formulacoes-da-mesma-mensagem": "chc21-glr-recuperar-fe",
            "hirs54-elaboracoes-figurais-com-ponto-de-partida-comum": "chc21-glr-recuperar-ff",
            "hirs54-configuracao-prevista-apos-transformacoes": "chc21-gv-vz",
            "hirs54-identidade-atribuida-a-imagem-incompleta": "chc21-gv-cs",
            "hirs54-trajeto-seguido-em-campo-de-linhas": "chc21-gv-ss",
            "hirs54-julgamento-de-igualdade-com-contexto-visual": "chc21-gv-il",
        }
        self.assertEqual({edge["from"]["id"]: edge["to"]["id"] for edge in chc["relations"]}, targets)
        self.assertEqual(len(chc["relations"]), len(targets))
        self.assertEqual({row["id"] for row in chc["nodes"]}, set(targets))
        self.assertEqual(chc["sources"], [])
        self.assertTrue(all(row["kind"] == "indicador" and row["status"] == "candidato"
                            for row in chc["nodes"]))
        _, _, prior_links = current_graph(chc_base)
        _, _, current_links = current_graph(chc_release)
        for edge in chc["relations"]:
            indicator, target = edge["from"]["id"], edge["to"]["id"]
            self.assertEqual(edge["predicate"], "operacionaliza")
            self.assertEqual(edge["to"]["version"], 1)
            self.assertEqual(edge["source_ids"], ["mcgrew-chc-codebook-2014"])
            self.assertFalse(prior_links.get(target))
            self.assertEqual(set(current_links[target]), {indicator})
            guide = guides["indicators"][indicator]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
            self.assertIn("origem comum", guide["limitation"])
        existential = review.load(catalog / "ontology-pekrun-existential-emotions-batch.json")
        existential_release = self.atlas_release(catalog, existential["release"])
        existential_base = preceding(existential_release, existential)
        existential_sheet = catalog / "sources/hio-emocoes-existenciais-pekrun-2024.tsv"
        self.assertEqual(classes.batch(existential_base, existential_sheet, [],
                                       existential_release["release"]), existential)
        self.assertEqual(review.expand_batch(existential_base, existential), existential_release)
        verify_pair(existential_base, existential_release)
        domain = "pekrun-emocoes-existenciais-saude"
        states = {
            "pekrun-existencial-felicidade-ligada-a-saude",
            "pekrun-existencial-alivio-apos-recuperacao",
            "pekrun-existencial-ansiedade-por-desfecho-incerto",
            "pekrun-existencial-desesperanca-ante-desfecho-adverso",
            "pekrun-existencial-esperanca-ante-melhora",
            "pekrun-existencial-tristeza-por-alteracao-de-saude",
        }
        self.assertEqual({node["id"]: node["kind"] for node in existential["nodes"]},
                         {domain: "subdominio", **dict.fromkeys(states, "faceta")})
        self.assertTrue(all(node["status"] == "candidato" and "operationalization" not in node
                            and node["source_ids"] == ["pekrun-controle-valor-2024"]
                            for node in existential["nodes"]))
        self.assertEqual(existential["sources"], [])
        self.assertEqual(len(existential["relations"]), 7)
        self.assertEqual({edge["from"]["id"]: (edge["predicate"], edge["to"])
                          for edge in existential["relations"]}, {
                              domain: ("parte_de", {"id": "macro-03", "version": 1}),
                              **dict.fromkeys(states, ("parte_de", {"id": domain, "version": 1})),
                          })
        self.assertTrue((states | {domain}).isdisjoint(guides["indicators"]))
        existential_classes = classes.overrides(existential_sheet)
        self.assertEqual(existential_classes,
                         {domain: (1, "agrupamento"), **dict.fromkeys(states, (1, "estado"))})
        attribution = review.load(catalog / "ontology-social-attributions-context-batch.json")
        attribution_release = self.atlas_release(catalog, attribution["release"])
        attribution_base = preceding(attribution_release, attribution)
        attribution_sheet = catalog / "sources/hio-atribuicoes-sociais-contexto.tsv"
        self.assertEqual(classes.batch(attribution_base, attribution_sheet, [],
                                       attribution_release["release"]), attribution)
        self.assertEqual(review.expand_batch(attribution_base, attribution), attribution_release)
        verify_pair(attribution_base, attribution_release)
        group = "fiske-antecedentes-relacionais-percebidos"
        beliefs = {"fiske-posicao-relativa-atribuida", "fiske-competicao-intergrupal-percebida"}
        attribution_targets = {
            "hirs56-posicao-atribuida-a-equipe-ficticia": "fiske-posicao-relativa-atribuida",
            "hirs56-competicao-atribuida-entre-equipes-ficticias": "fiske-competicao-intergrupal-percebida",
            "hirs56-calor-atribuido-a-equipe-ficticia": "fiske-calor-atribuido",
            "hirs56-competencia-atribuida-a-equipe-ficticia": "fiske-competencia-atribuida",
            "hirs56-capacidade-atribuida-a-personagem-em-acao": "abele-agencia-competencia",
            "hirs56-iniciativa-atribuida-na-busca-de-objetivo": "abele-agencia-assertividade",
            "hirs56-afabilidade-atribuida-em-interacao-ficticia": "abele-comunhao-afabilidade",
            "hirs56-semelhancas-e-diferencas-percebidas-em-grupo": "grupo-homogeneidade",
        }
        self.assertEqual({node["id"]: node["kind"] for node in attribution["nodes"]},
                         {group: "subdominio", **dict.fromkeys(beliefs, "faceta"),
                          **dict.fromkeys(attribution_targets, "indicador")})
        self.assertTrue(all(node["status"] == "candidato" for node in attribution["nodes"]))
        self.assertEqual(attribution["sources"], [])
        self.assertEqual(len(attribution["relations"]), 11)
        self.assertEqual({edge["from"]["id"]: edge["to"]["id"] for edge in attribution["relations"]
                          if edge["predicate"] == "parte_de"},
                         {group: "macro-26", **dict.fromkeys(beliefs, group)})
        operations = [edge for edge in attribution["relations"] if edge["predicate"] == "operacionaliza"]
        self.assertEqual({edge["from"]["id"]: edge["to"]["id"] for edge in operations}, attribution_targets)
        _, _, prior_links = current_graph(attribution_base)
        _, _, current_links = current_graph(attribution_release)
        contexts = set()
        for edge in operations:
            indicator, target = edge["from"]["id"], edge["to"]["id"]
            self.assertFalse(prior_links.get(target))
            self.assertEqual(set(current_links[target]), {indicator})
            self.assertEqual(edge["to"]["version"], 1)
            guide = guides["indicators"][indicator]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
            self.assertIn("origem comum", guide["limitation"])
            if target.startswith("fiske-"):
                self.assertEqual(edge["source_ids"], ["fiske-conteudo-estereotipos-2002"])
                self.assertIn("um ou dois horários", guide["context"])
                contexts.add(guide["context"])
            else:
                source = "abele-agencia-comunhao-facetas-2016" if target.startswith("abele-") else "leach-identificacao-2008"
                self.assertEqual(edge["source_ids"], [source])
        self.assertEqual(len(contexts), 1)
        attribution_classes = classes.overrides(attribution_sheet)
        self.assertEqual(attribution_classes,
                         {group: (1, "agrupamento"), **dict.fromkeys(beliefs, (1, "crenca")),
                          **dict.fromkeys(attribution_targets, (1, "indicador"))})
        values = review.load(catalog / "ontology-personality-values-situated-batch.json")
        values_release = self.atlas_release(catalog, values["release"])
        values_base = preceding(values_release, values)
        values_sheet = catalog / "sources/hio-personalidade-e-valores-situados.tsv"
        self.assertEqual(classes.batch(values_base, values_sheet, [], values_release["release"]), values)
        self.assertEqual(review.expand_batch(values_base, values), values_release)
        verify_pair(values_base, values_release)
        value_targets = {
            "hirs57-franqueza-ante-vantagem-interpessoal": "hexaco-faceta-sinceridade",
            "hirs57-ganho-proprio-ante-registro-incorreto": "hexaco-faceta-justica",
            "hirs57-sinal-material-de-prestigio-na-escolha": "hexaco-faceta-desinteresse-luxo",
            "hirs57-merito-proprio-ante-reconhecimento-compartilhado": "hexaco-modestia",
            "hirs57-ordenacao-propria-mantida-em-conjunto": "hexaco-faceta-organizacao",
            "hirs57-esforco-voluntario-ate-criterio-delimitado": "hexaco-faceta-diligencia",
            "hirs57-alternativa-incomum-considerada-em-situacao-neutra": "hexaco-faceta-nao-convencionalidade",
            "hirs57-resposta-propria-apos-atrito-breve": "hexaco-faceta-paciencia",
            "hirs57-preservacao-de-imagem-ante-correcao-visivel": "schwartz21-imagem",
            "hirs57-reconhecimento-de-competencia-como-motivo-da-meta": "schwartz21-realizacao",
        }
        self.assertEqual(values["sources"], [])
        self.assertEqual({node["id"]: (node["kind"], node["status"]) for node in values["nodes"]},
                         dict.fromkeys(value_targets, ("indicador", "candidato")))
        self.assertEqual({edge["from"]["id"]: edge["to"]["id"] for edge in values["relations"]}, value_targets)
        self.assertEqual(len(values["relations"]), len(value_targets))
        _, _, previous_links = current_graph(values_base)
        _, _, new_links = current_graph(values_release)
        for edge in values["relations"]:
            indicator, target = edge["from"]["id"], edge["to"]["id"]
            self.assertEqual((edge["predicate"], edge["to"]["version"]), ("operacionaliza", 1))
            self.assertFalse(previous_links.get(target))
            self.assertEqual(set(new_links[target]), {indicator})
            source = {"hexaco-modestia": "hexaco-descricoes",
                      "schwartz21-imagem": "schwartz-refinado-2012",
                      "schwartz21-realizacao": "schwartz-refinado-2012"}.get(target, "hexaco-descricoes")
            self.assertEqual(edge["source_ids"], [source])
            guide = guides["indicators"][indicator]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
            self.assertIn("origem comum", guide["limitation"])
        value_classes = classes.overrides(values_sheet)
        self.assertEqual(value_classes, dict.fromkeys(value_targets, (1, "indicador")))
        interests = review.load(catalog / "ontology-early-situational-interest-batch.json")
        interests_release = self.atlas_release(catalog, interests["release"])
        interests_base = preceding(interests_release, interests)
        interests_sheet = catalog / "sources/hio-interesse-situacional-inicial.tsv"
        interests_sources = review.load(catalog / "sources/hio-interesse-situacional-fontes.json")
        self.assertEqual(classes.batch(interests_base, interests_sheet, interests_sources,
                                       interests_release["release"]), interests)
        self.assertEqual(review.expand_batch(interests_base, interests), interests_release)
        verify_pair(interests_base, interests_release)
        interest_group = "renninger-interesse-situacional-inicial"
        interest_states = {"renninger-interesse-situacional-disparado", "renninger-interesse-situacional-mantido"}
        interest_contexts = {
            "renninger-novidade-no-contato-com-conteudo", "renninger-escolha-de-procedimento-na-exploracao",
            "renninger-trabalho-conjunto-no-conteudo", "renninger-manipulacao-de-material-na-exploracao",
            "renninger-ligacao-do-conteudo-a-experiencia-propria",
        }
        interest_targets = {f"hirs58-{id_.removeprefix('renninger-')}": id_
                            for id_ in interest_states | interest_contexts}
        interest_source = "renninger-bachrach-hidi-interesse-2019"
        self.assertEqual([(record["id"], record["locator"]) for record in interests["sources"]],
                         [(interest_source, "https://doi.org/10.1016/j.lcsi.2018.11.007")])
        self.assertEqual({node["id"]: node["kind"] for node in interests["nodes"]},
                         {interest_group: "subdominio",
                          **dict.fromkeys(interest_states | interest_contexts, "faceta"),
                          **dict.fromkeys(interest_targets, "indicador")})
        self.assertTrue(all(node["status"] == "candidato" and node["source_ids"] == [interest_source]
                            for node in interests["nodes"]))
        self.assertEqual(len(interests["relations"]), 15)
        relations = {edge["from"]["id"]: (edge["predicate"], edge["to"]["id"])
                     for edge in interests["relations"]}
        self.assertEqual(relations, {interest_group: ("parte_de", "macro-07"),
                                    **dict.fromkeys(interest_states | interest_contexts, ("parte_de", interest_group)),
                                    **{id_: ("operacionaliza", target) for id_, target in interest_targets.items()}})
        self.assertTrue(all(edge["source_ids"] == [interest_source] and edge["to"]["version"] == 1
                            for edge in interests["relations"]))
        _, _, prior_interest_links = current_graph(interests_base)
        _, _, current_interest_links = current_graph(interests_release)
        for indicator, target in interest_targets.items():
            self.assertFalse(prior_interest_links.get(target))
            self.assertEqual(set(current_interest_links[target]), {indicator})
            guide = guides["indicators"][indicator]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
            self.assertIn("origem comum", guide["limitation"])
        interest_activities = [
            entry for entry in review.load(catalog / "hmaa-protocols.json")["activities"]
            if entry["protocol"]["atlas_node"] in interest_targets
        ]
        expected_interest_activities = {
            "situar_surgimento_de_interesse_por_conteudo": "hirs58-interesse-situacional-disparado",
            "situar_continuidade_de_interesse_no_mesmo_contato": "hirs58-interesse-situacional-mantido",
            "distinguir_opcao_oferecida_e_escolha_na_exploracao": "hirs58-escolha-de-procedimento-na-exploracao",
            "descrever_disponibilidade_e_manuseio_durante_exploracao": "hirs58-manipulacao-de-material-na-exploracao",
            "situar_ligacao_de_conteudo_com_experiencia_anterior": "hirs58-ligacao-do-conteudo-a-experiencia-propria",
            "situar_novidade_diante_de_referencia_previa": "hirs58-novidade-no-contato-com-conteudo",
            "distinguir_contribuicoes_integradas_ao_estudo": "hirs58-trabalho-conjunto-no-conteudo",
        }
        self.assertEqual(len(interest_activities), len(expected_interest_activities))
        self.assertEqual({entry["id"]: entry["protocol"]["atlas_node"] for entry in interest_activities},
                         expected_interest_activities)
        self.assertEqual(set(expected_interest_activities.values()), set(interest_targets))
        consents = set()
        for entry in interest_activities:
            protocol = entry["protocol"]
            self.assertEqual((entry["scope"], entry["edition"], entry["eligibility"]),
                             (interest_group, "1.0.0", "protocolo_descritivo_original"))
            self.assertIn(f"Fonte {interest_source}.", protocol["execution"]["reason"])
            self.assertTrue(protocol["consent"].strip())
            consents.add(protocol["consent"])
        self.assertEqual(len(consents), len(interest_activities))
        interest_classes = classes.overrides(interests_sheet)
        self.assertEqual(interest_classes, {interest_group: (1, "agrupamento"),
                                           **dict.fromkeys(interest_states, (1, "estado")),
                                           **dict.fromkeys(interest_contexts, (1, "contexto")),
                                           **dict.fromkeys(interest_targets, (1, "indicador"))})
        cognitive_social = review.load(catalog / "ontology-cognitive-social-source-observables-batch.json")
        cognitive_social_release = self.atlas_release(catalog, cognitive_social["release"])
        cognitive_social_base = preceding(cognitive_social_release, cognitive_social)
        cognitive_social_sheet = catalog / "sources/hio-observaveis-cognitivo-sociais.tsv"
        self.assertEqual(classes.batch(cognitive_social_base, cognitive_social_sheet, [],
                                       cognitive_social_release["release"]), cognitive_social)
        self.assertEqual(review.expand_batch(cognitive_social_base, cognitive_social), cognitive_social_release)
        verify_pair(cognitive_social_base, cognitive_social_release)
        chc = "mcgrew-chc-codebook-2014"
        rdoc = "nimh-rdoc-definitions"
        cognitive_social_targets = {
            "hirs59-fonte-pratica-para-localizar-informacao": ("chc21-gc-k0", "macro-24", chc),
            "hirs59-nomes-de-objetos-e-tempo-observado": ("chc21-glr-recuperar-na", "macro-17", chc),
            "hirs59-pulso-audivel-reconhecido-e-mantido": ("chc21-ga-u8", "macro-16", chc),
            "hirs59-inicio-de-efeito-atribuido-ao-proprio-movimento": ("rdoc21-agencia-motora", "macro-37", rdoc),
            "hirs59-atribuicao-de-crenca-a-personagem-com-acesso-limitado": ("rdoc21-estados-outros", "macro-26", rdoc),
        }
        self.assertEqual(cognitive_social["sources"], [])
        self.assertEqual({node["id"]: (node["kind"], node["version"], node["status"], node["source_ids"])
                          for node in cognitive_social["nodes"]},
                         {indicator: ("indicador", 1, "candidato", [source])
                          for indicator, (_, _, source) in cognitive_social_targets.items()})
        self.assertEqual(len(cognitive_social["relations"]), len(cognitive_social_targets))
        self.assertEqual({edge["from"]["id"]: (edge["predicate"], edge["to"], edge["source_ids"])
                          for edge in cognitive_social["relations"]},
                         {indicator: ("operacionaliza", {"id": target, "version": 1}, [source])
                          for indicator, (target, _, source) in cognitive_social_targets.items()})
        _, _, previous_cognitive_social_links = current_graph(cognitive_social_base)
        active, parents, cognitive_social_links = current_graph(cognitive_social_release)
        macros = {id_ for id_, node in active.items() if node["kind"] == "macrodominio"}
        for indicator, (target, macro, source) in cognitive_social_targets.items():
            self.assertFalse(previous_cognitive_social_links.get(target))
            self.assertEqual(cognitive_social_links[target], {indicator: {source}})
            self.assertEqual(containing_macros(indicator, macros, parents), [macro])
            guide = guides["indicators"][indicator]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
            self.assertIn("origem comum", guide["limitation"])
        cognitive_social_classes = classes.overrides(cognitive_social_sheet)
        self.assertEqual(cognitive_social_classes, dict.fromkeys(cognitive_social_targets, (1, "indicador")))
        published = review.load(catalog / "ontology.json")
        mapping = reviewed_sheet_classes(catalog / "sources")
        classified = classes.manifest(published, mapping)
        self.assertEqual(classified, review.load(catalog / "ontology-scientific-classes.json"))
        expected = {"atus24-010101":"atividade", "atus24-010101-min":"indicador",
                    "cif-b114":"condicao_funcional", "tci-dano":"traco_latente",
                    "rdoc23-posicoes":"capacidade_cognitiva", "caps-unidades-expectativas":"crenca",
                    "occ-eventos":"agrupamento", "ryff-proposito-vida":"faceta",
                    "amabile-ambiente-social":"contexto", "gollwitzer-ocasiao-antecipada":"contexto",
                    "zelazo-contexto-saliente":"contexto", "zelazo-contexto-relativamente-neutro":"contexto",
                    "watson-dimensoes-afetivas-positivo-referenciado":"estado",
                    "watson-dimensoes-afetivas-negativo-referenciado":"estado",
                    "broadbent-lapsos-cotidianos-memoria":"comportamento",
                    "epstein-modos-de-pensamento-confianca-intuicao":"crenca",
                    "chc21-glr-recuperar-fx":"capacidade_cognitiva", "chc21-gv-pi":"capacidade_cognitiva",
                    "chc21-ga-u1-u9":"capacidade_cognitiva",
                    "fiske-competencia-atribuida":"crenca", "rose-corruminacao-relatada":"comportamento",
                    "lang-carstensen-tempo-futuro-percebido":"crenca",
                    "lang-carstensen-meta-conhecimento":"preferencia",
                    "bpnt-frustracao-autonomia":"estado", "bpnt-importancia-declarada":"preferencia",
                    "pekrun-controle-percebido":"crenca", "pekrun-resultado-alegria":"estado",
                    "pekrun-resultado-esperanca":"estado"}
        self.assertEqual({key: classified["nodes"][key]["class"] for key in expected}, expected)
        mapping["tci-dano"] = (1234, "traco_latente")
        with self.assertRaisesRegex(ValueError, "revisão"):
            classes.manifest(published, mapping)
        for result in reviews:
            result.result()

    def test_aesthetic_response_groups_preserve_conceptual_scope_and_provenance(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-aesthetic-response-conceptual-groups-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-respostas-esteticas-schindler.tsv"
        sources = review.load(catalog / "sources/hio-respostas-esteticas-schindler-fontes.json")
        source = "schindler-emocoes-esteticas-2017"
        self.assertEqual([(row["id"], row["locator"]) for row in sources],
                         [(source, "https://doi.org/10.1371/journal.pone.0178899")])
        self.assertIn("Creative Commons Attribution", sources[0]["citation"])
        self.assertEqual(classes.batch(base, sheet, sources, release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        review.assess(base, release)

        prototypical = "estetica-schindler-respostas-prototipicas"
        epistemic = "estetica-schindler-respostas-epistemicas"
        groups = {prototypical, epistemic}
        parent_by_state = {
            "estetica-schindler-fascinio": prototypical,
            "estetica-schindler-comocao": prototypical,
            "estetica-schindler-assombro": prototypical,
            "estetica-schindler-nostalgia": prototypical,
            "estetica-schindler-desafio-interpretativo": epistemic,
            "estetica-schindler-esclarecimento-percebido": epistemic,
        }
        self.assertEqual(len(batch["nodes"]), 8)
        self.assertEqual({row["id"]: row["kind"] for row in batch["nodes"]},
                         {**dict.fromkeys(groups, "subdominio"), **dict.fromkeys(parent_by_state, "faceta")})
        self.assertTrue(all(row["source_ids"] == [source] and row["version"] == 1
                            and row["status"] == "candidato" for row in batch["nodes"]))
        expected_parents = {**dict.fromkeys(groups, "macro-35"), **parent_by_state}
        self.assertEqual(len(batch["relations"]), len(expected_parents))
        self.assertEqual({edge["from"]["id"]: (edge["predicate"], edge["to"], edge["source_ids"])
                          for edge in batch["relations"]},
                         {node: ("parte_de", {"id": parent, "version": 1}, [source])
                          for node, parent in expected_parents.items()})
        self.assertEqual(classes.overrides(sheet),
                         {**dict.fromkeys(groups, (1, "agrupamento")), **dict.fromkeys(parent_by_state, (1, "estado"))})
        _, _, linked_indicators = current_graph(release)
        self.assertTrue(all(not linked_indicators.get(node) for node in expected_parents))

    def test_belonging_context_distinguishes_participation_opportunity_motive_and_perception(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-belonging-context-allen-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-pertencimento-contextual-allen.tsv"
        sources = review.load(catalog / "sources/hio-pertencimento-contextual-allen-fontes.json")
        source = "allen-quadro-pertencimento-2021"
        self.assertEqual([(row["id"], row["locator"]) for row in sources],
                         [(source, "https://doi.org/10.1080/00049530.2021.1883409")])
        self.assertEqual(classes.batch(base, sheet, sources, release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        review.assess(base, release)
        subgroup = "allen-pertencimento-contextos"
        concepts = {
            "allen-acesso-contexto-de-convivencia": "contexto",
            "allen-motivo-de-conexao-com-lugar": "preferencia",
            "allen-encaixe-percebido-em-ambiente": "crenca",
        }
        self.assertEqual(len(batch["nodes"]), 4)
        self.assertEqual({node["id"]: node["kind"] for node in batch["nodes"]},
                         {subgroup: "subdominio", **dict.fromkeys(concepts, "faceta")})
        self.assertTrue(all(node["status"] == "candidato" and node["source_ids"] == [source]
                            and node["version"] == 1 for node in batch["nodes"]))
        self.assertEqual(classes.overrides(sheet),
                         {subgroup: (1, "agrupamento"),
                          **{identifier: (1, value) for identifier, value in concepts.items()}})
        self.assertEqual(len(batch["relations"]), 4)
        self.assertEqual({edge["from"]["id"]: (edge["predicate"], edge["to"], edge["source_ids"])
                          for edge in batch["relations"]},
                         {identifier: ("parte_de", {"id": parent, "version": 1}, [source])
                          for identifier, parent in {subgroup: "macro-32", **dict.fromkeys(concepts, subgroup)}.items()})
        previous, _, previous_links = current_graph(base)
        active, _, links = current_graph(release)
        for existing in ("cif-d9-comunidade", "cif-d910", "vignoles-pertencimento-identitario"):
            self.assertEqual(active[existing], previous[existing])
        self.assertEqual(links, previous_links)

    def test_belonging_and_aesthetic_indicators_add_distinct_source_grounded_targets(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-belonging-aesthetic-observables-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-observaveis-pertencimento-estetica.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        review.assess(base, release)
        belonging = "allen-quadro-pertencimento-2021"
        aesthetic = "schindler-emocoes-esteticas-2017"
        targets = {
            "hirs62-acesso-descrito-a-convivencia": ("allen-acesso-contexto-de-convivencia", belonging, "macro-32"),
            "hirs62-conexao-com-lugar-citada-como-razao": ("allen-motivo-de-conexao-com-lugar", belonging, "macro-32"),
            "hirs62-ter-lugar-percebido-na-convivencia": ("allen-encaixe-percebido-em-ambiente", belonging, "macro-32"),
            "hirs62-atencao-cativada-por-elemento-estetico": ("estetica-schindler-fascinio", aesthetic, "macro-35"),
            "hirs62-sensacao-de-ser-tocado-pelo-objeto-estetico": ("estetica-schindler-comocao", aesthetic, "macro-35"),
            "hirs62-passagem-percebida-a-sentido-estetico": ("estetica-schindler-esclarecimento-percebido", aesthetic, "macro-35"),
        }
        self.assertEqual(batch["sources"], [])
        self.assertEqual(len(batch["nodes"]), len(targets))
        self.assertEqual(len(batch["relations"]), len(targets))
        self.assertEqual(classes.overrides(sheet), dict.fromkeys(targets, (1, "indicador")))
        self.assertEqual({edge["from"]["id"]: (edge["predicate"], edge["to"], edge["source_ids"])
                          for edge in batch["relations"]},
                         {indicator: ("operacionaliza", {"id": target, "version": 1}, [source])
                          for indicator, (target, source, _) in targets.items()})
        _, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        macros = {key for key, value in active.items() if value["kind"] == "macrodominio"}
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        for indicator, (target, source, macro) in targets.items():
            self.assertEqual((active[indicator]["kind"], active[indicator]["status"], active[indicator]["source_ids"]),
                             ("indicador", "candidato", [source]))
            self.assertFalse(previous_links.get(target))
            self.assertEqual(links[target], {indicator: {source}})
            self.assertEqual(containing_macros(indicator, macros, parents), [macro])
            guide = guides[indicator]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
            self.assertIn("origem comum", guide["limitation"])

    def test_method_diverse_observables_bind_distinct_targets_without_combining_methods(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-method-diverse-observables-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-observaveis-metodos-distintos.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        targets = {
            "hirs63-companhia-escolhida-com-tarefa-equivalente": ("hexaco-faceta-sociabilidade", "hexaco-descricoes", "macro-01"),
            "hirs63-segmento-inicial-de-fala-discriminado": ("chc21-ga-pc", "mcgrew-chc-codebook-2014", "macro-16"),
            "hirs63-gesto-nao-facial-emitido-para-mensagem-neutra": ("rdoc-producao-sinais-nao-faciais", "nimh-rdoc-definitions", "macro-25"),
            "hirs63-anseio-pelo-passado-evocado-na-apreciacao": ("estetica-schindler-nostalgia", "schindler-emocoes-esteticas-2017", "macro-35"),
        }
        self.assertEqual(len(batch["nodes"]), len(targets))
        self.assertEqual(len(batch["relations"]), len(targets))
        self.assertEqual(classes.overrides(sheet), dict.fromkeys(targets, (1, "indicador")))
        self.assertEqual({edge["from"]["id"]: (edge["predicate"], edge["to"], edge["source_ids"])
                          for edge in batch["relations"]},
                         {indicator: ("operacionaliza", {"id": target, "version": 1}, [source])
                          for indicator, (target, source, _) in targets.items()})
        _, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        macros = {key for key, value in active.items() if value["kind"] == "macrodominio"}
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        for indicator, (target, source, macro) in targets.items():
            self.assertEqual((active[indicator]["kind"], active[indicator]["status"], active[indicator]["source_ids"]),
                             ("indicador", "candidato", [source]))
            self.assertFalse(previous_links.get(target))
            self.assertEqual(links[target], {indicator: {source}})
            self.assertEqual(containing_macros(indicator, macros, parents), [macro])
            guide = guides[indicator]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
            self.assertIn("compartilhar origem", guide["limitation"])
        phoneme = "hirs63-segmento-inicial-de-fala-discriminado"
        self.assertIn("se os segmentos iniciais coincidem", active[phoneme]["definition"])
        self.assertIn("iguais ou diferentes", guides[phoneme]["method"])
        self.assertIn("sem contraste fonológico demonstrado", guides[phoneme]["limitation"])

    def test_balanced_acquisition_adds_reviewed_direct_observables_in_eight_macros(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-balanced-operational-acquisition-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-observaveis-aquisicao-equilibrada.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        self.assertEqual(len(batch["nodes"]), 10)
        self.assertEqual(len(batch["relations"]), 10)
        added = {node["id"] for node in batch["nodes"]}
        self.assertEqual(classes.overrides(sheet), dict.fromkeys(added, (1, "indicador")))
        old, _, old_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual(set(active) - set(old), added)
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        macros = {key for key, value in active.items() if value["kind"] == "macrodominio"}
        targets, scopes, sources = set(), set(), set()
        for edge in batch["relations"]:
            identifier = edge["from"]["id"]
            target = edge["to"]["id"]
            targets.add(target)
            scopes.update(containing_macros(identifier, macros, parents))
            sources.update(edge["source_ids"])
            self.assertIn(identifier, added)
            self.assertEqual(edge["predicate"], "operacionaliza")
            self.assertEqual(edge["to"]["version"], old[target]["version"])
            self.assertEqual(active[identifier]["status"], "candidato")
            self.assertEqual(active[identifier]["source_ids"], edge["source_ids"])
            self.assertFalse(old_links.get(target))
            self.assertEqual(links[target], {identifier: set(edge["source_ids"])})
            guide = guides[identifier]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
            self.assertIn("compartilhar origem", guide["limitation"])
        self.assertEqual(len(targets), 10)
        self.assertEqual(scopes, {"macro-04", "macro-15", "macro-16", "macro-18",
                                  "macro-26", "macro-35", "macro-37", "macro-47"})
        self.assertEqual(sources, {"dunlosky-aprendizagem-2013", "mcgrew-chc-codebook-2014",
                                   "nimh-rdoc-definitions", "roediger-karpicke-2006",
                                   "schindler-emocoes-esteticas-2017", "zaki-williams-regulacao-interpessoal-2013"})

    def test_metacognitive_theory_origins_preserve_existing_types_and_direct_links(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-metacognitive-theory-origins-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-origens-teorias-metacognitivas.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        source = "schraw-moshman-teorias-metacognitivas-1995"
        group = "schraw-moshman-origens-de-teorias"
        facets = {"schraw-moshman-origem-aprendizagem-cultural", "schraw-moshman-origem-elaboracao-individual",
                  "schraw-moshman-origem-construcao-entre-pares"}
        before, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in before}, before)
        self.assertEqual(links, previous_links)
        self.assertEqual(set(active) - set(before), facets | {group})
        self.assertEqual(len(batch["relations"]), 4)
        self.assertTrue(all(edge["predicate"] == "parte_de" and edge["source_ids"] == [source]
                            for edge in batch["relations"]))
        self.assertEqual(parents[group], {"macro-14"})
        self.assertEqual(classes.overrides(sheet), {**dict.fromkeys(facets, (1, "faceta")), group: (1, "agrupamento")})
        for item in facets:
            self.assertEqual(parents[item], {group})
            self.assertEqual((active[item]["kind"], active[item]["version"], active[item]["source_ids"]),
                             ("faceta", 1, [source]))
            self.assertEqual(active[item]["status"], "candidato")
        self.assertEqual(active[group]["kind"], "subdominio")
        self.assertIn("podem interagir", active[group]["definition"])

    def test_sleep_fatigue_curation_keeps_state_perception_and_function_separate(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-sleep-fatigue-conceptual-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-sono-e-fadiga-conceitual.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        self.assertEqual(len(batch["nodes"]), 8)
        self.assertEqual(len(batch["relations"]), 8)
        sources = ("nimh-rdoc-definitions", "promis-adult-core-domains")
        items = {
            "rdoc-arquitetura-estados-sono": ("macro-41", "agrupamento", sources[0], "macro-41"),
            "rdoc-sono-estado-nrem": ("rdoc-arquitetura-estados-sono", "estado", sources[0], "macro-41"),
            "rdoc-sono-estado-rem": ("rdoc-arquitetura-estados-sono", "estado", sources[0], "macro-41"),
            "rdoc-sono-regulacao-homeostatica": ("rdoc-regulacao-sono-vigilia", "faceta", sources[0], "macro-41"),
            "promis-sono-profundidade-percebida": ("promis-experiencia-sono", "faceta", sources[1], "macro-41"),
            "promis-experiencia-fadiga": ("macro-45", "agrupamento", sources[1], "macro-45"),
            "promis-fadiga-cansaco-percebido": ("promis-experiencia-fadiga", "estado", sources[1], "macro-45"),
            "promis-fadiga-interferencia-no-cotidiano": ("promis-experiencia-fadiga", "condicao_funcional", sources[1], "macro-45"),
        }
        self.assertEqual(classes.overrides(sheet), {key: (1, category) for key, (_, category, _, _) in items.items()})
        before, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        macros = {key for key, value in active.items() if value["kind"] == "macrodominio"}
        self.assertEqual({key: active[key] for key in before}, before)
        self.assertEqual(links, previous_links)
        self.assertEqual(set(active) - set(before), set(items))
        self.assertEqual({edge["from"]["id"]: edge["predicate"] for edge in batch["relations"]},
                         dict.fromkeys(items, "parte_de"))
        for key, (parent, category, source, macro) in items.items():
            self.assertEqual(parents[key], {parent})
            self.assertEqual(containing_macros(key, macros, parents), [macro])
            self.assertEqual((active[key]["version"], active[key]["status"], active[key]["source_ids"]),
                             (1, "candidato", [source]))
            self.assertEqual(active[key]["kind"], "subdominio" if category == "agrupamento" else "faceta")

    def test_aesthetic_affect_curation_adds_states_without_reclassifying_existing_objects(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-aesthetic-affect-contrast-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-respostas-esteticas-agrado-desagrado.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        self.assertEqual(len(batch["nodes"]), 6)
        self.assertEqual(len(batch["relations"]), 6)
        pleasant = "estetica-schindler-respostas-agradaveis"
        unpleasant = "estetica-schindler-respostas-desagradaveis"
        groups = {pleasant, unpleasant}
        states = {
            "estetica-schindler-divertimento": pleasant,
            "estetica-schindler-relaxamento": pleasant,
            "estetica-schindler-feiura-sentida": unpleasant,
            "estetica-schindler-tedio-apreciacao": unpleasant,
        }
        self.assertEqual(classes.overrides(sheet), {**dict.fromkeys(groups, (1, "agrupamento")),
                                                     **dict.fromkeys(states, (1, "estado"))})
        before, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in before}, before)
        self.assertEqual(links, previous_links)
        self.assertEqual(set(active) - set(before), groups | set(states))
        source = ["schindler-emocoes-esteticas-2017"]
        self.assertTrue(all(edge["predicate"] == "parte_de" and edge["source_ids"] == source
                            for edge in batch["relations"]))
        for group in groups:
            self.assertEqual(parents[group], {"macro-35"})
            self.assertEqual(active[group]["kind"], "subdominio")
        for state, parent in states.items():
            self.assertEqual(parents[state], {parent})
            self.assertEqual(active[state]["kind"], "faceta")
            self.assertEqual((active[state]["status"], active[state]["version"], active[state]["source_ids"]),
                             ("candidato", 1, source))

    def test_value_objects_and_plan_functions_preserve_conceptual_boundaries(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-activity-value-plan-function-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-valor-da-atividade-e-funcoes-do-plano.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        self.assertEqual(len(batch["nodes"]), 8)
        self.assertEqual(len(batch["relations"]), 8)
        value = "pekrun-objetos-e-razoes-do-valor"
        plan = "gollwitzer-finalidades-do-plano-em-execucao"
        value_facets = {f"pekrun-valor-{reason}-{object_name}"
                        for reason in ("intrinseco", "instrumental")
                        for object_name in ("da-atividade", "do-resultado")}
        functions = {"gollwitzer-plano-para-iniciar-na-ocasiao", "gollwitzer-plano-para-proteger-acao-em-curso"}
        self.assertEqual(classes.overrides(sheet), {value: (1, "agrupamento"), plan: (1, "agrupamento"),
                                                     **dict.fromkeys(value_facets, (1, "preferencia")),
                                                     **dict.fromkeys(functions, (1, "faceta"))})
        before, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in before}, before)
        self.assertEqual(links, previous_links)
        self.assertEqual(set(active) - set(before), {value, plan} | value_facets | functions)
        self.assertTrue(all(edge["predicate"] == "parte_de" for edge in batch["relations"]))
        self.assertEqual(parents[value], {"macro-06"})
        self.assertEqual(parents[plan], {"macro-09"})
        for group, items, source in (
            (value, value_facets, "pekrun-controle-valor-2024"),
            (plan, functions, "gollwitzer-intencoes-implementacao-1999"),
        ):
            self.assertEqual((active[group]["kind"], active[group]["source_ids"]), ("subdominio", [source]))
            for item in items:
                self.assertEqual(parents[item], {group})
                self.assertEqual((active[item]["kind"], active[item]["status"], active[item]["version"],
                                  active[item]["source_ids"]), ("faceta", "candidato", 1, [source]))

    def test_contextual_observations_add_only_eight_direct_links(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-local-operational-diversity-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-observaveis-de-contextos-diversos.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        added = {node["id"] for node in batch["nodes"]}
        self.assertEqual(len(added), 8)
        self.assertEqual(len(batch["relations"]), 8)
        self.assertEqual(classes.overrides(sheet), dict.fromkeys(added, (1, "indicador")))
        old, _, old_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual(set(active) - set(old), added)
        self.assertEqual({key: active[key] for key in old}, old)
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        macros = {key for key, value in active.items() if value["kind"] == "macrodominio"}
        targets, scopes, sources = set(), set(), set()
        for edge in batch["relations"]:
            indicator, target = edge["from"]["id"], edge["to"]["id"]
            targets.add(target)
            scopes.update(containing_macros(indicator, macros, parents))
            sources.update(edge["source_ids"])
            self.assertIn(indicator, added)
            self.assertEqual(edge["predicate"], "operacionaliza")
            self.assertEqual(edge["to"]["version"], old[target]["version"])
            self.assertEqual(active[indicator]["status"], "candidato")
            self.assertEqual(active[indicator]["source_ids"], edge["source_ids"])
            self.assertFalse(old_links.get(target))
            self.assertEqual(links[target], {indicator: set(edge["source_ids"])})
            guide = guides[indicator]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
            self.assertIn("origem comum", guide["limitation"])
            self.assertIn("recusa", guide["limitation"])
        self.assertEqual(len(targets), 8)
        self.assertEqual(scopes, {"macro-05", "macro-06", "macro-09", "macro-14", "macro-25", "macro-45"})
        self.assertEqual(sources, {"gollwitzer-intencoes-implementacao-1999", "martin-usos-humor-2003",
                                   "nimh-rdoc-definitions", "pekrun-controle-valor-2024",
                                   "promis-adult-core-domains", "schraw-moshman-teorias-metacognitivas-1995"})
        self.assertEqual({target for target in set(links) | set(old_links) if links.get(target) != old_links.get(target)},
                         targets)

    def test_creative_operations_and_digital_adoption_preserve_distinct_sources_and_types(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-problem-technology-taxonomy-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-resolucao-criativa-e-adocao-digital.tsv"
        sources = review.load(catalog / "sources/hio-resolucao-criativa-e-adocao-digital-fontes.json")
        self.assertEqual(classes.batch(base, sheet, sources, release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], sources)
        self.assertEqual(len(batch["nodes"]), 8)
        self.assertEqual(len(batch["relations"]), 8)
        creativity = "amabile-funcoes-no-processo-de-solucao-criativa"
        adoption = "sdt-adocao-de-tecnologia-recorte-conceitual"
        operations = {"amabile-explicitacao-do-problema-criativo", "amabile-preparacao-para-solucao-criativa",
                      "amabile-teste-de-viabilidade-da-solucao", "amabile-comunicacao-da-solucao-proposta"}
        motive = "sdt-motivo-de-adocao-tecnologia-especifica"
        competence = "sdt-competencia-percebida-uso-tecnologia-especifica"
        self.assertEqual(classes.overrides(sheet), {creativity: (1, "agrupamento"), adoption: (1, "agrupamento"),
                                                     **dict.fromkeys(operations, (1, "comportamento")),
                                                     motive: (1, "faceta"), competence: (1, "crenca")})
        before, _, prior_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in before}, before)
        self.assertEqual(links, prior_links)
        self.assertEqual(set(active) - set(before), operations | {creativity, adoption, motive, competence})
        self.assertEqual(parents[creativity], {"macro-21"})
        self.assertEqual(parents[adoption], {"macro-48"})
        self.assertEqual({row["id"] for row in sources}, {"sdt-acta-descricao-institucional"})
        self.assertTrue(all(edge["predicate"] == "parte_de" for edge in batch["relations"]))
        for parent, items, source in (
            (creativity, operations, "amabile-criatividade-componentes-2012"),
            (adoption, {motive, competence}, "sdt-acta-descricao-institucional"),
        ):
            for item in items:
                self.assertEqual(parents[item], {parent})
                self.assertEqual((active[item]["kind"], active[item]["status"], active[item]["version"],
                                  active[item]["source_ids"]), ("faceta", "candidato", 1, [source]))

    def test_declarative_operations_and_agreement_hypothesis_stay_separate(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-memory-agreement-processes-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-processos-memoria-declarativa-e-concordancia.tsv"
        sources = review.load(catalog / "sources/hio-memoria-declarativa-e-concordancia-fontes.json")
        self.assertEqual(classes.batch(base, sheet, sources, release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], sources)
        self.assertEqual(len(batch["nodes"]), 7)
        self.assertEqual(len(batch["relations"]), 7)
        memory = "rdoc-operacoes-da-memoria-declarativa"
        language = "wagers-atracao-na-compreensao-de-concordancia"
        operations = {"rdoc-codificacao-declarativa", "rdoc-consolidacao-declarativa", "rdoc-recuperacao-declarativa"}
        effect = "wagers-efeito-de-atracao-ante-violacao"
        hypothesis = "wagers-hipotese-de-interferencia-na-recuperacao"
        self.assertEqual(classes.overrides(sheet), {memory: (1, "agrupamento"), language: (1, "agrupamento"),
                                                     **dict.fromkeys(operations | {effect, hypothesis}, (1, "faceta"))})
        before, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in before}, before)
        self.assertEqual(links, previous_links)
        self.assertEqual(set(active) - set(before), operations | {memory, language, effect, hypothesis})
        self.assertEqual(parents[memory], {"macro-17"})
        self.assertEqual(parents[language], {"macro-24"})
        self.assertTrue(all(edge["predicate"] == "parte_de" for edge in batch["relations"]))
        for parent, items, source in (
            (memory, operations, "nimh-rdoc-definitions"),
            (language, {effect, hypothesis}, "wagers-lau-phillips-atracao-concordancia-2009"),
        ):
            self.assertEqual(active[parent]["kind"], "subdominio")
            for item in items:
                self.assertEqual(parents[item], {parent})
                self.assertEqual((active[item]["kind"], active[item]["status"], active[item]["version"],
                                  active[item]["source_ids"]), ("faceta", "candidato", 1, [source]))
        self.assertIn("experimentos de compreensão em inglês", active[effect]["definition"])
        self.assertTrue(active[hypothesis]["definition"].startswith("Hipótese"))

    def test_causal_appraisals_and_habit_cues_remain_conceptual(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-causal-appraisal-habit-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-avaliacoes-causais-e-pistas-habituais.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        self.assertEqual(len(batch["nodes"]), 8)
        self.assertEqual(len(batch["relations"]), 8)
        appraisal = "pekrun-expectativas-e-atribuicoes-causais"
        habits = "rdoc-pistas-e-rotinas-cognitivas-habituais"
        beliefs = {"pekrun-expectativa-de-resultado-por-condicao", "pekrun-atribuicao-retrospectiva-a-propria-intencao",
                   "pekrun-atribuicao-retrospectiva-a-condicao-situacional"}
        cues = {"rdoc-pista-ambiental-de-rotina-habitual", "rdoc-pista-interna-de-rotina-habitual"}
        sequence = "rdoc-sequencia-cognitiva-habitual"
        self.assertEqual(classes.overrides(sheet), {
            appraisal: (1, "agrupamento"), habits: (1, "agrupamento"),
            **dict.fromkeys(beliefs, (1, "crenca")), **dict.fromkeys(cues, (1, "contexto")), sequence: (1, "faceta"),
        })
        old, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in old}, old)
        self.assertEqual(links, previous_links)
        self.assertEqual(set(active) - set(old), {appraisal, habits, sequence} | beliefs | cues)
        self.assertEqual(parents[appraisal], {"macro-23"})
        self.assertEqual(parents[habits], {"macro-39"})
        self.assertTrue(all(edge["predicate"] == "parte_de" for edge in batch["relations"]))
        for parent, items, source in (
            (appraisal, beliefs, "pekrun-controle-valor-2024"),
            (habits, cues | {sequence}, "nimh-rdoc-definitions"),
        ):
            self.assertEqual((active[parent]["kind"], active[parent]["source_ids"]), ("subdominio", [source]))
            for item in items:
                self.assertEqual(parents[item], {parent})
                self.assertEqual((active[item]["kind"], active[item]["status"], active[item]["version"],
                                  active[item]["source_ids"]), ("faceta", "candidato", 1, [source]))

    def test_outcome_affect_and_selective_attachment_use_nested_conceptual_scopes(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-outcome-affect-attachment-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-emocoes-de-desfecho-e-vinculo-seletivo.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        self.assertEqual(len(batch["nodes"]), 9)
        self.assertEqual(len(batch["relations"]), 9)
        prospective = "pekrun-emocoes-de-desfechos-prospectivos"
        retrospective = "pekrun-emocoes-de-desfechos-retrospectivos"
        attachment = "rdoc-processos-de-vinculo-seletivo"
        emotions = {
            "pekrun-alegria-antecipada-de-exito": prospective, "pekrun-seguranca-serena-de-exito": prospective,
            "pekrun-contentamento-apos-exito": retrospective, "pekrun-decepcao-apos-desfecho": retrospective,
        }
        bonds = {"rdoc-afiliacao-seletiva-por-vinculo", "rdoc-resposta-a-interrupcao-de-vinculo"}
        groups = {prospective: "pekrun-emocoes-resultado", retrospective: "pekrun-emocoes-resultado",
                  attachment: "rdoc20-afiliacao"}
        self.assertEqual(classes.overrides(sheet), {
            **dict.fromkeys(groups, (1, "agrupamento")),
            **dict.fromkeys(emotions, (1, "estado")), **dict.fromkeys(bonds, (1, "faceta")),
        })
        before, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in before}, before)
        self.assertEqual(links, previous_links)
        self.assertEqual(set(active) - set(before), set(groups) | set(emotions) | bonds)
        self.assertTrue(all(edge["predicate"] == "parte_de" for edge in batch["relations"]))
        for group, parent in groups.items():
            self.assertEqual(parents[group], {parent})
            self.assertEqual(active[group]["kind"], "subdominio")
        for item, parent in {**emotions, **dict.fromkeys(bonds, attachment)}.items():
            self.assertEqual(parents[item], {parent})
            source = "nimh-rdoc-definitions" if parent == attachment else "pekrun-controle-valor-2024"
            self.assertEqual((active[item]["kind"], active[item]["version"], active[item]["status"],
                              active[item]["source_ids"]), ("faceta", 1, "candidato", [source]))

    def test_goal_operations_and_orientation_references_remain_conceptually_distinct(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-goal-control-orientation-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-operacoes-de-meta-e-orientacao-situada.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        self.assertEqual(len(batch["nodes"]), 9)
        self.assertEqual(len(batch["relations"]), 9)
        goal = "rdoc-operacoes-de-controle-da-meta"
        orientation = "cif-recortes-orientacao-b114"
        processes = {"rdoc-selecao-de-meta-em-curso", "rdoc-atualizacao-da-meta-em-curso",
                     "rdoc-representacao-da-meta-em-curso", "rdoc-manutencao-da-meta-em-curso"}
        references = {"cif-orientacao-referencia-temporal", "cif-orientacao-referencia-de-lugar",
                      "cif-orientacao-referencia-de-pessoas"}
        self.assertEqual(classes.overrides(sheet), {
            goal: (1, "agrupamento"), orientation: (1, "agrupamento"),
            **dict.fromkeys(processes, (1, "faceta")), **dict.fromkeys(references, (1, "condicao_funcional")),
        })
        old, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in old}, old)
        self.assertEqual(links, previous_links)
        self.assertEqual(set(active) - set(old), {goal, orientation} | processes | references)
        self.assertEqual(parents[goal], {"rdoc-controle-cognitivo"})
        self.assertEqual(parents[orientation], {"cif-b114"})
        self.assertTrue(all(edge["predicate"] == "parte_de" for edge in batch["relations"]))
        for parent, items, source in (
            (goal, processes, "nimh-rdoc-definitions"), (orientation, references, "oms-cif-checklist-2003"),
        ):
            self.assertEqual((active[parent]["kind"], active[parent]["source_ids"]), ("subdominio", [source]))
            for item in items:
                self.assertEqual(parents[item], {parent})
                self.assertEqual((active[item]["kind"], active[item]["status"], active[item]["version"],
                                  active[item]["source_ids"]), ("faceta", "candidato", 1, [source]))

    def test_self_and_other_judgments_do_not_change_existing_social_evidence(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-self-other-mental-judgment-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-objetos-de-julgamento-proprio-e-alheio.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        self.assertEqual(len(batch["nodes"]), 8)
        self.assertEqual(len(batch["relations"]), 8)
        own = "rdoc-objetos-do-julgamento-sobre-si"
        other = "rdoc-objetos-da-atribuicao-mental-alheia"
        self_judgments = {"rdoc-julgamento-de-estado-cognitivo-proprio", "rdoc-julgamento-de-estado-afetivo-proprio",
                          "rdoc-julgamento-de-tendencia-propria"}
        attributions = {"rdoc-atribuicao-de-intencao-a-outra-pessoa", "rdoc-atribuicao-de-desejo-a-outra-pessoa",
                        "rdoc-atribuicao-de-emocao-a-outra-pessoa"}
        self.assertEqual(classes.overrides(sheet), {own: (1, "agrupamento"), other: (1, "agrupamento"),
                                                     **dict.fromkeys(self_judgments | attributions, (1, "crenca"))})
        old, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in old}, old)
        self.assertEqual(links, previous_links)
        self.assertEqual(set(active) - set(old), {own, other} | self_judgments | attributions)
        self.assertEqual(parents[own], {"rdoc21-conhecimento-si"})
        self.assertEqual(parents[other], {"rdoc21-estados-outros"})
        self.assertTrue(all(edge["predicate"] == "parte_de" for edge in batch["relations"]))
        for parent, items in ((own, self_judgments), (other, attributions)):
            self.assertEqual(active[parent]["kind"], "subdominio")
            for item in items:
                self.assertEqual(parents[item], {parent})
                self.assertEqual((active[item]["kind"], active[item]["version"], active[item]["status"],
                                  active[item]["source_ids"]), ("faceta", 1, "candidato", ["nimh-rdoc-definitions"]))

    def test_interest_and_work_contexts_preserve_observations_and_distinguish_norms_from_beliefs(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-interest-work-contexts-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-contextos-de-interesse-e-criatividade-no-trabalho.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        self.assertEqual(len(batch["nodes"]), 8)
        self.assertEqual(len(batch["relations"]), 8)
        interest = "renninger-condicoes-de-acompanhamento-e-desafio"
        work = "amabile-condicoes-de-trabalho-para-ideias"
        beliefs = {"renninger-desafio-percebido-na-exploracao", "renninger-apropriacao-percebida-de-parte-da-exploracao"}
        conversation = "renninger-conversa-orientadora-na-exploracao"
        contexts = {"amabile-norma-de-critica-severa-a-ideias", "amabile-norma-de-compartilhamento-de-ideias",
                    "amabile-meios-de-elaboracao-de-propostas-no-trabalho"}
        items = beliefs | contexts | {conversation}
        self.assertEqual(classes.overrides(sheet), {
            interest: (1, "agrupamento"), work: (1, "agrupamento"),
            **dict.fromkeys(beliefs, (1, "crenca")), **dict.fromkeys(contexts | {conversation}, (1, "contexto")),
        })
        previous, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in previous}, previous)
        self.assertEqual(links, previous_links)
        self.assertEqual(set(active) - set(previous), items | {interest, work})
        self.assertEqual(parents[interest], {"renninger-interesse-situacional-inicial"})
        self.assertEqual(parents[work], {"macro-46"})
        self.assertTrue(all(edge["predicate"] == "parte_de" for edge in batch["relations"]))
        for parent, children, source in (
            (interest, beliefs | {conversation}, "renninger-bachrach-hidi-interesse-2019"),
            (work, contexts, "amabile-criatividade-componentes-2012"),
        ):
            self.assertEqual(active[parent]["kind"], "subdominio")
            for item in children:
                self.assertEqual(parents[item], {parent})
                self.assertEqual((active[item]["kind"], active[item]["status"], active[item]["version"],
                                  active[item]["source_ids"]), ("faceta", "candidato", 1, [source]))

    def assert_new_direct_observations(self, batch_file, sheet_file, size, scopes, sources):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / batch_file)
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources" / sheet_file
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        self.assertEqual(batch["sources"], [])
        added = {node["id"] for node in batch["nodes"]}
        self.assertEqual(len(added), size)
        self.assertEqual(len(batch["relations"]), size)
        self.assertEqual(classes.overrides(sheet), dict.fromkeys(added, (1, "indicador")))
        old, _, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in old}, old)
        self.assertEqual(set(active) - set(old), added)
        macros = {key for key, value in active.items() if value["kind"] == "macrodominio"}
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        targets, observed_scopes, cited_sources = set(), set(), set()
        for edge in batch["relations"]:
            indicator, target = edge["from"]["id"], edge["to"]["id"]
            targets.add(target)
            observed_scopes.update(containing_macros(indicator, macros, parents))
            cited_sources.update(edge["source_ids"])
            self.assertIn(indicator, added)
            self.assertEqual(edge["predicate"], "operacionaliza")
            self.assertEqual(edge["to"]["version"], old[target]["version"])
            self.assertEqual(active[indicator]["status"], "candidato")
            self.assertEqual(active[indicator]["source_ids"], edge["source_ids"])
            self.assertFalse(previous_links.get(target))
            self.assertEqual(links[target], {indicator: set(edge["source_ids"])})
            guide = guides[indicator]
            self.assertTrue(all(guide[key].strip() for key in ("method", "context", "window", "limitation")))
            self.assertIn("recusa", guide["limitation"])
            self.assertRegex(guide["limitation"], r"compartilha(?:m|r) origem")
        self.assertEqual(len(targets), size)
        self.assertEqual(observed_scopes, scopes)
        self.assertEqual(cited_sources, sources)
        self.assertEqual({target for target in set(links) | set(previous_links)
                          if links.get(target) != previous_links.get(target)}, targets)

    def test_appraisal_and_context_guides_add_individual_direct_links(self):
        self.assert_new_direct_observations(
            "ontology-appraisal-context-observables-batch.json", "hio-observaveis-de-juizo-e-contexto.tsv", 8,
            {"macro-07", "macro-12", "macro-19", "macro-23", "macro-26", "macro-46", "macro-47"},
            {"amabile-criatividade-componentes-2012", "nimh-rdoc-definitions",
             "pekrun-controle-valor-2024", "renninger-bachrach-hidi-interesse-2019"},
        )

    def test_learning_work_and_adoption_observations_add_individual_direct_links(self):
        self.assert_new_direct_observations(
            "ontology-learning-work-adoption-observables-batch.json",
            "hio-observaveis-aprendizagem-trabalho-e-adocao.tsv", 10,
            {"macro-06", "macro-07", "macro-21", "macro-46", "macro-48"},
            {"amabile-criatividade-componentes-2012", "pekrun-controle-valor-2024",
             "renninger-bachrach-hidi-interesse-2019", "sdt-acta-descricao-institucional"},
        )

    def test_comparison_and_feedback_observations_add_individual_direct_links(self):
        self.assert_new_direct_observations(
            "ontology-comparison-feedback-observables-batch.json",
            "hio-observaveis-de-comparacao-e-retorno.tsv", 15,
            {"macro-06", "macro-12", "macro-15", "macro-16", "macro-17",
             "macro-19", "macro-23", "macro-26", "macro-39"},
            {"mcgrew-chc-codebook-2014", "nimh-rdoc-definitions", "pekrun-controle-valor-2024"},
        )

    def test_situated_observations_distinguish_referents_and_conditions(self):
        self.assert_new_direct_observations(
            "ontology-situated-observation-coverage-batch.json",
            "hio-observaveis-de-referentes-e-condicoes.tsv", 16,
            {"macro-03", "macro-16", "macro-19", "macro-27", "macro-28", "macro-37", "macro-42", "macro-47"},
            {"nimh-rdoc-definitions", "oms-cif-checklist-2003",
             "pekrun-controle-valor-2024", "promis-adult-core-domains"},
        )

    def test_perception_and_appraisal_observations_preserve_distinct_targets(self):
        self.assert_new_direct_observations(
            "ontology-perception-appraisal-observables-batch.json",
            "hio-observaveis-de-percepcao-e-avaliacao.tsv", 16,
            {"macro-03", "macro-06", "macro-15", "macro-16", "macro-17",
             "macro-23", "macro-27", "macro-39", "macro-47"},
            {"mcgrew-chc-codebook-2014", "nimh-rdoc-definitions", "pekrun-controle-valor-2024"},
        )

    def test_context_and_regulation_observations_preserve_distinct_targets(self):
        self.assert_new_direct_observations(
            "ontology-context-regulation-observables-batch.json",
            "hio-observaveis-contexto-e-regulacao.tsv", 15,
            {"macro-04", "macro-09", "macro-14", "macro-28", "macro-33", "macro-46"},
            {"amabile-criatividade-componentes-2012", "gollwitzer-intencoes-implementacao-1999",
             "pekrun-controle-valor-2024", "rose-corruminacao-2002", "schraw-moshman-teorias-metacognitivas-1995"},
        )

    def test_aesthetic_and_cognitive_observations_add_direct_links_without_encoding_claims(self):
        self.assert_new_direct_observations(
            "ontology-aesthetic-cognitive-observables-batch.json",
            "hio-observaveis-de-apreciacao-e-cognicao.tsv", 20,
            {"macro-17", "macro-24", "macro-27", "macro-35", "macro-38", "macro-47", "macro-49"},
            {"mcgrew-chc-codebook-2014", "nimh-rdoc-definitions", "oms-cif-lista-2-1a",
             "pekrun-controle-valor-2024", "promis-adult-core-domains", "schindler-emocoes-esteticas-2017"},
        )

    def test_interest_function_and_context_observations_preserve_distinct_targets(self):
        self.assert_new_direct_observations(
            "ontology-interest-function-context-observables-batch.json",
            "hio-observaveis-de-interesse-funcao-e-contexto.tsv", 17,
            {"macro-01", "macro-07", "macro-14", "macro-28", "macro-31", "macro-49"},
            {"hexaco-descricoes", "oms-cif-lista-2-1a",
             "promis-adult-core-domains", "renninger-bachrach-hidi-interesse-2019"},
        )

    def test_social_signal_and_context_observations_preserve_roles_and_provenance(self):
        self.assert_new_direct_observations(
            "ontology-social-signal-context-observables-batch.json",
            "hio-observaveis-de-sinal-social-e-contexto.tsv", 16,
            {"macro-01", "macro-06", "macro-25", "macro-26", "macro-31", "macro-42", "macro-45"},
            {"condon-sapa-spi-preprint-v1", "hexaco-descricoes", "nimh-rdoc-definitions",
             "oms-cif-lista-2-1a", "promis-adult-core-domains", "ryff-bem-estar-revisao-2014"},
        )

    def test_reference_and_learning_observations_link_first_distinct_referents(self):
        self.assert_new_direct_observations(
            "ontology-reference-learning-observables-batch.json",
            "hio-observaveis-de-referencia-e-aprendizagem.tsv", 10,
            {"macro-01", "macro-06", "macro-10", "macro-14", "macro-41", "macro-49"},
            {"hexaco-descricoes", "nimh-rdoc-definitions", "oms-cif-lista-2-1a",
             "promis-adult-core-domains", "schraw-moshman-teorias-metacognitivas-1995",
             "vignoles-motivos-identidade-2006"},
        )

    def test_identity_and_function_observations_separate_reported_action_and_opportunity(self):
        self.assert_new_direct_observations(
            "ontology-identity-function-observables-batch.json", "hio-observaveis-de-identidade-e-funcionamento.tsv", 19,
            {"macro-01", "macro-10", "macro-14", "macro-18", "macro-19", "macro-25", "macro-37",
             "macro-38", "macro-47", "macro-49"},
            {"ipip-ab5c-preliminar", "oms-cif-lista-2-1a", "schraw-moshman-teorias-metacognitivas-1995",
             "vignoles-motivos-identidade-2006"},
        )

    def test_aspiration_situated_observations_distinguish_goals_and_described_actions(self):
        self.assert_new_direct_observations(
            "ontology-aspiration-situated-observables-batch.json", "hio-observaveis-aspiracoes-e-situacoes.tsv", 20,
            {"macro-06", "macro-09", "macro-16", "macro-25", "macro-27", "macro-38"},
            {"nimh-rdoc-definitions", "oms-cif-lista-2-1a", "sdt-diretorio-aspiracoes-e-condutas-treinador"},
        )

    def test_achievement_context_observations_preserve_roles_and_temporal_order(self):
        self.assert_new_direct_observations(
            "ontology-achievement-goal-context-observables-batch.json", "hio-observaveis-de-realizacao-e-busca-de-metas.tsv", 15,
            {"macro-06", "macro-09"}, {"gollwitzer-intencoes-implementacao-1999", "pekrun-controle-valor-2024"},
        )

    def test_process_and_context_observations_have_distinct_first_links(self):
        self.assert_new_direct_observations(
            "ontology-situated-process-and-context-observables-batch.json", "hio-observaveis-de-processos-e-contextos.tsv", 17,
            {"macro-04", "macro-08", "macro-17", "macro-19", "macro-22", "macro-26", "macro-28", "macro-29",
             "macro-37", "macro-49"},
            {"baddeley-buffer-2000", "diamond-executivas-2013", "epley-keysar-perspectiva-2004",
             "gratz-roemer-regulacao-afetiva-2004", "nimh-rdoc-definitions", "oms-cif-lista-2-1a",
             "schwartz-refinado-2012", "simon-limitada-1955", "zaki-williams-regulacao-interpessoal-2013"},
        )

    def test_learning_and_social_context_observations_preserve_declared_referents(self):
        self.assert_new_direct_observations(
            "ontology-learning-social-and-context-observables-batch.json", "hio-observaveis-de-aprendizagem-e-contextos-sociais.tsv", 11,
            {"macro-06", "macro-31", "macro-33", "macro-37", "macro-38", "macro-44", "macro-47"},
            {"carver-brief-cope-1997", "kaufman-dominios-criatividade-2012", "nimh-rdoc-definitions",
             "oms-cif-capitulo-d8", "oms-cif-lista-2-1a", "pekrun-controle-valor-2024", "rauthmann-diamonds-2014"},
        )

    def test_self_action_and_participation_observations_preserve_context_and_actor(self):
        self.assert_new_direct_observations(
            "ontology-self-action-and-participation-observables-batch.json",
            "hio-observaveis-de-autodescricao-acao-e-participacao.tsv", 16,
            {"macro-04", "macro-08", "macro-22", "macro-26", "macro-27", "macro-28", "macro-33", "macro-37",
             "macro-38", "macro-39", "macro-49"},
            {"mdmq-br-2017", "nimh-rdoc-definitions", "ocde-pisa-criatividade",
             "oms-cif-lista-2-1a", "pekrun-controle-valor-2024", "via-classificacao-2004", "zaki-williams-regulacao-interpessoal-2013"},
        )

    def test_interpretation_and_function_observations_preserve_methods_and_windows(self):
        self.assert_new_direct_observations(
            "ontology-interpretation-and-functional-referents-observables-batch.json",
            "hio-observaveis-de-interpretacao-e-funcionalidade.tsv", 14,
            {"macro-03", "macro-14", "macro-25", "macro-31", "macro-35", "macro-38", "macro-43"},
            {"barrett-diferenciacao-emocional-2001", "oms-cif-lista-2-1a", "schindler-emocoes-esteticas-2017",
             "schraw-moshman-teorias-metacognitivas-1995"},
        )

    def test_action_and_documentary_observations_preserve_first_link_scope(self):
        self.assert_new_direct_observations(
            "ontology-action-and-documentary-observables-batch.json", "hio-observaveis-de-acoes-e-documentos.tsv", 13,
            {"macro-08", "macro-14", "macro-22", "macro-27", "macro-31", "macro-35", "macro-38", "macro-46"},
            {"oms-cif-lista-2-1a", "onet-content-30-3", "schindler-emocoes-esteticas-2017",
             "schraw-moshman-teorias-metacognitivas-1995", "via-classificacao-2004"},
        )

    def test_allocation_and_situated_action_observations_preserve_method_boundaries(self):
        self.assert_new_direct_observations(
            "ontology-allocation-and-situated-action-observables-batch.json", "hio-observaveis-de-alocacao-e-acao-situada.tsv", 7,
            {"macro-08", "macro-09", "macro-27"}, {"onet-content-30-3", "via-classificacao-2004"},
        )

    def test_single_visual_cue_replays_without_reclassifying_choice_reaction(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-simple-visual-cue-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        source = review.load(catalog / "sources/hio-observavel-sinal-visual-unico-fontes.json")
        sheet = catalog / "sources/hio-observavel-sinal-visual-unico.tsv"
        self.assertEqual(classes.batch(base, sheet, source, release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        before, _, old_links = current_graph(base)
        after, _, links = current_graph(release)
        design = review.load(catalog / "hmaa-simple-cue.json")
        indicator = design["indicator"]
        self.assertEqual({key: after[key] for key in before}, before)
        self.assertEqual(set(after) - set(before), {indicator})
        self.assertEqual({key: links[key] for key in old_links}, old_links)
        self.assertEqual(links["chc21-gt-r1"], {indicator: {"cogatlas-tarefas-2026-12-13"}})

    def test_situated_cognitive_methods_add_first_direct_links_to_seven_domains(self):
        self.assert_new_direct_observations(
            "ontology-situated-cognitive-methods-batch.json",
            "hio-observaveis-cognitivos-situados.tsv", 10,
            {"macro-12", "macro-14", "macro-16", "macro-20", "macro-21", "macro-24", "macro-26"},
            {"cogatlas-concepts-2026-12-13", "mcgrew-chc-codebook-2014", "nimh-rdoc-matriz-2026",
             "obo-mf-2025-07-08", "ocde-piaac-c2-2021-problema"},
        )

    def test_motives_and_judgments_preserve_distinct_first_observation_targets(self):
        self.assert_new_direct_observations(
            "ontology-motivation-judgment-habit-observables-batch.json",
            "hio-observaveis-de-motivacao-juizo-e-rotina.tsv", 16,
            {"macro-03", "macro-06", "macro-08", "macro-11", "macro-12", "macro-39"},
            {"bcio-moa-hbcp-2026-11-10", "luhtanen-crocker-autoestima-coletiva-1992",
             "pekrun-controle-valor-2024", "via-classificacao-2004", "gutierrez-zotes-tci-r-2015",
             "nimh-rdoc-definitions", "obo-mfoem-2025-07-31"},
        )

    def test_detection_outcomes_preserve_the_primary_indicator_and_source(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-detection-observed-fields-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-campos-da-deteccao-visual.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        _, _, before = current_graph(base)
        _, _, after = current_graph(release)
        target = "deteccao-discriminacao"
        self.assertEqual(before[target]["hirs24-deteccao-resposta"], after[target]["hirs24-deteccao-resposta"])
        added = {"hirs166-resposta-negativa-com-sinal", "hirs166-resposta-afirmativa-sem-sinal"}
        self.assertEqual(set(after[target]) - set(before[target]), added)
        self.assertTrue(all(after[target][key] == {"hautus-deteccao-1995"} for key in added))
        self.assertEqual(dict.fromkeys(added, (1, "indicador")), classes.overrides(sheet))

    def test_experimental_fields_replay_without_revising_existing_indicators(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-differentiated-experiment-fields-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-campos-experimentais-diferenciados.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        before, _, old_links = current_graph(base)
        after, _, links = current_graph(release)
        self.assertEqual({key: after[key] for key in before}, before)
        targets = {"chs-raciocinio-casos": "chc21-gf-rq",
                   "hirs59-atribuicao-de-crenca-a-personagem-com-acesso-limitado": "rdoc21-estados-outros",
                   "hirs30-evento-execucao": "einstein-acao-evento",
                   "hirs54-julgamento-de-igualdade-com-contexto-visual": "chc21-gv-il",
                   "hirs24-recall-verbal": "baddeley-fonologico"}
        added = {row["id"] for row in batch["nodes"]}
        self.assertEqual(len(added), 8)
        self.assertEqual(set(after) - set(before), added)
        self.assertEqual({edge["to"]["id"] for edge in batch["relations"]}, set(targets.values()))
        for primary, target in targets.items():
            self.assertEqual({key: links[target][key] for key in old_links[target]}, old_links[target])
            for indicator in links[target].keys() - old_links[target].keys():
                self.assertEqual(links[target][indicator], old_links[target][primary])

    def assert_report_output_indicators_preserve_provenance(self, batch_name, sheet_name, count):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / batch_name)
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources" / sheet_name
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        before, _, old_links = current_graph(base)
        after, parents, links = current_graph(release)
        added = {row["id"] for row in batch["nodes"]}
        self.assertEqual(len(added), count)
        self.assertEqual(set(after) - set(before), added)
        self.assertEqual({key: after[key] for key in before}, before)
        referenced = set()
        for activity in review.load(catalog / "hmaa-protocols.json")["activities"]:
            protocol = activity.get("protocol") or {}
            for output in protocol.get("observed_outputs", []):
                indicator = output["indicator"]
                if indicator not in added:
                    continue
                self.assertEqual(protocol["execution"]["mode"], "experimento")
                target, = parents[protocol["atlas_node"]]
                self.assertEqual(parents[indicator], {target})
                self.assertEqual(links[target][indicator], old_links[target][protocol["atlas_node"]])
                self.assertEqual({key: links[target][key] for key in old_links[target]}, old_links[target])
                self.assertNotIn(indicator, referenced)
                referenced.add(indicator)
        self.assertEqual(referenced, added)

    def test_conditional_outcomes_preserve_existing_observations_and_protocol_provenance(self):
        self.assert_report_output_indicators_preserve_provenance(
            "ontology-conditional-experiment-outcomes-batch.json", "hio-desfechos-secundarios-por-condicao.tsv", 18,
        )

    def test_cognitive_report_fields_replay_without_displacing_existing_outputs(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-cognitive-observed-output-fields-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-campos-cognitivos-observaveis.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        before, _, old_links = current_graph(base)
        after, _, links = current_graph(release)
        added = {row["id"] for row in batch["nodes"]}
        self.assertEqual(len(added), 12)
        self.assertEqual(set(after) - set(before), added)
        self.assertEqual({key: after[key] for key in before}, before)
        for edge in batch["relations"]:
            target, source = edge["to"]["id"], edge["from"]["id"]
            self.assertTrue(old_links[target])
            self.assertNotIn(source, old_links[target])
            self.assertEqual({key: links[target][key] for key in old_links[target]}, old_links[target])
            self.assertEqual(links[target][source], set(before[target]["source_ids"]))

    def test_everyday_metamemory_separates_beliefs_and_strategy_observations(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-everyday-metamemory-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-metamemoria-cotidiana.tsv"
        sources = review.load(catalog / "sources/hio-metamemoria-cotidiana-fontes.json")
        self.assertEqual(classes.batch(base, sheet, sources, release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        active, parents, links = current_graph(release)
        scope = "mmq183-metamemoria-cotidiana"
        self.assertEqual(parents[scope], {"macro-14"})
        concepts = {
            "mmq183-satisfacao-com-memoria", "mmq183-habilidade-memoria-percebida",
            "mmq183-estrategias-memoria-declaradas",
        }
        for key in concepts:
            self.assertEqual(parents[key], {scope})
            self.assertEqual(len(links[key]), 3)
            self.assertTrue(all(active[node]["kind"] == "indicador" for node in links[key]))
        self.assertEqual(sum("mmq-simon-et-al-2016" in row["source_ids"] for row in batch["nodes"]), 13)

    def assert_candidate_observations_extend_ancestors_and_sources(self, batch_name, sheet_name, count, first_targets):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / batch_name)
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources" / sheet_name
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        before, _, old_links = current_graph(base)
        after, _, links = current_graph(release)
        added = set(after) - set(before)
        self.assertEqual(len(added), count)
        self.assertEqual({key: after[key] for key in before}, before)
        first_observations = set()
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        for edge in batch["relations"]:
            target, indicator = edge["to"]["id"], edge["from"]["id"]
            self.assertEqual(edge["predicate"], "operacionaliza")
            self.assertEqual(after[indicator]["kind"], "indicador")
            self.assertEqual(edge["source_ids"], before[target]["source_ids"])
            previous_links = old_links.get(target, {})
            self.assertEqual({key: links[target][key] for key in previous_links}, previous_links)
            if not previous_links:
                first_observations.add(target)
            self.assertIn("compartilhar origem", guides[indicator]["limitation"])
        self.assertEqual(first_observations, first_targets)

    def test_practice_and_opportunity_indicators_extend_ancestors_and_sources(self):
        self.assert_candidate_observations_extend_ancestors_and_sources(
            "ontology-practice-and-opportunity-batch.json", "hio-trajetorias-e-oportunidades.tsv", 18,
            {"newell-curva-pratica", "lang-carstensen-associacao-meta-emocional-rede-horizonte-limitado",
             "leach-autodefinicao-nivel-grupal"},
        )

    def test_cognitive_condition_indicators_extend_ancestors_and_sources(self):
        self.assert_candidate_observations_extend_ancestors_and_sources(
            "ontology-cognitive-conditions-and-identity-batch.json", "hio-condicoes-cognitivas-e-identidade.tsv", 20,
            {"vig-frequencia", "nih-memoria-associacao-rosto-nome", "nih-aprendizagem-lista-verbal",
             "wagers-efeito-de-atracao-ante-violacao"},
        )

    def test_situated_change_indicators_extend_ancestors_and_sources(self):
        self.assert_candidate_observations_extend_ancestors_and_sources(
            "ontology-situated-context-and-change-batch.json", "hio-contexto-e-mudanca.tsv", 24, {"cif-e455"},
        )

    def test_compatible_output_indicators_extend_ancestors_and_sources(self):
        self.assert_report_output_indicators_preserve_provenance(
            "ontology-compatible-experimental-outputs-batch.json", "hio-saidas-experimentais-compativeis.tsv", 22,
        )

    def test_task_design_keeps_parameters_separate_from_behavior_and_software_time(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-task-execution-and-design-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-execucao-e-delineamento-de-tarefas.tsv"
        sources = review.load(catalog / "sources/hio-execucao-e-delineamento-de-tarefas-fontes.json")
        self.assertEqual(classes.batch(base, sheet, sources, release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        before, _, old_links = current_graph(base)
        after, parents, links = current_graph(release)
        self.assertEqual({key: after[key] for key in before}, before)
        added = {key for key in after if key not in before}
        self.assertEqual(len(added), 28)
        self.assertEqual(sum(after[key]["kind"] == "indicador" for key in added), 21)
        self.assertEqual(parents["fitts-selecao-de-alvos"], {"macro-37"})
        curated = classes.overrides(sheet)
        self.assertEqual(curated["fitts-amplitude-planejada"], (1, "parametro"))
        self.assertEqual(curated["fitts-largura-nominal"], (1, "parametro"))
        self.assertEqual(curated["fitts-tempo-de-selecao"], (1, "comportamento"))
        self.assertEqual(curated["fitts-relacao-tempo-e-dificuldade"], (1, "relacao"))
        for edge in batch["relations"]:
            if edge["predicate"] != "operacionaliza":
                continue
            target, indicator = edge["to"]["id"], edge["from"]["id"]
            prior = old_links.get(target, {})
            self.assertEqual({key: links[target][key] for key in prior}, prior)
            self.assertEqual(links[target][indicator], set(edge["source_ids"]))

    def test_longitudinal_observables_keep_original_links_and_source_boundaries(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-longitudinal-observation-sources-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-comparacoes-longitudinais-e-fontes.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        before, _, old_links = current_graph(base)
        after, _, links = current_graph(release)
        added = {row["id"] for row in batch["nodes"]}
        self.assertEqual(len(added), 19)
        self.assertEqual(set(after) - set(before), added)
        self.assertEqual({key: after[key] for key in before}, before)
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        first_observables = set()
        for relation in batch["relations"]:
            source, target = relation["from"]["id"], relation["to"]["id"]
            prior = old_links.get(target, {})
            if not prior:
                first_observables.add(target)
            self.assertEqual({key: links[target][key] for key in prior}, prior)
            self.assertEqual(links[target][source], set(before[target]["source_ids"]))
            self.assertIn("podem compartilhar origem", guides[source]["limitation"])
        self.assertEqual(first_observables, {"narrativa-identidade-contaminacao", "leach-investimento-nivel-grupal"})

    def test_support_and_reward_conditions_preserve_distinct_opportunities(self):
        self.assert_new_direct_observations(
            "ontology-support-and-reward-conditions-batch.json",
            "hio-condicoes-de-apoio-e-recompensa.tsv", 18,
            {"macro-02", "macro-03", "macro-06", "macro-16", "macro-28", "macro-46"},
            {"carver-white-1994", "nimh-rdoc-definitions",
             "oms-cif-lista-2-1a", "oms-cif-capitulo-d8", "oms-cif-checklist-2003"},
        )

    def test_situated_values_and_responses_preserve_distinct_conditions(self):
        self.assert_new_direct_observations(
            "ontology-situated-values-and-response-batch.json",
            "hio-criterios-e-respostas-situadas.tsv", 25,
            {"macro-01", "macro-08", "macro-38", "macro-44"},
            {"schwartz-values-2012", "mischel-shoda-1995", "carver-brief-cope-1997", "bcto-hbcp-2026-11-10"},
        )

    def test_actions_by_condition_add_situated_first_observables(self):
        self.assert_new_direct_observations(
            "ontology-actions-by-condition-batch.json",
            "hio-acoes-em-condicoes-distintas.tsv", 16,
            {"macro-04", "macro-08", "macro-09", "macro-24", "macro-26", "macro-27", "macro-35", "macro-37"},
            {"cogatlas-concepts-2026-12-13", "nimh-rdoc-definitions",
             "obo-mf-2025-07-08", "obo-mfoem-2025-07-31", "ocde-sses-2023", "via-classificacao-2004"},
        )

    def test_bfi2_situated_facet_links_preserve_provenance_and_first_observables(self):
        self.assert_new_direct_observations(
            "ontology-bfi2-situated-facets-batch.json",
            "hio-facetas-bfi2-observaveis.tsv", 12,
            {"macro-01"}, {"soto-john-bfi2-2017"},
        )

    def test_context_and_response_contrasts_preserve_methods_and_sources(self):
        self.assert_new_direct_observations(
            "ontology-context-and-response-contrast-batch.json",
            "hio-contextos-e-respostas-candidatas.tsv", 23,
            {"macro-03", "macro-06", "macro-18", "macro-22", "macro-25", "macro-29"},
            {"mcgrew-chc-codebook-2014", "murphy-ackermann-handgraaf-2011-svo", "nimh-rdoc-definitions",
             "obo-mf-2025-07-08", "obo-mfoem-2025-07-31",
             "pekrun-controle-valor-2024"},
        )

    def test_metamemory_change_preserves_observation_and_construct_classes(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-metamemory-knowledge-and-change-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-metamemoria-conhecimento-e-mudanca.tsv"
        sources = review.load(catalog / "sources/hio-metamemoria-conhecimento-e-mudanca-fontes.json")
        self.assertEqual(classes.batch(base, sheet, sources, release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        before, _, _ = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in before}, before)
        self.assertEqual(len(set(active) - set(before)), 20)
        constructs = {
            "mia185-mudanca-percebida-da-memoria": "crenca",
            "mia185-controle-percebido-da-memoria": "crenca",
            "mia185-importancia-de-meta-da-memoria": "preferencia",
            "mia185-preocupacao-em-situacao-de-memoria": "estado",
            "mia185-conhecimento-de-exigencias-da-memoria": "indeterminado",
        }
        classification = classes.overrides(sheet)
        for key, scientific_class in constructs.items():
            self.assertEqual(classification[key], (1, scientific_class))
            self.assertIn("mmq183-metamemoria-cotidiana", parents[key])
            self.assertEqual(len(links[key]), 3)
            self.assertTrue(all(active[node]["kind"] == "indicador" for node in links[key]))

    def test_experience_and_learning_observables_add_distinct_first_links(self):
        self.assert_new_direct_observations(
            "ontology-experience-and-learning-observables-batch.json",
            "hio-observaveis-de-experiencia-e-aprendizagem.tsv", 19,
            {"macro-09", "macro-10", "macro-14", "macro-16", "macro-18", "macro-20", "macro-22", "macro-24", "macro-46"},
            {"amabile-criatividade-componentes-2012", "cogatlas-concepts-2026-12-13", "dunlosky-aprendizagem-2013",
             "elliot-mcgregor-metas-realizacao-2001", "mcadams-mclean-2013", "mdmq-br-2017", "obo-mf-2025-07-08",
             "panadero-revisao-srl-2017-pintrich"},
        )

    def test_traits_and_goal_observations_keep_hypothetical_and_real_actions_distinct(self):
        self.assert_new_direct_observations(
            "ontology-traits-goals-interaction-observables-batch.json",
            "hio-observaveis-de-tracos-metas-e-interacao.tsv", 16,
            {"macro-01", "macro-05", "macro-09", "macro-15", "macro-19", "macro-26"},
            {"ipip-bfas", "bcio-moa-hbcp-2026-11-10", "epley-keysar-perspectiva-2004",
             "nimh-rdoc-definitions", "martin-usos-humor-2003", "smallwood-schooler-2006"},
        )

    def test_affect_voice_and_social_context_observations_keep_conditions_separate(self):
        self.assert_new_direct_observations(
            "ontology-experience-voice-social-context-batch.json",
            "hio-observaveis-de-experiencia-voz-e-redes.tsv", 17,
            {"macro-03", "macro-24", "macro-25", "macro-26", "macro-27"},
            {"bcio-moa-hbcp-2026-11-10", "cogatlas-concepts-2026-12-13",
             "nimh-rdoc-definitions", "obo-mfoem-2025-07-31"},
        )

    def test_procedure_observations_document_intervention_components_not_participant_traits(self):
        self.assert_new_direct_observations(
            "ontology-procedure-condition-observables-batch.json",
            "hio-observaveis-de-condicoes-de-procedimentos.tsv", 22,
            {"macro-09", "macro-38"}, {"bcto-hbcp-2026-11-10"},
        )

    def test_context_judgment_and_expression_observations_preserve_source_and_scope(self):
        self.assert_new_direct_observations(
            "ontology-context-judgment-expression-batch.json",
            "hio-observaveis-de-contexto-juizo-e-expressao.tsv", 25,
            {"macro-03", "macro-04", "macro-09", "macro-12", "macro-16", "macro-19",
             "macro-22", "macro-23", "macro-24", "macro-27", "macro-33"},
            {"averill-criatividade-emocional-1999", "bcio-moa-hbcp-2026-11-10",
             "cogatlas-concepts-2026-12-13", "gutierrez-zotes-tci-r-2015",
             "obo-mf-2025-07-08", "obo-mfoem-2025-07-31"},
        )

    def test_temperament_and_motivation_observations_keep_reasons_distinct(self):
        self.assert_new_direct_observations(
            "ontology-temperament-motivation-observables-batch.json",
            "hio-observaveis-de-temperamento-e-motivacao.tsv", 22,
            {"macro-01", "macro-02", "macro-06", "macro-12", "macro-22"},
            {"hexaco-descricoes", "gutierrez-zotes-tci-r-2015", "ryan-deci-2000", "mdmq-br-2017"},
        )

    def test_learning_and_participation_observations_keep_time_and_action_distinct(self):
        self.assert_new_direct_observations(
            "ontology-learning-participation-reflection-batch.json",
            "hio-observaveis-de-aprendizagem-participacao-e-reflexao.tsv", 18,
            {"macro-07", "macro-08", "macro-09", "macro-18", "macro-29", "macro-31", "macro-35", "macro-45"},
            {"ocde-sses-2023", "oms-cif-lista-2-1a", "panadero-revisao-srl-2017-zimmerman",
             "roediger-karpicke-2006", "schindler-emocoes-esteticas-2017", "sutton-barto-2018",
             "via-classificacao-2004", "whoqol-dominios"},
        )

    def test_observations_of_social_signals_and_reflection_keep_inferences_explicit(self):
        self.assert_new_direct_observations(
            "ontology-social-signals-metacognition-batch.json",
            "hio-observaveis-de-sinais-sociais-e-metacognicao.tsv", 17,
            {"macro-01", "macro-03", "macro-14", "macro-16", "macro-21", "macro-25", "macro-27", "macro-41"},
            {"mischel-shoda-1995", "nimh-rdoc-definitions", "obo-mf-2025-07-08", "obo-mfoem-2025-07-31",
             "pekrun-controle-valor-2024", "promis-adult-core-domains", "schraw-moshman-teorias-metacognitivas-1995"},
        )

    def test_task_roles_and_situated_actions_replay_as_direct_observations(self):
        self.assert_new_direct_observations(
            "ontology-task-roles-and-situated-action-batch.json",
            "hio-observaveis-de-papeis-tarefas-e-acoes.tsv", 17,
            {"macro-03", "macro-10", "macro-15", "macro-16", "macro-19", "macro-26", "macro-28", "macro-33", "macro-47"},
            {"fan-atencao-2002", "fiske-conteudo-estereotipos-2002", "kaufman-beghetto-2009", "mcadams-mclean-2013",
             "mcgrew-chc-codebook-2014", "miyake-executivas-2000", "nimh-rdoc-definitions", "nimh-rdoc-matriz-2026",
             "rose-corruminacao-2002", "turner-laird-cogpo-2012"},
        )

    def test_situated_preferences_and_learning_keep_distinct_referents(self):
        self.assert_new_direct_observations(
            "ontology-situated-preferences-and-learning-batch.json",
            "hio-observaveis-de-reconhecimento-e-preferencias.tsv", 18,
            {"macro-01", "macro-09", "macro-17", "macro-46"},
            {"cogatlas-concepts-2026-12-13", "gollwitzer-intencoes-implementacao-1999", "ipip-ab5c-preliminar",
             "ipip-bfas", "lang-carstensen-horizonte-metas-2002", "oms-cif-capitulo-d8"},
        )

    def test_strategy_and_response_conditions_replay_with_direct_sources(self):
        self.assert_new_direct_observations(
            "ontology-strategy-and-response-conditions-batch.json",
            "hio-observaveis-de-observacao-de-estrategias.tsv", 19,
            {"macro-03", "macro-04", "macro-06", "macro-14", "macro-17", "macro-22", "macro-38"},
            {"baddeley-buffer-2000", "barrett-diferenciacao-emocional-2001", "bjureberg-et-al-ders16-2016",
             "bruine-de-bruin-admc", "frederick-crt-2005", "michie-com-b-2011", "nimh-rdoc-definitions",
             "schraw-moshman-teorias-metacognitivas-1995"},
        )

    def test_dpe_fields_replay_as_properties_of_the_textual_artifact(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-dpe-extractor-observables-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-observaveis-do-extrator-dpe.tsv"
        sources = review.load(catalog / "sources/hio-observaveis-do-extrator-dpe-fontes.json")
        self.assertEqual(classes.batch(base, sheet, sources, release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        active, parents, links = current_graph(release)
        fields = review.load(catalog / "dpe-indicator-fields.json")["fields"]
        expected = {"dpe169-extensao-textual": {"characters", "words"},
                    "dpe169-diversidade-de-formas": {"distinct_words", "mattr20"},
                    "dpe169-organizacao-formal": {"nonempty_lines", "paragraph_blocks", "punctuation_marks"},
                    "dpe169-unidades-por-canal": {"document_units"}}
        self.assertEqual(len(set(fields.values())), 8)
        for target, keys in expected.items():
            self.assertEqual(set(links[target]), {fields[key] for key in keys})
            self.assertEqual(parents[target], {"dpe169-representacao-textual-processada"})
            self.assertEqual(classes.overrides(sheet)[target], (1, "agrupamento"))
        self.assertTrue(all(active[indicator]["kind"] == "indicador" for indicator in fields.values()))

    def test_digcomp_learning_outcomes_add_distinct_observables_to_existing_groups(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-digcomp30-learning-outcome-observables-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-observaveis-de-aprendizagem-digital-digcomp30.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        previous, _, previous_links = current_graph(base)
        active, _, links = current_graph(release)
        self.assertEqual({key: active[key] for key in previous}, previous)
        codes = {}
        with sheet.open(encoding="utf-8", newline="") as stream:
            for row in csv.DictReader(stream, delimiter="\t"):
                codes[row["id"]] = row["source_label"]
        self.assertEqual(len(codes), 20)
        self.assertEqual(len(set(codes.values())), 20)
        self.assertTrue({"LO4.3.18", "LO5.2.12", "LO5.4.13"} <= set(codes.values()))
        targets = {}
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        for edge in batch["relations"]:
            indicator, target = edge["from"]["id"], edge["to"]["id"]
            self.assertEqual(edge["predicate"], "operacionaliza")
            self.assertEqual(edge["source_ids"], ["jrc-digcomp30-2025"])
            self.assertEqual(active[indicator]["status"], "candidato")
            self.assertIn(codes[indicator], guides[indicator]["context"])
            self.assertTrue(previous_links[target])
            targets.setdefault(target, set()).add(indicator)
        self.assertEqual(len(targets), 18)
        self.assertEqual(set(active) - set(previous), set(codes))
        for target, indicators in targets.items():
            self.assertEqual(set(links[target]) - set(previous_links[target]), indicators)
            self.assertEqual({key: links[target][key] for key in previous_links[target]}, previous_links[target])

    def test_digcomp_fifth_edition_replays_competencies_as_groups_with_original_indicators(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-digcomp30-competencies-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sources = review.load(catalog / "sources/hio-digcomp30-fontes.json")
        sheet = catalog / "sources/hio-digcomp30-competencias-e-observaveis.tsv"
        self.assertEqual(classes.batch(base, sheet, sources, release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        classified = classes.overrides(sheet)
        before, _, old_links = current_graph(base)
        after, parents, links = current_graph(release)
        self.assertEqual({key: after[key] for key in before}, before)
        self.assertEqual({key: links[key] for key in old_links}, old_links)
        areas = {row["id"] for row in batch["nodes"] if row["kind"] == "subdominio"}
        features = {row["id"] for row in batch["nodes"] if row["kind"] == "faceta"}
        indicators = {row["id"] for row in batch["nodes"] if row["kind"] == "indicador"}
        self.assertEqual((len(areas), len(features), len(indicators)), (5, 21, 21))
        self.assertTrue(all(parents[area] == {"macro-48"} for area in areas))
        self.assertEqual(sorted(sum(area in parents[feature] for feature in features) for area in areas),
                         [3, 4, 4, 4, 6])
        self.assertTrue(all(classified[key] == (1, "agrupamento") for key in features | areas))
        self.assertEqual(set().union(*(links[key].keys() for key in features)), indicators)
        source_id = sources[0]["id"]
        for feature in features:
            self.assertEqual(len(links[feature]), 1)
            self.assertEqual(list(links[feature].values()), [{source_id}])
        self.assertIn("10.2760/0001149", sources[0]["citation"])
        self.assertIn("CC BY 4.0", sources[0]["citation"])

    def test_motivated_reasoning_observations_preserve_the_existing_goals(self):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / "ontology-motivated-reasoning-operations-batch.json")
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources/hio-operacoes-de-raciocinio-motivado.tsv"
        self.assertEqual(classes.batch(base, sheet, [], release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        previous, previous_parents, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in previous}, previous)
        self.assertEqual({key: parents[key] for key in previous_parents}, previous_parents)
        group = "kunda-operacoes-do-raciocinio-motivado"
        self.assertEqual(parents[group], {"kunda-direcao-raciocinio-motivado"})
        self.assertEqual(active[group]["kind"], "subdominio")
        guides = review.load(catalog / "ontology-observation-guides.json")["indicators"]
        cases = {
            "kunda-acesso-a-crencas-na-deliberacao": (
                "hirs78-primeira-razao-recuperada-para-deliberar", "antes de alternativas",
                "não demonstra ordem cognitiva completa"),
            "kunda-construcao-de-justificativa": (
                "hirs78-ligacao-entre-razao-e-conclusao-proposta", "antes de avaliar",
                "lista de razões não estabelece ligação"),
            "kunda-avaliacao-de-justificativa": (
                "hirs78-criterio-aplicado-a-justificativa", "depois de apresentar",
                "não mede qualidade geral do raciocínio"),
        }
        self.assertEqual(set(active) - set(previous), {group} | set(cases) |
                         {indicator for indicator, _, _ in cases.values()})
        self.assertEqual({key: value for key, value in links.items() if key not in cases}, previous_links)
        for target, (indicator, window, limitation) in cases.items():
            self.assertEqual(parents[target], {group})
            self.assertEqual(active[target]["kind"], "faceta")
            self.assertEqual(links[target], {indicator: {"kunda-raciocinio-motivado-1990"}})
            self.assertEqual((active[indicator]["kind"], active[indicator]["status"]), ("indicador", "candidato"))
            self.assertIn(window, guides[indicator]["window"].lower())
            self.assertIn(limitation, guides[indicator]["limitation"])
            self.assertIn("recusa", guides[indicator]["limitation"])
            self.assertIn("dependência", guides[indicator]["limitation"])

    def conceptual_nodes_added(self, batch_file, sheet_file, source_file=None):
        catalog = review.ROOT / "catalog"
        batch = review.load(catalog / batch_file)
        release = self.atlas_release(catalog, batch["release"])
        base = preceding(release, batch)
        sheet = catalog / "sources" / sheet_file
        sources = review.load(catalog / "sources" / source_file) if source_file else []
        self.assertEqual(classes.batch(base, sheet, sources, release["release"]), batch)
        self.assertEqual(review.expand_batch(base, batch), release)
        previous, previous_parents, previous_links = current_graph(base)
        active, parents, links = current_graph(release)
        self.assertEqual({key: active[key] for key in previous}, previous)
        self.assertEqual({key: parents[key] for key in previous_parents}, previous_parents)
        self.assertEqual(links, previous_links)
        return {key: value for key, value in active.items() if key not in previous}, parents, classes.overrides(sheet)

    def test_contextual_emotions_preserve_referents_and_existing_observations(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-contextual-emotion-facets-batch.json", "hio-emocoes-sociais-epistemicas-e-de-realizacao.tsv",
        )
        whole_person = "pekrun-emocoes-referidas-a-pessoa-inteira"
        self.assertEqual(parents[whole_person], {"pekrun-emocoes-sociais-sobre-outras-pessoas"})
        self.assertEqual(added[whole_person]["kind"], "subdominio")
        expected = {
            "pekrun-emocoes-sociais-sobre-si": {
                "pekrun-orgulho-por-atributo-proprio", "pekrun-vergonha-por-acao-propria",
                "pekrun-satisfacao-consigo-em-criterio-social",
            },
            whole_person: {
                "pekrun-afeto-amoroso-por-outra-pessoa", "pekrun-simpatia-pela-pessoa", "pekrun-antipatia-pela-pessoa",
            },
            "pekrun-emocoes-sociais-sobre-outras-pessoas": {
                "pekrun-gratidao-por-beneficio-atribuido", "pekrun-raiva-por-consequencia-atribuida-a-outro",
                "pekrun-admiracao-por-atributo-alheio",
            },
            "pekrun-emocoes-epistemicas": {"pekrun-tedio-epistemico-apos-impasse"},
            "pekrun-emocoes-atividade": {"pekrun-relaxamento-durante-realizacao"},
            "pekrun-emocoes-de-desfechos-retrospectivos": {"pekrun-alivio-apos-desfecho-adverso-evitado"},
        }
        states = set().union(*expected.values())
        self.assertEqual(set(added), states | {whole_person})
        self.assertEqual(class_overrides, {whole_person: (1, "agrupamento"), **dict.fromkeys(states, (1, "estado"))})
        for parent, children in expected.items():
            for identifier in children:
                self.assertEqual(parents[identifier], {parent})
                self.assertEqual((added[identifier]["kind"], added[identifier]["status"], added[identifier]["source_ids"]),
                                 ("faceta", "candidato", ["pekrun-controle-valor-2024"]))

    def test_pain_and_function_are_conceptual_candidates_without_observation_links(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-pain-function-taxonomy-batch.json", "hio-dor-percebida-e-funcionamento-fisico.tsv",
        )
        group = "promis-experiencia-e-interferencia-da-dor"
        intensity = "promis-intensidade-percebida-de-dor"
        interference = {"promis-dor-interferencia-" + domain
                        for domain in ("social", "cognitiva", "emocional", "fisica", "recreativa")}
        capability = {"promis-capacidade-percebida-de-movimento-axial",
                      "promis-capacidade-fisica-em-tarefas-instrumentais"}
        self.assertEqual(set(added), {group, intensity} | interference | capability)
        self.assertEqual(parents[group], {"macro-45"})
        self.assertEqual(class_overrides, {
            group: (1, "agrupamento"), intensity: (1, "estado"),
            **dict.fromkeys(interference | capability, (1, "condicao_funcional")),
        })
        for key in interference | {intensity}:
            self.assertEqual(parents[key], {group})
        for key in capability:
            self.assertEqual(parents[key], {"promis-funcionamento-fisico"})
        for node in added.values():
            self.assertEqual(node["status"], "candidato")
            self.assertEqual(node["source_ids"], ["promis-adult-core-domains"])

    def test_creative_conditions_and_processes_preserve_distinct_scientific_classes(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-creative-environment-mechanisms-batch.json", "hio-condicoes-e-processos-da-criatividade.tsv",
        )
        group = "amabile-recortes-processuais-da-criatividade"
        competence = "pekrun-regulacao-orientada-ao-desenvolvimento-de-competencia"
        self.assertEqual(parents[group], {"amabile-processos-criativos"})
        self.assertEqual(parents[competence], {"macro-04"})
        self.assertEqual(added[competence]["source_ids"], ["pekrun-controle-valor-2024"])
        self.assertEqual(len(added), 12)
        self.assertEqual(class_overrides[group], (1, "agrupamento"))
        contexts = {key for key, value in class_overrides.items() if value == (1, "contexto")}
        processes = set(added) - contexts - {group, competence}
        self.assertEqual(len(contexts), 7)
        self.assertEqual(len(processes), 3)
        self.assertTrue(all(parents[key] == {"amabile-condicoes-de-trabalho-para-ideias"} for key in contexts))
        self.assertTrue(all(parents[key] == {group} for key in processes))
        self.assertTrue(all(class_overrides[key] == (1, "faceta") for key in processes | {competence}))
        for key in set(added) - {competence}:
            self.assertEqual(added[key]["source_ids"], ["amabile-criatividade-componentes-2012"])
        self.assertTrue(all(node["status"] == "candidato" for node in added.values()))

    def test_situated_regulation_preserves_distinct_conversational_and_cognitive_objects(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-situated-regulation-processes-batch.json", "hio-processos-de-regulacao-situada.tsv",
        )
        group_signal = "gollwitzer-mecanismos-candidatos-sinal-acao"
        group_dialogue = "rose-componentes-conversacionais-da-corruminacao"
        self.assertEqual(parents[group_signal], {"gollwitzer-planejamento-contingente"})
        self.assertEqual(parents[group_dialogue], {"rose-corruminacao-relatada"})
        expected = {
            group_signal: ("faceta", {
                "gollwitzer-perceber-ocasiao-definida", "gollwitzer-atender-ocasiao-sob-concorrencia",
                "gollwitzer-recordar-ocasiao-combinada",
            }),
            group_dialogue: ("comportamento", {
                "rose-retomar-dificuldade-ja-discutida", "rose-especular-sobre-dificuldade-na-conversa",
                "rose-concentrar-conversa-no-afeto-desagradavel",
            }),
            "schraw-moshman-regulacao-planejamento": ("faceta", {
                "schraw-prever-compreensao-antes-da-leitura", "schraw-sequenciar-estrategias-antes-da-tarefa",
            }),
            "schraw-moshman-regulacao-avaliacao": ("faceta", {
                "schraw-apreciar-produto-aprendido", "schraw-apreciar-processo-de-regulacao-usado",
            }),
        }
        self.assertEqual(set(added), {group_signal, group_dialogue} | set().union(*(ids for _, ids in expected.values())))
        for parent, (science_class, children) in expected.items():
            for key in children:
                self.assertEqual(parents[key], {parent})
                self.assertEqual(class_overrides[key], (1, science_class))
                self.assertEqual(added[key]["status"], "candidato")
        self.assertNotIn("gollwitzer-iniciar-resposta-ao-encontrar-sinal", added)

    def test_activation_and_experience_preserve_conceptual_classes_and_referents(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-activation-experience-objects-batch.json", "hio-ativacao-e-objetos-da-experiencia.tsv",
        )
        group = "rdoc-evocacao-e-modulacao-da-ativacao"
        activation = {key for key in added if key.startswith("rdoc-ativacao-")}
        rhythms = {"rdoc-sincronizacao-circadiana-por-sinais-recorrentes", "rdoc-organizacao-circadiana-antecipatoria"}
        aesthetic = {key for key in added if key.startswith("estetica-schindler-")}
        referents = {
            "pekrun-raiva-dirigida-a-atividade-em-curso": "pekrun-emocoes-atividade",
            "pekrun-tristeza-apos-desfecho-de-realizacao": "pekrun-emocoes-de-desfechos-retrospectivos",
            "pekrun-insatisfacao-consigo-em-criterio-social": "pekrun-emocoes-sociais-sobre-si",
        }
        self.assertEqual(parents[group], {"rdoc-ativacao"})
        self.assertEqual(len(activation), 5)
        self.assertEqual(len(aesthetic), 4)
        self.assertEqual(set(added), {group} | activation | rhythms | aesthetic | set(referents))
        self.assertEqual(class_overrides, {
            group: (1, "agrupamento"), **dict.fromkeys(activation | rhythms, (1, "faceta")),
            **dict.fromkeys(aesthetic | set(referents), (1, "estado")),
        })
        self.assertTrue(all(parents[key] == {group} for key in activation))
        self.assertTrue(all(parents[key] == {"rdoc-ritmos-circadianos"} for key in rhythms))
        self.assertTrue(all(parents[key] == {parent} for key, parent in referents.items()))
        self.assertTrue(all(item["status"] == "candidato" for item in added.values()))

    def test_interest_and_perceived_function_distinguish_context_and_referents(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-interest-perceived-function-batch.json", "hio-interesse-e-funcionamento-percebido.tsv",
        )
        return_interest = "renninger-disposicao-de-retomar-conteudo"
        self.assertEqual(parents[return_interest], {"macro-07"})
        self.assertEqual(class_overrides[return_interest], (1, "preferencia"))
        expected = {
            "renninger-condicoes-de-acompanhamento-e-desafio": {
                "renninger-afeto-intenso-durante-contato-com-conteudo": "estado",
                "renninger-reconhecimento-de-si-em-papel-na-exploracao": "crenca",
                "renninger-tecnologia-usada-na-exploracao-do-conteudo": "contexto",
                "renninger-conhecimento-previo-disponivel-na-exploracao": "faceta",
            },
            "promis-experiencia-sono": {"promis-restauracao-percebida-apos-sono": "estado"},
            "promis-cognicao-percebida-funcoes": {
                "promis-nitidez-percebida-do-pensamento": "condicao_funcional",
                "promis-mudanca-percebida-na-propria-funcao-cognitiva": "condicao_funcional",
            },
        }
        self.assertEqual(set(added), {return_interest} | set().union(*expected.values()))
        for parent, children in expected.items():
            for key, scientific_class in children.items():
                self.assertEqual(parents[key], {parent})
                self.assertEqual(class_overrides[key], (1, scientific_class))
        for key, node in added.items():
            source = "promis-adult-core-domains" if key.startswith("promis-") else "renninger-bachrach-hidi-interesse-2019"
            self.assertEqual((node["kind"], node["status"], node["source_ids"]), ("faceta", "candidato", [source]))

    def test_social_signals_and_language_concepts_distinguish_roles_results_and_hypotheses(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-language-social-signal-concepts-batch.json", "hio-linguagem-e-sinais-sociais.tsv",
        )
        reception = {key for key in added if key.startswith("rdoc-recepcao-")}
        production = {key for key in added if key.startswith("rdoc-producao-")}
        animacy = {key for key in added if key.startswith("rdoc-animacidade-")}
        results = {"wagers-atracao-com-nome-nao-interposto", "wagers-custo-de-leitura-apos-atrator-plural"}
        hypotheses = {
            "wagers-hipotese-de-recuperacao-no-verbo", "wagers-hipotese-de-recuperacao-apos-discrepancia",
        }
        self.assertEqual((len(reception), len(production), len(animacy)), (3, 3, 3))
        self.assertEqual(set(added), reception | production | animacy | results | hypotheses)
        self.assertEqual(class_overrides, {
            **dict.fromkeys(reception | animacy | hypotheses, (1, "faceta")),
            **dict.fromkeys(production, (1, "comportamento")), **dict.fromkeys(results, (1, "evidencia")),
        })
        for keys, parent, source in (
            (reception, "rdoc-recepcao-sinais-nao-faciais", "nimh-rdoc-definitions"),
            (production, "rdoc-producao-sinais-nao-faciais", "nimh-rdoc-definitions"),
            (animacy, "rdoc-percepcao-animacidade", "nimh-rdoc-definitions"),
            (results, "wagers-atracao-na-compreensao-de-concordancia", "wagers-lau-phillips-atracao-concordancia-2009"),
            (hypotheses, "wagers-hipotese-de-interferencia-na-recuperacao", "wagers-lau-phillips-atracao-concordancia-2009"),
        ):
            for key in keys:
                self.assertEqual(parents[key], {parent})
                self.assertEqual(added[key]["source_ids"], [source])
                self.assertEqual(added[key]["status"], "candidato")
        roles_and_modalities = {
            "rdoc-recepcao-de-gesto-social-nao-facial": ("Perceber", "gesto"),
            "rdoc-producao-de-gesto-social-nao-facial": ("Usar", "gesto"),
            "rdoc-recepcao-de-prosodia-afetiva": ("Perceber", "entonação"),
            "rdoc-producao-de-prosodia-afetiva": ("Usar", "entonacional"),
            "rdoc-recepcao-de-vocalizacao-social-nao-lexical": ("Perceber", "vocalização"),
            "rdoc-producao-de-vocalizacao-social-nao-lexical": ("Usar", "vocalização"),
        }
        for key, (role, modality) in roles_and_modalities.items():
            self.assertTrue(added[key]["definition"].startswith(role), key)
            self.assertIn(modality, added[key]["definition"], key)

    def test_social_identity_and_metacognition_keep_literature_relations_distinct(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-social-identity-metacognition-batch.json",
            "hio-julgamentos-identidade-e-funcoes-metacognitivas.tsv",
        )
        groups = (
            ("fiske-perfil-misto-", "fiske-dimensoes-percepcao-intergrupal", 2, "crenca"),
            ("fiske-evidencia-", "fiske-antecedentes-relacionais-percebidos", 2, "relacao"),
            ("schraw-funcao-", "schraw-moshman-formas-teoria", 4, "faceta"),
        )
        identity = {
            "vignoles-centralidade-de-elemento-identitario": "faceta",
            "vignoles-realizacao-de-elemento-identitario": "faceta",
            "vignoles-satisfacao-com-elemento-identitario": "estado",
            "vignoles-associacao-motivos-com-centralidade": "relacao",
            "vignoles-trajetorias-para-definicao-identitaria": "relacao",
        }
        expected = {key: ("vignoles-motivos-identitarios", science_class)
                    for key, science_class in identity.items()}
        for prefix, parent, count, science_class in groups:
            matching = {key for key in added if key.startswith(prefix)}
            self.assertEqual(len(matching), count)
            expected.update(dict.fromkeys(matching, (parent, science_class)))
        self.assertEqual(set(added), expected.keys())
        sources = {"fiske": "fiske-conteudo-estereotipos-2002", "vignoles": "vignoles-motivos-identidade-2006",
                   "schraw": "schraw-moshman-teorias-metacognitivas-1995"}
        for key, (parent, science_class) in expected.items():
            self.assertEqual(parents[key], {parent})
            self.assertEqual(class_overrides[key], (1, science_class))
            self.assertEqual(added[key]["source_ids"], [sources[key.split("-")[0]]])
            self.assertEqual(added[key]["kind"], "nuance" if science_class == "relacao" else "faceta")

    def test_aspiration_valuation_and_conduct_separate_goals_behaviors_and_conditions(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-aspirations-and-reward-valuation-batch.json", "hio-aspiracoes-e-valoracao.tsv",
            "hio-aspiracoes-e-valoracao-fontes.json",
        )
        groups = {
            "sdt-conteudos-de-aspiracoes-intrinsecas": "macro-09",
            "sdt-conteudos-de-aspiracoes-extrinsecas": "macro-09",
            "sdt-condutas-de-treinador-frente-a-necessidades": "macro-27",
        }
        expected = {key: (parent, "agrupamento") for key, parent in groups.items()}
        for parent, keys in zip(groups, (
            ("vinculos-significativos", "crescimento-pessoal", "contribuicao-comunitaria"),
            ("riqueza", "fama", "imagem"),
        )):
            expected.update({"sdt-aspiracao-" + key: (parent, "faceta") for key in keys})
        behavior = {key for key in added if key.startswith("sdt-conduta-")}
        self.assertEqual(len(behavior), 3)
        expected.update(dict.fromkeys(behavior, ("sdt-condutas-de-treinador-frente-a-necessidades", "comportamento")))
        valuations = {
            "referencia-a-informacao-externa": "faceta", "referencia-a-contribuicao-social": "faceta",
            "referencia-a-experiencia-previa": "faceta", "modulada-por-propriedades-do-estimulo": "contexto",
            "condicao-de-privacao": "contexto", "atribuicao-de-saliencia-de-incentivo": "faceta",
        }
        expected.update({"rdoc-valoracao-recompensa-" + key: ("rdoc-valoracao-recompensa", value)
                         for key, value in valuations.items()})
        self.assertEqual(added.keys(), expected.keys())
        for key, (parent, science_class) in expected.items():
            self.assertEqual(parents[key], {parent})
            self.assertEqual(class_overrides[key], (1, science_class))
            source = "nimh-rdoc-definitions" if key.startswith("rdoc-") else "sdt-diretorio-aspiracoes-e-condutas-treinador"
            self.assertEqual(added[key]["source_ids"], [source])

    def test_learning_appraisal_and_goal_pursuit_preserve_distinct_contexts(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-learning-appraisal-goal-conditions-batch.json", "hio-condicoes-de-avaliacao-e-busca-de-metas.tsv",
        )
        contexts = "pekrun-antecedentes-sociais-da-realizacao"
        pursuit = "gollwitzer-condicoes-e-preparacao-da-busca"
        self.assertEqual(parents[contexts], {"pekrun-avaliacoes-realizacao"})
        self.assertEqual(parents[pursuit], {"gollwitzer-planejamento-contingente"})
        context_cases = {key for key in added if parents[key] == {contexts}}
        self.assertEqual(len(context_cases), 10)
        pursuit_cases = {
            "gollwitzer-duracao-curta-de-oportunidade-de-acao": "contexto",
            "gollwitzer-baixa-evidencia-da-oportunidade-disponivel": "contexto",
            "gollwitzer-remocao-contextual-de-concorrente-ante-a-acao": "comportamento",
            "gollwitzer-combinacao-de-meio-para-metas-em-conflito": "faceta",
            "gollwitzer-ensaio-antecipado-do-vinculo-entre-ocasiao-e-resposta": "faceta",
            "gollwitzer-troca-de-meio-apos-falha-com-meta-mantida": "faceta",
        }
        self.assertEqual(set(added), {contexts, pursuit} | context_cases | pursuit_cases.keys())
        self.assertEqual(class_overrides, {
            **dict.fromkeys({contexts, pursuit}, (1, "agrupamento")),
            **dict.fromkeys(context_cases, (1, "contexto")),
            **{key: (1, science_class) for key, science_class in pursuit_cases.items()},
        })
        for key in {contexts} | context_cases:
            self.assertEqual(added[key]["source_ids"], ["pekrun-controle-valor-2024"])
        for key in pursuit_cases.keys() | {pursuit}:
            self.assertEqual(added[key]["source_ids"], ["gollwitzer-intencoes-implementacao-1999"])
        self.assertTrue(all(parents[key] == {pursuit} for key in pursuit_cases))

    def test_agency_memory_and_social_goal_concepts_preserve_referents(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-agency-memory-social-goal-concepts-batch.json", "hio-agencia-memoria-e-metas-sociais.tsv",
        )
        agency = {
            "rdoc-cotejo-entre-efeito-sensorial-previsto-e-obtido", "rdoc-consciencia-da-intencao-de-mover",
            "rdoc-vinculacao-temporal-percebida-entre-ato-e-efeito", "rdoc-atenuacao-sensorial-de-consequencia-de-ato-proprio",
        }
        memory = {"rdoc-relacao-espacial-em-representacao-declarativa", "rdoc-relacao-temporal-em-representacao-declarativa"}
        dynamic = "rdoc-refinamento-sensoriomotor-por-informacao-reinforcada"
        goal = "lang-carstensen-finalidade-social-regulacao-emocional"
        relation = "lang-carstensen-associacao-meta-emocional-rede-horizonte-limitado"
        expected = {**dict.fromkeys(agency, "rdoc21-agencia-motora"), **dict.fromkeys(memory, "rdoc20-memoria-declarativa"),
                    dynamic: "rdoc-acao-motora-dinamica", goal: "lang-carstensen-meta-significado-emocional",
                    relation: "lang-carstensen-horizonte-metas"}
        self.assertEqual(added.keys(), expected.keys())
        self.assertEqual(class_overrides, {**dict.fromkeys(expected.keys() - {relation}, (1, "faceta")),
                                          relation: (1, "relacao")})
        for key, parent in expected.items():
            self.assertEqual(parents[key], {parent})
            source = "nimh-rdoc-definitions" if key.startswith("rdoc-") else "lang-carstensen-horizonte-metas-2002"
            self.assertEqual(added[key]["source_ids"], [source])
        self.assertIn("percebiam o futuro como limitado", added[relation]["definition"])

    def test_achievement_and_agentic_literature_preserve_source_specific_relations(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-achievement-feedback-and-agentic-literature-batch.json",
            "hio-avaliacao-realizacao-e-relacoes-agencia.tsv",
        )
        group = "pekrun-vias-de-efeito-e-retorno"
        self.assertEqual(parents[group], {"pekrun-avaliacoes-realizacao"})
        appraisal = "pekrun-apreciacao-de-competencia-atual-na-atividade"
        focus = "pekrun-refoco-entre-exito-e-insucesso-ainda-incertos"
        self.assertEqual(parents[appraisal], {"pekrun-avaliacoes-realizacao"})
        self.assertEqual(parents[focus], {"pekrun-emocoes-resultado"})
        propositions = {key for key in added if parents[key] == {group}}
        associations = {key for key in added if key.startswith("abele-")}
        self.assertEqual((len(propositions), len(associations)), (9, 4))
        self.assertEqual(set(added), {group, appraisal, focus} | propositions | associations)
        self.assertEqual(class_overrides, {
            group: (1, "agrupamento"), appraisal: (1, "crenca"), focus: (1, "faceta"),
            **dict.fromkeys(propositions | associations, (1, "relacao")),
        })
        for key in added:
            source = "abele-agencia-comunhao-facetas-2016" if key in associations else "pekrun-controle-valor-2024"
            self.assertEqual(added[key]["source_ids"], [source])
        self.assertIn("somente na amostra francesa", added["abele-associacao-competencia-e-conscienciosidade"]["definition"])
        self.assertIn("australiana permaneceu inconclusivo", added["abele-contraste-afabilidade-moralidade-e-extroversao"]["definition"])

    def test_social_and_self_appraisal_concepts_preserve_objects_and_propositions(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-social-referents-and-self-appraisal-batch.json", "hio-referentes-sociais-e-apreciacoes-de-si.tsv",
        )
        self_states = {key for key in added if parents[key] == {"pekrun-emocoes-sociais-sobre-si"}}
        other_states = {key for key in added if parents[key] == {"pekrun-emocoes-sociais-sobre-outras-pessoas"}}
        epistemic = {key for key in added if parents[key] == {"pekrun-emocoes-epistemicas"}}
        self.assertEqual((len(self_states), len(other_states), len(epistemic)), (3, 2, 3))
        agency = "rdoc-agencia-atribuida-ao-proprio-pensamento"
        judgments = {"rdoc-julgamento-de-capacidade-propria", "rdoc-julgamento-de-caracteristica-propria"}
        self.assertEqual(set(added), self_states | other_states | epistemic | {agency} | judgments)
        self.assertEqual(parents[agency], {"rdoc-agencia"})
        self.assertTrue(all(parents[key] == {"rdoc-autoconhecimento-estados"} for key in judgments))
        self.assertEqual(class_overrides, {
            **dict.fromkeys(self_states | other_states, (1, "estado")),
            **dict.fromkeys(epistemic, (1, "relacao")),
            agency: (1, "faceta"), **dict.fromkeys(judgments, (1, "crenca")),
        })
        for key in added:
            source = "nimh-rdoc-definitions" if key.startswith("rdoc-") else "pekrun-controle-valor-2024"
            self.assertEqual(added[key]["source_ids"], [source])

    def test_aesthetic_and_metacognitive_referents_do_not_replace_existing_nodes(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-aesthetic-referents-and-metacognitive-theory-batch.json",
            "hio-referentes-esteticos-e-teoria-metacognitiva.tsv",
        )
        aesthetic = {
            "estetica-schindler-encantamento-pelo-objeto": "prototipicas",
            "estetica-schindler-surpresa-em-encontro-estetico": "epistemicas",
            "estetica-schindler-confusao-pela-indecifrabilidade": "desagradaveis",
            "estetica-schindler-tristeza-distinta-de-comocao": "desagradaveis",
            "estetica-schindler-vitalidade-percebida-disponivel": "agradaveis",
            "estetica-schindler-energia-dirigida-a-uma-acao": "agradaveis",
        }
        processes = {
            "schraw-distinguir-postulado-metacognitivo-e-dado", "schraw-avaliar-evidencia-aparte-da-teoria",
            "schraw-revisar-forma-da-teoria-ante-contraprova", "schraw-formalizacao-deliberada-de-pressuposto-informal",
        }
        self.assertEqual(set(added), aesthetic.keys() | processes)
        self.assertEqual(class_overrides, {**dict.fromkeys(aesthetic, (1, "estado")),
                                          **dict.fromkeys(processes, (1, "faceta"))})
        for key, parent in aesthetic.items():
            self.assertEqual(parents[key], {"estetica-schindler-respostas-" + parent})
            self.assertEqual(added[key]["source_ids"], ["schindler-emocoes-esteticas-2017"])
        for key in processes:
            self.assertEqual(parents[key], {"schraw-moshman-formas-teoria"})
            self.assertEqual(added[key]["source_ids"], ["schraw-moshman-teorias-metacognitivas-1995"])

    def test_threat_loss_and_learning_concepts_preserve_context_and_response_boundaries(self):
        added, parents, class_overrides = self.conceptual_nodes_added(
            "ontology-threat-loss-learning-concepts-batch.json", "hio-condicoes-de-ameaca-perda-e-aprendizagem.tsv",
        )
        partitions = (
            ("rdoc-ameaca-aguda", ("rdoc-ameaca-imediata-", "rdoc-representacao-interna-de-perigo-"), 3),
            ("rdoc-ameaca-potencial", ("rdoc-ameaca-potencial-",), 4),
            ("rdoc-ameaca-sustentada", ("rdoc-ameaca-sustentada-",), 3),
            ("rdoc-perda", ("rdoc-perda-de-referencia-",), 2),
            ("rdoc-nao-recompensa", ("rdoc-nao-recompensa-por-",), 2),
            ("rdoc-aprendizagem-recompensa", ("rdoc-aprendizagem-recompensa-referencia-",), 3),
        )
        classified = set()
        for parent, prefixes, size in partitions:
            children = {key for key in added if key.startswith(prefixes)}
            self.assertEqual(len(children), size)
            self.assertTrue(classified.isdisjoint(children))
            self.assertTrue(all(parents[key] == {parent} for key in children))
            classified.update(children)
        self.assertEqual(classified, set(added))
        beliefs = {key for key, value in class_overrides.items() if value == (1, "crenca")}
        self.assertEqual(beliefs, {"rdoc-ameaca-potencial-probabilidade-tida-como-baixa",
                                   "rdoc-ameaca-potencial-probabilidade-indeterminada"})
        self.assertEqual(sum(value == (1, "contexto") for value in class_overrides.values()), 10)
        self.assertEqual(sum(value == (1, "faceta") for value in class_overrides.values()), 5)
        for node in added.values():
            self.assertEqual((node["kind"], node["status"], node["source_ids"]),
                             ("faceta", "candidato", ["nimh-rdoc-definitions"]))

    def test_complete_diary_does_not_conflate_zero_with_missing_or_overlap(self):
        episodes = [
            {"start_minute": 0, "end_minute": 480, "code": "010101"},
            {"start_minute": 480, "end_minute": 1400, "code": "outra"},
            {"start_minute": 1400, "end_minute": 1440, "code": "010101"},
        ]
        totals = atus.minutes_in_diary(episodes)
        self.assertEqual(totals["010101"], 520)
        self.assertEqual(totals["130131"], 0)
        self.assertIsNone(atus.minutes_in_diary(episodes[:2]))
        for change in ({"start_minute": 470}, {"start_minute": 481}, {"code": "indeterminado"}):
            self.assertIsNone(atus.minutes_in_diary([episodes[0], {**episodes[1], **change}, episodes[2]]))

    def test_role_contracts_and_tpae_examples_refer_to_catalogued_editions(self):
        chamber = review.load(review.ROOT / "catalog/scientific-roles.json")
        self.assertEqual(len({row["id"] for row in chamber["roles"]}), 20)
        self.assertTrue(all(row["stage"] == "contrato" for row in chamber["roles"] if row["kind"] == "humano_ou_ia"))
        tpae_manifest = review.load(review.ROOT / "catalog/tpae.json")
        self.assertTrue(all(row["use"] == "bloqueado" and row["id"] in tpae.known_ids()
                            for row in tpae_manifest["examples"]))
