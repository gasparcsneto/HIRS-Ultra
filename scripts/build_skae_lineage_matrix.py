#!/usr/bin/env python3
"""Gerador determinístico de matriz parametrizada de linhagem e instrumentos SKAE.

Deriva exclusivamente de catálogos já existentes (catalog/skae-lineage.json,
catalog/skae-instruments.json, catalog/skae-ota.json, catalog/skae-expansion.json,
catalog/registry.json, catalog/sire.json e catalog/ontology.json), sem inventar
instrumentos, linhagens, referências ou inferências.
Saídas estritamente descritivas (contagens inteiras, famílias canônicas e digests SHA-256).
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import html
import io
import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_ID = "hirs-ultra.catalog.skae-lineage-matrix/v1"
SCHEMA_VERSION = "1.0.0"
PRIVATE_FIELDS_EXCLUDED = [
    "personal_entries.narrative",
    "personal_profile.alias",
]
ABSTENTION_STATEMENT = (
    "Matriz estritamente descritiva gerada de forma determinística a partir dos catálogos "
    "existentes (skae-lineage.json, skae-instruments.json, skae-ota.json, skae-expansion.json, "
    "registry.json, sire.json e ontology.json). Contém apenas metadados bibliográficos, "
    "agrupamentos de linhagem documental e contagens inteiras; não equivale a validação "
    "psicométrica, equivalência entre edições, autorização de uso clínico, ranking ou "
    "recomendação de instrumento."
)

RELATION_LABELS: dict[str, str] = {
    "edicao": "Edição",
    "traducao": "Tradução",
    "implementacao": "Implementação",
    "forma_curta": "Forma curta",
    "traducao_de_forma_curta": "Tradução de forma curta",
    "forma_longa": "Forma longa",
    "adaptacao_populacional": "Adaptação populacional",
    "biblioteca": "Biblioteca",
    "familia": "Família",
    "versao": "Versão",
    "dossie": "Dossiê",
}

SOURCE_CATALOG_LABELS: dict[str, str] = {
    "skae": "SKAE (IPIP e base)",
    "skae_ota": "Open Test Archive (OTA)",
    "skae_expansion": "Expansão SKAE",
    "registry": "Registro principal",
    "sire": "Fila SIRE",
}


def canonical_json(payload: Any) -> str:
    return json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def sha256_canonical(payload: Any) -> str:
    return hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


def load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def load_latest_nodes(ontology: dict[str, Any]) -> dict[str, dict[str, Any]]:
    latest: dict[str, dict[str, Any]] = {}
    for node in ontology.get("nodes", []):
        node_id = node["id"]
        prev = latest.get(node_id)
        if prev is None or int(node.get("version", 0)) > int(prev.get("version", 0)):
            latest[node_id] = node
    return latest


def collect_records(
    *,
    skae: dict[str, Any],
    skae_ota: dict[str, Any],
    skae_expansion: dict[str, Any],
    registry: dict[str, Any],
    sire: dict[str, Any],
    lineage: dict[str, Any],
    ontology: dict[str, Any],
) -> list[dict[str, Any]]:
    latest_nodes = load_latest_nodes(ontology)
    identities: dict[str, dict[str, Any]] = lineage.get("identities", {})
    lineage_records: dict[str, dict[str, Any]] = lineage.get("records", {})

    catalog_index: dict[str, tuple[str, dict[str, Any]]] = {}
    for item in skae.get("candidates", []):
        catalog_index[item["id"]] = ("skae", item)
    for item in skae_ota.get("candidates", []):
        catalog_index.setdefault(item["id"], ("skae_ota", item))
    for item in skae_expansion.get("candidates", []):
        catalog_index.setdefault(item["id"], ("skae_expansion", item))
    for item in registry.get("instruments", []):
        catalog_index.setdefault(item["id"], ("registry", item))
    for item in sire.get("candidates", []):
        catalog_index.setdefault(item["id"], ("sire", item))

    all_ids = sorted(set(catalog_index.keys()) | set(lineage_records.keys()))
    rows: list[dict[str, Any]] = []
    for record_id in all_ids:
        source_catalog, item = catalog_index.get(record_id, ("somente_linhagem", {}))
        lin = lineage_records.get(record_id)
        canonical_id = lin.get("canonical_id") if lin else None
        identity = identities.get(canonical_id, {}) if canonical_id else {}

        construct_ids = sorted(set(item.get("construct_ids") or []))
        constructs = [
            {
                "id": cid,
                "label": latest_nodes[cid].get("label", cid) if cid in latest_nodes else cid,
                "kind": latest_nodes[cid].get("kind", "desconhecido") if cid in latest_nodes else "ausente",
            }
            for cid in construct_ids
        ]

        title = item.get("title") or item.get("name") or record_id
        source_url = item.get("source") or (lin.get("source") if lin else "") or ""
        language = item.get("language") or "nao_informado"
        kind = item.get("kind") or ("instrumento" if source_catalog == "registry" else "nao_informado")
        evidence = item.get("evidence") or "nao_informado"
        status = item.get("status") or (
            item.get("administration", {}).get("status") if source_catalog == "registry" else "nao_informado"
        )
        publication_year = item.get("publication_year")

        rows.append(
            {
                "id": record_id,
                "title": title,
                "source_catalog": source_catalog,
                "source": source_url,
                "language": language,
                "kind": kind,
                "evidence": evidence,
                "status": status,
                "publication_year": publication_year,
                "lineage_status": "vinculado" if lin else "sem_linhagem_canonica",
                "canonical_id": canonical_id,
                "canonical_label": identity.get("label") if identity else None,
                "canonical_source": identity.get("source") if identity else None,
                "relation": lin.get("relation") if lin else None,
                "lineage_note": lin.get("note") if lin else None,
                "construct_ids": construct_ids,
                "constructs": constructs,
                "construct_count": len(construct_ids),
            }
        )
    return rows


def build_matrix(
    root: Path = ROOT,
    *,
    relation: str | None = None,
    language: str | None = None,
    source_catalog: str | None = None,
    kind: str | None = None,
    evidence: str | None = None,
    construct: str | None = None,
    canonical_id: str | None = None,
    lineage_status: str | None = None,
    query: str | None = None,
) -> dict[str, Any]:
    catalog_dir = root / "catalog"
    skae = load_json(catalog_dir / "skae-instruments.json")
    skae_ota = load_json(catalog_dir / "skae-ota.json")
    skae_expansion = load_json(catalog_dir / "skae-expansion.json")
    registry = load_json(catalog_dir / "registry.json")
    sire = load_json(catalog_dir / "sire.json")
    lineage = load_json(catalog_dir / "skae-lineage.json")
    ontology = load_json(catalog_dir / "ontology.json")

    all_rows = collect_records(
        skae=skae,
        skae_ota=skae_ota,
        skae_expansion=skae_expansion,
        registry=registry,
        sire=sire,
        lineage=lineage,
        ontology=ontology,
    )

    q = (query or "").strip().lower()
    filtered: list[dict[str, Any]] = []
    for row in all_rows:
        if relation and row["relation"] != relation:
            continue
        if language and row["language"] != language:
            continue
        if source_catalog and row["source_catalog"] != source_catalog:
            continue
        if kind and row["kind"] != kind:
            continue
        if evidence and row["evidence"] != evidence:
            continue
        if construct and construct not in row["construct_ids"]:
            continue
        if canonical_id and row["canonical_id"] != canonical_id:
            continue
        if lineage_status and row["lineage_status"] != lineage_status:
            continue
        if q:
            haystack = " ".join(
                filter(
                    None,
                    [
                        row["id"],
                        row["title"],
                        row["canonical_id"] or "",
                        row["canonical_label"] or "",
                        row["relation"] or "",
                        row["language"],
                        " ".join(c["label"] for c in row["constructs"]),
                    ],
                )
            ).lower()
            if q not in haystack:
                continue
        filtered.append(row)

    # Group into canonical families (linked records) and unlinked bucket
    families_map: dict[str, list[dict[str, Any]]] = defaultdict(list)
    unlinked_ids: list[str] = []
    for row in filtered:
        if row["canonical_id"]:
            families_map[row["canonical_id"]].append(row)
        else:
            unlinked_ids.append(row["id"])

    identities = lineage.get("identities", {})
    families: list[dict[str, Any]] = []
    for cid in sorted(families_map.keys()):
        members = sorted(families_map[cid], key=lambda r: r["id"])
        ident = identities.get(cid, {})
        rel_counts = dict(sorted(Counter(m["relation"] for m in members if m["relation"]).items()))
        lang_counts = dict(sorted(Counter(m["language"] for m in members).items()))
        cat_counts = dict(sorted(Counter(m["source_catalog"] for m in members).items()))
        construct_union = sorted({c for m in members for c in m["construct_ids"]})
        families.append(
            {
                "canonical_id": cid,
                "label": ident.get("label", cid),
                "source": ident.get("source", ""),
                "member_count": len(members),
                "member_ids": [m["id"] for m in members],
                "relations": rel_counts,
                "languages": lang_counts,
                "source_catalogs": cat_counts,
                "construct_ids": construct_union,
                "construct_count": len(construct_union),
            }
        )

    by_relation = dict(sorted(Counter(r["relation"] for r in filtered if r["relation"]).items()))
    by_language = dict(sorted(Counter(r["language"] for r in filtered).items()))
    by_source_catalog = dict(sorted(Counter(r["source_catalog"] for r in filtered).items()))
    by_kind = dict(sorted(Counter(r["kind"] for r in filtered).items()))
    by_evidence = dict(sorted(Counter(r["evidence"] for r in filtered).items()))
    by_lineage_status = dict(sorted(Counter(r["lineage_status"] for r in filtered).items()))
    records_with_constructs = sum(1 for r in filtered if r["construct_count"] > 0)
    unique_constructs = sorted({c for r in filtered for c in r["construct_ids"]})
    multi_member_families = sum(1 for f in families if f["member_count"] > 1)

    body = {
        "schema": SCHEMA_ID,
        "schema_version": SCHEMA_VERSION,
        "abstencao_inferencia": ABSTENTION_STATEMENT,
        "campos_privados_excluidos": list(PRIVATE_FIELDS_EXCLUDED),
        "fontes_catalogo": {
            "skae_version": skae.get("version"),
            "skae_ota_version": skae_ota.get("version"),
            "skae_expansion_version": skae_expansion.get("version"),
            "registry_schema_version": registry.get("schema_version"),
            "sire_version": sire.get("version"),
            "skae_lineage_version": lineage.get("version"),
            "ontology_release": ontology.get("release"),
        },
        "parametros": {
            "relation": relation,
            "language": language,
            "source_catalog": source_catalog,
            "kind": kind,
            "evidence": evidence,
            "construct": construct,
            "canonical_id": canonical_id,
            "lineage_status": lineage_status,
            "query": query.strip() if query and query.strip() else None,
        },
        "resumo": {
            "total_registros_catalogo": len(all_rows),
            "registros_filtrados": len(filtered),
            "familias_canonicas_catalogo": len(identities),
            "familias_canonicas_filtradas": len(families),
            "familias_com_multiplos_membros": multi_member_families,
            "registros_sem_linhagem_canonica": len(unlinked_ids),
            "registros_com_vinculo_atlas": records_with_constructs,
            "constructos_atlas_distintos": len(unique_constructs),
            "por_relacao": by_relation,
            "por_idioma": by_language,
            "por_catalogo_origem": by_source_catalog,
            "por_tipo": by_kind,
            "por_evidencia": by_evidence,
            "por_status_linhagem": by_lineage_status,
        },
        "familias": families,
        "registros": filtered,
    }
    return {
        **body,
        "matrix_sha256": sha256_canonical(body),
    }


def render_csv(matrix: dict[str, Any]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(
        [
            "id",
            "title",
            "source_catalog",
            "lineage_status",
            "canonical_id",
            "canonical_label",
            "relation",
            "language",
            "kind",
            "evidence",
            "publication_year",
            "construct_count",
            "construct_ids",
            "source",
        ]
    )
    for row in matrix["registros"]:
        writer.writerow(
            [
                row["id"],
                row["title"],
                row["source_catalog"],
                row["lineage_status"],
                row["canonical_id"] or "",
                row["canonical_label"] or "",
                row["relation"] or "",
                row["language"],
                row["kind"],
                row["evidence"],
                "" if row["publication_year"] is None else row["publication_year"],
                row["construct_count"],
                ";".join(row["construct_ids"]),
                row["source"],
            ]
        )
    return buf.getvalue()


def render_html(matrix: dict[str, Any]) -> str:
    resumo = matrix["resumo"]
    esc = html.escape
    family_rows = "".join(
        "<tr>"
        f"<td><code>{esc(f['canonical_id'])}</code></td>"
        f"<td>{esc(f['label'])}</td>"
        f"<td>{f['member_count']}</td>"
        f"<td>{esc(', '.join(f'{k}: {v}' for k, v in f['relations'].items()))}</td>"
        f"<td>{esc(', '.join(f'{k}: {v}' for k, v in f['languages'].items()))}</td>"
        f"<td>{f['construct_count']}</td>"
        "</tr>"
        for f in matrix["familias"]
    )
    return (
        "<!DOCTYPE html>\n"
        '<html lang="pt-BR">\n'
        "<head>\n"
        '  <meta charset="utf-8">\n'
        "  <title>Matriz descritiva de linhagem e instrumentos SKAE — HIRS Ultra</title>\n"
        "</head>\n"
        "<body>\n"
        "  <main>\n"
        "    <h1>Matriz descritiva de linhagem e instrumentos SKAE</h1>\n"
        f"    <p>{esc(matrix['abstencao_inferencia'])}</p>\n"
        "    <dl>\n"
        f"      <dt>Esquema</dt><dd><code>{esc(matrix['schema'])}</code> ({esc(matrix['schema_version'])})</dd>\n"
        f"      <dt>Digest SHA-256</dt><dd><code>{esc(matrix['matrix_sha256'])}</code></dd>\n"
        f"      <dt>Registros filtrados</dt><dd>{resumo['registros_filtrados']} de {resumo['total_registros_catalogo']}</dd>\n"
        f"      <dt>Famílias canônicas filtradas</dt><dd>{resumo['familias_canonicas_filtradas']} (com múltiplos membros: {resumo['familias_com_multiplos_membros']})</dd>\n"
        f"      <dt>Registros com vínculo ao Atlas</dt><dd>{resumo['registros_com_vinculo_atlas']} ({resumo['constructos_atlas_distintos']} constructos distintos)</dd>\n"
        "    </dl>\n"
        "    <h2>Famílias canônicas</h2>\n"
        "    <table>\n"
        "      <thead><tr><th>ID canônico</th><th>Rótulo</th><th>Membros</th><th>Relações</th><th>Idiomas</th><th>Constructos</th></tr></thead>\n"
        f"      <tbody>{family_rows}</tbody>\n"
        "    </table>\n"
        "  </main>\n"
        "</body>\n"
        "</html>\n"
    )


def verify_matrix_file(path: Path) -> dict[str, Any]:
    data = json.loads(path.read_text(encoding="utf-8"))
    declared = data.get("matrix_sha256")
    body = {k: v for k, v in data.items() if k != "matrix_sha256"}
    recomputed = sha256_canonical(body)
    valid = (
        data.get("schema") == SCHEMA_ID
        and isinstance(declared, str)
        and declared == recomputed
    )
    return {
        "valid": valid,
        "schema": data.get("schema"),
        "declared_sha256": declared,
        "recomputed_sha256": recomputed,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--relation", help="Filtrar por relação de linhagem (ex.: traducao, edicao)")
    parser.add_argument("--language", help="Filtrar por idioma (ex.: pt-BR, en, de)")
    parser.add_argument("--source-catalog", help="Filtrar por catálogo de origem (skae, skae_ota, skae_expansion, registry, sire)")
    parser.add_argument("--kind", help="Filtrar por tipo de ficha (instrumento, versao, familia)")
    parser.add_argument("--evidence", help="Filtrar por tipo de evidência documental")
    parser.add_argument("--construct", help="Filtrar por identificador de constructo no Atlas")
    parser.add_argument("--canonical-id", help="Filtrar por família canônica inst-*")
    parser.add_argument("--lineage-status", choices=("vinculado", "sem_linhagem_canonica"), help="Filtrar por status de linhagem")
    parser.add_argument("--query", help="Filtro textual livre sobre metadados estruturais")
    parser.add_argument("--json-out", type=Path, help="Salvar matriz JSON canônica")
    parser.add_argument("--csv-out", type=Path, help="Salvar inventário tabular CSV")
    parser.add_argument("--html-out", type=Path, help="Salvar relatório HTML sem CSS inline nem script")
    parser.add_argument("--verify-matrix", type=Path, help="Verificar integridade SHA-256 offline de uma matriz salva")
    args = parser.parse_args(argv)

    if args.verify_matrix:
        result = verify_matrix_file(args.verify_matrix)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result["valid"] else 1

    matrix = build_matrix(
        ROOT,
        relation=args.relation,
        language=args.language,
        source_catalog=args.source_catalog,
        kind=args.kind,
        evidence=args.evidence,
        construct=args.construct,
        canonical_id=args.canonical_id,
        lineage_status=args.lineage_status,
        query=args.query,
    )
    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(matrix, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.csv_out:
        args.csv_out.parent.mkdir(parents=True, exist_ok=True)
        args.csv_out.write_text(render_csv(matrix), encoding="utf-8")
    if args.html_out:
        args.html_out.parent.mkdir(parents=True, exist_ok=True)
        args.html_out.write_text(render_html(matrix), encoding="utf-8")
    if not (args.json_out or args.csv_out or args.html_out):
        print(json.dumps(matrix, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
