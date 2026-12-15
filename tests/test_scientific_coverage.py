import unittest

from scripts.audit_scientific_coverage import active_protocol_targets, candidate_queue, gaps, indicator_overlap, rows


def counts(total, indicators, activities, psychometrics=0):
    return dict(catalogued=total, operationalized=indicators, with_activity=activities,
                documented_psychometrics=psychometrics)


def snapshot():
    return {
        "ontology": {"nodes": [
            {"kind": "macrodominio", "id": "b", "label": "Memória"},
            {"kind": "macrodominio", "id": "a", "label": "Atenção"},
            {"kind": "macrodominio", "id": "c", "label": "Contexto"},
        ]},
        "scientific_coverage": {
            "ontology_release": "0.1-fixture", "version": "1.0.0",
            "labels": {"capacidade": "Capacidade", "estado": "Estado"},
            "all": {"capacidade": counts(6, 2, 2, 1), "estado": counts(2, 0, 1)},
            "macros": {
                "b": {"capacidade": counts(5, 1, 2, 1), "estado": counts(0, 0, 0)},
                "a": {"capacidade": counts(4, 1, 0), "estado": counts(2, 0, 1)},
                "c": {},
            },
        },
    }


class CoverageGapsTest(unittest.TestCase):
    def test_protocol_fields_require_a_live_indicator_and_matching_revision(self):
        nodes = {
            "primary": {"kind": "indicador", "version": 1},
            "conditional": {"kind": "indicador", "version": 2},
            "old-revision": {"kind": "indicador", "version": 3},
            "not-an-indicator": {"kind": "faceta", "version": 1},
        }
        protocol = {"atlas_node": "primary", "observed_outputs": [
            {"indicator": "conditional", "revision": 2},
            {"indicator": "old-revision", "revision": 2},
            {"indicator": "not-an-indicator", "revision": 1},
            {"indicator": "removed", "revision": 1},
        ]}
        self.assertEqual(list(active_protocol_targets(protocol, nodes)), ["primary", "conditional"])
        del nodes["primary"]
        self.assertEqual(list(active_protocol_targets(protocol, nodes)), [])

    def test_ranks_the_two_gaps_independently(self):
        report = gaps(snapshot())
        indicator, activity = report["sem_indicador_direto"], report["sem_atividade_associada"]
        self.assertEqual([(r["macrodominio_id"], r["numerador"]) for r in indicator],
                         [("b", 4), ("a", 3), ("a", 2)])
        self.assertEqual([(r["macrodominio_id"], r["numerador"]) for r in activity],
                         [("a", 4), ("b", 3), ("a", 1)])
        self.assertEqual((indicator[0]["denominador"], indicator[0]["taxa"]), (5, .8))

    def test_keeps_deduplicated_totals_and_psychometrics_separate(self):
        report = gaps(snapshot())
        self.assertEqual(report["total_deduplicado"]["catalogado"], 8)
        self.assertEqual(report["total_deduplicado"]["sem_atividade_associada"]["numerador"], 5)
        self.assertEqual(report["psicometria_documentada"]["total_deduplicado"],
                         {"numerador": 1, "denominador": 8, "taxa": .125})
        self.assertEqual(report["psicometria_documentada"]["celulas_com_documentacao"][0]["macrodominio_id"], "b")
        self.assertEqual(report["celulas_vazias"], {"b": ["estado"], "c": ["capacidade", "estado"]})

    def test_sort_breaks_count_ties_by_rate_and_stable_identifiers(self):
        data = snapshot()
        macros = data["scientific_coverage"]["macros"]
        macros["b"]["capacidade"] = counts(6, 3, 0)
        macros["b"]["estado"] = counts(2, 0, 0)
        priority = gaps(data)["sem_indicador_direto"]
        self.assertEqual([(r["macrodominio_id"], r["numerador"]) for r in priority],
                         [("a", 3), ("b", 3), ("a", 2), ("b", 2)])

    def test_rejects_invalid_counts_and_marks_empty_global_rate(self):
        data = snapshot()
        data["scientific_coverage"]["all"]["estado"]["with_activity"] = 3
        with self.assertRaises(ValueError):
            gaps(data)
        data["scientific_coverage"]["all"] = {}
        data["scientific_coverage"]["macros"] = {}
        self.assertIsNone(gaps(data)["total_deduplicado"]["sem_indicador_direto"]["taxa"])

    def test_preserves_the_csv_contract(self):
        table = list(rows(snapshot()))
        self.assertEqual(table[0], ("atlas", "macrodominio_id", "macrodominio", "classe_id", "classe",
                                   "catalogued", "operationalized", "with_activity", "with_experiment",
                                   "with_automated_experiment", "documented_psychometrics"))
        self.assertEqual(table[1], ("0.1-fixture", "all", "Total deduplicado", "capacidade", "Capacidade",
                                   6, 2, 2, "", "", 1))


def graph_snapshot():
    def node(identifier, kind, version=1, status="candidato"):
        return dict(id=identifier, kind=kind, version=version, status=status,
                    label=identifier, source_ids=["fonte-no"])

    def edge(source, target, predicate="parte_de", version=1):
        return {"from": {"id": source, "version": 1}, "to": {"id": target, "version": version},
                "predicate": predicate, "source_ids": ["fonte-vinculo"]}

    labels = {"agrupamento": "Agrupamento", "capacidade": "Capacidade", "indicador": "Indicador"}
    nodes = [node("a", "macrodominio"), node("b", "macrodominio"),
             node("x", "construto"), node("x", "construto", 2), node("y", "construto"),
             node("z", "construto", 2), node("i", "indicador"), node("j", "indicador"),
             node("antigo", "indicador", 2, "descontinuado")]
    relations = [edge("x", "b"), edge("y", "a"), edge("z", "a"),
                 edge("i", "x", "operacionaliza", 2), edge("j", "y", "operacionaliza"),
                 edge("i", "z", "operacionaliza"), edge("antigo", "z", "operacionaliza", 2),
                 {"from": {"id": "x", "version": 2}, "to": {"id": "a", "version": 1},
                  "predicate": "parte_de", "source_ids": []},
                 {"from": {"id": "x", "version": 2}, "to": {"id": "b", "version": 1},
                  "predicate": "parte_de", "source_ids": []},
                 {"from": {"id": "z", "version": 2}, "to": {"id": "a", "version": 1},
                  "predicate": "parte_de", "source_ids": []}]
    classification = {
        "labels": labels, "ontology_release": "0.1-fixture", "version": "1.0.0",
        "nodes": {item["id"]: {"revision": item["version"], "class": name}
                  for item, name in zip(nodes[:-1], ("agrupamento", "agrupamento", "capacidade", "capacidade",
                                                     "capacidade", "capacidade", "indicador", "indicador"))},
    }
    foundation = {
        "ontology": {"release": "0.1-fixture", "nodes": nodes, "relations": relations},
        "hmaa_library": {"protocols": [{"id": "roteiro-j", "protocol": {"atlas_node": "j"}}]},
        "scientific_coverage": {
            "ontology_release": "0.1-fixture", "version": "1.0.0", "labels": labels,
            "all": {"agrupamento": counts(2, 0, 0), "capacidade": counts(3, 2, 1), "indicador": counts(2, 0, 1)},
            "macros": {
                "a": {"agrupamento": counts(1, 0, 0), "capacidade": counts(3, 2, 1), "indicador": counts(2, 0, 1)},
                "b": {"agrupamento": counts(1, 0, 0), "capacidade": counts(1, 1, 0), "indicador": counts(1, 0, 0)},
            },
        },
    }
    return foundation, classification


class CandidateQueueTest(unittest.TestCase):
    def test_uses_active_revisions_and_deduplicates_multiple_scopes(self):
        report = candidate_queue(*graph_snapshot(), scientific_class="capacidade")
        self.assertEqual(report["totais_na_selecao"], {"com_indicador_sem_atividade": 1, "sem_indicador_direto": 1})
        entry = report["com_indicador_sem_atividade"][0]
        self.assertEqual((entry["id"], entry["revisao"], entry["macrodominios"]), ("x", 2, ["a", "b"]))
        self.assertEqual(entry["indicadores"], [{"id": "i", "revisao": 1,
                                                "fontes_do_vinculo": ["fonte-vinculo"],
                                                "fontes_do_indicador": ["fonte-no"]}])
        self.assertEqual(report["sem_indicador_direto"][0]["id"], "z")
        self.assertEqual(report["contagens_por_classe"], {
            "com_indicador_sem_atividade": {"capacidade": 1},
            "sem_indicador_direto": {"capacidade": 1},
        })
        self.assertEqual(report["atribuicoes_por_macrodominio"], {
            "com_indicador_sem_atividade": {"a": 1, "b": 1},
            "sem_indicador_direto": {"a": 1},
        })

    def test_filters_after_reconciling_the_whole_foundation(self):
        foundation, classification = graph_snapshot()
        report = candidate_queue(foundation, classification, macro="b", scientific_class="capacidade")
        self.assertEqual(report["sem_indicador_direto"], [])
        self.assertEqual(report["com_indicador_sem_atividade"][0]["id"], "x")
        self.assertEqual(report["atribuicoes_por_macrodominio"], {
            "com_indicador_sem_atividade": {"b": 1}, "sem_indicador_direto": {},
        })
        foundation["scientific_coverage"]["macros"]["a"]["capacidade"]["with_activity"] = 0
        with self.assertRaisesRegex(ValueError, r"a/capacidade"):
            candidate_queue(foundation, classification, macro="b")

    def test_checks_version_and_snapshot_counts(self):
        foundation, classification = graph_snapshot()
        with self.assertRaisesRegex(ValueError, "Macrodomínio"):
            candidate_queue(foundation, classification, macro="outro")
        classification["nodes"]["x"]["revision"] = 1
        with self.assertRaisesRegex(ValueError, "nó vigente"):
            candidate_queue(foundation, classification)
        classification["nodes"]["x"]["revision"] = 2
        foundation["scientific_coverage"]["all"]["capacidade"]["catalogued"] = 4
        with self.assertRaisesRegex(ValueError, "all/capacidade"):
            candidate_queue(foundation, classification)

    def test_direct_protocol_on_indicator_preserves_the_record_for_review(self):
        report = candidate_queue(*graph_snapshot(), scientific_class="indicador")
        annotated = {entry["id"]: entry["com_atividade"] for entry in report["sem_indicador_direto"]}
        self.assertEqual(annotated, {"i": False, "j": True})


class IndicatorOverlapTest(unittest.TestCase):
    def test_groups_repeated_fields_without_merging_active_indicators(self):
        data, _ = graph_snapshot()
        nodes = {node["id"]: node for node in data["ontology"]["nodes"]}
        nodes["i"].update(definition="Proposta descritiva", operationalization="Registrar Ação")
        nodes["j"].update(definition="Proposta descritiva", operationalization=" registrar   ação ")
        nodes["antigo"].update(operationalization="Registrar ação")
        data["ontology"]["nodes"].append(nodes["j"] | {"version": 0})
        result = indicator_overlap(data)
        self.assertEqual(result["indicadores_vigentes_examinados"], 2)
        matches = result["repeticoes_textuais_para_revisao"]
        self.assertEqual(matches["rotulo"], [])
        self.assertEqual(len(matches["definicao"]), 1)
        first, second = matches["operacao"][0]
        self.assertEqual((first["id"], second["id"], second["revisao"]), ("i", "j", 1))
        self.assertEqual(first["alvos_vigentes"], [
            {"id": "x", "revisao": 2, "fontes_do_vinculo": ["fonte-vinculo"]},
        ])
        self.assertEqual(second["atividades_no_indicador"], ["roteiro-j"])
        self.assertEqual(second["texto"], " registrar   ação ")

    def test_normalizes_labels_only_with_the_same_live_target(self):
        data, _ = graph_snapshot()
        nodes = {node["id"]: node for node in data["ontology"]["nodes"]}
        nodes["i"]["label"] = "Ação—de escolha"
        nodes["j"]["label"] = " ACAO DE ESCOLHA "
        nodes["antigo"]["label"] = "Ação de escolha"
        self.assertEqual(indicator_overlap(data)["rotulos_normalizados_no_mesmo_alvo"], [])
        data["ontology"]["relations"].append({
            "from": {"id": "j", "version": 1}, "to": {"id": "x", "version": 2},
            "predicate": "operacionaliza", "source_ids": ["fonte-secundaria"],
        })
        report = indicator_overlap(data)
        match, = report["rotulos_normalizados_no_mesmo_alvo"]
        self.assertEqual((match["alvo"], match["revisao"], match["rotulo_normalizado"]), ("x", 2, "acao de escolha"))
        self.assertEqual([item["id"] for item in match["indicadores"]], ["i", "j"])
        self.assertEqual(report["repeticoes_textuais_para_revisao"]["rotulo"], [])
