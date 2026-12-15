#!/usr/bin/env python3
"""Exporte cobertura e lacunas do retrato de fundação sintético do Atlas."""
import argparse
from collections import Counter, defaultdict
import csv
import json
from pathlib import Path
import re
import sys
import unicodedata

COUNTS = ("catalogued", "operationalized", "with_activity", "with_experiment",
          "with_automated_experiment", "documented_psychometrics")
GAP_COUNTS = ("catalogued", "operationalized", "with_activity", "documented_psychometrics")
RECONCILED_COUNTS = ("catalogued", "operationalized", "with_activity")


def macro_labels(foundation):
    return {n["id"]: n["label"] for n in foundation["ontology"]["nodes"] if n["kind"] == "macrodominio"}


def rows(foundation):
    coverage = foundation["scientific_coverage"]
    macros = macro_labels(foundation)
    yield ("atlas", "macrodominio_id", "macrodominio", "classe_id", "classe", *COUNTS)
    for scope, classes in [("all", coverage["all"]), *sorted(coverage["macros"].items())]:
        label = "Total deduplicado" if scope == "all" else macros[scope]
        for name, counters in sorted(classes.items()):
            yield (coverage["ontology_release"], scope, label, name, coverage["labels"][name],
                   *(counters.get(key, "") for key in COUNTS))


def checked_counts(counters):
    values = {key: counters[key] for key in GAP_COUNTS}
    if any(type(value) is not int or not 0 <= value <= values["catalogued"] for value in values.values()):
        raise ValueError("Contadores de cobertura devem ser inteiros entre zero e o total catalogado.")
    return values


def proportion(numerator, denominator):
    return {"numerador": numerator, "denominador": denominator,
            "taxa": numerator / denominator if denominator else None}


def priority(entry):
    return (-entry["numerador"], -entry["taxa"], entry["macrodominio_id"], entry["classe_id"])


def gaps(foundation):
    coverage = foundation["scientific_coverage"]
    labels = coverage["labels"]
    macros = macro_labels(foundation)
    global_rows = [checked_counts(counters) for counters in coverage["all"].values()]
    totals = {key: sum(row[key] for row in global_rows) for key in GAP_COUNTS}
    denominator = totals["catalogued"]
    output = {
        "atlas": coverage["ontology_release"],
        "versao_cobertura": coverage["version"],
        "total_deduplicado": {
            "catalogado": denominator,
            "sem_indicador_direto": proportion(denominator - totals["operationalized"], denominator),
            "sem_atividade_associada": proportion(denominator - totals["with_activity"], denominator),
        },
        "sem_indicador_direto": [],
        "sem_atividade_associada": [],
        "celulas_vazias": {},
        "psicometria_documentada": {
            "total_deduplicado": proportion(totals["documented_psychometrics"], denominator),
            "celulas_com_documentacao": [],
        },
    }
    for scope, classes in sorted(coverage["macros"].items()):
        empty = set(labels) - classes.keys()
        for name, counters in sorted(classes.items()):
            counts = checked_counts(counters)
            cell = {"macrodominio_id": scope, "macrodominio": macros[scope],
                    "classe_id": name, "classe": labels[name]}
            size = counts["catalogued"]
            if not size:
                empty.add(name)
                continue
            for output_key, count_key in (("sem_indicador_direto", "operationalized"),
                                          ("sem_atividade_associada", "with_activity")):
                missing = size - counts[count_key]
                if missing:
                    output[output_key].append(cell | proportion(missing, size))
            documented = counts["documented_psychometrics"]
            if documented:
                output["psicometria_documentada"]["celulas_com_documentacao"].append(
                    cell | proportion(documented, size))
        if empty:
            output["celulas_vazias"][scope] = sorted(empty)
    output["sem_indicador_direto"].sort(key=priority)
    output["sem_atividade_associada"].sort(key=priority)
    return output


def current_graph(ontology):
    nodes = {}
    for node in ontology["nodes"]:
        identifier = node["id"]
        if identifier not in nodes or node["version"] > nodes[identifier]["version"]:
            nodes[identifier] = node
    active = {identifier: node for identifier, node in nodes.items() if node["status"] != "descontinuado"}
    parents, indicators = defaultdict(set), defaultdict(dict)
    for link in ontology["relations"]:
        relation = link["predicate"]
        if relation not in {"parte_de", "operacionaliza"}:
            continue
        source, target = link["from"]["id"], link["to"]["id"]
        if not all(active.get(link[end]["id"], {}).get("version") == link[end]["version"] for end in ("from", "to")):
            continue
        parents[source].add(target)
        if relation == "operacionaliza":
            if active[source]["kind"] != "indicador":
                raise ValueError(f"Vínculo de operacionalização sem indicador vigente. {source}")
            provenance = indicators[target].setdefault(source, set())
            provenance.update(link["source_ids"])
    return active, parents, indicators


def containing_macros(identifier, macros, parents):
    pending, seen = [identifier], set()
    while pending:
        current = pending.pop()
        if current not in seen:
            seen.add(current)
            pending.extend(parents.get(current, ()))
    return sorted(seen & macros)


def active_protocol_targets(protocol, nodes):
    if not protocol or protocol["atlas_node"] not in nodes:
        return
    yield protocol["atlas_node"]
    for output in protocol.get("observed_outputs", ()):
        node = nodes.get(output["indicator"])
        if node and node["kind"] == "indicador" and node["version"] == output["revision"]:
            yield output["indicator"]


def indicator_overlap(foundation):
    """Surface repeated catalog descriptions for manual scientific review."""
    ontology = foundation["ontology"]
    nodes, _, indicators = current_graph(ontology)
    activity_by_node = defaultdict(list)
    for activity in foundation["hmaa_library"]["protocols"]:
        for node in active_protocol_targets(activity["protocol"], nodes):
            activity_by_node[node].append(activity["id"])
    targets_by_indicator = defaultdict(list)
    for target, links in indicators.items():
        for identifier, source_ids in links.items():
            targets_by_indicator[identifier].append({
                "id": target, "revisao": nodes[target]["version"], "fontes_do_vinculo": sorted(source_ids),
            })

    fields = {"rotulo": "label", "definicao": "definition", "operacao": "operationalization"}
    groups = {name: defaultdict(list) for name in fields}
    label_groups = defaultdict(list)
    examined = 0
    for identifier, node in sorted(nodes.items()):
        if node["kind"] != "indicador":
            continue
        examined += 1
        item = {"id": identifier, "revisao": node["version"], "rotulo": node["label"],
                "fontes": sorted(node["source_ids"]),
                "alvos_vigentes": sorted(targets_by_indicator[identifier], key=lambda target: target["id"]),
                "atividades_no_indicador": sorted(activity_by_node[identifier])}
        decomposed = unicodedata.normalize("NFKD", node["label"].casefold())
        plain = "".join(char for char in decomposed if not unicodedata.combining(char))
        normalized_label = " ".join(re.findall(r"[^\W_]+", plain))
        if normalized_label:
            for target in item["alvos_vigentes"]:
                label_groups[target["id"], target["revisao"], normalized_label].append(item)
        for name, key in fields.items():
            value = node.get(key, "")
            normalized = " ".join(value.casefold().split())
            if normalized:
                groups[name][normalized].append(item | {"texto": value})
    return {"atlas": ontology["release"], "indicadores_vigentes_examinados": examined,
            "repeticoes_textuais_para_revisao": {
                name: [group for _, group in sorted(matches.items()) if len(group) > 1]
                for name, matches in groups.items()
            },
            "rotulos_normalizados_no_mesmo_alvo": [
                {"alvo": target, "revisao": revision, "rotulo_normalizado": label, "indicadores": items}
                for (target, revision, label), items in sorted(label_groups.items()) if len(items) > 1
            ]}


def verify_reconstruction(totals, coverage):
    for scope, classes in [("all", coverage["all"]), *coverage["macros"].items()]:
        for name in totals[scope].keys() | classes.keys():
            expected = classes.get(name, {})
            actual = totals[scope][name]
            if any(actual[key] != expected.get(key, 0) for key in RECONCILED_COUNTS) or (
                    expected and not all(key in expected for key in RECONCILED_COUNTS)):
                raise ValueError(f"Grafo e contadores divergentes em {scope}/{name}.")


def candidate_queue(foundation, classification, *, macro=None, scientific_class=None):
    ontology, coverage = foundation["ontology"], foundation["scientific_coverage"]
    if (ontology["release"] != coverage["ontology_release"]
            or classification["ontology_release"] != coverage["ontology_release"]
            or classification["version"] != coverage["version"]
            or classification["labels"] != coverage["labels"]):
        raise ValueError("A ontologia, a classificação e a cobertura devem pertencer à mesma versão.")
    nodes, parents, indicators = current_graph(ontology)
    macros = {identifier for identifier, node in nodes.items() if node["kind"] == "macrodominio"}
    if macros != coverage["macros"].keys():
        raise ValueError("O retrato diverge do conjunto de macrodomínios vigentes.")
    if macro is not None and macro not in macros or (
            scientific_class is not None and scientific_class not in classification["labels"]):
        raise ValueError("Macrodomínio ou classe desconhecida.")
    records = classification["nodes"]
    if records.keys() != nodes.keys():
        raise ValueError("A classificação deve cobrir exatamente os nós vigentes.")

    protocol_targets = {node for item in foundation["hmaa_library"]["protocols"]
                        for node in active_protocol_targets(item["protocol"], nodes)}
    totals = defaultdict(lambda: defaultdict(Counter))
    output = {"atlas": ontology["release"], "versao_cobertura": coverage["version"],
              "selecao": {"macrodominio_id": macro, "classe_id": scientific_class},
              "com_indicador_sem_atividade": [], "sem_indicador_direto": []}
    for identifier, node in sorted(nodes.items()):
        record = records[identifier]
        name = record["class"]
        if record["revision"] != node["version"] or name not in classification["labels"]:
            raise ValueError(f"Classificação divergente para o nó vigente. {identifier}")
        scopes = containing_macros(identifier, macros, parents)
        links = indicators.get(identifier, {})
        with_activity = identifier in protocol_targets or bool(links.keys() & protocol_targets)
        for scope in ("all", *scopes):
            counters = totals[scope][name]
            counters["catalogued"] += 1
            counters["operationalized"] += bool(links)
            counters["with_activity"] += with_activity
        if (macro is not None and macro not in scopes or scientific_class is not None and scientific_class != name
                or links and with_activity):
            continue
        entry = {"id": identifier, "revisao": node["version"], "rotulo": node["label"],
                 "classe_id": name, "macrodominios": scopes, "fontes": sorted(node["source_ids"]),
                 "com_atividade": with_activity,
                 "indicadores": [{"id": source, "revisao": nodes[source]["version"],
                                  "fontes_do_vinculo": sorted(sources), "fontes_do_indicador": sorted(nodes[source]["source_ids"])}
                                 for source, sources in sorted(links.items())]}
        key = "com_indicador_sem_atividade" if links else "sem_indicador_direto"
        output[key].append(entry)
    verify_reconstruction(totals, coverage)
    selected = {key: output[key] for key in ("com_indicador_sem_atividade", "sem_indicador_direto")}
    output["totais_na_selecao"] = {key: len(entries) for key, entries in selected.items()}
    output["contagens_por_classe"] = {
        key: dict(sorted(Counter(entry["classe_id"] for entry in entries).items()))
        for key, entries in selected.items()
    }
    output["atribuicoes_por_macrodominio"] = {
        key: dict(sorted(Counter(scope for entry in entries for scope in entry["macrodominios"]
                                 if macro is None or scope == macro).items()))
        for key, entries in selected.items()
    }
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("foundation", type=Path)
    view = parser.add_mutually_exclusive_group()
    view.add_argument("--lacunas", action="store_true", help="emite lacunas priorizadas em JSON")
    view.add_argument("--fila", type=Path, metavar="CLASSES", help="emite a fila por nó e revisão em JSON")
    view.add_argument("--sobreposicoes", action="store_true", help="emite descrições de indicadores repetidas para revisão")
    parser.add_argument("--macrodominio", help="filtra a fila por identificador de macrodomínio")
    parser.add_argument("--classe", help="filtra a fila por identificador de classe científica")
    args = parser.parse_args()
    if (args.macrodominio is not None or args.classe is not None) and args.fila is None:
        parser.error("Os filtros de macrodomínio e classe exigem --fila.")
    data = json.loads(args.foundation.read_text(encoding="utf-8"))
    if args.lacunas or args.fila or args.sobreposicoes:
        try:
            if args.fila:
                classes = json.loads(args.fila.read_text(encoding="utf-8"))
                report = candidate_queue(data, classes, macro=args.macrodominio, scientific_class=args.classe)
            elif args.lacunas:
                report = gaps(data)
            else:
                report = indicator_overlap(data)
        except (AttributeError, KeyError, OSError, TypeError, ValueError) as error:
            parser.error(f"Retrato de cobertura incompatível. {error}")
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        csv.writer(sys.stdout, lineterminator="\n").writerows(rows(data))


if __name__ == "__main__":
    main()
