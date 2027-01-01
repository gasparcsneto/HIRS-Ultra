import contextlib
import copy
import csv
import hashlib
import html
import io
import json
import tempfile
import unittest
from html.parser import HTMLParser
from pathlib import Path

from scripts import build_curriculum_matrix as mod

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "catalog"


def synthetic():
    primary = {
        "curriculum.json": [
            {
                "name": "Nó sintético",
                "practice": "Prática sintética que menciona candidato-a",
                "exercise": "Exercício sintético",
                "deliverable": "Entrega sintética",
            }
        ],
        "questionnaire.json": {
            "id": "questionario-sintetico",
            "version": "1.0.0",
            "instruction": "Instrução sintética",
            "items": [
                {"id": "item-1", "shapes": ["circulo", "triangulo", "circulo"], "options": [1, 2, 3]}
            ],
        },
        "curation.json": {
            "version": "1.0.0",
            "candidates": [
                {
                    "id": "candidato-a",
                    "name": "Candidato sintético A",
                    "construct_ids": ["construto-a", "construto-ausente"],
                    "protocol_ids": ["protocolo-a"],
                    "rights": "pendente",
                },
                {"id": "candidato-b", "name": "Candidato sintético B", "construct_ids": []},
            ],
        },
    }
    targets = {
        "ontology.json": {
            "schema_version": "1.0.0",
            "nodes": [
                {"id": "construto-a", "version": 1, "kind": "construto", "label": "Construto sintético"},
                {"id": "construto-a", "version": 2, "kind": "construto", "label": "Construto sintético revisado"},
                {"id": "outro", "version": 1, "kind": "construto", "label": "Outro"},
            ],
            "relations": [
                {"from": {"id": "construto-a", "version": 2}, "to": {"id": "outro", "version": 1}, "predicate": "parte_de"}
            ],
        },
        "registry.json": {
            "instruments": [{"id": "candidato-a", "construct_ids": ["construto-a"]}],
            "development_fixtures": [{"id": "questionario-sintetico", "version": "1.0.0"}],
        },
        "hmaa-protocols.json": {"activities": [{"id": "protocolo-a", "protocol": {"atlas_node": "construto-a"}}]},
        "skae-lineage.json": {
            "identities": {"identidade-a": {"label": "Identidade sintética"}},
            "records": {"candidato-a": {"canonical_id": "identidade-a", "relation": "edicao"}},
        },
    }
    return primary, targets


def write_catalog(directory, primary, targets):
    for name, data in {**primary, **targets}.items():
        (directory / name).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


def walk_keys(value):
    if isinstance(value, dict):
        for key, item in value.items():
            yield key
            yield from walk_keys(item)
    elif isinstance(value, list):
        for item in value:
            yield from walk_keys(item)


class Markup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []
        self.attrs = []

    def handle_starttag(self, tag, attrs):
        self.tags.append(tag)
        self.attrs.extend(attrs)


def load_file_matrix(directory):
    primary, targets = mod.load_inputs(directory)
    return mod.build_matrix(primary, targets)


class TestCurriculumMatrix(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.current = load_file_matrix(CATALOG)

    def setUp(self):
        self.primary, self.targets = synthetic()

    def build(self):
        return mod.build_matrix(self.primary, self.targets)

    @staticmethod
    def entry(matrix, key):
        return next(e for e in matrix["entries"] if e["entry"] == key)

    def test_current_catalog_counts_and_declared_references(self):
        m = self.current
        read = lambda name: json.loads((CATALOG / name).read_text(encoding="utf-8"))
        curriculum = read("curriculum.json")
        questionnaire = read("questionnaire.json")
        candidates = read("curation.json")["candidates"]
        self.assertEqual(m["schema"], "hirs-ultra.catalog.curriculum-matrix/v1")
        self.assertEqual(m["version"], "1.0.0")
        s = m["summary"]
        self.assertEqual(s["curriculum_entries"], len(curriculum))
        self.assertEqual(s["questionnaire_items"], len(questionnaire["items"]))
        self.assertEqual(s["curation_candidates"], len(candidates))
        self.assertEqual(s["entries_total"], len(curriculum) + 1 + len(questionnaire["items"]) + len(candidates))
        self.assertEqual(s["curation_construct_references"], sum(len(c["construct_ids"]) for c in candidates))
        self.assertEqual(s["curation_distinct_constructs"], len({x for c in candidates for x in c["construct_ids"]}))

        expected_files = ["ontology.json", "registry.json", "hmaa-protocols.json"] + sorted(
            p.name for p in CATALOG.glob("skae-*.json")
        )
        self.assertEqual([t["catalog_file"] for t in m["targets"]], [f"catalog/{n}" for n in expected_files])
        self.assertEqual(
            [x["catalog_file"] for x in m["source_catalogs"]],
            [f"catalog/{n}" for n in ["curriculum.json", "questionnaire.json", "curation.json", *expected_files]],
        )
        for source in m["source_catalogs"]:
            name = Path(source["catalog_file"]).name
            self.assertEqual(source["sanitized_canonical_sha256"], mod.sha256_canonical(mod.strip_private(read(name))))

        for i, c in enumerate(candidates):
            refs = self.entry(m, f"curation.json:$.candidates[{i}]")["cross_references"]["catalog/ontology.json"]
            if c["construct_ids"]:
                self.assertEqual(
                    [r["reference_id"] for r in refs if r["source_field"] == "construct_ids"],
                    list(dict.fromkeys(c["construct_ids"])),
                )
            elif isinstance(refs, list):
                self.assertFalse(any(r["source_field"] == "construct_ids" for r in refs))
            else:
                self.assertEqual(refs, "não declarado")

        for i, c in enumerate(curriculum):
            entry = self.entry(m, f"curriculum.json:$[{i}]")
            self.assertEqual(entry["fields"]["name"], c["name"])
            if not any(k in c for k in ("id", *mod.TYPED_REFERENCES)):
                self.assertEqual(entry["link_status"], "não declarado")
                self.assertTrue(all(v == "não declarado" for v in entry["cross_references"].values()))

    def test_canonical_json_determinism_and_digest(self):
        original_primary = copy.deepcopy(self.primary)
        original_targets = copy.deepcopy(self.targets)
        m = self.build()
        self.assertEqual(self.primary, original_primary)
        self.assertEqual(self.targets, original_targets)

        def reverse(value):
            if isinstance(value, dict):
                return {k: reverse(value[k]) for k in reversed(list(value))}
            if isinstance(value, list):
                return [reverse(v) for v in value]
            return value

        again = mod.build_matrix(reverse(self.primary), reverse(self.targets))
        self.assertEqual(mod.canonical_json(m), mod.canonical_json(again))
        base = {k: v for k, v in m.items() if k != "matrix_sha256"}
        encoded = json.dumps(base, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
        self.assertEqual(m["matrix_sha256"], hashlib.sha256(encoded).hexdigest())
        self.assertTrue(mod.verify_digest(m))
        changed = copy.deepcopy(m)
        changed["summary"]["entries_total"] += 1
        self.assertFalse(mod.verify_digest(changed))
        self.primary["curriculum.json"][0]["name"] = "Outro nome sintético"
        self.assertNotEqual(self.build()["matrix_sha256"], m["matrix_sha256"])

    def test_only_declared_links_and_unresolved_references(self):
        m = self.build()
        s = m["summary"]
        self.assertEqual(s["entries_total"], 5)
        self.assertEqual(s["questionnaire_shape_occurrences"], 3)
        self.assertEqual(s["questionnaire_shapes_by_value"], {"circulo": 2, "triangulo": 1})
        self.assertEqual(s["questionnaire_options_total"], 3)
        self.assertEqual(s["curation_candidates_without_constructs"], 1)

        for key in (
            "curriculum.json:$[0]",
            "questionnaire.json:$.items[0]",
            "curation.json:$.candidates[1]",
        ):
            entry = self.entry(m, key)
            self.assertEqual(entry["link_status"], "não declarado")
            self.assertEqual(entry["linked_catalogs"], "não declarado")
            self.assertEqual(set(entry["cross_references"].values()), {"não declarado"})
        self.assertEqual(s["entries_without_declared_links"], 3)

        q = self.entry(m, "questionnaire.json:$")["cross_references"]
        self.assertEqual(q["catalog/registry.json"][0]["matches"][0]["collection"], "development_fixtures")

        a = self.entry(m, "curation.json:$.candidates[0]")["cross_references"]
        ontology = a["catalog/ontology.json"]
        self.assertEqual([x["version"] for x in ontology[0]["matches"]], [1, 2])
        self.assertEqual(ontology[0]["ontology_relations"][0]["predicate"], "parte_de")
        self.assertEqual(ontology[1]["status"], "não encontrado")
        self.assertEqual(ontology[1]["matches"], [])
        self.assertEqual(a["catalog/hmaa-protocols.json"][0]["reference_id"], "protocolo-a")
        self.assertEqual(a["catalog/skae-lineage.json"][0]["matches"][0]["canonical_id"], "identidade-a")
        self.assertEqual(
            m["unresolved_references"],
            [{
                "entry": "curation.json:$.candidates[0]",
                "source_field": "construct_ids",
                "reference_id": "construto-ausente",
                "target_catalogs": ["catalog/ontology.json"],
            }],
        )

        self.primary["curation.json"]["candidates"][1]["skae_ids"] = ["skae-ausente"]
        self.primary["curation.json"]["candidates"][1]["id"] = "candidato-a"
        again = self.build()
        self.assertEqual(again["summary"]["unresolved_references"], 2)
        self.assertEqual(
            again["summary"]["duplicate_ids"],
            [{"kind": "curation", "id": "candidato-a", "count": 2}],
        )
        self.assertEqual(self.entry(again, "curation.json:$.candidates[1]")["link_status"], "declarado")

    def test_private_fields_are_structurally_excluded(self):
        sentinels = ["SENTINELA_FAIXA_B_NARRATIVA_8f31", "SENTINELA_FAIXA_B_ALIAS_9c72"]

        def inject(value):
            if isinstance(value, dict):
                for child in list(value.values()):
                    inject(child)
                value["personal_entries"] = [{"narrative": sentinels[0]}]
                value["personal_profile"] = {"alias": sentinels[1]}
                value["narrative"] = sentinels[0]
                value["alias"] = sentinels[1]
                value["personal_entries.narrative"] = sentinels[0]
                value["personal_profile.alias"] = sentinels[1]
            elif isinstance(value, list):
                for child in value:
                    inject(child)

        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            baseline = self.build()
            write_catalog(directory, self.primary, self.targets)
            self.assertEqual(load_file_matrix(directory), baseline)

            inject(self.primary)
            inject(self.targets)
            write_catalog(directory, self.primary, self.targets)
            polluted = load_file_matrix(directory)
            paths = [directory / "out.json", directory / "out.csv", directory / "out.html"]
            rc = mod.main([
                "--catalog-dir", str(directory),
                "--output-json", str(paths[0]),
                "--output-csv", str(paths[1]),
                "--output-html", str(paths[2]),
            ])
            self.assertEqual(rc, 0)
            blobs = [
                mod.canonical_json(polluted),
                mod.canonical_json(self.build()),
                mod.render_csv(polluted),
                mod.render_html(polluted),
                *[p.read_text(encoding="utf-8-sig") for p in paths],
            ]
            for blob in blobs:
                for sentinel in sentinels:
                    self.assertNotIn(sentinel, blob)
            self.assertEqual(polluted, baseline)
            self.assertEqual(polluted["private_fields_excluded"], ["personal_entries.narrative", "personal_profile.alias"])
            self.assertFalse(set(walk_keys(polluted)) & {"narrative", "alias", "personal_entries", "personal_profile"})

            # Um campo exportável que contenha um objeto pessoal é rejeitado sem expor seu conteúdo.
            clean_primary, clean_targets = synthetic()
            clean_primary["curriculum.json"][0]["name"] = {"personal_entries": {"narrative": sentinels[0]}}
            write_catalog(directory, clean_primary, clean_targets)
            errors = io.StringIO()
            with contextlib.redirect_stderr(errors):
                rc = mod.main(["--catalog-dir", str(directory), "--output-json", str(directory / "rejected.json")])
            self.assertEqual(rc, 2)
            self.assertNotIn(sentinels[0], errors.getvalue())
            self.assertFalse((directory / "rejected.json").exists())

    def test_exports_escape_content_and_abstain(self):
        payload = '<script>alert(1)</script><img src="https://example.invalid" data-x="x">'
        self.primary["curriculum.json"][0]["name"] = payload
        self.primary["curriculum.json"][0]["practice"] = '=HYPERLINK("https://example.invalid")'
        self.primary["curation.json"]["candidates"][0]["name"] = "=1+1"
        m = self.build()
        self.assertEqual(
            m["inference"],
            {"joint_inference": "abstenção", "causal_inference": "abstenção", "clinical_inference": "abstenção"},
        )
        self.assertIn("Abstém-se de inferência", m["abstention_statement"])

        csv_text = mod.render_csv(m)
        self.assertTrue(csv_text.startswith("\ufeffentry,"))
        rows = list(csv.DictReader(io.StringIO(csv_text.lstrip("\ufeff"))))
        expected_rows = sum(
            len(refs) if isinstance(refs, list) else 1
            for entry in m["entries"]
            for refs in entry["cross_references"].values()
        )
        self.assertEqual(len(rows), expected_rows)
        self.assertTrue(any(r["name"] == "'=1+1" for r in rows))
        self.assertTrue(any(r["entry_link_status"] == "não declarado" for r in rows))
        for row in rows:
            self.assertEqual(row["matrix_sha256"], m["matrix_sha256"])
            self.assertEqual(row["abstention_statement"], m["abstention_statement"])

        page = mod.render_html(m)
        self.assertTrue(page.startswith("<!doctype html>"))
        self.assertIn(m["matrix_sha256"], page)
        self.assertIn(html.escape(payload, quote=True), page)
        self.assertIn("Abstém-se de inferência", page)
        self.assertIn("@media print", page)
        self.assertNotIn("<script", page.lower())
        self.assertNotIn("style=", page.lower())
        parser = Markup()
        parser.feed(page)
        self.assertFalse(set(parser.tags) & {"script", "link", "img", "iframe", "object", "embed"})
        self.assertFalse(any(name in {"style", "src", "href"} or name.startswith("on") for name, _ in parser.attrs))

    def test_cli_canonical_output_and_input_protection(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            write_catalog(directory, self.primary, self.targets)
            before = {p.name: p.read_bytes() for p in directory.iterdir()}
            stdout = io.StringIO()
            with contextlib.redirect_stdout(stdout):
                self.assertEqual(mod.main(["--catalog-dir", str(directory)]), 0)
            m = self.build()
            self.assertEqual(stdout.getvalue(), mod.canonical_json(m) + "\n")

            j = directory / "matrix.json"
            c = directory / "matrix.csv"
            h = directory / "matrix.html"
            self.assertEqual(mod.main([
                "--catalog-dir", str(directory),
                "--output-json", str(j), "--output-csv", str(c), "--output-html", str(h),
            ]), 0)
            self.assertEqual(j.read_bytes(), (mod.canonical_json(m) + "\n").encode("utf-8"))
            self.assertEqual(c.read_bytes(), mod.render_csv(m).encode("utf-8"))
            self.assertEqual(h.read_text(encoding="utf-8"), mod.render_html(m))

            for args in (
                ["--output-json", str(directory / "curriculum.json")],
                ["--output-html", str(directory / "skae-lineage.json")],
                ["--output-json", str(j), "--output-csv", str(j)],
            ):
                with contextlib.redirect_stderr(io.StringIO()):
                    self.assertEqual(mod.main(["--catalog-dir", str(directory), *args]), 2)
            for name, data in before.items():
                self.assertEqual((directory / name).read_bytes(), data)

            (directory / "ontology.json").unlink()
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(mod.main(["--catalog-dir", str(directory)]), 2)

    def test_invalid_structures_are_rejected(self):
        cases = []
        p, t = synthetic()
        p["curriculum.json"] = {}
        cases.append((p, t))
        p, t = synthetic()
        p["curation.json"]["candidates"][0]["construct_ids"] = "construto-a"
        cases.append((p, t))
        p, t = synthetic()
        p["questionnaire.json"]["items"][0]["shapes"] = [{"x": 1}]
        cases.append((p, t))
        p, t = synthetic()
        t["registry.json"] = []
        cases.append((p, t))
        p, t = synthetic()
        t["outro.json"] = {}
        cases.append((p, t))
        for p, t in cases:
            with self.subTest():
                with self.assertRaises(ValueError):
                    mod.build_matrix(p, t)

        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            write_catalog(directory, self.primary, self.targets)
            for raw in ('{"a": 1, "a": 2}', "[NaN]", "{invalido"):
                (directory / "curriculum.json").write_text(raw, encoding="utf-8")
                with self.assertRaises(ValueError):
                    mod.load_inputs(directory)



class CurriculumMatrixOfflineVerificationTests(unittest.TestCase):
    """Lote Accelerated 12: verificação offline de curriculum-matrix/v1."""

    def _write(self, directory: Path, payload) -> Path:
        path = directory / "matriz.json"
        text = payload if isinstance(payload, str) else json.dumps(payload, ensure_ascii=False)
        path.write_text(text, encoding="utf-8")
        return path

    def _verify(self, *args: str) -> tuple[int, str]:
        stdout = io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(io.StringIO()):
            rc = mod.main(list(args))
        return rc, stdout.getvalue()

    def test_valid_matrix_is_accepted_and_matches_current_catalogs(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "matriz.json"
            self.assertEqual(mod.main(["--output-json", str(path)]), 0)
            rc, out = self._verify("--verify", str(path))
            self.assertEqual(rc, 0)
            result = json.loads(out)
            self.assertTrue(result["valid"])
            self.assertTrue(result["hash_match"])
            self.assertEqual(result["detected_schema"], mod.SCHEMA_ID)
            self.assertEqual(result["declared_matrix_sha256"], result["recomputed_matrix_sha256"])
            self.assertNotIn("matches_current_catalogs", result)
            rc, out = self._verify("--verify", str(path), "--expect-current-catalogs")
            self.assertEqual(rc, 0)
            self.assertTrue(json.loads(out)["matches_current_catalogs"])

    def test_tampered_matrix_is_rejected(self):
        matrix = mod.build_matrix(*mod.load_inputs(CATALOG))
        tampered = copy.deepcopy(matrix)
        tampered["summary"]["entries_total"] += 1
        with tempfile.TemporaryDirectory() as tmp:
            path = self._write(Path(tmp), tampered)
            rc, out = self._verify("--verify", str(path))
            self.assertEqual(rc, 1)
            result = json.loads(out)
            self.assertFalse(result["valid"])
            self.assertFalse(result["hash_match"])

    def test_rehashed_matrix_from_other_content_fails_current_catalog_check(self):
        matrix = mod.build_matrix(*mod.load_inputs(CATALOG))
        changed = copy.deepcopy(matrix)
        changed["summary"]["entries_total"] += 1
        changed["matrix_sha256"] = mod.sha256_canonical({k: v for k, v in changed.items() if k != "matrix_sha256"})
        with tempfile.TemporaryDirectory() as tmp:
            path = self._write(Path(tmp), changed)
            rc, out = self._verify("--verify", str(path))
            self.assertEqual(rc, 0)
            self.assertTrue(json.loads(out)["hash_match"])
            rc, out = self._verify("--verify", str(path), "--expect-current-catalogs")
            self.assertEqual(rc, 1)
            self.assertFalse(json.loads(out)["matches_current_catalogs"])

    def test_schema_privacy_and_abstention_are_checked(self):
        matrix = mod.build_matrix(*mod.load_inputs(CATALOG))

        def rehash(payload):
            payload["matrix_sha256"] = mod.sha256_canonical({k: v for k, v in payload.items() if k != "matrix_sha256"})
            return payload

        wrong_schema = rehash({**copy.deepcopy(matrix), "schema": "hirs-ultra.catalog.unified-matrix-summary/v1"})
        no_abstention = rehash({**copy.deepcopy(matrix), "abstention_statement": ""})
        no_privacy = rehash({**copy.deepcopy(matrix), "private_fields_excluded": []})
        with_private = copy.deepcopy(matrix)
        with_private["entries"][0]["fields"]["alias"] = "sentinela"
        rehash(with_private)
        with tempfile.TemporaryDirectory() as tmp:
            for payload in (wrong_schema, no_abstention, no_privacy, with_private, [1, 2]):
                with self.subTest():
                    path = self._write(Path(tmp), payload)
                    rc, out = self._verify("--verify", str(path))
                    self.assertEqual(rc, 1)
                    self.assertFalse(json.loads(out)["valid"])

    def test_usage_errors_return_exit_code_2(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            rc, _ = self._verify("--verify", str(directory / "ausente.json"))
            self.assertEqual(rc, 2)
            bad = self._write(directory, "{nao json")
            rc, _ = self._verify("--verify", str(bad))
            self.assertEqual(rc, 2)
            dup = self._write(directory, '{"schema": "a", "schema": "b"}')
            rc, _ = self._verify("--verify", str(dup))
            self.assertEqual(rc, 2)
            rc, _ = self._verify("--expect-current-catalogs")
            self.assertEqual(rc, 2)
            good = directory / "ok.json"
            self.assertEqual(mod.main(["--output-json", str(good)]), 0)
            rc, _ = self._verify("--verify", str(good), "--output-json", str(directory / "x.json"))
            self.assertEqual(rc, 2)
            self.assertFalse((directory / "x.json").exists())


if __name__ == "__main__":
    unittest.main()
