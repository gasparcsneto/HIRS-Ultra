#!/usr/bin/env python3
"""Verify one pinned SHA256 artifact without shell-to-checksum line formatting."""
import argparse
from hashlib import file_digest
from pathlib import Path
import re


def verify(path, expected):
    if not re.fullmatch(r"[0-9a-f]{64}", expected):
        raise ValueError("O SHA256 fixado precisa de 64 dígitos hexadecimais.")
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest() == expected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path)
    parser.add_argument("sha256")
    args = parser.parse_args()
    if not verify(args.artifact, args.sha256):
        parser.exit(1, "SHA256 divergente para o artefato.\n")


if __name__ == "__main__":
    main()
