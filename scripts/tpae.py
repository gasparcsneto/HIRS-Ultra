#!/usr/bin/env python3
"""Evaluate private, version-bound TPAE receipts without reading or publishing items."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import stat
from urllib.parse import urlparse

if __package__:
    from . import sire_search as sire
else:
    import sire_search as sire

STEPS = ("direta_a", "direta_b", "reconciliacao", "retrotraducao", "equivalencia", "piloto", "validacao")
PRIVATE_USES = {"educacao", "pesquisa", "aplicacao"}
RESEARCH = {
    "fatorial_exploratoria", "fatorial_confirmatoria", "tri", "dif", "invariancia",
    "calibracao_bayesiana", "confiabilidade", "validade",
}
HUMAN_ONLY = {"reconciliacao", "equivalencia", "piloto", "validacao"}


def sha(value):
    return isinstance(value, str) and re.fullmatch("[0-9a-f]{64}", value) is not None


def text(value):
    return isinstance(value, str) and 0 < len(value.strip()) <= 250


def https(value):
    if not text(value):
        return False
    parsed = urlparse(value)
    return parsed.scheme == "https" and bool(parsed.hostname) and not (parsed.username or parsed.password)


def exact(value, keys):
    return isinstance(value, dict) and value.keys() == set(keys.split())


def digest(value):
    canonical = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode()).hexdigest()


def rights_decided(value, binding, expected_use):
    return (exact(value, "status source reviewer scope binding") and value["status"] == "confirmado"
            and https(value["source"]) and text(value["reviewer"])
            and value["scope"] == expected_use and value["binding"] == binding)


def quality_evidence(evidence, synthetic):
    if not exact(evidence, "location method_families semantic conceptual cultural response scoring outcome"):
        return False
    families = evidence["method_families"]
    if not isinstance(families, dict) or not set(families).issubset(RESEARCH):
        return False
    if not all(exact(value, "artifact finding") and sha(value["artifact"])
               and value["finding"] in {"favoravel", "contrario", "inconclusivo"}
               for value in families.values()):
        return False
    return (
        https(evidence["location"])
        and all(evidence[key] is True for key in ("semantic", "conceptual", "cultural", "response", "scoring"))
        and evidence["outcome"] == ("simulacao" if synthetic else "parecer_favoravel")
    )


def verify(manifest, allowed_ids):
    if not exact(manifest, "instrument original_edition version source_language target_language purpose synthetic source rights steps"):
        raise ValueError("manifesto com campos desconhecidos ou ausentes")
    if (manifest["instrument"] not in allowed_ids or not all(text(manifest[key]) for key in
        ("original_edition", "version", "source_language")) or manifest["target_language"] != "pt-BR"
        or manifest["source_language"].lower() == "pt-br"
        or manifest["purpose"] not in PRIVATE_USES or type(manifest["synthetic"]) is not bool
        or not exact(manifest["source"], "content response scoring") or not all(map(sha, manifest["source"].values()))
        or not exact(manifest["rights"], "translation reproduction")
        or not isinstance(manifest["steps"], dict) or not set(manifest["steps"]).issubset(STEPS)):
        raise ValueError("metadados de edição, finalidade ou fonte inválidos")

    binding = digest({key: manifest[key] for key in manifest if key not in {"rights", "steps"}})
    result = {"version": "1.0.0", "edition_sha256": binding, "status": "original",
              "stage": "direitos", "ready_for_specialist_review": False, "application_authorized": False}
    if not all(rights_decided(item, binding, manifest["purpose"]) for item in manifest["rights"].values()):
        if manifest["steps"]:
            raise ValueError("parecer de direitos vinculados à edição e finalidade obrigatório antes das etapas")
        return result

    source = manifest["source"]
    steps = manifest["steps"]
    expected = {
        "direta_a": [source["content"]], "direta_b": [source["content"]],
        "reconciliacao": ["direta_a", "direta_b"],
        "retrotraducao": ["reconciliacao"], "equivalencia": ["reconciliacao", "retrotraducao"],
        "piloto": ["equivalencia"], "validacao": ["equivalencia", "piloto"],
    }
    accepted = {}
    used_actors = set()
    for step in STEPS:
        result["stage"] = step
        if step not in steps:
            if any(id in steps for id in STEPS[STEPS.index(step) + 1 :]):
                raise ValueError("etapas posteriores exigem suas predecessoras")
            return result
        entry = steps[step]
        if not exact(entry, "actor role policy inputs output response scoring evidence"):
            raise ValueError(f"contrato incompleto na etapa {step}")
        inputs = [accepted.get(item, item) for item in expected[step]]
        if (not text(entry["actor"]) or entry["actor"] in used_actors or not sha(entry["output"])
            or entry["output"] in {*accepted.values(), source["content"]}
            or entry["inputs"] != inputs or entry["policy"] != binding
            or entry["role"] not in {"humano_habilitado", "humano_tradutor", "ia", "deterministico"}
            or (step in HUMAN_ONLY and entry["role"] != "humano_habilitado")
            or entry["response"] != source["response"] or entry["scoring"] != source["scoring"]):
            raise ValueError(f"independência, edição, escala de resposta ou pontuação divergente em {step}")
        if step in ("equivalencia", "piloto", "validacao"):
            if not quality_evidence(entry["evidence"], manifest["synthetic"]):
                raise ValueError(f"evidência de revisão incompleta em {step}")
            if step == "validacao":
                families = entry["evidence"]["method_families"]
                if (not all(families.get(key, {}).get("finding") == "favoravel"
                            for key in ("fatorial_confirmatoria", "confiabilidade", "validade"))
                    or any(value["finding"] == "contrario" for value in families.values())):
                    result["stage"] = "abstencao_evidencia_insuficiente_ou_contraria"
                    return result
        elif entry["evidence"] is not None:
            raise ValueError(f"evidência de validação fora da etapa de revisão em {step}")

        accepted[step] = entry["output"]
        used_actors.add(entry["actor"])
        if step == "reconciliacao":
            result["status"] = "preliminar"
        if step == "equivalencia":
            result["status"] = "adaptada_revisada"

    result["stage"] = "encaminhamento_humano"
    result["ready_for_specialist_review"] = not manifest["synthetic"]
    if not manifest["synthetic"]:
        result["status"] = "validada"
    else:
        result["status"] = "simulacao_de_validacao"
    return result


def known_ids():
    sources = [("skae-instruments", "candidates"), ("skae-ota", "candidates"),
               ("skae-expansion", "candidates"), ("sire", "dossiers"), ("registry", "instruments")]
    return {row["id"] for name, key in sources for row in sire.load(sire.ROOT / f"catalog/{name}.json")[key]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path, help="Metadados em arquivo privado, fora do checkout")
    args = parser.parse_args()
    try:
        path = args.manifest
        mode = path.lstat().st_mode
        parent = path.parent.lstat().st_mode
        if (not path.is_absolute() or not stat.S_ISREG(mode) or not stat.S_ISDIR(parent)
            or mode & 0o077 or parent & 0o077 or path.stat().st_size > 65_536
            or sire.ROOT in path.resolve().parents):
            raise ValueError("use um arquivo regular em diretório privado fora do checkout")
        print(json.dumps(verify(sire.load(path), known_ids()), ensure_ascii=False, indent=2))
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"Revisão recusada · {error}\n")


if __name__ == "__main__":
    main()
