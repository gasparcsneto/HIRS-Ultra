#!/usr/bin/env python3
"""Gerador determinístico de matriz parametrizada de protocolos HMAA e indicadores da ontologia.

Deriva exclusivamente de definições já existentes em catalog/hmaa-protocols.json e
catalog/ontology.json, sem inventar protocolos, indicadores, referências ou inferências.
Saídas estritamente descritivas (contagens inteiras, linhagem ontológica e digests SHA-256).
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
SCHEMA_ID = "hirs-ultra.catalog.protocol-indicator-matrix/v1"
SCHEMA_VERSION = "1.0.0"
PRIVATE_FIELDS_EXCLUDED = [
    "personal_entries.narrative",
    "personal_profile.alias",
]
ABSTENTION_STATEMENT = (
    "Matriz estritamente descritiva gerada de forma determinística a partir dos catálogos "
    "existentes (catalog/hmaa-protocols.json e catalog/ontology.json). Contém apenas "
    "contagens inteiras, agrupamentos parametrizados e linhagem estrutural; não constitui "
    "escore, índice, norma, estimativa de precisão ou confiabilidade, tendência, ranking "
    "ou inferência clínica."
)


def canonical_json(payload: Any) -> str:
    return json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def sha256_canonical(payload: Any) -> str:
    return hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


def load_latest_nodes(ontology: dict[str, Any]) -> dict[str, dict[str, Any]]:
    latest: dict[str, dict[str, Any]] = {}
    for node in ontology.get("nodes", []):
        node_id = node["id"]
        prev = latest.get(node_id)
        if prev is None or int(node.get("version", 0)) > int(prev.get("version", 0)):
            latest[node_id] = node
    return latest


def build_ontology_index(ontology: dict[str, Any]) -> dict[str, Any]:
    latest = load_latest_nodes(ontology)
    parents_of: dict[str, set[str]] = defaultdict(set)
    children_of: dict[str, set[str]] = defaultdict(set)
    indicators_for_target: dict[str, set[str]] = defaultdict(set)

    for rel in ontology.get("relations", []):
        src = rel.get("from", {}).get("id")
        dst = rel.get("to", {}).get("id")
        pred = rel.get("predicate")
        if not src or not dst:
            continue
        if pred == "parte_de":
            parents_of[src].add(dst)
            children_of[dst].add(src)
        elif pred == "operacionaliza":
            if latest.get(src, {}).get("kind") == "indicador":
                indicators_for_target[dst].add(src)

    def ancestors_of(node_id: str) -> set[str]:
        visited: set[str] = set()
        stack = [node_id]
        while stack:
            cur = stack.pop()
            if cur in visited:
                continue
            visited.add(cur)
            for p in sorted(parents_of.get(cur, ())):
                if p not in visited:
                    stack.append(p)
        return visited

    def descendants_of(node_id: str) -> set[str]:
        visited: set[str] = set()
        stack = [node_id]
        while stack:
            cur = stack.pop()
            if cur in visited:
                continue
            visited.add(cur)
            for c in sorted(children_of.get(cur, ())):
                if c not in visited:
                    stack.append(c)
        return visited

    macro_by_node: dict[str, list[str]] = {}
    for node_id in latest:
        macros = sorted(
            anc
            for anc in ancestors_of(node_id)
            if latest.get(anc, {}).get("kind") == "macrodominio"
        )
        macro_by_node[node_id] = macros

    indicators_by_scope: dict[str, list[str]] = {}
    for node_id in latest:
        sub_nodes = descendants_of(node_id)
        found: set[str] = set()
        for n in sub_nodes:
            if latest.get(n, {}).get("kind") == "indicador":
                found.add(n)
            found.update(indicators_for_target.get(n, ()))
        indicators_by_scope[node_id] = sorted(found)

    return {
        "latest": latest,
        "macro_by_node": macro_by_node,
        "indicators_by_scope": indicators_by_scope,
    }


def build_matrix(
    protocols_catalog: dict[str, Any],
    ontology: dict[str, Any],
    *,
    macrodominio: str | None = None,
    nivel: int | None = None,
    metodo: str | None = None,
    modo: str | None = None,
    eligibilidade: str | None = None,
) -> dict[str, Any]:
    idx = build_ontology_index(ontology)
    latest = idx["latest"]
    macro_by_node = idx["macro_by_node"]
    indicators_by_scope = idx["indicators_by_scope"]

    rows: list[dict[str, Any]] = []
    for act in sorted(protocols_catalog.get("activities", []), key=lambda a: a["id"]):
        act_level = int(act["level"])
        act_method = str(act["method"])
        protocol = act.get("protocol") or {}
        execution = protocol.get("execution") or {}
        exec_mode = str(execution.get("mode") or "desconhecido")
        act_elig = str(act.get("eligibility") or "")
        scope_id = act.get("scope") or ""
        atlas_node = protocol.get("atlas_node") or ""

        macros = sorted(
            set(macro_by_node.get(scope_id, []))
            | set(macro_by_node.get(atlas_node, []))
        )
        primary_macro = macros[0] if macros else "sem_macrodominio"

        if macrodominio and macrodominio not in macros and primary_macro != macrodominio:
            continue
        if nivel is not None and act_level != nivel:
            continue
        if metodo and act_method != metodo:
            continue
        if modo and exec_mode != modo:
            continue
        if eligibilidade and act_elig != eligibilidade:
            continue

        scope_indicators = sorted(
            set(indicators_by_scope.get(scope_id, []))
            | set(indicators_by_scope.get(atlas_node, []))
        )
        scope_node = latest.get(scope_id, {})
        atlas_meta = latest.get(atlas_node, {})
        primary_macro_meta = latest.get(primary_macro, {})

        rows.append({
            "protocol_id": act["id"],
            "title": act["title"],
            "edition": str(act.get("edition") or ""),
            "level": act_level,
            "method": act_method,
            "execution_mode": exec_mode,
            "eligibility": act_elig,
            "minutes": int(act.get("minutes", 0)),
            "effort": int(act.get("effort", 0)),
            "reuse_days": int(act.get("reuse_days", 0)),
            "scope_id": scope_id,
            "scope_label": scope_node.get("label", scope_id),
            "atlas_node_id": atlas_node,
            "atlas_node_label": atlas_meta.get("label", atlas_node),
            "macrodominio_ids": macros,
            "primary_macrodominio_id": primary_macro,
            "primary_macrodominio_label": primary_macro_meta.get("label", primary_macro),
            "existing_indicator_count": len(scope_indicators),
            "existing_indicator_ids_sample": scope_indicators[:10],
            "steps_count": len(execution.get("steps") or []),
            "experiment_kind": execution.get("experiment"),
        })

    family_buckets: dict[tuple[int, str, str, str, str], list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        key = (
            row["level"],
            row["method"],
            row["execution_mode"],
            row["eligibility"],
            row["primary_macrodominio_id"],
        )
        family_buckets[key].append(row)

    families: list[dict[str, Any]] = []
    for key in sorted(family_buckets.keys()):
        lvl, meth, emode, elig, pmacro = key
        items = family_buckets[key]
        family_id = f"fam-n{lvl}-{meth}-{emode}-{pmacro}"
        unique_scopes = sorted({r["scope_id"] for r in items if r["scope_id"]})
        unique_nodes = sorted({r["atlas_node_id"] for r in items if r["atlas_node_id"]})
        all_indicators: set[str] = set()
        for r in items:
            all_indicators.update(indicators_by_scope.get(r["scope_id"], []))
            all_indicators.update(indicators_by_scope.get(r["atlas_node_id"], []))
        families.append({
            "family_id": family_id,
            "level": lvl,
            "method": meth,
            "execution_mode": emode,
            "eligibility": elig,
            "primary_macrodominio_id": pmacro,
            "primary_macrodominio_label": latest.get(pmacro, {}).get("label", pmacro),
            "protocol_count": len(items),
            "unique_scopes_count": len(unique_scopes),
            "unique_atlas_nodes_count": len(unique_nodes),
            "linked_existing_indicators_count": len(all_indicators),
            "min_minutes": min(r["minutes"] for r in items),
            "max_minutes": max(r["minutes"] for r in items),
            "min_effort": min(r["effort"] for r in items),
            "max_effort": max(r["effort"] for r in items),
            "protocol_ids": [r["protocol_id"] for r in items],
        })

    by_level = {str(k): v for k, v in sorted(Counter(r["level"] for r in rows).items())}
    by_method = dict(sorted(Counter(r["method"] for r in rows).items()))
    by_mode = dict(sorted(Counter(r["execution_mode"] for r in rows).items()))
    by_elig = dict(sorted(Counter(r["eligibility"] for r in rows).items()))
    by_macro = dict(sorted(Counter(r["primary_macrodominio_id"] for r in rows).items()))

    all_slice_indicators: set[str] = set()
    for r in rows:
        all_slice_indicators.update(indicators_by_scope.get(r["scope_id"], []))
        all_slice_indicators.update(indicators_by_scope.get(r["atlas_node_id"], []))

    base_payload: dict[str, Any] = {
        "schema": SCHEMA_ID,
        "version": SCHEMA_VERSION,
        "catalog_versions": {
            "hmaa_protocols_version": str(protocols_catalog.get("version") or ""),
            "ontology_release": str(ontology.get("release") or ""),
            "ontology_schema_version": str(ontology.get("schema_version") or ""),
        },
        "filters": {
            "macrodominio": macrodominio,
            "nivel": nivel,
            "metodo": metodo,
            "modo": modo,
            "eligibilidade": eligibilidade,
        },
        "summary": {
            "total_protocols": len(rows),
            "total_families": len(families),
            "unique_scopes": len({r["scope_id"] for r in rows if r["scope_id"]}),
            "unique_atlas_nodes": len({r["atlas_node_id"] for r in rows if r["atlas_node_id"]}),
            "unique_macrodominios": len({r["primary_macrodominio_id"] for r in rows if r["primary_macrodominio_id"] != "sem_macrodominio"}),
            "unique_existing_indicators": len(all_slice_indicators),
            "by_level": by_level,
            "by_method": by_method,
            "by_execution_mode": by_mode,
            "by_eligibility": by_elig,
            "by_macrodominio": by_macro,
        },
        "families": families,
        "protocols": rows,
        "private_fields_excluded": PRIVATE_FIELDS_EXCLUDED,
        "abstention_statement": ABSTENTION_STATEMENT,
    }
    matrix_sha = sha256_canonical(base_payload)
    return {**base_payload, "matrix_sha256": matrix_sha}


def render_csv(matrix: dict[str, Any]) -> str:
    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf, lineterminator="\r\n")
    writer.writerow([
        "protocol_id",
        "title",
        "edition",
        "level",
        "method",
        "execution_mode",
        "eligibility",
        "minutes",
        "effort",
        "reuse_days",
        "scope_id",
        "scope_label",
        "atlas_node_id",
        "primary_macrodominio_id",
        "primary_macrodominio_label",
        "existing_indicator_count",
        "steps_count",
    ])
    for r in matrix["protocols"]:
        writer.writerow([
            r["protocol_id"],
            r["title"],
            r["edition"],
            r["level"],
            r["method"],
            r["execution_mode"],
            r["eligibility"],
            r["minutes"],
            r["effort"],
            r["reuse_days"],
            r["scope_id"],
            r["scope_label"],
            r["atlas_node_id"],
            r["primary_macrodominio_id"],
            r["primary_macrodominio_label"],
            r["existing_indicator_count"],
            r["steps_count"],
        ])
    return buf.getvalue()


def render_html(matrix: dict[str, Any]) -> str:
    s = matrix["summary"]
    esc = html.escape
    fam_rows = "".join(
        f"<tr><td>{esc(f['family_id'])}</td><td>{f['level']}</td><td>{esc(f['method'])}</td>"
        f"<td>{esc(f['execution_mode'])}</td><td>{esc(f['primary_macrodominio_label'])}</td>"
        f"<td>{f['protocol_count']}</td><td>{f['unique_scopes_count']}</td>"
        f"<td>{f['linked_existing_indicators_count']}</td></tr>"
        for f in matrix["families"]
    )
    return (
        "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">"
        "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
        "<title>HIRS Ultra — Matriz Parametrizada de Protocolos e Indicadores</title>"
        "<style>"
        "body{font-family:system-ui,-apple-system,sans-serif;max-width:960px;margin:24px auto;padding:0 16px;color:#0f172a;line-height:1.5}"
        "h1,h2{color:#0f172a}table{width:100%;border-collapse:collapse;margin:16px 0;font-size:.9rem}"
        "th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}"
        ".note{background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:6px;margin:12px 0}"
        "code{font-family:ui-monospace,monospace;font-size:.85rem;word-break:break-all}"
        "</style></head><body>"
        "<h1>HIRS Ultra — Matriz Parametrizada de Protocolos HMAA e Indicadores</h1>"
        f"<p class=\"note\">{esc(matrix['abstention_statement'])}</p>"
        f"<p><strong>Esquema:</strong> <code>{esc(matrix['schema'])}</code> · "
        f"<strong>SHA-256 canônico:</strong> <code>{esc(matrix['matrix_sha256'])}</code></p>"
        "<h2>Resumo descritivo</h2><ul>"
        f"<li>Protocolos na fatia: <strong>{s['total_protocols']}</strong></li>"
        f"<li>Famílias parametrizadas: <strong>{s['total_families']}</strong></li>"
        f"<li>Escopos únicos: <strong>{s['unique_scopes']}</strong></li>"
        f"<li>Macrodomínios únicos: <strong>{s['unique_macrodominios']}</strong></li>"
        f"<li>Indicadores existentes vinculados: <strong>{s['unique_existing_indicators']}</strong></li>"
        "</ul>"
        "<h2>Famílias parametrizadas</h2>"
        "<table><thead><tr><th>Família</th><th>Nível</th><th>Método</th><th>Modo</th>"
        "<th>Macrodomínio principal</th><th>Protocolos</th><th>Escopos</th><th>Indicadores existentes</th></tr></thead>"
        f"<tbody>{fam_rows}</tbody></table>"
        "</body></html>"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Gera matriz determinística parametrizada de protocolos HMAA e indicadores existentes."
    )
    parser.add_argument("--protocols", default=str(ROOT / "catalog" / "hmaa-protocols.json"))
    parser.add_argument("--ontology", default=str(ROOT / "catalog" / "ontology.json"))
    parser.add_argument("--macrodominio", default=None)
    parser.add_argument("--nivel", type=int, default=None)
    parser.add_argument("--metodo", default=None)
    parser.add_argument("--modo", default=None)
    parser.add_argument("--eligibilidade", default=None)
    parser.add_argument("--output-json", default=None)
    parser.add_argument("--output-csv", default=None)
    parser.add_argument("--output-html", default=None)
    args = parser.parse_args(argv)

    protocols_catalog = json.loads(Path(args.protocols).read_text(encoding="utf-8"))
    ontology = json.loads(Path(args.ontology).read_text(encoding="utf-8"))
    matrix = build_matrix(
        protocols_catalog,
        ontology,
        macrodominio=args.macrodominio,
        nivel=args.nivel,
        metodo=args.metodo,
        modo=args.modo,
        eligibilidade=args.eligibilidade,
    )

    if args.output_json:
        Path(args.output_json).write_text(
            json.dumps(matrix, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
    if args.output_csv:
        Path(args.output_csv).write_text(render_csv(matrix), encoding="utf-8")
    if args.output_html:
        Path(args.output_html).write_text(render_html(matrix), encoding="utf-8")
    if not (args.output_json or args.output_csv or args.output_html):
        print(json.dumps(matrix["summary"], ensure_ascii=False, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
