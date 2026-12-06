#!/usr/bin/env python3
"""Store authorized source material and coordinate private translations."""
import argparse
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import re
import stat
import tempfile
import unicodedata

if __package__:
    from . import tpae
else:
    import tpae

MAX_BYTES = 2_000_000
KEY = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}")
INPUTS = {
    "direta_a": ("original",), "direta_b": ("original",),
    "reconciliacao": ("direta_a", "direta_b"), "retrotraducao": ("reconciliacao",),
    "equivalencia": ("original", "reconciliacao", "retrotraducao"),
}
NEGATIONS = {"nao", "nem", "no", "not", "never", "nunca", "nicht", "kein", "nie", "ohne"}


def private_dir(path):
    if (not path.is_absolute() or path != path.resolve() or tpae.sire.ROOT in (path, *path.parents)
            or not stat.S_ISDIR(path.lstat().st_mode) or path.lstat().st_mode & 0o077):
        raise ValueError("use uma pasta absoluta e privada, fora do checkout")


def read(path):
    private_dir(path.parent)
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as file:
        metadata = os.fstat(file.fileno())
        if not stat.S_ISREG(metadata.st_mode) or metadata.st_mode & 0o077:
            raise ValueError("use arquivos privados regulares")
        contents = file.read(MAX_BYTES + 1)
        if len(contents) > MAX_BYTES:
            raise ValueError("o documento excede o limite de tamanho")
        return json.loads(contents)


def write(path, data, *, create=False):
    private_dir(path.parent)
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", encoding="utf-8", delete=False) as file:
        temporary = Path(file.name)
        try:
            json.dump(data, file, ensure_ascii=False, allow_nan=False)
            if file.tell() > MAX_BYTES:
                raise ValueError("o documento excede o limite de tamanho")
            file.flush()
            os.fsync(file.fileno())
            if create:
                os.link(temporary, path)
            else:
                os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)


@contextmanager
def locked(case):
    private_dir(case)
    flags = os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK
    with os.fdopen(os.open(case / ".lock", flags, 0o600), "wb") as file:
        if not stat.S_ISREG(os.fstat(file.fileno()).st_mode):
            raise ValueError("arquivo de bloqueio inválido")
        fcntl.flock(file, fcntl.LOCK_EX)
        yield


def keyed(value, max_count):
    return (isinstance(value, dict) and 0 < len(value) <= max_count
            and all(KEY.fullmatch(k) and tpae.text(v) for k, v in value.items()))


def fingerprint(source):
    if (not tpae.exact(source, "items labels values scoring") or not keyed(source["items"], 200)
        or not keyed(source["labels"], 12) or not isinstance(source["values"], dict)
        or source["values"].keys() != source["labels"].keys()
        or not all(type(value) is int for value in source["values"].values())
        or len(set(source["values"].values())) != len(source["values"])
        or not isinstance(source["scoring"], dict)):
        raise ValueError("formulário, categorias ou contrato de pontuação inválidos")
    return {"content": tpae.digest(source), "response": tpae.digest(source["values"]),
            "scoring": tpae.digest(source["scoring"])}


def authorized(manifest, allowed):
    report = tpae.verify(manifest, allowed)
    if report["stage"] == "direitos":
        raise ValueError("a tradução e a reprodução exigem pareceres prévios para a finalidade")
    return report


def initialize(source_path, manifest, allowed):
    authorized(manifest, allowed)
    if manifest["steps"]:
        raise ValueError("abra a bancada com uma versão sem recibos; mantenha o histórico em outra pasta")
    source = read(source_path)
    if fingerprint(source) != manifest["source"]:
        raise ValueError("a impressão digital do formulário diverge da edição autorizada")
    return {"manifest": manifest, "source": source, "artifacts": {}}


def load_case(case, allowed):
    data = read(case / "case.json")
    manifest = data["manifest"]
    authorized(manifest, allowed)
    if fingerprint(data["source"]) != manifest["source"]:
        raise ValueError("o formulário armazenado diverge da autorização")
    if data["artifacts"].keys() != manifest["steps"].keys() or any(
        tpae.digest(artifact) != manifest["steps"][stage]["output"]
        for stage, artifact in data["artifacts"].items()
    ):
        raise ValueError("os artefatos divergem dos recibos")
    return data


def package(data, stage):
    if stage not in INPUTS or stage in data["artifacts"]:
        raise ValueError("etapa indisponível ou já registrada")
    inputs = {}
    for parent in INPUTS[stage]:
        if parent == "original":
            source = data["source"]
            inputs[parent] = {"items": source["items"], "labels": source["labels"]}
        elif parent in data["artifacts"]:
            inputs[parent] = data["artifacts"][parent]["document"]
        else:
            raise ValueError("complete os artefatos predecessores")
    return {"stage": stage, "edition": data["manifest"]["version"], "inputs": inputs,
            "response": data["manifest"]["source"]["response"], "scoring": data["manifest"]["source"]["scoring"]}


def tokens(text):
    folded = unicodedata.normalize("NFKD", text.casefold())
    plain = "".join(c for c in folded if not unicodedata.combining(c))
    return set(re.findall(r"[^\W_]+", plain))


def comparisons(left, right):
    marks = []
    for field in ("items", "labels"):
        for item_id, first in left[field].items():
            second = right[field][item_id]
            a, b = tokens(first), tokens(second)
            distance = 1 - len(a & b) / max(1, len(a | b))
            flags = []
            if distance >= 0.5:
                flags.append("vocabulário divergente")
            if (a & NEGATIONS) != (b & NEGATIONS):
                flags.append("negação a conferir")
            if {x for x in a if x.isdecimal()} != {x for x in b if x.isdecimal()}:
                flags.append("numeral a conferir")
            marks.append({"field": field, "id": item_id, "lexical_distance": distance, "flags": flags})
    return marks


def record(data, stage, proposal, allowed):
    request = package(data, stage)
    if not tpae.exact(proposal, "actor role document response scoring"):
        raise ValueError("proposta com campos desconhecidos ou ausentes")
    original = data["source"]
    manifest = data["manifest"]
    report = authorized(manifest, allowed)
    document = proposal["document"]
    if stage == "equivalencia":
        if not tpae.exact(document, "decisions evidence"):
            raise ValueError("exija parecer de equivalência por item e categoria")
        expected = {f"{field}.{id}" for field in ("items", "labels") for id in original[field]}
        if (not isinstance(document["decisions"], dict) or document["decisions"].keys() != expected
            or any(not tpae.exact(d, "decision reason") or d["decision"] not in {"preservada", "adaptada"}
                   or not tpae.text(d["reason"]) for d in document["decisions"].values())):
            raise ValueError("a revisão cultural contém decisões ausentes ou pendentes")
    elif (not tpae.exact(document, "items labels")
          or any(not keyed(document[field], 200) or document[field].keys() != original[field].keys()
                 for field in ("items", "labels"))):
        raise ValueError("preserve os identificadores de todos os itens e categorias")
    if any(proposal[key] != request[key] for key in ("response", "scoring")):
        raise ValueError("escala de resposta ou pontuação alterada")
    proposal = {**proposal, "stage": stage, "edition": request["edition"]}
    source = manifest["source"]
    dependency = {
        "direta_a": ("original",), "direta_b": ("original",),
        "reconciliacao": ("direta_a", "direta_b"), "retrotraducao": ("reconciliacao",),
        "equivalencia": ("reconciliacao", "retrotraducao"),
    }
    receipt = {key: proposal[key] for key in ("actor", "role", "response", "scoring")}
    receipt.update(
        policy=report["edition_sha256"],
        inputs=[source["content"] if item == "original" else manifest["steps"][item]["output"]
                for item in dependency[stage]],
        output=tpae.digest(proposal), evidence=document.get("evidence"),
    )
    proposed = {**manifest, "steps": {**manifest["steps"], stage: receipt}}
    authorized(proposed, allowed)
    return {**data, "manifest": proposed, "artifacts": {**data["artifacts"], stage: proposal}}


def status(data, allowed):
    report = authorized(data["manifest"], allowed)
    return {
        "edition": data["manifest"]["version"],
        "stage": report["stage"],
        "recorded_stages": [stage for stage in INPUTS if stage in data["artifacts"]],
        "ready_for_specialist_review": report["ready_for_specialist_review"],
        "application_authorized": report["application_authorized"],
    }


def handoff(data, allowed):
    stage = authorized(data["manifest"], allowed)["stage"]
    if stage not in INPUTS:
        raise ValueError("a próxima revisão exige um protocolo humano externo à bancada")
    return package(data, stage)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    operations = parser.add_subparsers(dest="operation", required=True)
    operations.add_parser("fingerprint").add_argument("source", type=Path)
    for name in ("init", "request", "record", "compare", "receipts", "status", "handoff"):
        command = operations.add_parser(name)
        command.add_argument("case", type=Path)
        if name == "init":
            command.add_argument("source", type=Path)
            command.add_argument("manifest", type=Path)
        elif name in {"request", "record"}:
            command.add_argument("stage", choices=INPUTS)
            command.add_argument("path", type=Path)
        elif name in {"compare", "receipts", "status", "handoff"}:
            command.add_argument("path", type=Path)
    args = parser.parse_args()
    try:
        if args.operation == "fingerprint":
            print(json.dumps(fingerprint(read(args.source))))
            return
        allowed = tpae.known_ids()
        with locked(args.case):
            state = args.case / "case.json"
            if args.operation == "init":
                write(state, initialize(args.source, read(args.manifest), allowed), create=True)
                return
            data = load_case(args.case, allowed)
            if args.operation == "request":
                write(args.path, package(data, args.stage), create=True)
            elif args.operation == "record":
                write(state, record(data, args.stage, read(args.path), allowed))
            elif args.operation == "receipts":
                write(args.path, data["manifest"], create=True)
            elif args.operation == "status":
                write(args.path, status(data, allowed), create=True)
            elif args.operation == "handoff":
                write(args.path, handoff(data, allowed), create=True)
            else:
                drafts = data["artifacts"]
                if not {"direta_a", "direta_b"}.issubset(drafts):
                    raise ValueError("duas traduções diretas são necessárias para comparar")
                pairs = {"diretas": comparisons(drafts["direta_a"]["document"], drafts["direta_b"]["document"])}
                if "retrotraducao" in drafts:
                    pairs["original_retrotraducao"] = comparisons(data["source"], drafts["retrotraducao"]["document"])
                write(args.path, {"method": "triagem_lexical", "comparisons": pairs}, create=True)
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"Operação recusada · {error}\n")


if __name__ == "__main__":
    main()
