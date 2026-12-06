#!/usr/bin/env python3
"""Prepare the HIO time-use batch from pinned ATUS and ICF source documents."""
import argparse
import csv
import hashlib
import io
import json
import re
import subprocess
from collections import defaultdict
from pathlib import Path

if __package__:
    from . import acquire_ontology as acquire, review_ontology as review
else:
    import acquire_ontology as acquire
    import review_ontology as review

CATALOG = review.ROOT / "catalog"
SOURCE_DIR = CATALOG / "sources"
RELEASE = "0.16.0"
ATUS = {
    "id": "bls-atus-lexico-2024",
    "citation": "Bureau of Labor Statistics. American Time Use Survey Activity Lexicon, 2024. Classes de atividade selecionadas e descritas pelo HIRS em português brasileiro.",
    "locator": "https://www.bls.gov/tus/lexicons/lexiconnoex2024.pdf",
    "accessed_on": "2026-12-06",
}
ICF = {
    "id": "oms-cif-checklist-2003",
    "citation": "World Health Organization. ICF Checklist Version 2.1a, September 2003, Part 1a. Definições resumidas pelo HIRS, sem reprodução do formulário ou dos qualificadores clínicos.",
    "locator": "https://www.who.int/docs/default-source/classification/icf/icfchecklist.pdf",
    "accessed_on": "2026-12-06",
}
PDF_SHA256 = {
    ATUS["id"]: "e73259b1aae6989c7143885fe7a9f259ec8c23122f2dd11e1b496de197d71825",
    ICF["id"]: "b611bb1a40b2c0af6a2b75e801010f8bed924446ba65d1abe91428012c56b7a9",
}
WINDOW = 24 * 60


def pdf_layout(path, source):
    if hashlib.sha256(path.read_bytes()).hexdigest() != PDF_SHA256[source["id"]]:
        raise ValueError(f"Digest da edição divergente: {source['id']}")
    return subprocess.run(
        ["pdftotext", "-layout", str(path), "-"], check=True, capture_output=True,
        text=True, encoding="utf-8",
    ).stdout


def atus_names(layout):
    names = {}
    major, group = "", ""
    for match in re.finditer(r"^( {2}| {19}| {35})(\d\d) +([^\n]+)", layout, re.M):
        spaces, code, name = match.groups()
        if len(spaces) == 2:
            major, group = code, ""
            names[major] = name.strip()
        elif len(spaces) == 19:
            group = code
        elif major and group and code != "99":
            names.setdefault(major + group + code, name.strip())
    return names


def selection(filename):
    with (SOURCE_DIR / filename).open(encoding="utf-8", newline="") as source:
        for row in csv.DictReader(source, delimiter="\t"):
            yield {key: "" if value == "-" else value for key, value in row.items()}


def build(base, atus_layout, icf_layout):
    names = atus_names(atus_layout)
    icf_codes = set(re.findall(r"^\s*(b[1-7]\d\d)\s+\S", icf_layout, re.M))
    groups = set()
    data = io.StringIO()
    writer = csv.writer(data, delimiter="\t")
    writer.writerow(acquire.DESCRIPTOR_COLUMNS)
    sources = [ATUS, ICF]
    for row in selection("hio-atus-2024.tsv"):
        code, label, parent = row["code"], row["label"], row["parent"]
        if code not in names:
            raise ValueError(f"Código ATUS ausente da edição: {code}")
        key = f"atus24-{code}"
        official = f"ATUS 2024 {code} · {names[code]}"
        if parent:
            if len(code) != 2:
                raise ValueError(f"Categoria principal inválida: {code}")
            groups.add(code)
            writer.writerow([key, "subdominio", label, f"Classe de atividades no diário. {official}.", parent, ATUS["id"], "", ""])
        else:
            if len(code) != 6 or code[:2] not in groups:
                raise ValueError(f"Classe detalhada sem categoria: {code}")
            writer.writerow([key, "faceta", label, f"Classe de atividade principal no diário. {official}.", f"atus24-{code[:2]}", ATUS["id"], "", ""])
            writer.writerow([
                f"{key}-min", "indicador", f"Minutos em diário · {label}",
                f"Duração total codificada na classe {code} em uma janela completa de 24 horas.", key, ATUS["id"], "",
                f"Somar os minutos dos episódios principais com código {code}, conforme a duração TUACTDUR24. "
                "Em diário completo, zero indica ausência de episódio principal classificado nessa categoria. "
                "Diário incompleto, sobreposto ou não classificável não permite atribuir zero.",
            ])
    for row in selection("hio-cif-2003.tsv"):
        code = row["code"]
        if code not in icf_codes:
            raise ValueError(f"Código CIF ausente da edição: {code}")
        writer.writerow([
            f"cif-{code}", "construto", row["label"], f"{row['definition']} Código CIF {code}.",
            row["parent"], ICF["id"], row["overlaps"], "",
        ])
    batch = acquire.descriptor_batch(base, sources, data.getvalue(), RELEASE)
    published = {(node["id"], node["version"]): node for node in base["nodes"]}
    for edge in batch["relations"]:
        if edge["predicate"] == "sobrepoe":
            target = edge["to"]
            edge["source_ids"] += published[(target["id"], target["version"])]["source_ids"]
    return batch


def minutes_in_diary(episodes):
    """Aggregate contiguous main activities in a documented 1,440-minute window.

    Code 'outra' means the episode is classified outside this selection.
    Any gap or unknown code makes the window incomplete and yields no totals.
    """
    counts = defaultdict(int)
    accepted = {row["code"] for row in selection("hio-atus-2024.tsv") if not row["parent"]}
    position = 0
    for episode in episodes:
        start, end, code = episode["start_minute"], episode["end_minute"], episode["code"]
        if (type(start) is not int or type(end) is not int
                or start != position or not start < end <= WINDOW
                or (code != "outra" and code not in accepted)):
            return None
        counts[code] += end - start
        position = end
    if position != WINDOW:
        return None
    return {code: counts[code] for code in sorted(accepted)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", type=Path)
    parser.add_argument("atus", type=Path)
    parser.add_argument("icf", type=Path)
    args = parser.parse_args()
    batch = build(review.load(args.base), pdf_layout(args.atus, ATUS), pdf_layout(args.icf, ICF))
    print(json.dumps(batch, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
