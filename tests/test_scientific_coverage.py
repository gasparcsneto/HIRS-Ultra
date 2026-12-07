import unittest

from scripts.audit_scientific_coverage import gaps, rows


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
