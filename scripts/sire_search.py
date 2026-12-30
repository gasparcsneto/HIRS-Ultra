#!/usr/bin/env python3
"""Busca metadados públicos para planos SIRE versionados."""

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import unicodedata
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 8
BODY_LIMIT = 2_000_000
DOI_PATTERN = re.compile(r"10\.\d{4,9}/[^\s<>\x00-\x1f\x7f]+", re.ASCII)
LEGACY_WILEY_DOI = re.compile(
    r"10\.1002/\d{4}-[0-9x]{4}\(\d{4,8}\)\d+:\d+<\d+::aid-[a-z0-9-]+>\d+(?:\.\d+)*\.co;\d+-[a-z0-9]",
    re.ASCII,
)
API = {
    "crossref": "https://api.crossref.org/works",
    "europe_pmc": "https://www.ebi.ac.uk/europepmc/webservices/rest/search",
    "openalex": "https://api.openalex.org/works",
}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def digest(value):
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def clean_doi(value):
    if not isinstance(value, str):
        return None
    value = value.strip().lower()
    for prefix in ("https://doi.org/", "http://dx.doi.org/", "doi:"):
        if value.startswith(prefix):
            value = value.removeprefix(prefix).strip()
            break
    if len(value) <= 256 and (DOI_PATTERN.fullmatch(value) or LEGACY_WILEY_DOI.fullmatch(value)):
        return value
    return None


def fetch(url, method="GET"):
    request = Request(url, headers={"Accept": "application/json", "User-Agent": "HIRS-Ultra/0.1 (public bibliography)"}, method=method)
    try:
        with build_opener(NoRedirect()).open(request, timeout=15) as response:
            if method == "HEAD":
                return response.status, None
            body = response.read(BODY_LIMIT + 1)
            if len(body) > BODY_LIMIT:
                return response.status, None
            return response.status, json.loads(body)
    except HTTPError as error:
        status = error.code
        error.close()
        return status, None
    except (URLError, OSError, ValueError):
        return None, None


def crossref_item(item):
    doi = clean_doi(item.get("DOI"))
    title = (item.get("title") or [""])[0]
    licenses = [
        {"url": entry["URL"], "content_version": entry.get("content-version")}
        for entry in item.get("license", []) if entry.get("URL", "").startswith("https://")
    ]
    return record("crossref", doi, title, item.get("type"), doi, licenses)


def europe_pmc_item(item):
    doi = clean_doi(item.get("doi"))
    source, accession = item.get("source"), item.get("id")
    identifier = f"{source}:{accession}" if source and accession else None
    return record("europe_pmc", doi, item.get("title"), item.get("pubType"), identifier, [])


def openalex_item(item):
    result = record("openalex", clean_doi(item.get("doi")), item.get("display_name"),
                    item.get("type"), item.get("id"), [])
    access = item.get("open_access")
    if result is not None and isinstance(access, dict):
        location = item.get("best_oa_location")
        location = location if isinstance(location, dict) else {}
        status, version, license_label = access.get("oa_status"), location.get("version"), location.get("license")
        landing_page = location.get("landing_page_url")
        try:
            address = urlsplit(landing_page) if isinstance(landing_page, str) and len(landing_page) <= 2048 else None
        except ValueError:
            address = None
        result["reported_access"] = {
            "open": access.get("is_oa") if type(access.get("is_oa")) is bool else None,
            "status": status if status in ("gold", "green", "hybrid", "bronze", "closed", "diamond") else None,
            "version": version if version in ("submittedVersion", "acceptedVersion", "publishedVersion") else None,
            "license_label": license_label[:80] if isinstance(license_label, str) else None,
            "landing_page": landing_page if address and address.scheme == "https" and address.hostname
            and address.username is None else None,
            "full_text_checked": False,
        }
    return result


def record(provider, doi, title, type_label, identifier, licenses):
    if not isinstance(title, str) or not title.strip() or not identifier:
        return None
    return {
        "provider": provider, "doi": doi, "title": " ".join(title.split())[:500],
        "provider_id": identifier, "publication_type": type_label, "article_licenses": licenses,
        "study_hint": study_hint(type_label),
    }


def study_hint(type_label):
    labels = {item.strip().casefold() for item in type_label.split(";")} if isinstance(type_label, str) else set()
    if labels & {"review", "systematic review", "meta-analysis", "editorial", "letter"}:
        return "triagem_nao_primario"
    if labels & {"validation study", "clinical trial", "randomized controlled trial", "observational study"}:
        return "possivel_estudo_primario"
    return "indeterminado"


def search(provider, query, get):
    if provider == "crossref":
        params = {"query.bibliographic": query, "rows": LIMIT, "select": "DOI,title,type,license"}
        parser = crossref_item
        path = ("message", "items")
    elif provider == "europe_pmc":
        params = {"query": query, "pageSize": LIMIT, "format": "json"}
        parser = europe_pmc_item
        path = ("resultList", "result")
    else:
        params = {"search": query, "per-page": LIMIT,
                  "select": "id,doi,display_name,type,open_access,best_oa_location"}
        parser = openalex_item
        path = ("results",)
    status, data = get(API[provider] + "?" + urlencode(params))
    if status != 200 or not isinstance(data, dict):
        return {"provider": provider, "http_status": status, "status": "indisponivel", "results": 0}, []
    try:
        for field in path:
            data = data[field]
        items = list(filter(None, map(parser, data[:LIMIT])))
    except (KeyError, TypeError, AttributeError):
        return {"provider": provider, "http_status": status, "status": "formato_inesperado", "results": 0}, []
    return {"provider": provider, "http_status": status, "status": "recuperado", "results": len(items)}, items


def title_key(title):
    return "".join(ch for ch in unicodedata.normalize("NFKC", title).casefold() if ch.isalnum())


def group_records(items):
    title_dois = {}
    for item in items:
        if item["doi"]:
            title_dois.setdefault(title_key(item["title"]), set()).add(item["doi"])
    groups = {}
    for item in items:
        possible = title_dois.get(title_key(item["title"]), set())
        doi = item["doi"] or (next(iter(possible)) if len(possible) == 1 else None)
        key = "doi:" + doi if doi else f"{item['provider']}:{item['provider_id']}"
        group = groups.setdefault(key, {"id": key, "doi": doi, "origens": [], "conteudo": "pendente"})
        origin = {**item, "vinculo": "titulo_provisorio" if doi and not item["doi"] else "identificador"}
        if origin not in group["origens"]:
            group["origens"].append(origin)
    for group in groups.values():
        group["origens"].sort(key=lambda item: (item["provider"], item["provider_id"]))
    return [groups[key] for key in sorted(groups)]


def resolve(doi, get):
    # A redirection proves the resolver has a route. Destination/content is not followed.
    url = "https://doi.org/" + quote(doi, safe="/")
    status, _ = get(url, "HEAD")
    state = "rota_registrada" if status in {200, 301, 302, 303, 307, 308} else "nao_confirmado"
    metadata_status, payload = get(API["crossref"] + "/" + quote(doi, safe=""))
    match, metadata = None, None
    if metadata_status == 200 and isinstance(payload, dict) and isinstance(payload.get("message"), dict):
        match = clean_doi(payload["message"].get("DOI")) == doi
        if match:
            try:
                metadata = crossref_item(payload["message"])
            except (TypeError, AttributeError):
                pass
    return ({"doi": doi, "http_status": status, "resolucao": state, "crossref_http_status": metadata_status,
             "doi_correspondente_no_crossref": match, "conteudo": "pendente"}, metadata)


def discover(plans, ids, providers, get=fetch):
    entries = []
    for instrument in sorted(ids):
        plan = plans["plans"][instrument]
        outcomes, items = [], []
        for provider in providers:
            result, found = search(provider, plan["query"], get)
            outcomes.append(result)
            items.extend(found)
        checks = []
        for doi in sorted(set(map(clean_doi, plan["doi"])) - {None}):
            check, metadata = resolve(doi, get)
            checks.append(check)
            if metadata:
                items.append(metadata)
        entries.append({
            "instrument": instrument, "query": plan["query"], "providers": outcomes,
            "references": group_records(items),
            "doi_checks": checks,
        })
    return {"version": "1.0.0", "plan_version": plans["version"], "plan_sha256": digest(plans), "entries": entries}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("instruments", nargs="+", help="IDs dos planos SIRE publicados")
    parser.add_argument("--provider", choices=tuple(API), action="append")
    args = parser.parse_args()
    plans = load(ROOT / "catalog/sire-search.json")
    ids = set(args.instruments)
    if ids - plans["plans"].keys():
        parser.error("informe somente IDs publicados em catalog/sire-search.json")
    providers = tuple(sorted(set(args.provider or API)))
    report = discover(plans, ids, providers)
    report["retrieved_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if any(all(provider["status"] != "recuperado" for provider in entry["providers"])
           for entry in report["entries"]):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
