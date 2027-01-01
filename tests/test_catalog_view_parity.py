"""Paridade das contagens descritivas das visões de catálogo com os catálogos de origem (Lote Accelerated 16).

Deriva diretamente dos catálogos, sem usar os geradores das matrizes:
- a distribuição dos nós do cruzamento unificado por macrodomínio e categoria de cobertura observada;
- as contagens de protocolos HMAA, registros SKAE e famílias canônicas SKAE;
- as entradas de currículo declaradas.

Confere que o resumo da CLI (unified-matrix-summary/v1 e /v2) declara essas contagens e que o código do
navegador que monta o cruzamento (web/src/unified-matrix-reports.ts) usa as mesmas fontes de registros SKAE
e a mesma regra de macrodomínio primário. A conferência da tela renderizada fica no E2E
web/e2e/unified-matrix-distribution-parity.spec.ts.

Estritamente descritivo: apenas contagens de vínculos declarados, sem inferência conjunta ou clínica.
"""
from __future__ import annotations

import json
import re
import unittest
from pathlib import Path

from scripts import build_unified_catalog_matrix as um

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "catalog"
CATEGORIES = ("protocolo_e_skae", "apenas_protocolo", "apenas_skae")


def _load(name: str):
    return json.loads((CATALOG / name).read_text(encoding="utf-8"))


def derive_from_catalogs() -> dict:
    ontology = _load("ontology.json")
    latest: dict[str, dict] = {}
    for node in ontology.get("nodes", []):
        prev = latest.get(node["id"])
        if prev is None or node.get("version", 0) > prev.get("version", 0):
            latest[node["id"]] = node
    parents: dict[str, set[str]] = {}
    for rel in ontology.get("relations", []):
        if rel.get("predicate") == "parte_de":
            parents.setdefault(rel["from"]["id"], set()).add(rel["to"]["id"])

    def primary_macro(node_id: str) -> str:
        # Todos os macrodomínios ancestrais por "parte_de" (o próprio nó incluído); o primário é o
        # primeiro em ordem lexicográfica de id, ou "sem_macrodominio" quando não há ancestral.
        visited: set[str] = set()
        stack = [node_id]
        while stack:
            cur = stack.pop()
            if cur in visited:
                continue
            visited.add(cur)
            stack.extend(parents.get(cur, ()))
        macros = sorted(n for n in visited if latest.get(n, {}).get("kind") == "macrodominio")
        return macros[0] if macros else "sem_macrodominio"

    protocols = _load("hmaa-protocols.json").get("activities", [])
    protocols_by_node: dict[str, set[str]] = {}
    for act in protocols:
        for nid in (act.get("scope"), (act.get("protocol") or {}).get("atlas_node")):
            if isinstance(nid, str) and nid:
                protocols_by_node.setdefault(nid, set()).add(act["id"])

    index: dict[str, dict] = {}
    for name in ("skae-instruments.json", "skae-ota.json", "skae-expansion.json"):
        for item in _load(name).get("candidates", []):
            index.setdefault(item["id"], item)
    for item in _load("registry.json").get("instruments", []):
        index.setdefault(item["id"], item)
    for item in _load("sire.json").get("candidates", []):
        index.setdefault(item["id"], item)
    lineage = _load("skae-lineage.json")
    record_ids = set(index) | set(lineage.get("records", {}).keys())

    skae_by_node: dict[str, set[str]] = {}
    for rid, item in index.items():
        for nid in set(item.get("construct_ids") or []):
            if nid:
                skae_by_node.setdefault(nid, set()).add(rid)

    rows = []
    for nid in sorted(set(protocols_by_node) | set(skae_by_node)):
        has_p = bool(protocols_by_node.get(nid))
        has_s = bool(skae_by_node.get(nid))
        category = "protocolo_e_skae" if has_p and has_s else "apenas_protocolo" if has_p else "apenas_skae"
        macro = primary_macro(nid)
        label = latest.get(macro, {}).get("label") or ("Sem macrodomínio" if macro == "sem_macrodominio" else macro)
        rows.append({"node_id": nid, "macrodominio_id": macro, "macrodominio_label": label, "coverage_category": category})

    distribution: dict[str, dict[str, int]] = {}
    totals = {c: 0 for c in CATEGORIES}
    for r in rows:
        d = distribution.setdefault(r["macrodominio_id"], {c: 0 for c in CATEGORIES} | {"total": 0, "label": r["macrodominio_label"]})
        d[r["coverage_category"]] += 1
        d["total"] += 1
        totals[r["coverage_category"]] += 1

    curriculum = _load("curriculum.json")
    return {
        "rows": rows,
        "distribution": distribution,
        "totals": totals,
        "nodes": len(rows),
        "protocol_count": len(protocols),
        "skae_records_total": len(record_ids),
        "skae_canonical_families_total": len(lineage.get("identities", {})),
        "curriculum_entries": len(curriculum) if isinstance(curriculum, list) else None,
    }


def summarize_cli_rows(crosswalk: list[dict]) -> dict[str, dict[str, int]]:
    out: dict[str, dict[str, int]] = {}
    for r in crosswalk:
        d = out.setdefault(r["macrodominio_id"], {c: 0 for c in CATEGORIES} | {"total": 0})
        d[r["coverage_category"]] += 1
        d["total"] += 1
    return out


class CatalogViewParityTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.derived = derive_from_catalogs()
        cls.v1, _ = um.build_unified_summary(ROOT)
        cls.v2, _ = um.build_unified_summary_v2(ROOT)

    def test_distribuicao_por_macrodominio_da_cli_coincide_com_os_catalogos(self):
        d = self.derived
        expected = {k: {c: v[c] for c in (*CATEGORIES, "total")} for k, v in d["distribution"].items()}
        for payload in (self.v1, self.v2):
            got = summarize_cli_rows(payload["construct_crosswalk"])
            self.assertEqual(got, expected)
            cli_rows = {r["node_id"]: r for r in payload["construct_crosswalk"]}
            for r in d["rows"]:
                self.assertEqual(cli_rows[r["node_id"]]["macrodominio_id"], r["macrodominio_id"], r["node_id"])
                if r["macrodominio_id"] != "sem_macrodominio":
                    self.assertEqual(cli_rows[r["node_id"]]["macrodominio_label"], r["macrodominio_label"], r["node_id"])

    def test_totais_por_categoria_e_kpis_coincidem_com_os_catalogos(self):
        d = self.derived
        for payload in (self.v1, self.v2):
            s = payload["summary"]
            self.assertEqual(s["ontology_nodes_in_crosswalk"], d["nodes"])
            self.assertEqual(s["nodes_with_protocol_and_skae"], d["totals"]["protocolo_e_skae"])
            self.assertEqual(s["nodes_protocol_only"], d["totals"]["apenas_protocolo"])
            self.assertEqual(s["nodes_skae_only"], d["totals"]["apenas_skae"])
            self.assertEqual(sum(v["total"] for v in d["distribution"].values()), d["nodes"])
            self.assertEqual(s["protocol_count"], d["protocol_count"])
            self.assertEqual(s["skae_records_total"], d["skae_records_total"])
            self.assertEqual(s["skae_canonical_families_total"], d["skae_canonical_families_total"])

    def test_contagens_da_edicao_atual_fixadas(self):
        d = self.derived
        self.assertEqual(d["nodes"], 1120)
        self.assertEqual(d["totals"], {"protocolo_e_skae": 16, "apenas_protocolo": 952, "apenas_skae": 152})
        self.assertEqual(len(d["distribution"]), 51)
        self.assertEqual(d["distribution"]["sem_macrodominio"]["total"], 694)
        self.assertEqual(d["protocol_count"], 701)
        self.assertEqual(d["skae_records_total"], 285)
        self.assertEqual(d["skae_canonical_families_total"], 226)
        self.assertEqual(d["curriculum_entries"], 7)
        # Rótulo: a CLI grava o próprio id "sem_macrodominio"; o explorador usa "Sem macrodomínio".
        cli_labels = {r["macrodominio_label"] for r in self.v1["construct_crosswalk"] if r["macrodominio_id"] == "sem_macrodominio"}
        self.assertEqual(cli_labels, {"sem_macrodominio"})
        self.assertEqual(d["distribution"]["sem_macrodominio"]["label"], "Sem macrodomínio")
        self.assertEqual(self.v2["summary"]["curriculum_matrix_counts"]["curriculum_entries"], d["curriculum_entries"])

    def test_navegador_usa_as_mesmas_fontes_e_regra_de_macrodominio(self):
        src = (ROOT / "web" / "src" / "unified-matrix-reports.ts").read_text(encoding="utf-8")
        for source in (
            "foundation.skae.candidates",
            "foundation.skae_ota.candidates",
            "foundation.skae_expansion.candidates",
            "foundation.registry.instruments",
            "foundation.skae_lineage?.records",
        ):
            self.assertIn(source, src, source)
        # Macrodomínio primário: ancestrais "parte_de" com kind macrodominio, ordenados, primeiro id.
        self.assertRegex(src, r"rel\.predicate === 'parte_de'")
        self.assertRegex(src, r"meta\?\.kind === 'macrodominio'")
        self.assertRegex(src, r"found\.sort\(\)")
        self.assertRegex(src, r"found\[0\] \?\? 'sem_macrodominio'")
        explorer = (ROOT / "web" / "src" / "unified-matrix-explorer.tsx").read_text(encoding="utf-8")
        self.assertIn("summarizeCrosswalkByMacrodomain(rows)", explorer)
        self.assertIn("foundation.curriculum.length", explorer)


if __name__ == "__main__":
    unittest.main()
