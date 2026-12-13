#!/usr/bin/env python3
"""Aquisição paginada de bibliografia pública, cache e fila de revisão do HIRS."""

import argparse
from contextlib import closing
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import fcntl
import json
import os
from pathlib import Path
import sqlite3
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, build_opener

if __package__:
    from . import sire_review, sire_search as sire
else:
    import sire_review
    import sire_search as sire

VERSION = "1.0.0"
PAGE_SIZE = 20
MAX_PAGES = 10
PROVIDERS = ("crossref", "europe_pmc")
ROOT = sire.ROOT

SCHEMA = """
CREATE TABLE IF NOT EXISTS pages (
    plan TEXT NOT NULL, page INTEGER NOT NULL, request_cursor TEXT NOT NULL,
    next_cursor TEXT, retrieved_at TEXT NOT NULL, records TEXT NOT NULL,
    PRIMARY KEY (plan, page)
);
CREATE TABLE IF NOT EXISTS retry (
    provider TEXT PRIMARY KEY, allowed_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS failures (
    plan TEXT NOT NULL, page INTEGER NOT NULL, status INTEGER,
    attempted_at TEXT NOT NULL, PRIMARY KEY (plan, page)
);
CREATE TABLE IF NOT EXISTS batches (
    hash TEXT PRIMARY KEY, snapshot TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reviews (
    hash TEXT PRIMARY KEY, batch TEXT NOT NULL REFERENCES batches(hash), review TEXT NOT NULL
);
"""


IDENTITY_RELATIONS = {
    "edicao", "traducao", "forma_curta", "forma_longa", "versao", "implementacao", "dossie",
    "traducao_de_forma_curta", "adaptacao_populacional", "familia", "biblioteca",
}


def source_url(value):
    parsed = urlsplit(value)
    return parsed.scheme == "https" and parsed.hostname and parsed.username is None and parsed.password is None


def reconciliation(plans, lineage):
    if set(lineage) != {"version", "identities", "records"}:
        raise ValueError("manifesto de identidades instrumentais inválido")
    identities = lineage["identities"]
    reviewed = lineage["records"]
    if set(reviewed) - plans.keys():
        raise ValueError("registro de identidade sem ficha SKAE")
    if set(identities) & plans.keys():
        raise ValueError("identificador canônico reservado para uma ficha individual")
    for key, identity in identities.items():
        if (not key.startswith("inst-") or not identity["label"].strip()
                or not source_url(identity["source"])):
            raise ValueError("identidade instrumental sem proveniência válida")

    titles = {}
    for key, row in plans.items():
        if key not in reviewed and row.get("kind") == "instrumento":
            titles.setdefault(sire.title_key(row["edition"]), []).append(key)
    suggestions = sorted(sorted(ids) for ids in titles.values() if len(ids) > 1)
    ambiguous = {record for group in suggestions for record in group}
    records = {}
    for key, row in sorted(plans.items()):
        if key in reviewed:
            entry = reviewed[key]
            parent = entry.get("parent")
            kind = entry["relation"]
            canonical = entry["canonical_id"]
            if (kind not in IDENTITY_RELATIONS or not source_url(entry["source"])
                    or not entry["note"].strip()):
                raise ValueError("vínculo instrumental sem justificativa ou fonte")
            if kind in {"familia", "biblioteca"}:
                if canonical is not None or parent:
                    raise ValueError("uma coleção não é uma identidade instrumental")
            elif canonical not in identities:
                raise ValueError("referência canônica desconhecida")
            if parent and (parent not in reviewed or reviewed[parent]["canonical_id"] != canonical):
                raise ValueError("edição vinculada a identidade incompatível")
            seen = {key}
            while parent:
                if parent in seen:
                    raise ValueError("ciclo de edições instrumentais")
                seen.add(parent)
                parent = reviewed[parent].get("parent")
            records[key] = dict(entry, status="vinculo_documentado")
        elif row.get("kind") == "familia":
            records[key] = {"canonical_id": None, "relation": "familia", "status": "colecao"}
        elif row.get("kind") == "instrumento" and key not in ambiguous:
            records[key] = {"canonical_id": "instrumento:" + key, "relation": "registro_autonomo",
                            "status": "identidade_provisoria"}
        else:
            records[key] = {"canonical_id": None, "relation": row.get("kind") or "dossie",
                            "status": "revisao_de_identidade"}
    documented = {entry["canonical_id"] for entry in records.values()} & identities.keys()
    provisional = {entry["canonical_id"] for entry in records.values()
                   if entry["status"] == "identidade_provisoria"}
    return {
        "version": lineage["version"], "distinct_traceable": len(documented) + len(provisional),
        "documented_identities": len(documented), "provisional_identities": len(provisional),
        "collections": sum(row["relation"] in {"familia", "biblioteca"} for row in records.values()),
        "pending": [key for key, row in records.items() if row["status"] == "revisao_de_identidade"],
        "possible_title_overlap": suggestions, "identities": identities, "records": records,
    }


def catalog():
    established = sire.load(ROOT / "catalog/sire.json")
    registry = sire.load(ROOT / "catalog/skae-instruments.json")
    ota = sire.load(ROOT / "catalog/skae-ota.json")
    expansion = sire.load(ROOT / "catalog/skae-expansion.json")
    search = sire.load(ROOT / "catalog/sire-search.json")
    curvature = sire.load(ROOT / "catalog/curation.json")
    ontology = sire.load(ROOT / "catalog/ontology.json")
    eager = {row["id"]: row for row in curvature["candidates"]}
    nodes = {row["id"] for row in ontology["nodes"]}
    plans = {
        row["id"]: {"edition": row["edition"], "query": search["plans"][row["id"]]["query"],
                    "source": eager[row["id"]]["source"],
                    "construct_ids": eager[row["id"]]["construct_ids"], "dossier": True}
        for row in established["dossiers"]
    }
    for id, plan in plans.items():
        dossier = next(row for row in established["dossiers"] if row["id"] == id)
        fields = dossier["fields"]
        plan.update(language="pt-BR" if fields["pt_br"]["status"] == "confirmado" else None,
                    rights=fields["reproduction"]["status"],
                    evidence="dossie_com_doi" if any(ref["doi"] for ref in dossier["references"]) else "dossie")
    for candidate in registry["candidates"] + ota["candidates"] + expansion["candidates"]:
        key = candidate["id"]
        if key in plans:
            plan = plans[key]
            if (not plan["dossier"] or "kind" in plan or plan["source"] != candidate["source"]
                    or set(plan["construct_ids"]) != set(candidate["construct_ids"])):
                raise ValueError("identificador candidato repetido com origem divergente")
            plan["kind"] = candidate["kind"]
            if plan["language"] is None and candidate.get("language") != "pt-BR":
                plan["language"] = candidate.get("language")
            continue
        query = candidate["title"] + " IPIP" if key.startswith("ipip-") else candidate["title"]
        plans[key] = {"edition": candidate["title"], "query": query,
                      "source": candidate["source"], "construct_ids": candidate["construct_ids"],
                      "kind": candidate["kind"], "dossier": False,
                      "language": candidate.get("language"), "rights": "pendente",
                      "evidence": candidate.get("evidence", "metadados_do_repositorio")}
    if any(set(plan["construct_ids"]) - nodes for plan in plans.values()):
        raise ValueError("construto ausente no Atlas")
    lineage = sire.load(ROOT / "catalog/skae-lineage.json")
    reconciliation_report = reconciliation(plans, lineage)
    for key, plan in plans.items():
        plan["lineage"] = reconciliation_report["records"][key]
    versions = [lineage["version"], registry["version"], ota["version"], established["version"], search["version"], curvature["version"], ontology["release"], expansion["version"]]
    return {"version": VERSION, "manifest_sha256": sire.digest(versions + [plans, lineage]),
            "plans": plans, "reconciliation": reconciliation_report}


def priorities(plans, interests):
    """Order review work while leaving permissions independent of discovery metadata."""
    candidates = []
    for key, plan in plans.items():
        matched = sorted(set(plan["construct_ids"]) & interests)
        evidence = plan["evidence"]
        rights = plan["rights"]
        brazilian = plan["language"] == "pt-BR"
        relevance = bool(matched)
        primary = evidence in {"estudo_primario_brasileiro", "dossie_com_doi"}
        candidates.append(((not relevance, not brazilian, not primary, rights != "confirmado", key),
                           {"id": key, "language": plan["language"], "evidence": evidence,
                            "rights": rights, "ontology_matches": matched, "application": "bloqueada",
                            "canonical_id": plan.get("lineage", {}).get("canonical_id")}))
    return [row for _, row in sorted(candidates, key=lambda item: item[0])]

def at(now):
    return datetime.fromtimestamp(now, timezone.utc).isoformat(timespec="seconds")


def fetch(url):
    req = Request(url, headers={"User-Agent": "HIRS-Ultra/0.1 (public bibliography)", "Accept": "application/json"})
    try:
        with build_opener(sire.NoRedirect()).open(req, timeout=15) as response:
            body = response.read(sire.BODY_LIMIT + 1)
            data = json.loads(body) if len(body) <= sire.BODY_LIMIT else None
            return response.status, data, None
    except HTTPError as error:
        status, delay = error.code, error.headers.get("Retry-After")
        error.close()
        return status, None, delay
    except (URLError, OSError, ValueError):
        return None, None, None


def request_page(provider, query, cursor, get):
    if provider == "crossref":
        query = {"query.bibliographic": query, "rows": PAGE_SIZE, "cursor": cursor, "select": "DOI,title,type,license"}
        parser = sire.crossref_item
    else:
        query = {"query": query, "pageSize": PAGE_SIZE, "cursorMark": cursor, "format": "json"}
        parser = sire.europe_pmc_item
    status, data, delay = get(sire.API[provider] + "?" + urlencode(query))
    if status != 200:
        return status, None, None, delay
    try:
        if provider == "crossref":
            raw, token = data["message"]["items"], data["message"].get("next-cursor")
        else:
            raw, token = data["resultList"]["result"], data.get("nextCursorMark")
        records = [item for item in map(parser, raw) if item]
        token = token if len(raw) >= PAGE_SIZE and isinstance(token, str) and token else None
        return status, records, token, None
    except (TypeError, KeyError, AttributeError):
        return status, None, None, None


def blocked_seconds(delay, now):
    if not delay:
        return 3.0
    try:
        return max(1.0, float(int(delay)))
    except ValueError:
        try:
            return max(1.0, parsedate_to_datetime(delay).timestamp() - now)
        except (TypeError, ValueError, OverflowError):
            return 3.0


def collect(conn, provider, key, query, count, get=fetch, clock=time.time, sleep=time.sleep):
    cursor = "*"
    attempted = set()
    captures, records = [], []
    for number in range(count):
        if cursor in attempted:
            return captures, records, "cursor_repetido"
        attempted.add(cursor)
        page = conn.execute(
            "SELECT next_cursor,retrieved_at,records FROM pages WHERE plan=? AND page=? AND request_cursor=?",
            (key, number, cursor),
        ).fetchone()
        if page is None:
            now = clock()
            deadline = conn.execute("SELECT allowed_at FROM retry WHERE provider=?", (provider,)).fetchone()
            wait = deadline[0] - now if deadline else 0.0
            if wait > 1.0:
                return captures, records, "aguarda_provedor"
            if wait > 0.0:
                sleep(wait)
            status, values, next_cursor, delay = request_page(provider, query, cursor, get)
            retrieved = at(clock())
            with conn:
                if values is None:
                    transient = status is None or status in {408, 425, 429} or 500 <= status <= 599
                    if transient:
                        conn.execute("INSERT OR REPLACE INTO retry VALUES (?,?)", (provider, clock() + blocked_seconds(delay, clock())))
                    conn.execute("INSERT OR REPLACE INTO failures VALUES (?,?,?,?)", (key, number, status, retrieved))
                    return captures, records, "falha_temporaria" if transient else "resposta_recusada"
                conn.execute("INSERT OR REPLACE INTO retry VALUES (?,?)", (provider, clock() + 0.35))
                conn.execute("INSERT INTO pages VALUES (?,?,?,?,?,?)",
                             (key, number, cursor, next_cursor, retrieved, json.dumps(values, ensure_ascii=False)))
                conn.execute("DELETE FROM failures WHERE plan=? AND page=?", (key, number))
            page = (next_cursor, retrieved, json.dumps(values, ensure_ascii=False))
        cursor, retrieved, raw = page
        items = json.loads(raw)
        captures.append({"page": number + 1, "retrieved_at": retrieved, "records": len(items),
                         "sha256": sire.digest(items)})
        records.extend(items)
        if cursor is None:
            return captures, records, "esgotado"
    return captures, records, "limite_do_lote"


def snapshot(conn, manifest, ids, providers, pages):
    entries = []
    for instrument in sorted(ids):
        plan = manifest["plans"][instrument]
        origins, candidates = [], []
        for provider in providers:
            seed = sire.digest([VERSION, manifest["manifest_sha256"], instrument, provider, PAGE_SIZE])
            trail, items, result = collect(conn, provider, seed, plan["query"], pages)
            origins.append({"provider": provider, "endpoint": sire.API[provider], "result": result, "pages": trail})
            candidates.extend(items)
        refs = sire.group_records(candidates)
        titles = {}
        for ref in refs:
            for origin in ref["origens"]:
                titles.setdefault(sire.title_key(origin["title"]), set()).add(ref["id"])
        redundant = sorted(sorted(values) for values in titles.values() if len(values) > 1)
        entries.append({"instrument": instrument, "plan": plan, "providers": origins, "references": refs,
                        "possiveis_redundancias": redundant})
    return {"version": VERSION, "manifest_sha256": manifest["manifest_sha256"], "entries": entries}


def review_catalog(batch):
    return {"version": batch["manifest_sha256"], "dossiers": [
        {"id": row["instrument"], "edition": row["plan"]["edition"]} for row in batch["entries"]
    ]}


def queue(conn, batch, token):
    """Update the visible queue only after the corresponding review was imported."""
    present = set()
    for (raw,) in conn.execute("SELECT review FROM reviews WHERE batch=?", (token,)):
        present.update((row["instrument"], row["reference"]) for row in json.loads(raw)["records"])
    form = sire_review.template(batch, review_catalog(batch))
    form["records"] = [row for row in form["records"] if (row["instrument"], row["reference"]) not in present]
    return form


def import_batch(conn, batch, token, review):
    assessed = sire_review.assess(batch, review_catalog(batch), review)
    dossiers = {entry["instrument"] for entry in batch["entries"] if entry["plan"]["dossier"]}
    if any(row["instrument"] not in dossiers and row["match"] == "exata" for row in assessed["records"]):
        raise ValueError("prepare um dossiê de edição antes de afirmar correspondência exata")
    with conn:
        conn.execute("INSERT INTO reviews VALUES (?,?,?) ON CONFLICT(hash) DO NOTHING",
                     (assessed["review_sha256"], token, json.dumps(assessed, ensure_ascii=False)))
    return assessed


def execute(args, conn):
    if args.command == "acquire":
        manifest = catalog()
        ids = set(args.ids)
        if ids - manifest["plans"].keys() or not 1 <= args.pages <= MAX_PAGES:
            raise ValueError("informe IDs do catálogo e de uma a dez páginas")
        batch = snapshot(conn, manifest, ids, sorted(set(args.provider or PROVIDERS)), args.pages)
        token = sire.digest(batch)
        with conn:
            conn.execute("INSERT INTO batches VALUES (?,?) ON CONFLICT(hash) DO NOTHING",
                         (token, json.dumps(batch, ensure_ascii=False)))
        return {"batch_sha256": token, "snapshot": batch}
    saved = conn.execute("SELECT snapshot FROM batches WHERE hash=?", (args.batch,)).fetchone()
    if saved is None:
        raise ValueError("lote ausente no cache")
    batch = json.loads(saved[0])
    return queue(conn, batch, args.batch) if args.command == "queue" else import_batch(conn, batch, args.batch, sire.load(args.review))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path)
    command = parser.add_subparsers(dest="command", required=True)
    command.add_parser("reconcile")
    prioritize = command.add_parser("prioritize")
    prioritize.add_argument("--interest", action="append", default=[])
    acquire = command.add_parser("acquire")
    acquire.add_argument("ids", nargs="+")
    acquire.add_argument("--provider", action="append", choices=PROVIDERS)
    acquire.add_argument("--pages", type=int, default=2)
    command.add_parser("queue").add_argument("batch")
    reviewed = command.add_parser("import-review")
    reviewed.add_argument("batch")
    reviewed.add_argument("review", type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    try:
        if args.command == "reconcile":
            print(json.dumps(catalog()["reconciliation"], ensure_ascii=False, indent=2))
            return
        if args.command == "prioritize":
            nodes = {row["id"] for row in sire.load(ROOT / "catalog/ontology.json")["nodes"]}
            if set(args.interest) - nodes:
                raise ValueError("prioridade ausente no Atlas")
            print(json.dumps(priorities(catalog()["plans"], set(args.interest)), ensure_ascii=False, indent=2))
            return
        if args.cache is None or args.cache.is_symlink() or args.cache.suffix != ".sqlite3" or args.cache.name == "hirs.sqlite3":
            raise ValueError("indique um cache bibliográfico separado com extensão .sqlite3")
        with args.cache.with_suffix(".lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            with closing(sqlite3.connect(args.cache)) as conn:
                conn.execute("PRAGMA foreign_keys=ON")
                conn.executescript(SCHEMA)
                print(json.dumps(execute(args, conn), ensure_ascii=False, indent=2))
    except (OSError, ValueError, TypeError, KeyError, sqlite3.Error) as error:
        parser.exit(1, f"Operação recusada. {error}\n")


if __name__ == "__main__":
    main()
