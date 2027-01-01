"""Paridade de contagem do cruzamento unificado derivada diretamente dos catálogos (Lote Accelerated 15).

Reconstrói, sem usar o gerador da matriz unificada, o conjunto de nós ontológicos do cruzamento
a partir dos catálogos de origem e confere que o resumo `unified-matrix-summary/v1` e `/v2`
declaram exatamente essas contagens. Também fixa que os instrumentos de `catalog/registry.json`
fazem parte do universo de registros SKAE da matriz de linhagem (causa da divergência corrigida
no explorador `#matriz-unificada`, que antes os omitia).

Estritamente descritivo: apenas contagens de vínculos declarados, sem inferência conjunta ou clínica.
"""
from __future__ import annotations

import json
import unittest
from pathlib import Path

from scripts import build_unified_catalog_matrix as um

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "catalog"


def _load(name: str) -> dict:
    return json.loads((CATALOG / name).read_text(encoding="utf-8"))


def derive_crosswalk_from_catalogs() -> dict:
    """Deriva nós e categorias de cobertura diretamente dos catálogos de origem."""
    protocols_by_node: dict[str, set[str]] = {}
    for act in _load("hmaa-protocols.json").get("activities", []):
        targets = [act.get("scope"), (act.get("protocol") or {}).get("atlas_node")]
        for nid in targets:
            if isinstance(nid, str) and nid:
                protocols_by_node.setdefault(nid, set()).add(act["id"])

    # Universo de registros SKAE da matriz de linhagem: candidatos SKAE, OTA e expansão,
    # instrumentos do registro principal, candidatos SIRE e ids presentes apenas na linhagem.
    index: dict[str, dict] = {}
    for name in ("skae-instruments.json", "skae-ota.json", "skae-expansion.json"):
        for item in _load(name).get("candidates", []):
            index.setdefault(item["id"], item)
    for item in _load("registry.json").get("instruments", []):
        index.setdefault(item["id"], item)
    for item in _load("sire.json").get("candidates", []):
        index.setdefault(item["id"], item)
    lineage_ids = set(_load("skae-lineage.json").get("records", {}).keys())
    record_ids = set(index) | lineage_ids

    skae_by_node: dict[str, set[str]] = {}
    for rid, item in index.items():
        for nid in set(item.get("construct_ids") or []):
            if nid:
                skae_by_node.setdefault(nid, set()).add(rid)

    nodes = set(protocols_by_node) | set(skae_by_node)
    both = {n for n in nodes if protocols_by_node.get(n) and skae_by_node.get(n)}
    protocol_only = {n for n in nodes if protocols_by_node.get(n) and not skae_by_node.get(n)}
    skae_only = {n for n in nodes if skae_by_node.get(n) and not protocols_by_node.get(n)}
    return {
        "record_ids": record_ids,
        "index": index,
        "protocols_by_node": protocols_by_node,
        "skae_by_node": skae_by_node,
        "nodes": nodes,
        "both": both,
        "protocol_only": protocol_only,
        "skae_only": skae_only,
    }


class UnifiedCrosswalkCatalogParityTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.derived = derive_crosswalk_from_catalogs()
        cls.v1, _ = um.build_unified_summary(ROOT)
        cls.v2, _ = um.build_unified_summary_v2(ROOT)

    def test_resumo_v1_e_v2_coincidem_com_a_derivacao_dos_catalogos(self):
        d = self.derived
        for payload in (self.v1, self.v2):
            s = payload["summary"]
            self.assertEqual(s["ontology_nodes_in_crosswalk"], len(d["nodes"]))
            self.assertEqual(s["nodes_with_protocol_and_skae"], len(d["both"]))
            self.assertEqual(s["nodes_protocol_only"], len(d["protocol_only"]))
            self.assertEqual(s["nodes_skae_only"], len(d["skae_only"]))
            self.assertEqual(s["skae_records_total"], len(d["record_ids"]))
            rows = {r["node_id"]: r for r in payload["construct_crosswalk"]}
            self.assertEqual(set(rows), d["nodes"])
            for nid, row in rows.items():
                self.assertEqual(row["protocol_count"], len(d["protocols_by_node"].get(nid, ())), nid)
                self.assertEqual(row["skae_record_count"], len(d["skae_by_node"].get(nid, ())), nid)

    def test_contagens_da_edicao_atual_fixadas(self):
        s = self.v1["summary"]
        self.assertEqual(s["ontology_nodes_in_crosswalk"], 1120)
        self.assertEqual(s["nodes_with_protocol_and_skae"], 16)
        self.assertEqual(s["nodes_protocol_only"], 952)
        self.assertEqual(s["nodes_skae_only"], 152)
        self.assertEqual(s["skae_records_total"], 285)

    def test_instrumentos_do_registro_principal_pertencem_ao_universo_skae(self):
        d = self.derived
        registry_ids = {item["id"] for item in _load("registry.json").get("instruments", [])}
        self.assertTrue(registry_ids)
        self.assertTrue(registry_ids <= d["record_ids"])
        # O WHO-5 do registro principal é o único registro que vincula "bem-estar-mental".
        self.assertIn("who-5-oms-2024-pt", registry_ids)
        self.assertEqual(d["skae_by_node"].get("bem-estar-mental"), {"who-5-oms-2024-pt"})
        self.assertIn("bem-estar-mental", d["skae_only"])
        # Sem os instrumentos do registro, o cruzamento perderia exatamente esse nó.
        candidate_ids = set()
        for name in ("skae-instruments.json", "skae-ota.json", "skae-expansion.json"):
            candidate_ids |= {c["id"] for c in _load(name).get("candidates", [])}
        nodes_without_registry = set(d["protocols_by_node"]) | {
            n for n, recs in d["skae_by_node"].items() if recs & candidate_ids
        }
        self.assertEqual(d["nodes"] - nodes_without_registry, {"bem-estar-mental"})
        self.assertEqual(len(nodes_without_registry), 1119)


if __name__ == "__main__":
    unittest.main()
