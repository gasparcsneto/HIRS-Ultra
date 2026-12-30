#!/usr/bin/env python3
"""Compare a reviewed Open Test Archive selection with DataCite metadata pages."""
import argparse
import json
import re
from pathlib import Path

if __package__:
    from . import sire_search as sire
else:
    import sire_search as sire


def compare(selection, pages):
    expected = {row["source"].removeprefix("https://doi.org/"): row for row in selection["candidates"]}
    if len(expected) != len(selection["candidates"]):
        raise ValueError("DOI candidato duplicado")
    found = {}
    for page in pages:
        for record in page["data"]:
            doi = sire.clean_doi(record["id"])
            if doi not in expected:
                continue
            attrs, row = record["attributes"], expected[doi]
            if (
                not re.fullmatch(r"10\.23668/psycharchives\.\d+", doi)
                or record["relationships"]["client"]["data"]["id"] != selection["repository"]
                or attrs["types"]["resourceType"] != "test"
                or attrs["titles"][0]["title"] != row["title"]
                or attrs["language"] != row["language"]
                or attrs["publicationYear"] != row["publication_year"]
            ):
                raise ValueError(f"metadados divergentes para {doi}")
            found[doi] = True
    missing = sorted(expected.keys() - found.keys())
    return {"selection_sha256": sire.digest(selection), "matched": len(found), "missing": missing}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pages", nargs="+", type=Path)
    parser.add_argument("--selection", type=Path, default=sire.ROOT / "catalog/skae-ota.json")
    args = parser.parse_args()
    report = compare(sire.load(args.selection), map(sire.load, args.pages))
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return bool(report["missing"])


if __name__ == "__main__":
    raise SystemExit(main())
