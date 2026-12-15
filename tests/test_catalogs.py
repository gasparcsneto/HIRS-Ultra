import json
import re
import unittest
from collections import Counter
from fractions import Fraction
from itertools import product
from math import gcd
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

from scripts.classify_ontology import batch as classify_ontology_batch
from scripts.materialize_hmaa_guides import materialize
from scripts.compare_serial_order import report as serial_order_report

ROOT = Path(__file__).resolve().parents[1]


def read(relative_path):
    return json.loads((ROOT / relative_path).read_text(encoding="utf-8"))


class CatalogTest(unittest.TestCase):
    def test_catalogs_match_versioned_contracts(self):
        for name in ("ontology", "registry", "questionnaire", "identity-graph-demo"):
            with self.subTest(name=name):
                schema = read(f"schemas/{name}.schema.json")
                Draft202012Validator.check_schema(schema)
                Draft202012Validator(schema, format_checker=FormatChecker()).validate(
                    read(f"catalog/{name}.json")
                )

    def test_ontology_has_50_candidates_and_resolved_references(self):
        ontology = read("catalog/ontology.json")
        nodes = {(node["id"], node["version"]) for node in ontology["nodes"]}
        sources = {source["id"] for source in ontology["sources"]}
        self.assertEqual(len(nodes), len(ontology["nodes"]))
        self.assertEqual(len(sources), len(ontology["sources"]))
        macros = [node for node in ontology["nodes"] if node["kind"] == "macrodominio"]
        self.assertEqual(len({macro["id"] for macro in macros}), 50)
        self.assertTrue(all(macro["status"] == "candidato" for macro in macros))
        for record in ontology["nodes"] + ontology["relations"]:
            self.assertLessEqual(set(record["source_ids"]), sources)
        for relation in ontology["relations"]:
            for endpoint in (relation["from"], relation["to"]):
                self.assertIn((endpoint["id"], endpoint["version"]), nodes)

    def test_direct_indicators_reproduce_the_versioned_batch_for_uncovered_targets(self):
        atlas = read("catalog/ontology.json")
        classes = read("catalog/ontology-scientific-classes.json")
        self.assertEqual(classes["ontology_release"], atlas["release"])
        for name, sheet in (("direct-indicators", "hio-indicadores-situados"),
                            ("expanded-coverage", "hio-cobertura-ampliada"),
                            ("contextual-indicators", "hio-observaveis-conceituais"),
                            ("undercovered-operational", "hio-observaveis-macrodominios"),
                            ("plans-and-context", "hio-observaveis-planos-contextos"),
                            ("affect-goals-observation", "hio-indicadores-afeto-metas"),
                            ("chc-observation", "hio-indicadores-chc-2014"),
                            ("social-identity-observation", "hio-indicadores-sociais-identidade"),
                            ("affect-values-observation", "hio-indicadores-afeto-valores")):
            with self.subTest(batch=name):
                batch = read(f"catalog/ontology-{name}-batch.json")
                base = {
                    **atlas,
                    "release": batch["base_release"],
                    "nodes": atlas["nodes"][:atlas["nodes"].index(batch["nodes"][0])],
                    "relations": atlas["relations"][:atlas["relations"].index(batch["relations"][0])],
                }
                descriptors = ROOT / f"catalog/sources/{sheet}.tsv"
                self.assertEqual(classify_ontology_batch(base, descriptors, [], batch["release"]), batch)
                self.assertTrue(all(node in atlas["nodes"] for node in batch["nodes"]))
                self.assertTrue(all(edge in atlas["relations"] for edge in batch["relations"]))
                covered = {edge["to"]["id"] for edge in base["relations"] if edge["predicate"] == "operacionaliza"}
                added = {edge["to"]["id"] for edge in batch["relations"] if edge["predicate"] == "operacionaliza"}
                self.assertEqual(len(added), len(batch["nodes"]))
                self.assertTrue(covered.isdisjoint(added))
                for node in batch["nodes"]:
                    self.assertEqual((node["kind"], node["status"]), ("indicador", "candidato"))
                    self.assertTrue(node["operationalization"])
                    self.assertEqual(classes["nodes"][node["id"]]["class"], "indicador")
        added = read("catalog/ontology-undercovered-operational-batch.json")
        guides = read("catalog/ontology-observation-guides.json")["indicators"]
        self.assertEqual({relation["to"]["id"] for relation in added["relations"]}, {
            "chc21-gc-my", "chc21-gc-ls", "chc21-gc-cm", "atq-associativa",
            "atq-desconforto", "atq-prazer-intenso", "atq-sociabilidade",
        })
        for node in added["nodes"]:
            item = guides[node["id"]]
            self.assertTrue(all(item[key].strip() for key in ("method", "context", "window", "limitation")))
        affect_values = read("catalog/ontology-affect-values-observation-batch.json")
        distinct_targets = {edge["to"]["id"] for edge in affect_values["relations"]}
        self.assertEqual(len(distinct_targets), 35)
        self.assertNotIn("ni-contaminacao", distinct_targets)
        self.assertEqual(sum(target.startswith("pekrun-resultado-") for target in distinct_targets), 7)
        for node in affect_values["nodes"]:
            self.assertTrue(all(guides[node["id"]][key].strip()
                                for key in ("method", "context", "window", "limitation")))
        self.assertEqual(guides["hirs42-importancia-declarada-necessidade"]["method"],
                         guides["hirs42-desejo-declarado-atendimento-necessidade"]["method"])
        self.assertIn("oral", guides["hirs37-parafrase-mensagem-oral"]["method"])
        contextual = read("catalog/ontology-plans-and-context-batch.json")
        self.assertEqual({relation["to"]["id"] for relation in contextual["relations"]}, {
            "gollwitzer-ocasiao-antecipada", "gollwitzer-resposta-planejada",
            "vignoles-continuidade-identitaria", "vignoles-distintividade-identitaria",
            "vignoles-pertencimento-identitario", "zelazo-contexto-saliente",
            "sapa-expressividade-emocional", "hexaco-faceta-apoio-emocional", "neff-gentileza-consigo",
        })
        for node in contextual["nodes"]:
            item = guides[node["id"]]
            self.assertTrue(all(item[key].strip() for key in ("method", "context", "window", "limitation")))
        affect = read("catalog/ontology-affect-goals-observation-batch.json")
        self.assertEqual(len(affect["nodes"]), 17)
        goal_links = [edge for edge in affect["relations"] if edge["to"]["id"].startswith("elliot-")]
        self.assertEqual([(edge["from"]["id"], edge["to"]["id"]) for edge in goal_links], [
            ("hirs39-meta-criterio-direcao", "elliot-metas-realizacao"),
        ])
        for node in affect["nodes"]:
            item = guides[node["id"]]
            self.assertTrue(all(item[key].strip() for key in ("method", "context", "window", "limitation")))
        chc = read("catalog/ontology-chc-observation-batch.json")
        self.assertEqual({r["to"]["id"] for r in chc["relations"]}, {"chc21-gv-le", "chc21-gv-im"})
        for node in chc["nodes"]:
            item = guides[node["id"]]
            self.assertTrue(all(item[key].strip() for key in ("method", "context", "window", "limitation")))
        social = read("catalog/ontology-social-identity-observation-batch.json")
        targets = {edge["to"]["id"] for edge in social["relations"]}
        self.assertEqual(len(targets), 17)
        self.assertEqual({id_ for id_ in targets if id_.startswith("epley-")}, {"epley-ajustar-estimativa-perspectiva"})
        self.assertEqual({id_ for id_ in targets if id_.startswith("lang-")},
                         {"lang-carstensen-horizonte-metas", "lang-carstensen-tempo-futuro-percebido"})
        self.assertNotIn("ierq-buscar-conforto", targets)
        self.assertFalse(any(id_.startswith("fiske-") for id_ in targets))
        for node in social["nodes"]:
            item = guides[node["id"]]
            self.assertTrue(all(item[key].strip() for key in ("method", "context", "window", "limitation")))

    def test_hmaa_original_protocols_have_complete_scoped_atlas_links(self):
        protocols = read("catalog/hmaa-protocols.json")["activities"]
        ontology = read("catalog/ontology.json")
        nodes = {n["id"]: n for n in ontology["nodes"]}
        parents = {}
        for edge in ontology["relations"]:
            if edge["predicate"] in {"parte_de", "operacionaliza"}:
                parents.setdefault(edge["from"]["id"], set()).add(edge["to"]["id"])

        def contains(scope, current):
            return current == scope or any(contains(scope, parent) for parent in parents.get(current, []))

        self.assertEqual(len({row["id"] for row in protocols}), 701)
        self.assertEqual(sum(p["protocol"]["execution"]["mode"] == "orientado" for p in protocols), 635)
        self.assertEqual(sum(p["protocol"]["execution"]["mode"] == "externo" for p in protocols), 13)
        for level in range(1, 6):
            self.assertEqual(sum(p["level"] == level for p in protocols), {1: 77, 2: 364, 3: 184, 4: 54, 5: 22}[level])
        for row in protocols:
            self.assertEqual(nodes[row["scope"]]["kind"], "subdominio")
            self.assertTrue(row["instruction"].strip() and row["minutes"] > 0 and row["effort"] > 0)
            protocol = row["protocol"]
            self.assertEqual(nodes[protocol["atlas_node"]]["kind"], "indicador")
            self.assertTrue(contains(row["scope"], protocol["atlas_node"]), row["id"])
            self.assertTrue(all(protocol[k].strip() for k in ("purpose", "completion", "limitation", "consent")))
            guide = protocol["execution"]
            self.assertTrue(guide["reason"].strip())
            self.assertEqual(guide["version"], "1.0.0")
            if guide["mode"] == "orientado":
                self.assertTrue(protocol["require_diary"])
                self.assertEqual(len({step["id"] for step in guide["steps"]}), 3)
                self.assertTrue(all(step["prompt"].strip() and step["observable"].strip() for step in guide["steps"]))
            elif guide["mode"] == "experimento":
                self.assertIn(guide["experiment"], {"escolha_visual", "sinal_visual_unico", "memoria_espacial", "deteccao_visual", "memoria_verbal", "estrutura_visual", "evocacao_interferencia_verbal", "reordenacao_espacial", "reconstrucao_lista_recente"} | read("catalog/hmaa-binary-stimuli.json").keys())
                self.assertTrue(protocol["require_diary"])
                self.assertEqual(guide["steps"], [])
            else:
                self.assertEqual(guide["mode"], "externo")
                self.assertEqual(guide["steps"], [])
            if protocol.get("require_diary"):
                self.assertTrue(row["needs_observation"])

    def test_social_allocation_examples_distinguish_the_stated_contrasts(self):
        protocols = read("catalog/hmaa-protocols.json")["activities"]
        plans = {}
        for row in protocols:
            if row["scope"] == "svo-alocacao-em-diades":
                quantities = re.findall(r"(\d+) para você e (\d+) para", row["instruction"])
                self.assertEqual(len(quantities), 2)
                plans[row["id"]] = [tuple(map(int, plan)) for plan in quantities]
        self.assertEqual(len(plans), 5)
        own, alternate = plans["comparar_ganho_proprio_com_destinacao_alheia_fixa"]
        self.assertGreater(own[0], alternate[0])
        self.assertEqual(own[1], alternate[1])
        other, alternate = plans["descrever_prioridade_ao_resultado_alheio_na_alocacao"]
        self.assertGreater(other[1], alternate[1])
        self.assertLess(sum(other), sum(alternate))
        total, alternate = plans["examinar_total_conjunto_em_duas_alocacoes"]
        self.assertGreater(sum(total), sum(alternate))
        self.assertEqual(abs(total[0] - total[1]), abs(alternate[0] - alternate[1]))
        self.assertLess(total[0], alternate[0])
        balanced, alternate = plans["situar_diferenca_entre_duas_distribuicoes"]
        self.assertLess(abs(balanced[0] - balanced[1]), abs(alternate[0] - alternate[1]))
        self.assertEqual(sum(balanced), sum(alternate))
        own, relative = plans["comparar_vantagem_relativa_com_resultado_proprio"]
        self.assertGreater(own[0], relative[0])
        self.assertLess(own[0] - own[1], relative[0] - relative[1])

    def test_visual_detection_catalog_keeps_secondary_fields_under_one_protocol(self):
        catalogue = read("catalog/hmaa-protocols.json")["activities"]
        activity = next(item for item in catalogue if item["id"] == "detectar_forma_original")
        protocol = activity["protocol"]
        self.assertEqual((activity["edition"], protocol["execution"]["version"], protocol["atlas_node"]),
                         ("1.0.0", "1.0.0", "hirs24-deteccao-resposta"))
        self.assertEqual(protocol["observed_outputs"], [
            {"indicator": "hirs166-resposta-negativa-com-sinal", "revision": 1,
             "field": "summary.detection.misses"},
            {"indicator": "hirs166-resposta-afirmativa-sem-sinal", "revision": 1,
             "field": "summary.detection.false_alarms"},
            {"indicator": "hirs182-resposta-afirmativa-com-sinal", "revision": 1,
             "field": "summary.detection.hits"},
            {"indicator": "hirs182-resposta-negativa-sem-sinal", "revision": 1,
             "field": "summary.detection.correct_rejections"},
        ])

    def test_experimental_field_catalog_preserves_primary_protocols_and_editions(self):
        catalogue = read("catalog/hmaa-protocols.json")["activities"]
        by_id = {item["id"]: item for item in catalogue}
        expected = {
            "evocar_ordem_com_interferencia": ("hirs24-recall-verbal", {
                "summary.serial_recall[].misplaced", "summary.serial_recall[].intrusions", "summary.serial_recall[].omissions",
            }),
            "proporcoes_cartoes": ("chs-raciocinio-casos", {
                "summary.proportion_procedure.raw_count_only", "summary.proportion_procedure.arithmetic_discrepancy",
                "summary.proportion_procedure.incorrect_choice_with_verified_products",
                "summary.proportion_procedure.verified_products", "summary.proportion_procedure.undetermined",
            }),
            "acesso_informacao_personagem": ("hirs59-atribuicao-de-crenca-a-personagem-com-acesso-limitado", {
                "summary.conditions[].information.insufficient_information", "summary.conditions[].information.voluntary_abstentions",
                "summary.conditions[].information.timed_omissions", "summary.conditions[].information.justifications",
            }),
            "classificacao_com_acao_adiada": ("hirs30-evento-execucao", {
                "summary.conditions[].prospective", "summary.conditions[].prospective.partial_marked",
                "summary.conditions[].prospective.full_classification_omissions",
                "summary.conditions[].prospective.skipped",
                "summary.conditions[].prospective.complete_unmarked", "summary.conditions[].prospective.interrupted",
            }),
            "comparacao_segmentos_em_contexto": ("hirs54-julgamento-de-igualdade-com-contexto-visual",
                                                 {"summary.conditions[].length_dispositions.indeterminate",
                                                  "summary.conditions[].length_dispositions.refused"}),
            "responder_com_regra_variavel": ("hirs30-troca-execucao", {
                "summary.rule_switch", "summary.rule_switch.current_only", "summary.rule_switch.prior_only",
                "summary.rule_switch.same_expected_answer", "summary.rule_switch.omitted_when_distinct",
            }),
            "confianca_logica": ("hirs31-probabilidade-acerto", {
                "summary.confidence_accuracy.stated", "summary.confidence_accuracy.missing_among_answers",
                "summary.confidence_accuracy.brier",
            }),
            "acionar_ao_sinal_visual_unico": ("hirs162-sinal-unico-acionamento-e-tempo", {
                "summary.early", "summary.long_frames",
            }),
            "reordenacao_espacial": ("chs-manipulacao-ordem", {
                "summary.spatial_order[].positions.misplaced", "summary.spatial_order[].positions.intrusions",
                "summary.spatial_order[].timed_out", "summary.spatial_order[].refused", "summary.spatial_order[].interrupted",
            }),
            "reconhecer_arranjo_apos_exposicoes": ("hirs122-recuperacao-com-exposicoes-e-janelas-definidas", {
                "summary.conditions[].recognition.hits", "summary.conditions[].recognition.correct_rejections",
                "summary.conditions[].recognition.misses", "summary.conditions[].recognition.false_alarms",
            }),
            "pares_figura_palavra": ("hirs35-conjuncao-temporaria-duas-modalidades", {
                "summary.conditions[].recognition.hits", "summary.conditions[].recognition.correct_rejections",
                "summary.conditions[].recognition.misses", "summary.conditions[].recognition.false_alarms",
            }),
            "reconhecimento_arranjos": ("chs-reconhecimento-visual", {
                "summary.conditions[].recognition.hits", "summary.conditions[].recognition.correct_rejections",
                "summary.conditions[].recognition.misses", "summary.conditions[].recognition.false_alarms",
            }),
            "comparar_se_a_altura_sonora_mudou": ("hirs128-resposta-a-repeticao-ou-mudanca-de-altura", {
                "summary.conditions[].counts.omissions",
            }),
            "comparar_direcao_com_final_pareado": ("hirs193-direcao-auditiva-com-tonalidade-final-pareada", {
                "summary.conditions[].counts.confidence_responses",
            }),
            "comparar_medidas_de_regua": ("hirs135-piaac-numeracia-julgamento-de-medidas-compativeis", {
                "summary.conditions[].counts.errors", "summary.conditions[].counts.confidence_responses",
            }),
            "julgar_rota_apos_aviso": ("hirs135-piaac-metacognicao-julgamento-com-aviso-de-rota", {
                "summary.conditions[].counts.errors", "summary.conditions[].counts.omissions",
            }),
            "detectar_conflito_entre_avisos": ("hirs136-piaac-leitura-julgamento-de-conflito-entre-avisos", {
                "summary.conditions[].counts.errors", "summary.conditions[].counts.omissions",
            }),
            "identificar_ultimo_simbolo_de_um_grupo": ("hirs137-rdoc-ultimo-elemento-de-dois-grupos", {
                "summary.conditions[].counts.errors", "summary.conditions[].counts.omissions",
            }),
            "escolher_documento_que_contem_um_dado": ("hirs137-piaac-leitura-localizacao-de-campo-em-dois-documentos", {
                "summary.conditions[].counts.errors",
            }),
            "verificar_meta_com_acoes_limitadas": ("hirs138-piaac-viabilidade-de-meta-com-acoes-limitadas", {
                "summary.conditions[].counts.omissions",
            }),
        }
        indicators = set()
        for activity_id, (primary, fields) in expected.items():
            activity = by_id[activity_id]
            protocol = activity["protocol"]
            self.assertEqual((activity["edition"], protocol["execution"]["version"], protocol["atlas_node"]),
                             ("1.0.0", "1.0.0", primary))
            outputs = protocol["observed_outputs"]
            self.assertEqual({row["field"] for row in outputs}, fields)
            self.assertTrue(all(row["revision"] == 1 for row in outputs))
            indicators.update(row["indicator"] for row in outputs)
        self.assertEqual(len(indicators), 59)

    def test_parameterized_guides_materialize_independent_consent_and_versioned_links(self):
        catalogue = read("catalog/hmaa-protocols.json")
        ontology = read("catalog/ontology.json")
        family = read("catalog/hmaa-guide-family.json")
        generated = list(materialize(catalogue, ontology, family))
        guide_with_wrong_scope = {**family["variants"][-1], "scope": "macro-42"}
        with self.assertRaisesRegex(ValueError, "Escopo requer subdomínio vigente"):
            list(materialize(catalogue, ontology, {**family, "variants": [guide_with_wrong_scope]}))
        self.assertEqual({p["protocol"]["atlas_node"] for p in generated}, {
            "hirs168-forma-vista-e-expectativa-distintas",
            "hirs168-contato-tatil-e-aparencia",
            "hirs168-posicao-subjetiva-com-referencia",
            "hirs168-referencia-social-de-desempenho-evitado",
            "hirs168-resultado-de-aprendizagem-buscado",
            "hirs168-ordem-dos-tipos-de-exemplos",
            "hirs168-repeticoes-com-pausas-anotadas",
            "hirs168-sentido-atribuido-na-narrativa",
            "hirs168-meios-disponiveis-com-finalidade-fixa",
            "hirs168-enfase-relatada-em-duas-leituras",
            "hirs170-proposta-iniciada-em-coordenacao",
            "hirs170-retomada-apos-pausa-da-tarefa",
            "hirs170-regra-de-ordem-escolhida",
            "hirs170-limite-reconhecido-na-resposta",
            "hirs170-ajuste-proposto-apos-mudanca",
            "hirs170-ajuste-de-acao-efetivamente-relatado",
            "hirs170-contingencia-versus-sucessao-simples",
            "hirs170-mudanca-percebida-para-foco-interno",
            "hirs171-inicio-e-fim-de-raiva-referida",
            "hirs171-retorno-disponivel-com-acesso-impedido",
            "hirs171-retorno-previamente-disponivel-retirado",
            "hirs171-origem-declarada-e-credibilidade-atribuida",
            "hirs171-familiaridade-declarada-da-forma-escrita",
            "hirs171-forma-de-gesto-e-funcao-comunicativa-descritas",
            "hirs172-barreira-e-estrategia-no-mesmo-plano",
            "hirs172-atividade-prevista-com-dois-objetivos",
            "hirs172-conteudo-e-momento-da-devolutiva-da-execucao",
            "hirs172-obstaculo-de-acesso-e-mudanca-prevista",
            "hirs174-produtor-e-canal-de-distribuicao-identificados",
            "hirs174-origem-ativa-ou-passiva-de-registro-digital",
            "hirs174-escala-e-unidade-preservadas-em-representacao",
            "hirs174-recusa-e-reversao-disponiveis-em-proposta",
            "hirs174-modo-de-entrada-adaptado-e-confirmado",
            "hirs175-estrategia-de-foco-entre-demandas-separadas",
            "hirs175-origem-social-da-regra-e-expressao-da-pratica",
            "hirs175-origem-declarada-da-meta-como-proposta-propria",
            "hirs175-ideal-declarado-e-aspecto-compativel-do-evento",
            "hirs175-expressao-planejada-proposito-e-coerencia-declarada",
            "hirs175-perspectiva-alheia-e-endosso-separados",
            "hirs175-odor-percebido-e-fonte-apenas-atribuida",
            "hirs176-pergunta-construida-a-partir-de-lacuna",
            "hirs176-tempo-declarado-entre-opcao-nova-e-decisao",
            "hirs176-criterio-de-qualidade-adicional-na-revisao",
            "hirs176-escolha-reconhecida-como-propria-em-contexto",
            "hirs176-consequencia-externa-citada-como-razao",
            "hirs176-interesse-na-propria-atividade-citado-como-razao",
            "hirs176-urgencia-referida-e-verificacao-suspensa",
            "hirs177-requisitos-e-recursos-disponiveis-antes-da-tarefa",
            "hirs177-explicacao-posterior-e-evidencia-citada",
            "hirs177-nova-exposicao-registrada-antes-de-consulta",
            "hirs177-cuidado-reciproco-identificado-em-dois-sentidos",
            "hirs177-duas-solucoes-e-funcao-preservada-em-tarefa-nova",
            "hirs177-acao-delegada-e-condicao-de-retorno-declarada",
            "hirs178-pista-e-desagrado-dirigido-a-si-atribuido",
            "hirs178-controle-atribuido-sobre-consequencia-e-emocao",
            "hirs178-restauracao-referida-ao-despertar-e-duracao-separadas",
            "hirs178-relacao-explicita-entre-regras-de-estudo",
            "hirs178-estado-do-problema-acao-tentada-e-referencia",
            "hirs179-evento-apresentado-por-condicao",
            "hirs179-acao-pedida-e-emitida-em-tentativa",
            "hirs179-transformacao-criativa-de-arranjo-comum",
            "hirs179-pista-de-animacidade-explicitada",
            "hirs179-autoria-atribuida-e-efeito-percebido",
            "hirs180-preocupacao-expressa-com-situacao-de-outra-pessoa",
            "hirs180-capacidade-atribuida-e-exigencia-de-tarefa",
            "hirs180-questao-de-raciocinio-escolhida-para-explorar",
            "hirs180-oportunidade-e-primeiro-passo-do-plano",
            "hirs180-partes-executadas-de-atividade-de-preparacao",
            "hirs181-expectativa-atribuida-e-referencia-normativa",
            "hirs181-requisito-de-conhecimento-e-preparacao",
            "hirs181-descricoes-alternativas-de-um-afeto",
            "hirs181-criterio-para-rever-estrategia-ja-usada",
            "hirs181-criterio-conferido-para-produto-de-estudo",
            "hirs183-ocorrencia-de-esquecimento-e-origem",
            "hirs185-tarefa-comparada-e-condicoes-alteradas",
            "hirs186-posicao-expressa-e-mudanca-proposta",
            "hirs186-expectativa-de-boa-intencao-e-fonte",
            "hirs186-trechos-concluidos-de-tarefa-planejada",
            "hirs186-propriedade-sensorial-espontaneamente-destacada",
            "hirs187-tentativas-apos-obstaculo-identificado",
            "hirs187-referencia-de-desempenho-e-criterio-escolhido",
            "hirs187-contato-iniciado-e-conversa-mantida",
            "hirs188-continuidade-de-pratica-herdada-citada-na-escolha",
            "hirs188-beneficiarios-nao-proximos-e-bem-comum-declarados",
            "hirs188-par-de-situacoes-e-respostas-descritas",
            "hirs188-apoio-social-alterado-fora-da-pratica",
            "hirs190-preferencia-declarada-com-esforco-e-espera-anotados",
            "hirs190-apoio-de-pares-oferecido-e-usado-separadamente",
            "hirs190-etapa-de-insercao-ou-saida-registrada",
            "hirs191-mudanca-de-sentido-favoravel-para-desfavoravel",
            "hirs191-ideia-resumida-e-posicao-na-fonte-propria",
            "hirs191-criterio-previo-e-resultado-de-checagem-da-solucao",
            "hirs191-janela-de-conversa-disponivel-e-contato-realizado",
            "hirs192-acao-planejada-e-execucao-registrada-na-ocasiao",
            "hirs192-estimativa-com-semelhanca-controlada-e-base-conhecida",
            "hirs194-desempenho-e-intervalos-de-uma-serie",
            "hirs194-semelhanca-grupal-e-excecao-em-situacao",
            "hirs195-caminho-considerado-e-informacao-faltante-em-duas-datas",
            "hirs195-recurso-compartilhado-e-competicao-declarada-em-cena",
            "hirs196-nota-anterior-e-leitura-retrospectiva-do-sinal",
            "hirs196-rota-de-participacao-alternativa-apos-barreira",
            "hirs198-acordo-explicito-sobre-execucao",
            "hirs198-amostra-observavel-da-execucao",
            "hirs198-conduta-recomendada-em-contexto-semelhante",
            "hirs199-lembrete-apos-intencao-ja-documentada",
            "hirs58-novidade-no-contato-com-conteudo",
            "hirs58-trabalho-conjunto-no-conteudo",
            "hirs77-orientacao-oferecida-sobre-conteudo",
            "hirs77-parte-da-exploracao-identificada-como-propria",
            "hirs87-compreensao-esperada-de-trecho-inedito",
            "hirs87-ordem-de-estrategias-de-estudo-planejada",
            "hirs97-ligacao-de-experiencias-em-quadro-metacognitivo",
            "hirs109-adequacao-de-observacao-antes-de-conhecer-postulado",
            "hirs109-pressuposto-informal-tornado-proposicao-explicita",
            "hirs192-sinal-planejado-e-ocorrencia-documentada-em-separado",
            "hirs69-resposta-preplanejada-a-interferencia",
            "hirs87-ocasiao-previa-recordada-sem-reexposicao",
            "hirs101-limites-de-disponibilidade-de-oportunidade",
            "hirs101-via-alternativa-descrita-apos-falha",
            "hirs101-requisito-explicito-de-tarefa-autoral",
            "hirs101-criterio-comum-de-exito-por-contribuicoes",
            "hirs77-condicao-citada-em-explicacao-de-desfecho",
            "hirs85-valor-do-fazer-devido-a-consequencia",
            "hirs200-piaac-interdependencia-de-elementos",
            "hirs200-piaac-alteracao-e-relevancia",
            "hirs200-piaac-impasse-de-plano",
            "hirs200-piaac-fontes-disponiveis",
            "hirs165-ordem-lembrada-acao-e-deliberacao",
            "hirs165-reduzir-prejuizo-razao-expressa",
            "hirs165-autodescricao-na-razao-de-agir",
            "hirs165-apreciacao-propria-sem-opiniao-atribuida",
            "hirs165-pertenca-na-autodescricao-situada",
            "hirs165-revisao-de-juizo-apos-razao-nova",
            "hirs165-limite-de-contribuicao-declarada",
            "hirs165-previsao-e-retorno-registrado",
            "hirs165-preferencia-recompensa-por-prazo",
            "hirs165-preferencia-recompensa-por-esforco",
            "hirs165-pista-externa-precedente-de-rotina",
            "hirs165-aversao-e-violacao-referida",
            "hirs164-busca-filtragem-registro",
            "hirs164-avaliacao-informacao-registro",
            "hirs164-gestao-informacao-registro",
            "hirs164-compartilhamento-responsavel-registro",
            "hirs164-colaboracao-digital-registro",
            "hirs164-identidade-digital-registro",
            "hirs164-integracao-conteudo-registro",
            "hirs164-direitos-licencas-registro",
            "hirs164-dados-privacidade-registro",
            "hirs164-necessidades-respostas-digitais-registro",
            "hirs163-unidade-conservada-em-calculo",
            "hirs163-interpretacao-de-notacao-antes-de-calcular",
            "hirs163-pistas-de-separacao-sonora",
            "hirs163-criterio-definido-entre-objetivos",
            "hirs163-licao-reutilizada-com-condicao",
            "hirs163-conhecimento-anterior-identificado",
            "hirs163-acao-visivel-separada-de-intencao",
            "hirs163-atribuicao-propria-com-exemplo",
            "hirs163-hipoteses-mentais-com-pista-discriminante",
            "hirs163-expressao-vocal-propria-com-ocorrencia",
            "hirs161-sorriso-visivel-e-fronteiras-do-trecho",
            "hirs161-sobrancelhas-e-retorno-a-posicao",
            "hirs161-franzimento-e-visibilidade-da-testa",
            "hirs161-transicao-abrupta-em-movimento",
            "hirs161-trecho-audivel-sem-enunciado",
            "hirs160-prazer-referido-a-contato-e-acao",
            "hirs160-inquietacao-e-acao-realizada",
            "hirs160-calma-e-condicao-de-movimento",
            "hirs160-bem-estar-geral-e-episodio-localizado",
            "hirs160-desalento-ao-longo-de-janela",
            "hirs160-local-e-momento-de-sensacao-estomacal",
            "hirs159-respostas-distintas-em-janela-conhecida",
            "hirs159-releituras-em-formas-inventadas",
            "hirs159-grafia-previa-e-fonte-de-revisao",
            "hirs159-elementos-planejados-e-incluidos-no-texto",
            "hirs159-unidades-escritas-em-intervalo-registrado",
            "hirs159-orientacao-com-dois-referenciais",
            "hirs158-desafio-e-interesse-diante-de-escolha",
            "hirs158-exigencia-externa-e-consequencia-esperada",
            "hirs158-resultado-desejado-e-influencia-percebida",
            "hirs158-retomadas-de-um-assunto-na-janela",
            "hirs158-inicio-procurado-ou-espontaneo",
            "hirs158-tentativa-de-mudar-atividade-e-retorno",
            "hirs158-avanco-julgado-e-acoes-registradas",
            "hirs158-tarefa-concorrente-e-interferencia-declarada",
            "hirs103-percepcao-de-experiencia-emocional-na-ocasiao",
            "hirs39-emocao-distincao-relatada",
            "hirs39-emocao-aceitacao-episodio",
            "hirs39-acao-pretendida-emocao",
            "hirs157-acesso-percebido-e-uso-de-estrategia",
            "hirs156-autoavaliacao-do-papel-em-episodio",
            "hirs156-expectativa-sobre-avaliacao-externa",
            "hirs155-inicio-de-acao-antes-de-ultimo-aviso",
            "hirs155-condicao-checada-antes-da-resposta",
            "hirs155-dependencia-prevista-em-sequencia-de-acoes",
            "hirs155-resposta-retida-diante-de-alteracao-de-regra",
            "hirs154-decisao-compartilhada-e-mudanca-de-coordenacao",
            "hirs154-oportunidade-de-iniciar-e-acao-na-ocasiao",
            "hirs154-pedido-e-limite-declarado-em-escolha",
            "hirs154-intervencao-e-limite-explicito-da-troca",
            "hirs153-origem-da-mensagem-e-indicio-de-credibilidade",
            "hirs153-alegacao-e-fonte-de-verificacao-posterior",
            "hirs153-descarte-antes-da-comparacao-de-opcoes",
            "hirs153-gravidade-prevista-sem-chance-equivalente",
            "hirs153-janela-prevista-cotejada-com-tempo-disponivel",
            "hirs153-apoio-antecipado-e-resposta-separada",
            "hirs152-sensacao-notada-em-atividade-neutra",
            "hirs152-sensacao-e-emocao-em-campos-separados",
            "hirs152-sensacao-referida-e-decisao-de-pausa",
            "hirs151-melhora-propria-pretendida-e-experiencia-depois",
            "hirs151-melhora-pretendida-e-retorno-de-outra-pessoa",
            "hirs151-pedido-de-conforto-e-resposta-disponivel",
            "hirs150-episodio-incomodo-e-resposta-possivel",
            "hirs150-expectativa-documentada-e-desfecho-divergente",
            "hirs150-elemento-engajador-e-proxima-exploracao",
            "hirs150-efeito-antecipado-e-desejabilidade-declarada",
            "hirs150-parte-agradavel-durante-experiencia",
            "hirs149-conclusao-diante-de-condicao-confirmada",
            "hirs149-criterio-distintivo-entre-causas-compativeis",
            "hirs149-distancia-estimada-e-distancia-documentada",
            "hirs149-alternativa-para-compromisso-vigente",
            "hirs149-continuidade-ou-substituicao-entre-ocasioes",
            "hirs148-proposta-de-coordenacao-em-acordo",
            "hirs148-ordem-anotada-e-ordem-usada",
            "hirs148-imersao-relatada-com-elemento-concreto",
            "hirs147-unidades-usadas-frente-a-limite-planejado",
            "hirs147-informacao-incerta-e-proximo-passo",
            "hirs147-passo-executado-apos-obstaculo-declarado",
            "hirs147-perspectiva-diferente-reconhecida-em-interacao",
            "hirs146-acao-usada-para-alterar-outra-conduta",
            "hirs146-valor-nomeado-e-etapa-de-conduta-alterada",
            "hirs146-consequencia-condicional-a-meta-alcancada",
            "hirs146-emocao-prevista-em-condicao-declarada",
            "hirs146-meta-formulada-e-criterio-antes-do-passo",
            "hirs146-papel-exercido-e-expectativa-expressa",
            "hirs145-ordem-anotada-de-passos-de-busca",
            "hirs145-referencia-explicita-em-passagens-pareadas",
            "hirs145-etapas-presentes-em-esboco-e-produto",
            "hirs144-ordem-de-exame-em-busca-com-limite",
            "hirs144-referente-atribuido-a-segunda-expressao",
            "hirs144-ordem-planejada-e-ordem-expressa-de-segmentos",
            "hirs143-mudanca-de-significado-com-informacao",
            "hirs143-alteracao-da-expressao-em-andamento",
            "hirs143-ajuda-pratica-disponivel-e-recebida",
            "hirs143-demanda-e-tensao-em-dois-momentos",
            "hirs142-explicacoes-com-verificacao-distinta",
            "hirs142-elemento-morfologico-e-efeito-no-enunciado",
            "hirs142-funcao-usual-e-funcao-na-solucao",
            "hirs141-aspecto-inesperado-no-encontro-estetico",
            "hirs141-releitura-de-objeto-com-uso-distinto",
            "hirs141-ajuste-inventivo-na-rotina",
            "hirs141-finalidade-de-estudo-de-proposta",
            "hirs141-resposta-inicial-retida",
            "hirs141-retorno-atencional-apos-pista",
            "hirs140-odor-percebido-e-fonte-na-rotina",
            "hirs140-textura-relatada-de-objeto-cotidiano",
            "hirs140-recordacao-situada-e-sinal-consultado-separadamente",
            "hirs140-detalhe-imaginado-e-lembranca-referida",
            "hirs140-etapas-imaginadas-e-criterio-de-conclusao",
            "hirs140-condicao-ainda-ausente-e-desejo-declarado",
            "hirs140-informacao-propria-enviada-e-confirmacao-separadas",
            "hirs139-valor-social-percebido-em-relato-de-orgulho",
            "hirs139-expectativa-desejada-e-desconfirmacao-situada",
            "hirs139-atendimento-percebido-de-uma-expectativa-situada",
            "hirs139-relato-de-confusao-e-alternativas-de-leitura",
            "hirs139-ideia-referida-e-impulso-de-criar",
            "hirs139-escolha-alternativa-imaginada-apos-desfecho",
            "hirs139-sinal-ficticio-de-alimento-improprio-e-reacao",
            "hirs139-acaso-citado-e-informacao-que-falta",
            "hirs134-piaac-leitura-selecao-de-texto",
            "hirs134-piaac-leitura-conflito-entre-textos",
            "hirs134-piaac-numeracia-formulacao-quantitativa",
            "hirs134-piaac-numeracia-apreciacao-de-resultado",
            "hirs134-piaac-problema-modelo-da-situacao",
            "hirs134-piaac-problema-opcoes-e-restricoes",
            "hirs134-piaac-metacognicao-suficiencia-da-representacao",
            "hirs134-piaac-metacognicao-ajuste-ante-a-mudanca",
            "hirs133-apresentacao-de-posicao-propria-em-deliberacao",
            "hirs133-descricao-revista-apos-esclarecimento-de-perspectiva",
            "hirs133-ajuste-proprio-de-tarefa-a-meta-compartilhada",
            "hirs133-distincao-entre-perspectiva-e-afeto-em-cenario-ficticio",
            "hirs133-verificacao-de-compromisso-e-entrega",
            "hirs133-criterio-aplicado-a-duas-alternativas",
            "hirs133-reacao-inicial-declarada-e-resposta-ocorrida",
            "hirs133-criterio-de-adaptacao-com-recursos-disponiveis",
            "hirs131-plausibilidade-de-mudanca-social-fixada",
            "hirs131-intervalo-esperado-ate-consequencia",
            "hirs131-capacidade-declarada-para-retomar-apos-uma-lacuna",
            "hirs131-capacidade-declarada-na-presenca-de-barreira-ou-apoio",
            "chs-compreensao-evidencia", "chs-deducao-passo", "chs-associacoes-lembradas",
            "hirs23-ancora-estimativa", "diamonds-interacao-registrada",
            "hirs23-opcoes-identitarias", "hirs23-compromisso-relatado", "hirs28-evento-impacto",
            "hirs24-ativacao-contextual", "hirs24-intencao-acao", "hirs24-incentivo-acao",
            "hirs27-benevolencia-incidente", "schwartz21-motivo-declarado",
            "hirs37-parafrase-mensagem-oral", "hirs37-reformulacao-para-destinatario",
            "hirs37-associacao-espontanea-relatada", "hirs37-desconforto-sensorial-episodio",
            "hirs37-prazer-estimulacao-intensa-episodio", "hirs37-prazer-troca-social-episodio",
            "hirs38-acao-condicional-planejada", "hirs38-razao-continuidade-identitaria",
            "hirs38-razao-distintividade-identitaria", "hirs38-contraste-saliencia-mesma-tarefa",
            "hirs38-expressao-emocional-ato-proprio", "hirs38-amparo-emocional-necessidade-declarada",
            "hirs38-cuidado-consigo-apos-dificuldade",
            "hirs39-meta-criterio-direcao", "hirs39-resposta-emocional-ajuste", "hirs39-lapso-execucao-notado",
            "hirs34-atributo-grupo-usado-proprio", "hirs35-sono-satisfacao-reparo-ocasiao",
            "hirs34-ato-manter-contato-relatado", "hirs39-autofoco-publico-ocasiao",
            "hirs35-significado-proprio-situado",
            "hirs40-estimativa-visual-comprimento-referencia",
            "hirs43-sequencia-de-procedimento-declarada", "hirs43-outra-atividade-adiada-em-favor-do-estudo",
            "hirs43-aprendizagem-declarada-apos-emocao", "hirs43-contribuicao-propria-em-atividade-coletiva",
            "hirs43-condicao-de-escolha-da-estrategia", "hirs43-esforco-concorrente-na-janela-de-estudo",
            "hirs43-acao-de-aprofundamento-apos-exposicao",
            "hirs43-criterio-em-dois-casos-equivalentes", "hirs43-experiencia-emocional-incomum-relatada",
            "hirs42-consequencia-esperada-se-houver-acao", "hirs34-afeto-obra-em-ocasiao",
            "hirs35-abordagem-divergencia-adiada", "hirs43-detalhe-sensorial-sutil-relatado",
            "hirs43-informacao-potencialmente-enganosa-cenario",
            "hirs28-evento-valencia", "hirs34-variacoes-regras-estaveis",
            "hirs35-elementos-interpretacao-obra", "hirs34-reenquadramento-humor-relatado",
            "hirs44-surpresa-apos-expectativa-contrariada", "hirs44-desejo-de-saber-ante-lacuna",
            "hirs44-confusao-ante-informacao-contraditoria", "hirs47-frustracao-relatada-ante-impasse",
            "hirs47-deleite-relatado-pela-explicacao",
            "hirs45-estrategia-e-recursos-planejados-antes-da-tarefa",
            "hirs45-avaliacao-de-produto-e-processo-apos-tarefa",
            "hirs46-reciprocidade-relatada-em-ocasiao", "hirs35-resposta-perspectiva-divergente",
            "hirs35-motivo-solidario-pertenca", "hirs46-integridade-atribuida-a-fonte-apos-correcao",
            "hirs42-liberdade-para-formar-explicacao", "hirs43-manter-compromisso-como-motivo-declarado",
            "hirs48-bem-estar-proximo-priorizado-entre-opcoes", "hirs42-evitar-incomodo-como-motivo",
            "hirs34-regra-formal-motivo-declarado", "hirs48-prazer-sensorial-citado-como-motivo",
            "hirs43-continuidade-de-pratica-herdada-como-motivo", "hirs34-preservacao-ambiental-motivo",
            "hirs48-avaliacao-da-acao-em-situacao-delimitada", "hirs35-aprovacao-esperada-acao",
            "hirs46-pressao-social-percebida-ante-acao-definida", "hirs48-resultado-assumido-antes-do-plano",
            "little21-proximo-passo", "little21-passo-executado", "hirs25-busca-parada",
            "hirs42-meta-de-acuracia-e-verificacao", "rdoc21-atraso-declarado",
            "hirs34-pergunta-explicativa-e-resposta", "hirs34-segunda-leitura-trecho",
            "hirs25-resumo-referencia", "hirs46-interesse-declarado-pela-tarefa-antes-da-execucao",
            "hirs36-recurso-dominio-usado-em-producao", "hirs36-condicao-exploracao-em-contexto-criativo",
            "hirs43-esforco-atribuido-ao-estudo", "hirs43-experiencia-avaliada-como-custo-de-estudo",
            "hirs56-competicao-atribuida-entre-equipes-ficticias",
            "hirs56-afabilidade-atribuida-em-interacao-ficticia",
            "hirs56-semelhancas-e-diferencas-percebidas-em-grupo", "hirs34-pertenca-satisfacao-ocasiao",
            "hirs41-consistencia-crenca-contexto", "hirs41-exame-compromisso-assumido",
            "hirs36-ajuste-condicao-cotidiana-executado", "hirs52-imagem-comum-preferida-em-ocasiao",
            "hirs54-associacoes-distintas-para-conceito", "hirs48-observacao-proposta-para-diferenciar-explicacoes",
            "hirs42-conferencias-e-revisoes-de-producao", "hirs34-novidade-motivo-escolha",
            "hirs58-interesse-situacional-disparado", "hirs58-interesse-situacional-mantido",
            "hirs58-escolha-de-procedimento-na-exploracao", "hirs58-manipulacao-de-material-na-exploracao",
            "hirs58-ligacao-do-conteudo-a-experiencia-propria",
            "hirs111-decisao-de-recusar-opcao-por-limite-de-consequencia",
            "hirs111-correcao-de-acao-concorrente-ja-iniciada",
            "hirs111-resposta-alterada-apos-esclarecer-motivo-alheio",
            "hirs62-acesso-descrito-a-convivencia", "hirs35-concessoes-propostas-troca",
            "hirs109-acao-futura-vinculada-a-energia-estetica-declarada",
            "hirs114-cotejo-de-progresso-com-criterio-durante",
            "hirs28-evento-significado-emocional", "hirs28-evento-mudanca-visao",
            "hirs28-evento-extraordinariedade",
            "hirs116-esforco-alterado-entre-etapas-de-estudo", "hirs116-pedido-de-auxilio-executado-em-tarefa",
            "hirs116-condicoes-antes-e-depois-de-alteracao-percebida",
            "hirs116-solicitacao-de-mudanca-na-tarefa-e-desfecho", "hirs116-juizo-do-ambiente-com-criterio-depois",
            "hirs77-resultado-que-personagem-quer", "hirs80-emocao-atribuida-a-personagem-em-cena",
            "hirs80-acao-planejada-inferida-de-personagem", "hirs83-aproximacao-referida-a-vinculo-conhecido",
            "hirs83-resposta-referida-a-interrupcao-de-vinculo", "hirs63-gesto-nao-facial-emitido-para-mensagem-neutra",
            "hirs107-capacidade-de-area-delimitada-declarada",
            "hirs117-resultado-proprio-invocado-em-alocacao", "hirs117-resultado-alheio-invocado-em-alocacao",
            "hirs117-total-conjunto-invocado-em-alocacao", "hirs117-diferenca-menor-invocada-em-alocacao",
            "hirs117-vantagem-relativa-invocada-em-alocacao",
            "hirs118-leitura-humoristica-e-pista", "hirs118-interpretacao-de-enunciado-com-contexto-alterado",
            "hirs118-relacao-metaforica-atribuida-em-cena",
            "hirs42-reconhecimento-e-expressao-agradecimento", "hirs110-retificacao-de-informacao-propria-com-responsabilidade",
            "hirs110-retomada-descrita-da-atividade-apos-obstaculo", "hirs110-possibilidade-favoravel-e-passo-concreto-descrito",
            "hirs107-reconhecimento-de-destreza-com-criterio-no-artefato", "cope21-acao-registrada",
            "hirs35-reducao-esforco-diante-dificuldade", "hirs34-objetivo-interrompido-resposta",
            "hirs26-escolha-situacao", "hirs26-mudanca-situacao", "hirs26-mudanca-foco",
            "hirs42-pressao-contraria-escolha-percebida", "hirs42-demanda-resultado-e-falha-percebida",
            "hirs42-exclusao-percebida-em-interacao",
            "hirs95-oferta-opcional-de-auxilio-com-etapa-adicional", "hirs95-propriedade-apreciada-e-disposicao-para-prosseguir",
            "hirs42-confianca-e-iniciativa-social", "hirs57-sinal-material-de-prestigio-na-escolha",
            "hirs57-ordenacao-propria-mantida-em-conjunto", "hirs91-verificacao-de-consequencia-antes-de-compromisso",
            "hirs119-criterio-de-meta-declarado-ao-iniciar-estudo", "hirs119-acao-de-estudo-que-a-pessoa-espera-realizar-sob-condicoes",
            "hirs119-facilidade-antecipada-e-exigencia-percebida-de-estudo", "hirs119-relevancia-enunciada-para-uma-tarefa-pendente",
            "hirs119-foco-do-interesse-declarado-antes-do-estudo", "hirs119-disposicao-e-afeto-relatados-em-marco-intermediario",
            "hirs119-objetivo-de-regular-e-ajuste-realizado-durante-estudo", "hirs119-afeto-depois-do-encerramento-com-desfecho-referido",
            "hirs119-explicacao-atribuida-e-apoio-referido-apos-estudo",
            "hirs41-clareza-enunciar-crenca-sobre-si", "hirs41-continuidade-crenca-em-dois-momentos",
            "hirs41-comparar-habilidade-percebida-referencia", "hirs41-comparar-opiniao-referencia",
            "hirs39-autofoco-interno-ocasiao", "hirs42-experiencia-dificil-e-contexto-mais-amplo",
            "hirs35-relato-ligacao-narrativa-propria",
            "hirs120-detalhes-de-plano-narrados", "hirs120-distancia-descrita-entre-acao-e-meta",
            "hirs120-desfecho-proprio-registrado-em-janela", "hirs120-apoio-organizado-com-condicao-descrita",
            "hirs120-janela-reservada-para-acao-e-interrupcoes",
            "hirs121-meta-documentada-sem-busca-no-periodo", "hirs121-criterio-observavel-de-conclusao-da-meta",
            "hirs121-participacao-relatada-na-formulacao-de-meta", "hirs121-posicao-contraria-a-aprovacao-esperada-motivo",
            "hirs122-lapso-percebido-e-resposta-visivel-no-momento", "hirs122-familiaridade-relatada-com-origem-separada",
            "hirs122-acao-concorrente-e-meta-vigente-em-campos-proprios",
            "hirs123-impulso-de-acao-relatado-e-execucao-separada", "hirs123-alerta-percebido-e-janela-referida",
            "hirs123-entusiasmo-difuso-e-ocasiao-referida", "hirs123-volume-da-propria-fala-em-relacao-a-referencia",
            "hirs123-tempo-vivido-e-tempo-cronometrado-em-campos-proprios",
            "hirs34-coordenacao-ato-declarado", "hirs97-manutencao-de-arranjo-depois-do-uso",
            "hirs97-passos-para-objetivo-concluido-sob-regra-comum",
            "hirs124-localizacao-visual-resposta", "hirs124-aprendizagem-perceptiva-visual-em-blocos",
            "hirs124-identificacao-auditiva-classe", "hirs124-localizacao-auditiva-com-regiao-programada",
            "hirs56-iniciativa-atribuida-na-busca-de-objetivo", "hirs56-capacidade-atribuida-a-personagem-em-acao",
            "hirs43-principio-de-conduta-em-cenario", "hirs30-agencia-proposta", "hirs30-comunhao-apoio",
            "hirs83-afeto-declarado-por-atributo-de-personagem", "hirs83-gratidao-beneficio-e-acao-atribuida",
            "hirs83-orgulho-declarado-por-atributo-em-situacao-social", "hirs107-orgulho-explicito-por-consequencia-na-vinheta",
            "hirs83-vergonha-declarada-referida-a-acao-propria",
            "hirs125-convite-grupo-escolhido-entre-oportunidades", "hirs125-tipo-de-informacao-propria-compartilhada",
            "hirs125-turnos-proprios-em-troca-delimitada", "hirs125-arranjo-inicial-de-materiais-antes-da-atividade",
            "hirs125-revisao-apos-atingir-criterio-explicito", "hirs125-curso-de-acao-mantido-ou-revisto-apos-obstaculo",
            "hirs125-prontidao-percebida-e-latencia-quando-documentada",
            "hirs126-contagem-com-regras-e-pontos-de-interrupcao", "hirs126-estrategia-visual-e-resposta-com-referencia",
            "hirs126-instrucao-da-partitura-e-interpretacao-declarada", "hirs126-instrucao-linguistica-parafrase-e-parte-incerta",
            "hirs126-unidade-linguistica-sinalizada-com-contexto-referido", "hirs126-pista-precedente-e-previsibilidade-declarada",
            "hirs126-expectativa-previa-e-evento-registrado", "hirs126-prazo-e-urgencia-percebida-para-responder",
            "hirs126-prazer-em-dominio-e-etapa-da-atividade",
            "hirs127-categoria-positiva-e-ocasiao-situada", "hirs127-demanda-percebida-e-recurso-disponivel-em-campos-proprios",
            "hirs127-confianca-previa-acao-e-execucao-registrada", "hirs127-apoio-percebido-solicitado-e-recebido",
            "hirs127-objeto-usual-manuseado-e-ajustes-observados", "hirs127-deslocamento-fonte-do-trajeto-e-pausas",
            "hirs127-continuidade-e-interrupcao-em-atividade-habitual",
            "hirs125-acolhimento-verbal-no-inicio-da-troca", "hirs125-questionamento-dirigido-a-posicao-na-troca",
            "hirs125-papel-assumido-e-acao-reconhecida-como-dever", "hirs125-risco-revisto-antes-de-decidir",
            "hirs125-conclusao-revisada-apos-informacao-recente", "hirs125-implicacao-intermediaria-e-condicao-dependente",
            "hirs126-gesto-nao-linguistico-com-sinal-referente-e-resposta", "hirs126-causa-proposta-e-evidencia-disponivel-na-narrativa",
            "hirs126-meta-declarada-e-importancia-atribuida-ao-evento", "hirs126-prazer-estetico-referido-e-objeto-descrito",
            "hirs127-condicao-de-vida-em-foco-e-apreciacao-declarada", "hirs127-preferencia-de-companhia-e-oportunidade-referida",
            "hirs127-carga-usual-e-apoio-na-acao-registrada", "hirs127-apoio-usado-e-condicoes-posturais-na-ocasiao",
            "hirs127-ato-explicito-e-rejeicao-interpretada-em-cena",
            "hirs129-apoio-considerado-apos-dificuldade-mencionada", "hirs129-irritacao-referida-e-perturbacao-delimitada",
            "hirs129-escolha-de-explorar-uma-ideia-e-justificativa", "hirs129-alternativa-produzida-e-criterio-local-de-novidade",
            "hirs129-criterio-para-confiar-e-verificacao-disponivel", "hirs129-opcao-de-expressao-artistica-e-motivo-de-interesse",
            "hirs129-limite-escolhido-e-resposta-diante-de-alternativa", "hirs129-ritmo-declarado-e-pressao-externa-referida",
        })
        epistemic = [item for item in generated if item["scope"] == "pekrun-emocoes-epistemicas"]
        self.assertEqual({item["id"]: item["level"] for item in epistemic}, {
            "relatar_surpresa_apos_expectativa": 3,
            "relatar_curiosidade_antes_da_resposta": 2,
            "descrever_confusao_ante_contradicao": 3,
            "registrar_frustracao_no_impasse": 3,
            "registrar_deleite_apos_esclarecimento": 2,
        })
        self.assertTrue(all(item["method"] == "reflexao" for item in epistemic))
        self.assertEqual(len({item["protocol"]["atlas_node"] for item in epistemic}), len(epistemic))
        situated = {
            "registrar_plano_cognitivo_antes_da_tarefa": (3, "reflexao"),
            "registrar_avaliacao_cognitiva_apos_tarefa": (3, "reflexao"),
            "relatar_reciprocidade_em_ocasiao": (2, "reflexao"),
            "observar_resposta_a_perspectiva_divergente": (2, "observacao"),
            "relatar_disposicao_solidaria_em_grupo": (2, "reflexao"),
            "julgar_integridade_de_fonte_ficticia": (3, "reflexao"),
        }
        self.assertEqual({item["id"]: (item["level"], item["method"]) for item in generated
                          if item["id"] in situated}, situated)
        motives = {
            "destacar_explicacao_propria": ("hirs42-liberdade-para-formar-explicacao", 2),
            "identificar_motivo_de_manter_compromisso": ("hirs43-manter-compromisso-como-motivo-declarado", 2),
            "explicitar_bem_estar_proximo": ("hirs48-bem-estar-proximo-priorizado-entre-opcoes", 2),
            "registrar_incomodo_em_espaco_compartilhado": ("hirs42-evitar-incomodo-como-motivo", 1),
            "registrar_peso_de_regra_explicita": ("hirs34-regra-formal-motivo-declarado", 1),
            "registrar_prazer_sensorial_antecipado": ("hirs48-prazer-sensorial-citado-como-motivo", 1),
            "registrar_continuidade_de_pratica": ("hirs43-continuidade-de-pratica-herdada-como-motivo", 2),
            "registrar_razao_ambiental_em_uso_de_material": ("hirs34-preservacao-ambiental-motivo", 1),
        }
        observed = {item["id"]: item for item in generated if item["id"] in motives}
        self.assertEqual({key: (item["protocol"]["atlas_node"], item["level"])
                          for key, item in observed.items()}, motives)
        self.assertEqual(len({item["protocol"]["execution"]["steps"][1]["prompt"]
                              for item in observed.values()}), len(motives))
        for item in observed.values():
            execution = item["protocol"]["execution"]
            self.assertIn("Fonte schwartz-refinado-2012.", execution["reason"])
            first, focal, provenance = execution["steps"]
            self.assertEqual([first["id"], focal["id"], provenance["id"]],
                             ["contextualizar", "justificar", "qualificar"])
            for marker in ("anotação anterior", "resposta inicial", "pergunta focal", "origem comum",
                           "sem informação", "não se aplica", "prefiro não responder"):
                self.assertIn(marker, provenance["prompt"])
        decisions = {
            "formular_avaliacao_da_acao": ("hirs48-avaliacao-da-acao-em-situacao-delimitada", 1, "reflexao"),
            "registrar_aprovacao_esperada_em_cenario": ("hirs35-aprovacao-esperada-acao", 1, "reflexao"),
            "distinguir_pressao_social_percebida": ("hirs46-pressao-social-percebida-ante-acao-definida", 2, "reflexao"),
            "descrever_meta_assumida_antes_do_plano": ("hirs48-resultado-assumido-antes-do-plano", 2, "reflexao"),
            "registrar_proximo_passo_em_projeto": ("little21-proximo-passo", 2, "reflexao"),
            "verificar_passo_previsto_apos_janela": ("little21-passo-executado", 3, "observacao"),
            "investigar_criterio_de_parada_da_busca": ("hirs25-busca-parada", 2, "observacao"),
            "registrar_meta_de_acuracia_e_verificacao": ("hirs42-meta-de-acuracia-e-verificacao", 3, "reflexao"),
            "registrar_papel_da_espera_em_uma_escolha": ("rdoc21-atraso-declarado", 1, "reflexao"),
        }
        decision_guides = {item["id"]: item for item in generated if item["id"] in decisions}
        self.assertEqual({key: (item["protocol"]["atlas_node"], item["level"], item["method"])
                          for key, item in decision_guides.items()}, decisions)
        prompts = [item["protocol"]["execution"]["steps"] for item in decision_guides.values()]
        self.assertEqual(len({steps[1]["prompt"] for steps in prompts}), len(decisions))
        for steps in prompts:
            for marker in ("anotada antes", "reconstruída depois", "imaginada",
                           "origem comum", "sem informação", "prefiro não responder"):
                self.assertIn(marker, steps[2]["prompt"])
        compared = decision_guides["verificar_passo_previsto_apos_janela"]
        self.assertIn("entre a primeira ação e o encerramento", compared["instruction"])
        self.assertIn("podem compartilhar origem", compared["protocol"]["limitation"])
        study_guides = {
            "registrar_pergunta_explicativa_de_um_fato": (2, "reflexao", "dunlosky-aprendizagem-2013", "antes de consultar"),
            "registrar_releitura_intencional_de_trecho": (2, "observacao", "dunlosky-aprendizagem-2013", "mesmo trecho"),
            "conferir_resumo_com_passagens_de_referencia": (3, "observacao", "dunlosky-aprendizagem-2013", "palavras próprias"),
            "situar_interesse_antes_de_criar": (1, "reflexao", "amabile-criatividade-componentes-2012", "razão externa"),
            "identificar_recurso_de_dominio_realmente_usado": (3, "observacao", "amabile-criatividade-componentes-2012", "chegou a usá-lo"),
            "relatar_oportunidade_contextual_para_explorar": (2, "observacao", "amabile-criatividade-componentes-2012", "Separe oferta, uso"),
            "relatar_esforco_da_propria_atividade_de_estudo": (2, "reflexao", "flake-custo-dissertacao-2012", "demanda externa"),
            "relatar_experiencia_avaliada_como_custo_de_estudo": (2, "reflexao", "flake-custo-dissertacao-2012", "exigir esforço"),
        }
        by_id = {item["id"]: item for item in generated}
        for id_, (level, method, source, focal) in study_guides.items():
            with self.subTest(guide=id_):
                guide = by_id[id_]
                execution = guide["protocol"]["execution"]
                self.assertEqual((guide["level"], guide["method"]), (level, method))
                self.assertIn(f"Fonte {source}.", execution["reason"])
                self.assertIn(focal, execution["steps"][1]["prompt"])
                qualification = execution["steps"][2]["prompt"]
                for marker in ("origem comum", "sem informação", "não se aplica", "prefiro não responder"):
                    self.assertIn(marker, qualification)
        context_guides = {
            "comparar_disputa_de_horario_ficticia": (3, "reflexao"),
            "justificar_afabilidade_em_troca_ficticia": (2, "reflexao"),
            "registrar_semelhancas_e_contraste_em_grupo": (3, "reflexao"),
            "distinguir_satisfacao_pertencer_e_atividade": (1, "reflexao"),
            "examinar_correspondencia_autodescricoes": (3, "reflexao"),
            "relatar_reexame_compromisso_existente": (3, "reflexao"),
            "registrar_ajuste_cotidiano_realizado": (2, "observacao"),
            "relatar_imagem_cotidiana_desejada": (1, "reflexao"),
            "produzir_associacoes_ao_conceito_cesto": (2, "observacao"),
            "propor_observacao_para_papel_em_movimento": (3, "reflexao"),
            "documentar_conferencia_producao_propria": (3, "observacao"),
            "situar_novidade_citada_como_motivo": (1, "reflexao"),
        }
        focal_questions = set()
        for id_, (level, method) in context_guides.items():
            with self.subTest(guide=id_):
                guide = by_id[id_]
                self.assertEqual((guide["level"], guide["method"]), (level, method))
                steps = guide["protocol"]["execution"]["steps"]
                focal_questions.add(steps[1]["prompt"])
                for marker in ("sem informação", "não se aplica", "prefiro não responder"):
                    self.assertIn(marker, steps[2]["prompt"])
        self.assertEqual(len(focal_questions), len(context_guides))
        comparison = by_id["comparar_disputa_de_horario_ficticia"]
        for condition in ("um horário", "dois horários equivalentes", "equipe A ou à B", "anote a ordem"):
            self.assertIn(condition, comparison["instruction"])
        self.assertIn("leu todas antes", comparison["protocol"]["execution"]["steps"][2]["prompt"])
        self.assertIn("com seu relógio", by_id["produzir_associacoes_ao_conceito_cesto"]["instruction"])
        self.assertIn("Não execute", by_id["propor_observacao_para_papel_em_movimento"]["instruction"])
        interest_guides = {
            "situar_surgimento_de_interesse_por_conteudo": (1, "reflexao"),
            "situar_continuidade_de_interesse_no_mesmo_contato": (3, "reflexao"),
            "distinguir_opcao_oferecida_e_escolha_na_exploracao": (2, "observacao"),
            "descrever_disponibilidade_e_manuseio_durante_exploracao": (2, "observacao"),
            "situar_ligacao_de_conteudo_com_experiencia_anterior": (2, "reflexao"),
        }
        for id_, (level, method) in interest_guides.items():
            with self.subTest(guide=id_):
                guide = by_id[id_]
                execution = guide["protocol"]["execution"]
                self.assertEqual((guide["scope"], guide["level"], guide["method"]),
                                 ("renninger-interesse-situacional-inicial", level, method))
                self.assertIn("Fonte renninger-bachrach-hidi-interesse-2019.", execution["reason"])
                last_prompt = execution["steps"][2]["prompt"]
                for marker in ("sem informação", "não se aplica", "prefiro não responder"):
                    self.assertIn(marker, last_prompt)
        continuity = by_id["situar_continuidade_de_interesse_no_mesmo_contato"]
        self.assertIn("dois momentos do mesmo episódio", continuity["instruction"])
        self.assertIn("reconstruída depois", continuity["instruction"])
        aesthetic = by_id["situar_acao_pretendida_apos_texto_estetico"]
        self.assertEqual((aesthetic["method"], aesthetic["protocol"]["atlas_node"]),
                         ("reflexao", "hirs109-acao-futura-vinculada-a-energia-estetica-declarada"))
        self.assertIn("antes de iniciar", aesthetic["protocol"]["execution"]["steps"][2]["prompt"])
        srl = by_id["cotejar_progresso_durante_tarefa_de_aprendizagem"]
        self.assertEqual((srl["scope"], srl["level"], srl["method"]),
                         ("zimmerman-srl-realizacao", 2, "observacao"))
        srl_steps = srl["protocol"]["execution"]["steps"]
        self.assertIn("reconstruindo a anotação depois", srl_steps[0]["prompt"])
        self.assertIn("mesma ocasião", srl_steps[2]["prompt"])
        pintrich_guides = [item for item in generated if item["scope"].startswith("pintrich-srl-")]
        self.assertEqual({p["id"]: (p["level"], p["method"]) for p in pintrich_guides}, {
            "descrever_ajuste_de_dedicacao_durante_estudo": (2, "observacao"),
            "registrar_pedido_de_auxilio_em_tarefa": (2, "observacao"),
            "cotejar_alteracao_de_condicao_durante_estudo": (2, "observacao"),
            "descrever_solicitacao_de_ajuste_na_tarefa": (3, "observacao"),
            "avaliar_condicao_do_ambiente_depois_do_estudo": (4, "reflexao"),
            "descrever_o_criterio_da_meta_ao_iniciar": (2, "reflexao"),
            "situar_o_juizo_de_conseguir_realizar_a_acao": (2, "reflexao"),
            "distinguir_facilidade_de_aprender_e_exigencia": (2, "reflexao"),
            "explicitar_a_relevancia_da_tarefa_pendente": (2, "reflexao"),
            "descrever_o_aspecto_que_despertou_interesse": (2, "reflexao"),
            "registrar_disposicao_e_afeto_durante_o_estudo": (2, "reflexao"),
            "distinguir_o_ajuste_planejado_e_o_realizado": (2, "reflexao"),
            "situar_um_afeto_depois_de_encerrar_o_estudo": (2, "reflexao"),
            "separar_desfecho_e_atribuicao_ao_refletir": (2, "reflexao"),
        })
        gesture = by_id["registrar_gesto_proprio_em_turno_ficticio"]
        self.assertEqual((gesture["scope"], gesture["method"], gesture["protocol"]["atlas_node"]),
                         ("rdoc-comunicacao-social", "observacao", "hirs63-gesto-nao-facial-emitido-para-mensagem-neutra"))
        intent = by_id["descrever_intencao_de_acao_em_vinheta"]
        self.assertIn("execução permanece desconhecida", intent["protocol"]["execution"]["steps"][2]["prompt"])
        irony = by_id["comparar_leitura_literal_e_ironica_em_contextos"]
        self.assertIn("Nas duas, a pessoa diz: O aviso chegou no momento certo.", irony["instruction"])
        self.assertIn("Ordem e leitura prévia", irony["protocol"]["limitation"])
        obstacle = by_id["distinguir_pausa_de_reducao_de_tentativas_em_cena"]
        self.assertEqual(obstacle["scope"], "cope-breve-estrategias")
        self.assertIn("Retomada", by_id["identificar_retomada_depois_de_obstaculo_ficticio"]
                      ["protocol"]["execution"]["steps"][1]["observable"])
        for id_, scope, indicator, contrast in (
            ("comparar_acordo_em_dois_dialogos", "bcto-007050", "hirs198-acordo-explicito-sobre-execucao", "envelope precisa ficar fechado"),
            ("comparar_demonstracao_e_enunciado_de_passos", "bcto-007050", "hirs198-amostra-observavel-da-execucao", "sem mostrar o encaixe"),
            ("comparar_recomendacao_em_contexto_semelhante", "bcto-007168", "hirs198-conduta-recomendada-em-contexto-semelhante", "sem relatar uma tentativa anterior"),
            ("localizar_intencao_anterior_ao_lembrete", "bcto-007079", "hirs199-lembrete-apos-intencao-ja-documentada", "decidiu guardar a régua depois de ler o aviso"),
        ):
            guide = by_id[id_]
            protocol = guide["protocol"]
            self.assertEqual((guide["scope"], guide["level"], guide["method"], protocol["atlas_node"]),
                             (scope, 2, "observacao", indicator))
            self.assertIn(contrast, guide["instruction"])
            self.assertIn("bcto-hbcp-2026-11-10", protocol["execution"]["reason"])
            self.assertIn("recus", protocol["execution"]["steps"][2]["prompt"])
        declared = {item["id"]: item for item in catalogue["activities"]}
        self.assertEqual(len({p["protocol"]["consent"] for p in generated}), len(generated))
        for variant in generated:
            self.assertEqual(variant, declared[variant["id"]])
            self.assertEqual(variant["eligibility"], "protocolo_descritivo_original")
            self.assertTrue(variant["protocol"]["require_diary"])
        family["variants"][0]["indicator"]["version"] += 1
        with self.assertRaisesRegex(ValueError, "Revisão incompatível"):
            list(materialize(catalogue, ontology, family))

    def test_learning_and_planning_guides_preserve_temporality_and_referents(self):
        ids = {
            "situar_novidade_diante_de_referencia_previa", "distinguir_contribuicoes_integradas_ao_estudo",
            "localizar_resposta_orientadora_ligada_a_duvida", "distinguir_tarefa_atribuida_e_parte_assumida",
            "prever_o_que_explicaria_de_texto_ainda_nao_lido", "registrar_dependencia_entre_estrategias_planejadas",
            "articular_dois_episodios_em_uma_explicacao_de_estudo", "avaliar_limites_de_registro_antes_de_conhecer_a_tese",
            "localizar_condicao_explicitada_em_segunda_formulacao", "comparar_condicao_planejada_com_evento_posterior",
            "formular_resposta_a_interferencia_em_acao_iniciada", "recordar_condicao_escolhida_antes_de_abrir_o_plano",
            "localizar_inicio_e_fim_de_oportunidade_autoral", "reconstituir_via_alternativa_sem_troca_de_objetivo",
            "identificar_requisito_publicado_antes_da_execucao", "identificar_regra_comum_que_combina_contribuicoes",
            "localizar_condicao_invocada_apos_o_desfecho", "separar_consequencia_esperada_e_razao_para_valorizar",
        }
        family = read("catalog/hmaa-guide-family.json")
        variants = {row["id"]: row for row in family["variants"] if row["id"] in ids}
        self.assertEqual(set(variants), ids)
        self.assertEqual(len({row["indicator"]["id"] for row in variants.values()}), 18)
        self.assertEqual(len({row["characteristic"]["id"] for row in variants.values()}), 18)
        self.assertEqual(len({row["consent"] for row in variants.values()}), 18)
        self.assertEqual(Counter(row["source"] for row in variants.values()), {
            "renninger-bachrach-hidi-interesse-2019": 4, "schraw-moshman-teorias-metacognitivas-1995": 5,
            "gollwitzer-intencoes-implementacao-1999": 5, "pekrun-controle-valor-2024": 4,
        })
        recall = variants["recordar_condicao_escolhida_antes_de_abrir_o_plano"]
        self.assertIn("Sem abrir o plano", recall["prompts"][0]["prompt"])
        self.assertIn("Só depois dos dois campos anteriores", recall["prompts"][2]["prompt"])
        adequacy = variants["avaliar_limites_de_registro_antes_de_conhecer_a_tese"]
        self.assertIn("Nenhuma tese", adequacy["instruction"])
        self.assertIn("antes de formular explicações", adequacy["prompts"][1]["prompt"])
        joint = variants["distinguir_contribuicoes_integradas_ao_estudo"]
        self.assertEqual(joint["prompts"][1]["observable"], "Uso documentado das contribuições")
        rule = variants["identificar_regra_comum_que_combina_contribuicoes"]
        self.assertEqual(rule["prompts"][1]["observable"], "Dependência formal entre contribuições")
        reminder = variants["comparar_condicao_planejada_com_evento_posterior"]
        self.assertIn("quadro C", reminder["instruction"])
        self.assertIn("pode produzir plano e diário", reminder["limitation"])
        value = variants["separar_consequencia_esperada_e_razao_para_valorizar"]
        self.assertIn("apenas prevista", value["prompts"][0]["prompt"])
        self.assertIn("como razão", value["prompts"][1]["prompt"])

    def test_piaac_conditions_have_distinct_guides_for_metadata_and_origin(self):
        catalogue = {row["id"]: row for row in read("catalog/hmaa-protocols.json")["activities"]}
        for identifier, suffix, category, criterion in (
            ("comparar_efeito_conjunto_de_dois_elementos", "interdependencia-de-elementos",
             "configuracao-documental", "Estado do segundo elemento e efeito da ação"),
            ("separar_detalhe_alterado_de_mudanca_pertinente_a_meta", "alteracao-e-relevancia",
             "dinamica-documental", "Pertinência à condição da meta"),
            ("verificar_bloqueio_de_uma_via_apos_mudanca", "impasse-de-plano",
             "dinamica-documental", "Bloqueio documentado e alternativa admissível"),
            ("mapear_origens_e_canais_de_avisos_disponiveis", "fontes-disponiveis",
             "ambiente-informacional-documental", "Origens documentadas e canal de transmissão"),
        ):
            activity = catalogue[identifier]
            protocol = activity["protocol"]
            self.assertEqual((activity["scope"], activity["level"], activity["method"]),
                             (f"piaac-c2-{category}", 2, "observacao"))
            self.assertEqual(protocol["atlas_node"], f"hirs200-piaac-{suffix}")
            self.assertEqual(protocol["execution"]["steps"][1]["observable"], criterion)
            self.assertIn("ocde-piaac-c2-2021-problema", protocol["execution"]["reason"])
            self.assertNotIn("experiment", protocol["execution"])
        sources = catalogue["mapear_origens_e_canais_de_avisos_disponiveis"]["protocol"]
        self.assertIn("não estabelecem independência", sources["limitation"])
        impasse = catalogue["verificar_bloqueio_de_uma_via_apos_mudanca"]["protocol"]
        self.assertIn("mesma meta", impasse["execution"]["steps"][1]["prompt"])

    def test_guided_adaptations_have_real_indicator_links_and_distinct_collections(self):
        activities = {row["id"]: row for row in read("catalog/hmaa-protocols.json")["activities"]}
        relations = read("catalog/ontology.json")["relations"]
        for variant, template, indicator, characteristic in (
            ("registrar_cadencia_leitura", "tempo_de_estudo", "chs-palavras-lidas", "chc21-grw-rs"),
            ("registrar_ordem_de_categorias", "registrar_preparo_e_troca", "hirs25-ordem-materiais", "dun-mistura"),
            ("registrar_repeticoes_mesma_unidade", "planejar_pratica_espacada", "hirs25-pratica-repeticoes", "newell-ganho-repeticao"),
            ("observar_recusa_por_limite_previo", "criterio_decisao",
             "hirs111-decisao-de-recusar-opcao-por-limite-de-consequencia", "via24-prudencia"),
            ("observar_correcao_de_acao_iniciada", "registrar_preparo_e_troca",
             "hirs111-correcao-de-acao-concorrente-ja-iniciada", "via24-autorregulacao"),
            ("observar_ajuste_apos_motivo_esclarecido", "entrada_de_apoio",
             "hirs111-resposta-alterada-apos-esclarecer-motivo-alheio", "via24-inteligencia-social"),
            ("examinar_oportunidade_de_convivencia_ficticia", "entrada_de_apoio",
             "hirs62-acesso-descrito-a-convivencia", "allen-acesso-contexto-de-convivencia"),
            ("descrever_concessoes_na_negociacao_ficticia", "relatar_barreira_acao",
             "hirs35-concessoes-propostas-troca", "conflito-compromisso"),
        ):
            with self.subTest(variant=variant):
                activity, base = activities[variant], activities[template]
                protocol, source = activity["protocol"], base["protocol"]
                self.assertEqual(protocol["atlas_node"], indicator)
                self.assertNotEqual(source["atlas_node"], indicator)
                self.assertEqual(activity["method"], "observacao")
                self.assertEqual(activity["level"], base["level"])
                self.assertIn(f"{template}, edição {base['edition']}", protocol["execution"]["reason"])
                self.assertNotEqual(protocol["execution"]["steps"], source["execution"]["steps"])
                self.assertTrue(any(r["predicate"] == "operacionaliza" and r["source_ids"]
                                    and r["from"] == {"id": indicator, "version": 1}
                                    and r["to"] == {"id": characteristic, "version": 1} for r in relations))

    def test_serial_recall_pairs_match_length_timing_and_indicator_revision(self):
        design = read("catalog/hmaa-verbal-interference.json")
        ontology = read("catalog/ontology.json")
        node = next(n for n in ontology["nodes"] if n["id"] == design["indicator"])
        self.assertEqual(node["version"], design["indicator_revision"])
        activity = next(row for row in read("catalog/hmaa-protocols.json")["activities"]
                        if row["id"] == "evocar_ordem_com_interferencia")
        self.assertEqual(activity["protocol"]["atlas_node"], node["id"])
        self.assertEqual(activity["protocol"]["execution"]["version"], design["version"])
        self.assertEqual(len(set(design["word_bank"])), 9)
        self.assertEqual(len(design["trials"]), 8)
        self.assertEqual(design["step_ms"], 650)
        sequences = set()
        for index in range(4):
            pair = design["trials"][index * 2:index * 2 + 2]
            self.assertEqual({row["pair"] for row in pair}, {index + 1})
            self.assertEqual({row["condition"] for row in pair}, {"visual", "verbal"})
            self.assertFalse(set(pair[0]["target"]) & set(pair[1]["target"]))
            lengths = []
            for row in pair:
                sequence = tuple(row["target"])
                self.assertEqual(len(set(sequence)), 3)
                self.assertNotIn(sequence, sequences)
                sequences.add(sequence)
                lengths.append([len(design["word_bank"][word]) for word in sequence])
                self.assertEqual([len(word) for word in row["distractors"]], lengths[-1])
            self.assertEqual(lengths[0], lengths[1])

    def test_prospective_serial_orders_cross_material_position_and_condition(self):
        original = read("catalog/hmaa-verbal-interference.json")
        designs = serial_order_report(original)["desenhos"]
        self.assertEqual(designs["ordem_vigente"]["formas"], [original["trials"]])
        crossed = designs["cruzado"]
        self.assertEqual(len(crossed["formas"]), 16)
        target_period = Counter((tuple(row["target"]), period, row["condition"])
                                for form in crossed["formas"] for period, row in enumerate(form))
        self.assertEqual(len(target_period), 8 * 8 * 2)
        self.assertEqual(set(target_period.values()), {1})
        self.assertTrue(all(value == 0 for key, value in crossed["equilibrio"].items()
                            if key.startswith("desequilibrio")))
        self.assertEqual(crossed["equilibrio"]["transicoes"], {
            "visual->visual": 24, "verbal->verbal": 24, "visual->verbal": 32, "verbal->visual": 32,
        })
        for scenario in ("pratica", "fadiga", "material_por_posicao"):
            self.assertEqual(crossed["cenarios"][scenario]["vies_em_posicoes"], 0)
        self.assertEqual(crossed["cenarios"]["transferencia_da_condicao_anterior"]["vies_em_posicoes"], .025)
        self.assertGreater(designs["cruzado_sem_uma_forma"]["equilibrio"]["desequilibrio_maximo_por_posicao"], 0)

    def test_prior_list_crosses_origin_similarity_and_positions(self):
        fixture = read("catalog/hmaa-prior-list-intrusion.json")
        banks = fixture["banks"]
        self.assertEqual((fixture["version"], fixture["step_ms"], fixture["gap_ms"], fixture["answer_limit_ms"]),
                         (1, 650, 650, 8000))
        self.assertEqual(len(banks), 12)
        tokens = [word for bank in banks for word in bank]
        self.assertEqual(len(set(tokens)), 144)
        self.assertTrue(all(re.fullmatch(r"[bdfgmnptv][eu][bdfgmnptv][ao][bdfgmnptv][aiu]", word)
                            for word in tokens))
        roles, orders, grid_positions = Counter(), Counter(), Counter()
        for g, a, b, x, y in product(range(4), range(3), range(3), range(3), range(3)):
            within_form = [Counter(), Counter()]
            grid_within_form = [Counter(), Counter()]
            for bank_index, bank in enumerate(banks):
                pair, period = divmod(bank_index, 2)
                target = (g + bank_index) % 4
                flips = (1, 2) if pair % 2 == 0 else (2, 1)
                nearby, far = target ^ flips[0], target ^ flips[0] ^ flips[1]
                groups = [[bank[group * 3 + item] for item in range(3)] for group in (target, nearby, far)]
                for distance, alternatives in enumerate(groups[1:], 1):
                    for alternative, matching_target in zip(alternatives, groups[0]):
                        mismatches = [sum(a != b for a, b in zip(alternative, word)) for word in groups[0]]
                        self.assertEqual(min(mismatches), distance)
                        self.assertEqual(sum(a != b for a, b in zip(alternative, matching_target)), distance)
                self.assertEqual(len(set(sum(groups, []))), 9)
                for orientation in range(2):
                    condition = (period + pair + orientation) % 2
                    origins = ("recente", "anterior", "inedita") if condition else ("recente", "inedita", "anterior")
                    for category, (origin, words) in enumerate(zip(origins, groups)):
                        for base, word in enumerate(words):
                            roles[word, condition, origin] += 1
                            row, column = (category + pair + x) % 3, (base + pair + y) % 3
                            grid_positions[word, condition, origin, row, column] += 1
                            grid_within_form[orientation][condition, category, base, "linha", row] += 1
                            grid_within_form[orientation][condition, category, base, "coluna", column] += 1
                            if origin != "inedita":
                                position = (base - pair - (b if origin == "recente" else a)) % 3
                                orders[word, condition, origin, position] += 1
                                within_form[orientation][condition, origin, base, position] += 1
            for orientation in range(2):
                self.assertEqual(set(within_form[orientation].values()), {2})
                self.assertEqual(set(grid_within_form[orientation].values()), {2})
        self.assertEqual(len(roles), 144 * 2 * 3)
        self.assertEqual(len(orders), 144 * 2 * 2 * 3)
        self.assertEqual(len(grid_positions), 144 * 2 * 3 * 9)
        for counts in (roles, orders, grid_positions):
            self.assertEqual(len(set(counts.values())), 1)
        catalogue = read("catalog/hmaa-protocols.json")["activities"]
        protocol = next(item["protocol"] for item in catalogue if item["id"] == "reconstrucao_lista_recente")
        self.assertEqual(protocol["atlas_node"], fixture["indicator"])
        self.assertEqual(protocol["observed_outputs"], [{"indicator": fixture["indicator"], "revision": 1,
                                                        "field": "summary.prior_list[].earlier_choices"}])
        self.assertTrue(any(link["from"] == {"id": fixture["indicator"], "version": 1}
                            and link["to"] == {"id": "cogatlas-trm-4a3fd79d0adab", "version": 1}
                            and link["predicate"] == "operacionaliza" for link in read("catalog/ontology.json")["relations"]))

    def test_grammar_task_balances_number_condition_and_serial_position(self):
        trials = read("catalog/hmaa-binary-stimuli.json")["concordancia_gramatical"]["trials"]
        cells = {}
        self.assertEqual(len({trial["display"] for trial in trials}), 16)
        for position, trial in enumerate(trials, 1):
            article, _, connector, _, _ = trial["display"].split()
            cell = (article.endswith("s"), connector == "dos", trial["expected"])
            cells.setdefault(cell, []).append((position, article.startswith("A")))
        self.assertEqual(len(cells), 8)
        for rows in cells.values():
            self.assertEqual(len(rows), 2)
            self.assertEqual(sum(position for position, _ in rows), 17)
            self.assertEqual({gender for _, gender in rows}, {False, True})

    def test_visual_regions_have_balanced_exposure_and_no_single_region_key(self):
        design = read("catalog/hmaa-binary-stimuli.json")["integracao_regioes_visuais"]
        graph = read("catalog/ontology.json")
        self.assertTrue(any(r["from"] == {"id": design["indicator"], "version": 1}
                            and r["to"] == {"id": "chc21-gv-pi", "version": 1}
                            and r["predicate"] == "operacionaliza"
                            and "mcgrew-chc-codebook-2014" in r["source_ids"] for r in graph["relations"]))
        self.assertEqual((design["preview_step_ms"], design["post_preview_ms"]), (650, 500))
        marginal = Counter()
        shapes = set()
        for trial in design["trials"]:
            condition, connected = trial["condition"], trial["connected"]
            frames = [frame.splitlines() for frame in trial["preview"]]
            self.assertEqual([len(rows) for rows in frames], [6, 6])
            self.assertTrue(all(len(row) == 6 and set(row) <= {"■", "·"} for rows in frames for row in rows))
            frame = condition % 2
            if condition < 2:
                top, bottom = tuple(frames[frame][:3]), tuple(frames[1 - frame][3:])
                self.assertEqual(frames[frame][3:] + frames[1 - frame][:3], ["······"] * 6)
            else:
                top, bottom = tuple(frames[frame][:3]), tuple(frames[frame][3:])
                self.assertEqual(frames[1 - frame], ["······"] * 6)
            self.assertEqual([sum(row.count("■") for row in region) for region in (top, bottom)], [4, 4])
            self.assertEqual(top[-1].index("■") == bottom[0].index("■"), connected)
            options = [tuple(figure.splitlines()) for figure in trial["figures"]]
            self.assertEqual(len(set(options)), 4)
            self.assertEqual(options[trial["object_key"]], top + bottom)
            self.assertEqual(sum(figure[:3] == top for figure in options), 2)
            self.assertEqual(sum(figure[3:] == bottom for figure in options), 2)
            self.assertTrue(trial["expected"])
            self.assertNotIn((top, bottom), shapes)
            shapes.add((top, bottom))
            for side, region in enumerate((top, bottom)):
                marginal[condition, side, region, connected] += 1
        self.assertTrue(all(marginal[condition, side, region, not expected] == count
                            for (condition, side, region, expected), count in marginal.items()))

    def test_embedded_contours_pair_exact_and_near_targets(self):
        design = read("catalog/hmaa-binary-stimuli.json")["contorno_embutido"]
        self.assertEqual(len(design["labels"]), 8)
        positions, offsets, shapes = {}, {}, {}
        boards = set()
        for position, row in enumerate(design["trials"], start=1):
            condition = row["condition"]
            contour = tuple(tuple(edge) for edge in row["contour"])
            board = frozenset(tuple(edge) for edge in row["segments"])
            self.assertEqual(len(contour), 5)
            self.assertEqual(len(set(contour)), 5)
            self.assertEqual(len(board), len(row["segments"]))
            density = 18 + 6 * (condition // 2 % 2)
            self.assertEqual(len(board), density)
            self.assertEqual(sum(y1 == y2 for _, y1, _, y2 in board), density // 2)
            for x1, y1, x2, y2 in board.union(contour):
                self.assertTrue(all(0 <= coordinate < 6 for coordinate in (x1, y1, x2, y2)))
                self.assertIn((x2 - x1, y2 - y1), {(1, 0), (0, 1)})
            self.assertEqual(shapes.setdefault(condition % 2, contour), contour)
            matches = {}
            for dx in range(6):
                for dy in range(6):
                    projected = {(x1 + dx, y1 + dy, x2 + dx, y2 + dy)
                                 for x1, y1, x2, y2 in contour}
                    if all(max(edge) < 6 for edge in projected):
                        matches[dx, dy] = len(board & projected)
            expected = condition >= 4
            self.assertEqual(row["expected"], expected)
            self.assertEqual(sum(n == 5 for n in matches.values()), int(expected))
            self.assertEqual(sum(n == 4 for n in matches.values()), int(not expected))
            offsets.setdefault(condition, []).append(max(matches, key=matches.get))
            positions.setdefault(condition, []).append(position)
            boards.add(board)
        self.assertEqual(len(boards), 16)
        self.assertEqual(len(set(shapes.values())), 2)
        self.assertEqual(set(positions), set(range(8)))
        self.assertTrue(all(len(pair) == 2 and sum(pair) == 17 for pair in positions.values()))
        for base in range(4):
            self.assertEqual(sorted(offsets[base]), sorted(offsets[base + 4]))

    def test_visual_transformations_control_reversed_order_and_visual_margins(self):
        design = read("catalog/hmaa-binary-stimuli.json")["transformacao_visual"]
        self.assertEqual(len(design["labels"]), 8)
        self.assertEqual(design["limit_ms"], 15000)

        def rotate(grid):
            return tuple("".join(column) for column in zip(*reversed(grid)))

        def mirror(grid):
            return tuple(row[::-1] for row in grid)

        def distance(left, right):
            return sum(a != b for a, b in zip("".join(left), "".join(right)))

        def adjacency(grid):
            return sum(a + b == "11" for line in (*grid, *zip(*grid))
                       for a, b in zip(line, line[1:]))

        keys = ("girar_90_horario", "espelhar_esquerda_direita")
        positions, margins, costs, orbits = {}, Counter(), Counter(), set()
        for position, case in enumerate(design["trials"], start=1):
            condition = case["condition"]
            expected = bool(condition & 4)
            density = 2 + (condition & 1)
            record = case["transform"]
            reference, proposal = tuple(record["reference_grid"]), tuple(record["proposed_grid"])
            for grid in [reference, proposal]:
                self.assertEqual(len(grid), 5)
                self.assertTrue(all(len(row) == 5 and set(row) <= {"0", "1"} for row in grid))
                self.assertTrue(all(row.count("1") == density for row in (*grid, *zip(*grid))))
            self.assertEqual(tuple(record["operations"]), keys[::-1] if condition & 2 else keys)
            forward, inverse = ((rotate(mirror(reference)), mirror(rotate(reference)))
                                if condition & 2 else (mirror(rotate(reference)), rotate(mirror(reference))))
            self.assertNotEqual(forward, inverse)
            single = [reference, rotate(reference), mirror(reference)]
            self.assertTrue(set(single).isdisjoint({forward, inverse}))
            self.assertEqual(case["expected"], expected)
            self.assertEqual(proposal, forward if expected else inverse)
            positions.setdefault(condition, []).append(position)
            signature = tuple(distance(proposal, original) for original in single)
            self.assertEqual(signature, tuple(distance(inverse if expected else forward, original)
                                              for original in single))
            costs[condition & 3, expected, (*signature, distance(forward, inverse))] += 1
            for role, grid in enumerate((reference, proposal)):
                margins[condition & 3, expected, role, "adjacency"] += adjacency(grid)
                for index, cell in enumerate("".join(grid)):
                    margins[condition & 3, expected, role, index] += int(cell)
            symmetries = set()
            rotated = reference
            for _ in range(4):
                symmetries.update({rotated, mirror(rotated)})
                rotated = rotate(rotated)
            self.assertEqual(len(symmetries), 8)
            inverted = {tuple(row.translate(str.maketrans("01", "10")) for row in grid)
                        for grid in symmetries}
            orbits.add(min(symmetries | inverted))
        self.assertEqual(len(orbits), 16)
        self.assertEqual(set(positions), set(range(8)))
        self.assertTrue(all(len(pair) == 2 and sum(pair) == 17 for pair in positions.values()))
        ordered = [row["condition"] for row in design["trials"]]
        for bit in (1, 2, 4):
            flags = [bool(condition & bit) for condition in ordered]
            self.assertTrue(all(len({left, middle, right}) == 2
                                for left, middle, right in zip(flags, flags[1:], flags[2:])))
        for (group, expected, role, index), count in margins.items():
            self.assertEqual(margins[group, not expected, role, index], count)
        for (group, expected, signature), count in costs.items():
            self.assertEqual(costs[group, not expected, signature], count)

    def test_route_tracing_derives_destinations_and_balances_spatial_cues(self):
        fixture = read("catalog/hmaa-binary-stimuli.json")["rastreamento_espacial"]
        trials = fixture["trials"]
        cells, indices, layouts = Counter(), {}, set()
        margins, overpasses = Counter(), Counter()
        for index, trial in enumerate(trials, start=1):
            trace = trial["trace"]
            start, reversed_, swaps = trace["start_lane"], trace["reversed"], tuple(trace["swaps"])
            high = trace["upper_over"]
            self.assertEqual(len(swaps), 8)
            self.assertEqual(len(high), 8)
            self.assertTrue(all(type(flag) is bool for flag in high))
            self.assertTrue(all(0 <= upper < 3 for upper in swaps))
            self.assertIn(start, (1, 2))
            group = (reversed_, start)
            lanes, over, crosses = list(range(4)), 0, 0
            for column, upper in enumerate(swaps):
                segments = lanes[upper:upper + 2]
                margins[group, trial["expected"], column, "troca", upper] += 1
                if start in segments:
                    crosses += 1
                    over += int(segments[0 if high[column] else 1] == start)
                    margins[group, trial["expected"], column, "trajeto", None] += 1
                lanes[upper:upper + 2] = segments[::-1]
            self.assertEqual(crosses, 4)
            a, b = trace["end_lanes"]
            self.assertTrue(a != b and a % 2 == b % 2)
            destination = lanes.index(start)
            self.assertIn(destination, (a, b))
            self.assertEqual(trial["expected"], destination == a)
            condition = (4 * int(destination == a)) + (2 * int(reversed_)) + (start - 1)
            self.assertEqual(trial["condition"], condition)
            cells[condition] += 1
            indices.setdefault(condition, []).append(index)
            overpasses[group, trial["expected"], over] += 1
            mirror = tuple(2 - upper for upper in swaps)
            layouts.add(min(swaps, swaps[::-1], mirror, mirror[::-1]))
        self.assertEqual(cells, {cell: 2 for cell in range(8)})
        self.assertEqual(len(layouts), 16)
        self.assertTrue(all(sum(positions) == 17 for positions in indices.values()))
        for group, expected, column, role, upper in margins:
            self.assertEqual(margins[group, expected, column, role, upper],
                             margins[group, not expected, column, role, upper])
        for group, expected, count in overpasses:
            self.assertEqual(overpasses[group, expected, count], overpasses[group, not expected, count])
        for bit in (1, 2, 4):
            levels = [trial["condition"] & bit for trial in trials]
            self.assertTrue(all(len({a, b, c}) == 2 for a, b, c in zip(levels, levels[1:], levels[2:])))

    def test_proportional_cases_conserve_rates_and_balance_raw_shortcuts(self):
        fixture = read("catalog/hmaa-binary-stimuli.json")["proporcoes_cartoes"]
        self.assertEqual(fixture["limit_ms"], 45000)
        trials = fixture["trials"]
        cells, positions, rates, pairs = Counter(), {}, Counter(), set()

        def counts(batch):
            marked, total = batch["marked"], batch["total"]
            self.assertTrue(0 < marked < total <= 84)
            return marked, total

        for index, trial in enumerate(trials, start=1):
            case = trial["proportion"]
            reference = counts(case["reference"])
            options = [counts(batch) for batch in case["options"]]
            reference_rate = Fraction(*reference)
            option_rates = [Fraction(*batch) for batch in options]
            self.assertEqual(option_rates.count(reference_rate), 1)
            side = option_rates.index(reference_rate)
            self.assertEqual(trial["expected"], side == 0)
            correct, distractor = options[side], options[1 - side]
            larger = correct[0] > distractor[0]
            self.assertEqual(larger, correct[1] > distractor[1])
            proximity = [abs(good - initial) < abs(wrong - initial)
                         for good, wrong, initial in zip(correct, distractor, reference)]
            self.assertEqual(proximity[0], proximity[1])
            above = option_rates[1 - side] > reference_rate
            self.assertEqual(trial["condition"], int(above))
            self.assertEqual(gcd(*correct), gcd(*distractor))
            self.assertEqual([len(str(x)) for x in correct], [len(str(x)) for x in distractor])
            self.assertTrue(gcd(*correct) % gcd(*reference) and gcd(*reference) % gcd(*correct))
            key = (side, larger, above)
            cells[(*key, proximity[0])] += 1
            positions.setdefault(key, []).append(index)
            rates[reference_rate] += 1
            pairs.update([reference, *options])
        self.assertEqual((len(cells), len(rates), len(pairs)), (16, 8, 48))
        self.assertTrue(all(count == 1 for count in cells.values()))
        self.assertTrue(all(count == 2 for count in rates.values()))
        self.assertTrue(all(len(group) == 2 and sum(group) == 17 for group in positions.values()))

    def test_spatial_reordering_balances_geometry_and_delays_the_rule(self):
        fixture = read("catalog/hmaa-spatial-reordering.json")
        self.assertEqual((fixture["grid_size"], fixture["step_ms"], fixture["rule_delay_ms"]), (3, 650, 500))
        self.assertEqual(len(fixture["trials"]), 12)
        rows, geometries, ordinals = {}, set(), Counter()
        for index, trial in enumerate(fixture["trials"], start=1):
            target = trial["positions"]
            self.assertEqual(len(set(target)), 3)
            self.assertTrue(all(0 <= cell < 9 for cell in target))
            a, b, c = [(cell % 3, cell // 3) for cell in target]
            self.assertNotEqual((b[0] - a[0]) * (c[1] - a[1]), (b[1] - a[1]) * (c[0] - a[0]))
            geometries.add(tuple(sorted(target)))
            rows.setdefault(trial["condition"], []).append((index, trial["pair"], target))
            ordinals.update((trial["condition"], cell, order) for order, cell in enumerate(target))
        self.assertEqual(len(geometries), 12)
        self.assertEqual(set(rows), {"direta", "inversa"})
        self.assertTrue(all(count == 1 for count in ordinals.values()))
        for trials in rows.values():
            self.assertEqual({pair for _, pair, _ in trials}, set(range(1, 7)))
            self.assertEqual(sum(index for index, _, _ in trials), 39)
            self.assertEqual(Counter(cell for _, _, target in trials for cell in target), dict.fromkeys(range(9), 2))
        direct = {pair: target for _, pair, target in rows["direta"]}
        for _, pair, target in rows["inversa"]:
            self.assertEqual(target[::-1], [(cell % 3) * 3 + 2 - cell // 3 for cell in direct[pair]])
        activities = read("catalog/hmaa-protocols.json")["activities"]
        activity = next(item for item in activities if item["id"] == "reordenacao_espacial")
        self.assertEqual((activity["scope"], activity["protocol"]["atlas_node"]), ("chc21-gwm", fixture["indicator"]))

    def test_binary_tasks_use_balanced_versioned_stimulus_keys(self):
        fixtures = read("catalog/hmaa-binary-stimuli.json")
        activities = read("catalog/hmaa-protocols.json")["activities"]
        self.assertEqual(set(fixtures), {"busca_visual", "pista_espacial", "aviso_temporal", "padrao_numerico", "reconhecimento_verbal", "reconhecimento_arranjos", "pares_figura_palavra", "atribuicao_fonte_externa", "contorno_embutido", "transformacao_visual", "rastreamento_espacial", "proporcoes_cartoes", "concordancia_gramatical", "atualizacao_memoria", "troca_regra", "monitoramento_sequencial", "conflito_simbolico", "previsao_com_retorno", "confianca_logica", "integracao_regioes_visuais", "acesso_informacao_personagem", "classificacao_com_acao_adiada", "comparacao_segmentos_em_contexto", "contraexemplo_condicional", "direcao_olhar_esquematico", "classificacao_dado_e_explicacao",
                                    "comparar_padroes_pareados", "detectar_alvo_com_distrator", "detectar_alvo_em_duas_series",
                                    "reconhecer_arranjo_apos_exposicoes", "localizar_alvo_em_duas_linhas",
                                    "classificar_contorno_sonoro", "comparar_se_a_altura_sonora_mudou", "comparar_direcao_com_final_pareado",
                                    "prever_simbolos_em_tres_trechos", "conferir_ordem_de_formas",
                                    "comparar_medidas_de_regua", "julgar_rota_apos_aviso",
                                    "comparar_frequencia_por_condicao", "detectar_conflito_entre_avisos",
                                    "identificar_ultimo_simbolo_de_um_grupo", "escolher_documento_que_contem_um_dado",
                                    "comparar_duracao_de_formas", "verificar_meta_com_acoes_limitadas"})
        for name, fixture in fixtures.items():
            trials = fixture["trials"]
            if name == "comparacao_segmentos_em_contexto":
                self.assertEqual(len(trials), 12)
                families, cells = {}, {}
                permutations, assignments, positions = Counter(), Counter(), Counter()
                for position, row in enumerate(trials, start=1):
                    case = row["length_case"]
                    a, b = case["lengths"]
                    self.assertTrue(40 <= a <= 72 and 40 <= b <= 72)
                    condition = row["condition"]
                    relation = "a_menor" if a < b else "a_maior" if a > b else "iguais"
                    self.assertEqual(case["options"][row["object_key"]], relation)
                    self.assertEqual(set(case["options"]), {"a_menor", "a_maior", "iguais"})
                    self.assertTrue(row["expected"])
                    self.assertEqual(condition, int(case["peripheral_spacing"] is not None))
                    family = families.setdefault(case["pair"], (case["lengths"], []))
                    self.assertEqual(family[0], case["lengths"])
                    family[1].append(condition)
                    cells.setdefault((condition, relation), []).append(position)
                    permutations[condition, tuple(case["options"])] += 1
                    positions[condition, row["object_key"]] += 1
                    if condition:
                        spacing = tuple(case["peripheral_spacing"])
                        self.assertIn(spacing, {(82, 112), (112, 82)})
                        assignments[relation, spacing] += 1
                self.assertEqual(len(families), 6)
                self.assertTrue(all(sorted(group) == [0, 1] for _, group in families.values()))
                self.assertEqual(Counter(group[0] for _, group in families.values()), {0: 3, 1: 3})
                self.assertEqual(len(cells), 6)
                self.assertTrue(all(len(group) == 2 and sum(group) == 13 for group in cells.values()))
                self.assertEqual(len(permutations), 12)
                self.assertTrue(all(count == 1 for count in permutations.values()))
                self.assertEqual(len(positions), 6)
                self.assertTrue(all(count == 2 for count in positions.values()))
                self.assertEqual(len(assignments), 6)
                self.assertTrue(all(count == 1 for count in assignments.values()))
                activity = next(item for item in activities if item["id"] == name)
                self.assertEqual(activity["scope"], "chc21-gv")
                self.assertEqual(activity["protocol"]["atlas_node"], fixture["indicator"])
                continue
            if name == "classificacao_com_acao_adiada":
                self.assertEqual(fixture["limit_ms"], 5000)
                self.assertEqual(len(trials), 12)
                cells = {}
                for position, row in enumerate(trials, start=1):
                    case = row["prospective_case"]
                    expected_condition = {"losango": 0, "quadrado": 1}.get(case["symbol"], 2)
                    self.assertEqual(row["condition"], expected_condition)
                    self.assertIn(case["stroke"], {"continua", "tracejada"})
                    self.assertEqual(row["expected"], case["stroke"] == "continua")
                    self.assertIsNone(row.get("object_key"))
                    cells.setdefault((expected_condition, case["stroke"]), []).append(position)
                self.assertEqual(len(cells), 6)
                self.assertTrue(all(len(group) == 2 and sum(group) == 13 for group in cells.values()))
                self.assertTrue(all(item["condition"] != 0 for item in trials[:2]))
                activity = next(item for item in activities if item["id"] == name)
                self.assertEqual(activity["scope"], "einstein-prospectiva-evento")
                self.assertEqual(activity["protocol"]["atlas_node"], fixture["indicator"])
                continue
            if name == "acesso_informacao_personagem":
                self.assertEqual(len(trials), 18)
                self.assertEqual(Counter(row["condition"] for row in trials), {0: 6, 1: 6, 2: 6})
                answers = ["local_atual", "local_anterior", "informacao_insuficiente"]
                access = ["consulta_atualizada_confirmada", "somente_consulta_anterior_confirmada",
                          "consulta_da_atualizacao_indeterminada"]
                families = {}
                condition_positions, key_positions = {}, {}
                arrangements = Counter()
                for position, row in enumerate(trials, start=1):
                    case = row["information_case"]
                    condition = row["condition"]
                    self.assertEqual(case["access"], access[condition])
                    self.assertEqual(set(case["options"]), set(answers))
                    self.assertEqual(case["options"][row["object_key"]], answers[condition])
                    self.assertNotEqual(case["previous_place"], case["updated_place"])
                    self.assertTrue(row["expected"])
                    facts = (case["visitor"], case["material"], case["previous_place"], case["updated_place"])
                    family = families.setdefault(case["family"], (facts, []))
                    self.assertEqual(family[0], facts)
                    family[1].append(condition)
                    condition_positions.setdefault(condition, []).append(position)
                    key_positions.setdefault(row["object_key"], []).append(position)
                    arrangements[condition, tuple(case["options"])] += 1
                self.assertEqual(len(families), 6)
                self.assertTrue(all(sorted(group) == [0, 1, 2] for _, group in families.values()))
                self.assertEqual(len(arrangements), 18)
                self.assertTrue(all(count == 1 for count in arrangements.values()))
                self.assertEqual(set(key_positions), {0, 1, 2})
                self.assertTrue(all(len(group) == 6 and sum(group) == 57
                                    for group in [*condition_positions.values(), *key_positions.values()]))
                protocol = next(item["protocol"] for item in activities if item["id"] == name)
                self.assertEqual(protocol["atlas_node"], fixture["indicator"])
                continue
            if name in {"contorno_embutido", "transformacao_visual", "rastreamento_espacial", "proporcoes_cartoes"}:
                self.assertEqual(len(trials), 16)
            elif name == "integracao_regioes_visuais":
                self.assertEqual(len(trials), 16)
                self.assertEqual(Counter((row["condition"], row["object_key"]) for row in trials),
                                 {(condition, answer): 1 for condition in range(4) for answer in range(4)})
            elif name == "atribuicao_fonte_externa":
                self.assertEqual(len(trials), 16)
                positions = {}
                observed_items = set()
                word_endings, visual_positions, repetitions = Counter(), Counter(), Counter()
                for index, row in enumerate(trials, start=1):
                    sources = [entry.split(" · ", 1) for entry in row["preview"]]
                    self.assertEqual({source for source, _ in sources}, {"Fonte A", "Fonte B"})
                    self.assertEqual(len({item for _, item in sources}), 2)
                    self.assertTrue(all(item.isalpha() == (row["condition"] < 2) for _, item in sources))
                    matching = [i for i, (_, item) in enumerate(sources) if item == row["display"]]
                    self.assertEqual(matching, [row["condition"] % 2])
                    self.assertEqual(row["expected"], sources[matching[0]][0] == "Fonte A")
                    positions.setdefault((row["condition"], row["expected"]), []).append(index)
                    observed_items.update(item for _, item in sources)
                    for source, item in sources:
                        queried = item == row["display"]
                        if row["condition"] < 2:
                            self.assertEqual(len(item), 5)
                            word_endings[source, queried, item[-1]] += 1
                        else:
                            self.assertEqual(len(item), 2)
                            for slot, glyph in enumerate(item):
                                visual_positions[source, queried, slot, glyph] += 1
                            if item[0] == item[1]:
                                repetitions[source, queried, row["condition"]] += 1
                self.assertEqual(len(observed_items), 32)
                self.assertEqual(set(positions), {(i, expected) for i in range(4) for expected in (False, True)})
                self.assertTrue(all(len(pair) == 2 and sum(pair) == 17 for pair in positions.values()))
                self.assertEqual(visual_positions, {
                    (source, queried, slot, glyph): 1 for source in ("Fonte A", "Fonte B")
                    for queried in (False, True) for slot in (0, 1) for glyph in "○△□◇"
                })
                self.assertEqual(repetitions, {
                    (source, queried, 2 if queried else 3): 1
                    for source in ("Fonte A", "Fonte B") for queried in (False, True)
                })
                for (_, queried, ending) in word_endings:
                    self.assertEqual(word_endings["Fonte A", queried, ending],
                                     word_endings["Fonte B", queried, ending])
            elif name in {"previsao_com_retorno", "pista_espacial", "aviso_temporal", "pares_figura_palavra", "concordancia_gramatical"}:
                self.assertEqual(len(trials), 16)
                for condition, positives in enumerate((6, 2) if name == "previsao_com_retorno" else (4, 4)):
                    group = [row for row in trials if row["condition"] == condition]
                    self.assertEqual(len(group), 8)
                    self.assertEqual(sum(row["expected"] for row in group), positives)
            elif name == "detectar_alvo_em_duas_series":
                self.assertEqual([row["condition"] for row in trials], [0] * 8 + [1] * 8)
                positions = [[], []]
                for position, row in enumerate(trials):
                    self.assertIn(row["display"], ("○", "◇"))
                    self.assertEqual(row["expected"], row["display"] == "○")
                    if row["expected"]:
                        positions[row["condition"]].append(position % 8 + 1)
                self.assertEqual([len(p) for p in positions], [3, 3])
                self.assertEqual(list(map(sum, positions)), [15, 15])
                self.assertNotEqual(positions[0], positions[1])
            elif name == "comparar_duracao_de_formas":
                contrasts = Counter()
                tolerance = fixture["max_slot_deviation_ms"]
                self.assertEqual(tolerance, 120)
                for row in trials:
                    first, second = row["planned_slots_ms"]
                    self.assertEqual(sorted((first, second)), [[520, 800], [480, 1000]][row["condition"]])
                    self.assertGreater(abs(first - second), 2 * tolerance)
                    self.assertEqual(row["preview"], ["Forma A", "Forma B"])
                    self.assertEqual(row["expected"], first > second)
                    contrasts[row["condition"], row["expected"]] += 1
                self.assertEqual(contrasts, {(mode, yes): 3 for mode in (0, 1) for yes in (False, True)})
            elif name == "verificar_meta_com_acoes_limitadas":
                from itertools import product
                contrasts = Counter()
                for row in trials:
                    plan = row["finite_plan"]
                    budget = plan["budget"]
                    actions = plan["deltas"]
                    self.assertEqual(row["condition"], budget - 1)
                    possible = {tuple(sum(actions[index][k] for index in path) for k in range(2))
                                for length in range(budget + 1) for path in product((0, 1), repeat=length)}
                    self.assertEqual(row["expected"], tuple(plan["goal"]) in possible)
                    contrasts[budget, row["expected"]] += 1
                self.assertEqual(contrasts, {(budget, yes): 3 for budget in (1, 2) for yes in (False, True)})
            elif name == "identificar_ultimo_simbolo_de_um_grupo":
                conditions, queries = Counter(), Counter()
                pairs = {}
                for row in trials:
                    cards = [tuple(frame.split(" · ")) for frame in row["preview"]]
                    label, proposed = row["display"].split(" · ")
                    groups = [group for group, _ in cards]
                    if row["condition"] == 0:
                        self.assertEqual(groups[0], groups[1])
                        self.assertEqual(groups[2], groups[3])
                    else:
                        self.assertEqual(groups[0], groups[2])
                        self.assertEqual(groups[1], groups[3])
                    self.assertEqual(Counter(groups), {"Grupo A": 2, "Grupo B": 2})
                    self.assertEqual({item for _, item in cards}, {"círculo", "quadrado", "estrela", "triângulo"})
                    last = next(symbol for group, symbol in reversed(cards) if group == label)
                    self.assertEqual(row["expected"], proposed == last)
                    conditions[row["condition"], row["expected"]] += 1
                    queries[row["condition"], label] += 1
                    by_group = tuple(symbol for ref in ("Grupo A", "Grupo B")
                                     for group, symbol in cards if group == ref)
                    pairs.setdefault((label, proposed, by_group), set()).add(row["condition"])
                self.assertEqual(conditions, {(mode, yes): 3 for mode in (0, 1) for yes in (False, True)})
                self.assertEqual(queries, {(mode, label): 3 for mode in (0, 1) for label in ("Grupo A", "Grupo B")})
                self.assertEqual(len(pairs), 6)
                self.assertTrue(all(pair == {0, 1} for pair in pairs.values()))
            elif name == "escolher_documento_que_contem_um_dado":
                choices, pairs = Counter(), {}
                for index, row in enumerate(trials, 1):
                    search = row["document_search"]
                    target, first, second = (search[key] for key in ("target", "first", "second"))
                    self.assertEqual(sorted(first + second), [0, 1, 2, 3])
                    self.assertIn(target, range(4))
                    self.assertEqual(row["expected"], target in first)
                    choices[row["condition"], row["expected"]] += 1
                    pairs.setdefault((target, tuple(first), tuple(second)), {})[row["condition"]] = index
                self.assertEqual(choices, {(mode, yes): 3 for mode in (0, 1) for yes in (False, True)})
                self.assertEqual(len(pairs), 6)
                self.assertTrue(all(len(order) == 2 and abs(order[0] - order[1]) >= 3
                                    for order in pairs.values()))
            elif name == "comparar_frequencia_por_condicao":
                groups = Counter()
                tables = {}
                for index, row in enumerate(trials, 1):
                    matrix = row["conditional_counts"]
                    self.assertEqual([len(group) for group in matrix], [2, 2])
                    self.assertTrue(all(1 <= value <= 12 for group in matrix for value in group))
                    scope = row["condition"]
                    a, b = matrix[0]
                    c, _ = matrix[1]
                    selected = b if scope == 0 else c
                    self.assertEqual(row["expected"], 2 * a > a + selected)
                    groups[scope, row["expected"]] += 1
                    tables.setdefault(tuple(map(tuple, matrix)), {})[scope] = index
                self.assertEqual(groups, {(i, yes): 3 for i in (0, 1) for yes in (False, True)})
                self.assertEqual(len(tables), 6)
                self.assertTrue(all(len(order) == 2 and abs(order[0] - order[1]) >= 3
                                    for order in tables.values()))
            elif name == "detectar_conflito_entre_avisos":
                contrast = Counter()
                for row in trials:
                    case = row["notice_comparison"]
                    first, second = case["first"], case["second"]
                    same_day = first["day"] == second["day"]
                    same_hour = first["hour"] == second["hour"]
                    self.assertEqual(row["condition"], int(not same_day))
                    self.assertEqual(row["expected"], same_day and not same_hour)
                    contrast[same_day, same_hour] += 1
                self.assertEqual(contrast, {(a, b): 3 for a in (False, True) for b in (False, True)})
            elif name == "comparar_medidas_de_regua":
                matched = {}
                position_sums = Counter()
                units_up = Counter()
                self.assertEqual(len(trials), 12)
                for index, row in enumerate(trials, start=1):
                    case = row["length_fit"]
                    ruler, space = case["ruler"], case["space"]
                    lengths = tuple(measure["value"] * {"cm": 1, "m": 100}[measure["unit"]]
                                    for measure in (ruler, space))
                    changed_units = ruler["unit"] != space["unit"]
                    self.assertEqual(row["condition"], int(changed_units))
                    self.assertEqual(row["expected"], lengths[0] <= lengths[1])
                    self.assertEqual(row["display"], f"Régua {ruler['value']} {ruler['unit']} · espaço {space['value']} {space['unit']}")
                    matched.setdefault(lengths, {})[changed_units] = index
                    position_sums[changed_units, row["expected"]] += index
                    if changed_units:
                        units_up[ruler["unit"]] += 1
                self.assertEqual(len(matched), 6)
                self.assertEqual(units_up, {"cm": 3, "m": 3})
                self.assertEqual(sum(left == right for left, right in matched), 1)
                self.assertTrue(all(len(positions) == 2 and abs(positions[False] - positions[True]) >= 3
                                    for positions in matched.values()))
                for correct in (False, True):
                    self.assertLessEqual(abs(position_sums[False, correct] - position_sums[True, correct]), 1)
            elif name == "julgar_rota_apos_aviso":
                self.assertEqual((fixture["preview_step_ms"], fixture["post_preview_ms"]), (2200, 450))
                counts, routes = Counter(), Counter()
                for row in trials:
                    case = row["route_update"]
                    applies = case["plan"] == case["updated"]
                    self.assertEqual(row["condition"], int(applies))
                    self.assertNotEqual(case["initial_open"], case["updated_open"])
                    self.assertEqual(row["expected"], case["updated_open"] if applies else case["initial_open"])
                    state = ("fechada", "aberta")
                    plan = "AB"[case["plan"]]
                    update = "AB"[case["updated"]]
                    self.assertEqual(row["preview"], [f"Plano pela rota {plan} · inicialmente {state[case['initial_open']]}"])
                    self.assertEqual(row["display"], f"Aviso · rota {update} {state[case['updated_open']]}")
                    counts[applies, row["expected"]] += 1
                    routes[plan] += 1
                self.assertEqual(routes, {"A": 6, "B": 6})
                self.assertEqual(counts, {(a, b): 3 for a in (False, True) for b in (False, True)})
            elif name == "conferir_ordem_de_formas":
                self.assertEqual((fixture["preview_step_ms"], fixture["post_preview_ms"]), (500, 400))
                self.assertEqual(len({tuple(row["preview"]) for row in trials}), 12)
                self.assertEqual(len(fixture["labels"]), 6)
                groups, position_sums = Counter(), Counter()
                for position, row in enumerate(trials, 1):
                    condition = row["condition"]
                    size = (3, 5)[condition // 3]
                    original = row["preview"]
                    proposed = row["display"].split()
                    self.assertEqual((len(original), len(proposed)), (size, size))
                    self.assertEqual((len(set(original)), len(set(proposed))), (size, size))
                    self.assertLessEqual(set(original + proposed), set("○△□◇☆▽"))
                    positions = [i for i, pair in enumerate(zip(original, proposed))
                                 if pair[0] != pair[1]]
                    change = condition % 3
                    self.assertEqual(row["expected"], change == 0)
                    self.assertEqual(len(positions), (0, 2, 1)[change])
                    self.assertEqual(set(original) == set(proposed), change != 2)
                    if change == 1:
                        self.assertEqual(positions[1] - positions[0], 1)
                    groups[condition] += 1
                    position_sums[condition] += position
                self.assertEqual(groups, dict.fromkeys(range(6), 2))
                self.assertEqual(position_sums, dict.fromkeys(range(6), 13))
            elif name == "prever_simbolos_em_tres_trechos":
                self.assertEqual([row["condition"] for row in trials], [0]*8 + [1]*8 + [2]*8)
                for block, count in enumerate((6, 2, 6)):
                    phase = trials[block*8:(block+1)*8]
                    self.assertTrue(all(not row["display"] and not row.get("preview") for row in phase))
                    for row in phase:
                        self.assertIn(row["outcome_shape"], ("circulo", "quadrado"))
                        self.assertEqual(row["expected"], row["outcome_shape"] == "circulo")
                    self.assertEqual(sum(row["expected"] for row in phase), count)
                    self.assertEqual(sum(index for index, row in enumerate(phase, 1)
                                         if row["expected"] == (block == 1)), 9)
                self.assertNotEqual([row["expected"] for row in trials[:8]],
                                    [row["expected"] for row in trials[-8:]])
            elif name == "comparar_direcao_com_final_pareado":
                self.assertEqual((fixture["preview_step_ms"], fixture["post_preview_ms"]), (350, 500))
                tones = [260, 292, 328, 368, 413, 463, 520, 584, 655, 735]
                self.assertEqual(len(trials), 16)
                final_classes, initial_classes, ordinal_sums = Counter(), Counter(), Counter()
                for position, row in enumerate(trials, start=1):
                    first, final = row["audio_frequencies"]
                    index = tones.index(final)
                    self.assertIn(index, range(1, 9))
                    self.assertIn(first, (tones[index - 1], tones[index + 1]))
                    self.assertEqual(row["condition"], (index - 1) // 4)
                    self.assertEqual(row["expected"], first < final)
                    self.assertFalse(row["display"] or row.get("preview"))
                    initial_classes[first, row["expected"]] += 1
                    final_classes[final, row["expected"]] += 1
                    ordinal_sums[row["condition"], row["expected"]] += position
                self.assertEqual(final_classes, {(tone, label): 1 for tone in tones[1:-1] for label in (True, False)})
                self.assertEqual(sum(max(initial_classes[tone, label] for label in (True, False)) for tone in tones), 10)
                self.assertEqual(set(ordinal_sums.values()), {34})
                for part in (trials[:8], trials[8:]):
                    self.assertEqual(Counter(row["condition"] for row in part), {0: 4, 1: 4})
                    self.assertEqual(Counter(row["expected"] for row in part), {True: 4, False: 4})
                    self.assertEqual({row["audio_frequencies"][1] for row in part}, set(tones[1:-1]))
            elif name in {"classificar_contorno_sonoro", "comparar_se_a_altura_sonora_mudou"}:
                self.assertEqual((fixture["preview_step_ms"], fixture["post_preview_ms"]), (350, 500))
                pairs = [[330, 495], [440, 660]]
                changes, cells, positions = Counter(), Counter(), Counter()
                for position, row in enumerate(trials, start=1):
                    condition = row["condition"]
                    first, second = row["audio_frequencies"]
                    if name == "classificar_contorno_sonoro":
                        self.assertEqual(sorted((first, second)), pairs[condition])
                        self.assertEqual(row["expected"], first < second)
                    else:
                        self.assertTrue({first, second} <= set(pairs[condition]))
                        self.assertEqual(row["expected"], first != second)
                        changes[condition, first, second] += 1
                    self.assertFalse(row["display"] or row.get("preview"))
                    cell = (condition, row["expected"])
                    cells[cell] += 1
                    positions[cell] += position
                self.assertEqual(cells, {(c, expected): 2 for c in (0, 1) for expected in (True, False)})
                self.assertTrue(all(total == 9 for total in positions.values()))
                if name == "comparar_se_a_altura_sonora_mudou":
                    self.assertEqual(changes, {(c, a, b): 1 for c, tones in enumerate(pairs) for a in tones for b in tones})
            elif name == "localizar_alvo_em_duas_linhas":
                cells, positions, columns = Counter(), Counter(), {}
                for position, row in enumerate(trials, start=1):
                    upper, lower = (line.split() for line in row["display"].split(" │ "))
                    condition = row["condition"]
                    self.assertEqual((len(upper), len(lower)), (2 + condition,) * 2)
                    self.assertEqual((upper + lower).count("△"), 1)
                    self.assertTrue(set(upper + lower) <= set("△○◇□"))
                    self.assertEqual(row["expected"], "△" in upper)
                    cell = (condition, row["expected"])
                    cells[cell] += 1
                    positions[cell] += position
                    target_row = upper if row["expected"] else lower
                    columns.setdefault(cell, set()).add(target_row.index("△"))
                self.assertEqual(cells, {(c, expected): 2 for c in (0, 1) for expected in (True, False)})
                self.assertTrue(all(total == 9 for total in positions.values()))
                self.assertTrue(all(values == {0, 1 + cell[0]} for cell, values in columns.items()))
            elif name == "reconhecer_arranjo_apos_exposicoes":
                self.assertEqual((fixture["preview_step_ms"], fixture["post_preview_ms"]), (900, 700))
                cells, positions, omissions = Counter(), Counter(), Counter()
                symbols = set("○△□◇")
                for position, row in enumerate(trials, start=1):
                    first, blank, target = row["preview"]
                    condition = row["condition"]
                    self.assertEqual((first, blank), (target if condition else "·", "·"))
                    used = set(target.split())
                    self.assertEqual(len(used), 3)
                    self.assertTrue(used < symbols)
                    self.assertCountEqual(row["display"].split(), target.split())
                    self.assertEqual(row["expected"], row["display"] == target)
                    omitted, = symbols - used
                    structural_cell = (condition, row["expected"])
                    omissions[condition, omitted] += 1
                    cells[structural_cell] += 1
                    positions[structural_cell] += position
                self.assertEqual(omissions, {(c, s): 1 for c in (0, 1) for s in symbols})
                self.assertEqual(cells, {(c, expected): 2 for c in (0, 1) for expected in (True, False)})
                self.assertTrue(all(total == 9 for total in positions.values()))
            elif name in {"comparar_padroes_pareados", "detectar_alvo_com_distrator"}:
                cells, positions, comparisons = Counter(), Counter(), {}
                for position, row in enumerate(trials, start=1):
                    condition = row["condition"]
                    if name == "comparar_padroes_pareados":
                        a, b = (line.split() for line in row["display"].split(" │ "))
                        self.assertEqual(len(a), 3 + condition)
                        self.assertEqual(len(b), len(a))
                        differences = sum(symbol_a != symbol_b for symbol_a, symbol_b in zip(a, b))
                        self.assertIn(differences, (0, 1))
                        expected = differences == 0
                    else:
                        symbols = row["display"].split()
                        self.assertEqual(len(symbols), 6)
                        self.assertLessEqual(symbols.count("△"), 1)
                        self.assertEqual(symbols.count("✦"), condition)
                        expected = "△" in symbols
                        base = row["display"].replace("✦", "○")
                        previous, tested = comparisons.setdefault(row["pair"], (base, []))
                        self.assertEqual(base, previous)
                        tested.append(condition)
                    self.assertEqual(row["expected"], expected)
                    cell = (condition, expected)
                    cells[cell] += 1
                    positions[cell] += position
                self.assertEqual(cells, {(condition, expected): 2 for condition in (0, 1) for expected in (True, False)})
                self.assertTrue(all(total == 9 for total in positions.values()))
                if name == "detectar_alvo_com_distrator":
                    self.assertEqual(len(comparisons), 4)
                    self.assertTrue(all(sorted(tested) == [0, 1] for _, tested in comparisons.values()))
            elif name == "classificacao_dado_e_explicacao":
                cells, positions = Counter(), Counter()
                for position, row in enumerate(trials, start=1):
                    role = row["statement_role"]
                    self.assertIn(role, {"registro", "explicacao"})
                    self.assertEqual(row["expected"], role == "explicacao")
                    cell = (row["condition"], role)
                    cells[cell] += 1
                    positions[cell] += position
                self.assertEqual(cells, {(topic, role): 2 for topic in (0, 1) for role in ("registro", "explicacao")})
                self.assertTrue(all(total == 9 for total in positions.values()))
            elif name == "direcao_olhar_esquematico":
                cells, positions = Counter(), Counter()
                for position, row in enumerate(trials, start=1):
                    cue = row["directional_cue"]
                    self.assertEqual(row["condition"], int(cue["symbolic"]))
                    self.assertEqual(row["expected"], cue["right"])
                    cell = (cue["symbolic"], cue["right"])
                    cells[cell] += 1
                    positions[cell] += position
                self.assertEqual(cells, {(marker, right): 2 for marker in (False, True) for right in (False, True)})
                self.assertTrue(all(total == 9 for total in positions.values()))
            elif name == "contraexemplo_condicional":
                by_rule = {}
                positions = Counter()
                for position, row in enumerate(trials, start=1):
                    rule, case = row["display"].split(". ", 1)
                    self.assertIn(" tem ", case)
                    self.assertIn(" está ", case)
                    antecedent = " não tem " not in case
                    consequent = " não está " not in case
                    self.assertEqual(row["conditional_case"], {"antecedent": antecedent, "consequent": consequent})
                    self.assertEqual(row["condition"], 2 * antecedent + consequent)
                    self.assertEqual(row["expected"], antecedent and not consequent)
                    by_rule.setdefault(rule, []).append(row["condition"])
                    positions[row["condition"]] += position
                self.assertEqual(len(by_rule), 2)
                self.assertTrue(all(sorted(cases) == [0, 1, 2, 3] for cases in by_rule.values()))
                self.assertEqual(positions, {cell: 9 for cell in range(4)})
                self.assertEqual(sum(row["expected"] for row in trials), 2)
            elif name != "troca_regra":
                self.assertEqual(len(trials), 8)
                self.assertEqual(sum(trial["condition"] == 0 for trial in trials), 4)
                for condition in (0, 1):
                    self.assertEqual(sum(row["expected"] and row["condition"] == condition for row in trials), 2)
            else:
                self.assertEqual(len(trials), 12)
                self.assertEqual([t["condition"] for t in trials].count(0), 1)
                self.assertGreaterEqual([t["condition"] for t in trials].count(2), 4)
            protocol = next(x["protocol"] for x in activities if x["protocol"]["execution"].get("experiment") == name)
            self.assertEqual(protocol["atlas_node"], fixture["indicator"])
            for trial in trials:
                if name == "busca_visual":
                    cells = trial["display"].split()
                    self.assertEqual(len(cells), (6, 12)[trial["condition"]])
                    self.assertEqual("△" in cells, trial["expected"])
                elif name == "pista_espacial":
                    left, right = trial["display"].split(" │ ")
                    self.assertEqual((len(left.split()), len(right.split())), (4, 4))
                    self.assertEqual((left + right).count("◆"), 1)
                    self.assertEqual("◆" in left, trial["expected"])
                    self.assertEqual(trial["preview"], [["←", "→"][trial["condition"] ^ int(not trial["expected"])]])
                elif name == "aviso_temporal":
                    self.assertEqual(trial["expected"], trial["display"] in {"◆", "■"})
                    self.assertEqual(trial["preview"], [["+", ""][trial["condition"]]])
                elif name == "padrao_numerico":
                    examples, proposed = trial["display"].split(" → ")
                    numbers = list(map(int, examples.split(", ")))
                    increments = [b - a for a, b in zip(numbers, numbers[1:])]
                    self.assertEqual(increments[0], increments[2])
                    self.assertEqual(increments[0] != increments[1], bool(trial["condition"]))
                    self.assertEqual(numbers[-1] + increments[1] == int(proposed), trial["expected"])
                elif name == "reconhecimento_verbal":
                    self.assertEqual(trial["display"] in trial["preview"][0].split(" · "), trial["expected"])
                elif name in {"reconhecimento_arranjos", "pares_figura_palavra"}:
                    self.assertEqual(trial["display"] in trial["preview"], trial["expected"])
                elif name == "concordancia_gramatical":
                    article, _, connector, _, verb = trial["display"].removesuffix(".").split()
                    self.assertIn(article, {"O", "A", "Os", "As"})
                    self.assertIn(connector, {"do", "dos"})
                    head_plural = article.endswith("s")
                    intervening_plural = connector == "dos"
                    self.assertEqual(int(head_plural != intervening_plural), trial["condition"])
                    self.assertEqual(head_plural == verb.endswith("m"), trial["expected"])
                elif name == "monitoramento_sequencial":
                    self.assertEqual(len(trial["preview"]), (5, 8)[trial["condition"]])
                    self.assertEqual("7" in trial["preview"], trial["expected"])
                elif name == "troca_regra":
                    divisor = 3 if "múltiplo" in trial["display"] else 2
                    self.assertEqual(int(trial["display"][-1]) % divisor == 0, trial["expected"])
                    self.assertEqual(trial["condition"], 0 if trial is trials[0] else 1 + (previous != divisor))
                    previous = divisor
                elif name == "conflito_simbolico":
                    left = "←" in trial["display"]
                    self.assertEqual(left, trial["expected"])
                    self.assertEqual(left != ("«" in trial["display"]), bool(trial["condition"]))
                elif name == "previsao_com_retorno":
                    self.assertEqual(trial["display"], ("Caixa A", "Caixa B")[trial["condition"]])
                elif name == "confianca_logica":
                    rules, start, goal = re.fullmatch(r"(.+)\. Partindo de ([A-Z]), pode chegar a ([A-Z])\?", trial["display"]).groups()
                    edges = [edge.split(" → ") for edge in rules.split("; ")]
                    self.assertEqual(len(edges), 2 + trial["condition"])
                    reachable = {start}
                    for _ in edges:
                        reachable |= {end for origin, end in edges if origin in reachable}
                    self.assertEqual(goal in reachable, trial["expected"])
                elif name == "atualizacao_memoria":
                    values = {letter: int(value) for letter, value in re.findall(r"([AB]) vale (\d+)", trial["preview"][0])}
                    if trial["condition"]:
                        direction, amount, letter = re.match(r"(Some|Subtraia) (\d+) [ad]e? ([AB])", trial["display"]).groups()
                        values[letter] += int(amount) * (1 if direction == "Some" else -1)
                    letter, answer = re.search(r"([AB]) vale (\d+)\?$", trial["display"]).groups()
                    self.assertEqual(values[letter] == int(answer), trial["expected"])


    def test_visual_recognition_balances_foil_similarity_and_target_position(self):
        design = read("catalog/hmaa-binary-stimuli.json")["reconhecimento_arranjos"]
        used = set()
        positions = Counter()
        foil_side = Counter()
        serial_positions = Counter()

        def distance(left, right):
            return sum(x != y for x, y in zip(left.split(), right.split()))

        for index, trial in enumerate(design["trials"], start=1):
            first, second = trial["preview"]
            probe = trial["display"]
            group = trial["condition"]
            separation = 2 + 2 * group
            self.assertEqual(distance(first, second), separation)
            for pattern in {first, second, probe}:
                self.assertEqual(Counter(pattern.split()), {"○": 4, "●": 4})
                self.assertNotIn(pattern, used)
                used.add(pattern)
            if trial["expected"]:
                positions[group, trial["preview"].index(probe)] += 1
            else:
                distances = [distance(item, probe) for item in trial["preview"]]
                self.assertEqual(sorted(distances), [separation, separation + 2])
                foil_side[group, distances.index(separation)] += 1
            serial_positions[group] += index
        balanced = {(group, position): 1 for group in (0, 1) for position in (0, 1)}
        self.assertEqual(positions, balanced)
        self.assertEqual(foil_side, balanced)
        self.assertEqual(serial_positions, {0: 18, 1: 18})

    def test_spatial_cue_crosses_condition_side_and_target_position(self):
        design = read("catalog/hmaa-binary-stimuli.json")["pista_espacial"]
        positions = Counter()
        order = Counter()
        self.assertEqual(len({trial["display"] for trial in design["trials"]}), 16)
        for index, trial in enumerate(design["trials"], start=1):
            condition = trial["condition"]
            side = int(not trial["expected"])
            groups = trial["display"].split(" │ ")
            target_position = groups[side].split().index("◆")
            positions[condition, side, target_position] += 1
            order[condition, side] += index
        self.assertEqual(positions, {(c, s, p): 1 for c in (0, 1) for s in (0, 1) for p in range(4)})
        self.assertEqual(order, {(c, s): 34 for c in (0, 1) for s in (0, 1)})

    def test_temporal_warning_balances_targets_and_nominal_intervals(self):
        design = read("catalog/hmaa-binary-stimuli.json")["aviso_temporal"]
        self.assertEqual((design["preview_step_ms"], design["post_preview_ms"]), (900, 700))
        positions = Counter()
        order = Counter()
        for index, trial in enumerate(design["trials"], start=1):
            cell = (trial["condition"], trial["display"])
            positions[cell] += 1
            order[cell] += index
        self.assertEqual(positions, {(c, symbol): 2 for c in (0, 1) for symbol in "◇◆□■"})
        self.assertEqual(order, {(c, symbol): 17 for c in (0, 1) for symbol in "◇◆□■"})

    def test_binding_queries_recombine_only_elements_already_seen(self):
        design = read("catalog/hmaa-binary-stimuli.json")["pares_figura_palavra"]
        self.assertEqual((design["preview_step_ms"], design["post_preview_ms"]), (900, 700))
        figures = "○◇□△"
        counts, order, order_by_figure = Counter(), Counter(), Counter()
        words = set()
        for index, trial in enumerate(design["trials"], start=1):
            first, second = [pair.split(" · ") for pair in trial["preview"]]
            position, expected = trial["condition"], trial["expected"]
            figure, word = trial["display"].split(" · ")
            self.assertNotEqual(first[0], second[0])
            self.assertEqual(figure, (first, second)[position][0])
            self.assertEqual(word, (first, second)[position if expected else 1 - position][1])
            for _, exposed in (first, second):
                self.assertRegex(exposed, r"^[a-z]{4}$")
                self.assertNotIn(exposed, words)
                words.add(exposed)
            counts[position, expected, figure] += 1
            order[position, expected] += index
            order_by_figure[figure] += index
        self.assertEqual(counts, {(p, v, f): 1 for p in (0, 1) for v in (False, True) for f in figures})
        self.assertEqual(order, {(p, v): 34 for p in (0, 1) for v in (False, True)})
        self.assertEqual(order_by_figure, dict.fromkeys(figures, 34))

    def test_fixture_is_separate_and_scoreable(self):
        registry = read("catalog/registry.json")
        survey = read("catalog/questionnaire.json")
        self.assertNotIn(survey["id"], {entry["id"] for entry in registry["instruments"]})
        self.assertEqual(len(registry["development_fixtures"]), 1)
        entry = registry["development_fixtures"][0]
        self.assertEqual((entry["id"], entry["version"]), (survey["id"], survey["version"]))
        self.assertEqual(entry["scoring"]["method"], "contagem_exata")
        ids = [item["id"] for item in survey["items"]]
        self.assertEqual(ids, sorted(set(ids)))
        for item in survey["items"]:
            self.assertIn(item["shapes"].count("circulo"), item["options"])

    def test_scientific_entries_are_referenced_and_blocked_for_application(self):
        registry = read("catalog/registry.json")
        constructs = {
            node["id"] for node in read("catalog/ontology.json")["nodes"]
            if node["kind"] == "construto"
        }
        self.assertGreaterEqual(len(registry["instruments"]), 1)
        for entry in registry["instruments"]:
            self.assertEqual(entry["administration"]["status"], "bloqueado")
            self.assertIsNone(entry["scoring"]["version"])
            self.assertTrue(entry["source"].startswith("https://"))
            self.assertLessEqual(set(entry["construct_ids"]), constructs)

    def test_graph_edge_revisions_have_resolved_endpoints_and_ordered_cuts(self):
        graph = read("catalog/identity-graph-demo.json")
        ontology = read("catalog/ontology.json")
        refs = {(node["id"], node["version"]) for node in ontology["nodes"]}
        latest = {}
        for edge in sorted(graph["edges"], key=lambda item: (item["id"], item["revision"])):
            for endpoint in (edge["from"], edge["to"]):
                self.assertIn((endpoint["id"], endpoint["version"]), refs)
            self.assertLessEqual(edge["valid_from"], graph["max_tick"])
            self.assertLessEqual(edge["recorded_at"], graph["max_tick"])
            previous_revision, previous_recording = latest.get(edge["id"], (0, -1))
            self.assertEqual(edge["revision"], previous_revision + 1)
            self.assertGreater(edge["recorded_at"], previous_recording)
            latest[edge["id"]] = (edge["revision"], edge["recorded_at"])
            if edge["valid_until"] is not None:
                self.assertLess(edge["valid_from"], edge["valid_until"])
                self.assertLessEqual(edge["valid_until"], graph["max_tick"] + 1)

    def test_curation_references_have_unique_ids_and_resolved_constructs(self):
        records = read("catalog/curation.json")["candidates"]
        constructs = {entry["id"] for entry in read("catalog/ontology.json")["nodes"] if entry["kind"] == "construto"}
        self.assertEqual(len(records), len({item["id"] for item in records}))
        for entry in records:
            self.assertLessEqual(set(entry["construct_ids"]), constructs)
            self.assertTrue(entry["source"].startswith("https://"))
            self.assertTrue(entry["rights_source"].startswith("https://"))
            self.assertIn(entry["regulatory"], {"confirmado", "pendente", "restrito"})

    def test_sire_has_one_documented_review_per_candidate(self):
        records = read("catalog/curation.json")["candidates"]
        dossiers = read("catalog/sire.json")["dossiers"]
        self.assertEqual(len(dossiers), len({item["id"] for item in dossiers}))
        self.assertEqual({item["id"] for item in records}, {item["id"] for item in dossiers})
        required = {
            "pt_br", "reproduction", "scoring", "validity", "reliability", "population_norms",
            "application", "brazilian_regulation", "digital_equivalence", "psychologist",
        }
        for item in dossiers:
            self.assertEqual(set(item["fields"]), required)
            self.assertTrue(all(ref["url"].startswith("https://") for ref in item["references"]))
            for field in item["fields"].values():
                if field["status"] == "confirmado":
                    self.assertTrue(field["source"].startswith("https://"))

    def test_all_issue_modules_and_curriculum_are_preserved(self):
        actual = [module["id"] for module in read("catalog/modules.json")]
        expected = """
        CORE ONTOLOGY PSYCHOMETRICS NUANCES COGNITION DIGITAL LANGUAGE BEHAVIOR
        IDENTITY EXPERIMENTS GRAPH BAYESIAN DYNAMICS CONTEXT LONGITUDINAL MULTIAGENT
        VALIDATION EVIDENCE RESEARCH ACADEMY PRIVACY AUDIT REPORT DASHBOARD
        """.split()
        self.assertEqual(sorted(actual), sorted(expected))
        self.assertEqual(len(read("catalog/curriculum.json")), 7)
        library = read("catalog/reading.json")
        self.assertEqual(len({entry["url"] for entry in library}), len(library))
        self.assertTrue(all(entry["url"].startswith("https://") for entry in library))
