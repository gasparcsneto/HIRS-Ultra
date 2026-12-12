#!/usr/bin/env python3
"""Check the Atlas catalogue bytes embedded in a local Rust test artifact."""

import argparse
import hashlib
import json
import mmap
import os
from pathlib import Path
import re
import stat
import subprocess
import sys


CATALOGUES = (
    "catalog/ontology.json",
    "catalog/ontology-scientific-classes.json",
    "catalog/ontology-observation-guides.json",
)


def git(repository, *args):
    return subprocess.run(
        ["git", "--no-replace-objects", *args], cwd=repository, check=True, capture_output=True,
    ).stdout


def verify(repository, commit, binary):
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("Informe o SHA completo do commit.")
    if git(repository, "rev-parse", "--verify", f"{commit}^{{commit}}").strip() != commit.encode():
        raise ValueError("O SHA informado deve identificar diretamente um commit.")

    blobs = {path: git(repository, "cat-file", "blob", f"{commit}:{path}") for path in CATALOGUES}
    editions = [json.loads(contents) for contents in blobs.values()]
    if not all(isinstance(edition, dict) for edition in editions):
        raise ValueError("Os catálogos devem ser objetos JSON.")
    release = editions[0].get("release")
    if not isinstance(release, str) or not release or any(
        edition.get("ontology_release") != release for edition in editions[1:]
    ):
        raise ValueError("As três edições do catálogo devem corresponder.")

    with os.fdopen(os.open(binary, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW), "rb") as stream:
        initial = os.fstat(stream.fileno())
        if not stat.S_ISREG(initial.st_mode) or initial.st_size == 0:
            raise ValueError("O artefato deve ser um arquivo regular e não vazio.")
        with mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ) as contents:
            missing = [path for path, blob in blobs.items() if contents.find(blob) < 0]
            if missing:
                raise ValueError("Conteúdo ausente ou divergente no artefato: " + ", ".join(missing))
            binary_hash = hashlib.sha256(contents).hexdigest()
        final = binary.lstat()
        if (initial.st_dev, initial.st_ino, initial.st_size, initial.st_mtime_ns, initial.st_ctime_ns) != (
            final.st_dev, final.st_ino, final.st_size, final.st_mtime_ns, final.st_ctime_ns
        ):
            raise ValueError("O artefato mudou durante a verificação.")

    return {
        "sha": commit,
        "atlas_release": release,
        "artifact_sha256": binary_hash,
        "embedded_catalogues": {path: hashlib.sha256(blob).hexdigest() for path, blob in blobs.items()},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repository", type=Path, default=Path.cwd())
    parser.add_argument("--sha", required=True)
    parser.add_argument("--binary", required=True, type=Path)
    args = parser.parse_args()
    try:
        evidence = verify(args.repository, args.sha, args.binary)
    except subprocess.CalledProcessError:
        print("Git não conseguiu ler o commit ou os catálogos requeridos.", file=sys.stderr)
        return 1
    except (OSError, ValueError) as error:
        print(error, file=sys.stderr)
        return 1
    print(json.dumps(evidence, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
