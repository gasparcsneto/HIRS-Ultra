#!/usr/bin/env python3
"""Verificação offline do envelope archival-catalog-attachment-bundle/v1 (Lote Accelerated 11).

O envelope é um esquema novo e versionado que envolve, sem alterar, o pacote arquivável
hirs-ultra.analysis.archival-dossier-bundle/v1 e acrescenta anexos descritivos de matrizes
determinísticas de catálogos:
- hirs-ultra.catalog.unified-matrix-summary/v1 (digest summary_sha256)
- hirs-ultra.catalog.curriculum-matrix/v1 (digest matrix_sha256)

O pacote interno é verificado pelo verificador existente
scripts/verify_consolidated_dossier.py, sem modificação. Cada anexo tem seu digest
recalculado com JSON canônico (chaves ordenadas, separadores compactos, UTF-8), em
paridade com a verificação WebCrypto do navegador.

Estritamente descritivo: registra presença, esquema e digests. Não produz escore,
índice, tendência, ranking nem inferência conjunta ou clínica. Não lê nem expõe
personal_entries.narrative ou personal_profile.alias.

Uso:
  python3 scripts/verify_archival_catalog_attachments.py envelope.json [--json]
  python3 scripts/verify_archival_catalog_attachments.py --compare envelope-a.json snapshot-b.json [--json]

Códigos de saída: 0 íntegro; 1 divergência; 2 erro de uso, arquivo ou esquema.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import verify_consolidated_dossier as vcd  # noqa: E402

ENVELOPE_SCHEMA = "hirs-ultra.analysis.archival-catalog-attachment-bundle/v1"
ARCHIVAL_BUNDLE_SCHEMA = "hirs-ultra.analysis.archival-dossier-bundle/v1"
ARCHIVAL_MANIFEST_SCHEMA = "hirs-ultra.evidence.archival-dossier-manifest/v1"
ATTACHABLE = {
    "hirs-ultra.catalog.unified-matrix-summary/v1": ("unified_matrix_summary", "summary_sha256"),
    "hirs-ultra.catalog.unified-matrix-summary/v2": ("unified_matrix_summary", "summary_sha256"),
    "hirs-ultra.catalog.unified-matrix-summary/v3": ("unified_matrix_summary", "summary_sha256"),
    "hirs-ultra.catalog.curriculum-matrix/v1": ("curriculum_matrix", "matrix_sha256"),
}
PRIVATE_FIELDS_EXCLUDED = ["personal_entries.narrative", "personal_profile.alias"]
ABSTENTION = (
    "Anexo estritamente descritivo de matrizes determinísticas de catálogos ao pacote arquivável. "
    "Registra apenas presença, esquema e digests SHA-256 verificados via WebCrypto. "
    "Não representa escore, índice, confiabilidade, norma, tendência, ranking, diagnóstico "
    "nem inferência conjunta ou clínica."
)


class EnvelopeUsageError(Exception):
    pass


def canonical_json(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def sha256_canonical(payload: Any) -> str:
    return hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


def is_sha256(value: Any) -> bool:
    return isinstance(value, str) and len(value) == 64 and all(c in "0123456789abcdef" for c in value)


def _has_forbidden_key(value: Any) -> bool:
    if isinstance(value, list):
        return any(_has_forbidden_key(v) for v in value)
    if isinstance(value, dict):
        for k, v in value.items():
            if k in ("personal_entries.narrative", "personal_profile.alias"):
                return True
            if _has_forbidden_key(v):
                return True
    return False


def load_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise EnvelopeUsageError(f"Não foi possível ler '{path}': {exc}") from exc


def verify_attachment(raw: Any, label: str) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise EnvelopeUsageError(f"{label}: o anexo deve ser um objeto JSON.")
    schema = raw.get("schema").strip() if isinstance(raw.get("schema"), str) else ""
    if schema not in ATTACHABLE:
        raise EnvelopeUsageError(
            f"{label}: esquema não anexável ('{schema or 'ausente'}'). "
            "Use unified-matrix-summary/v1, unified-matrix-summary/v2, unified-matrix-summary/v3 ou curriculum-matrix/v1."
        )
    kind, field = ATTACHABLE[schema]
    errors: list[str] = []
    declared = raw.get(field).strip() if isinstance(raw.get(field), str) else ""
    if not is_sha256(declared):
        errors.append(f"Campo '{field}' ausente ou inválido.")
    recomputed = sha256_canonical({k: v for k, v in raw.items() if k != field})
    digest_valid = is_sha256(declared) and recomputed == declared
    if is_sha256(declared) and not digest_valid:
        errors.append(f"Digest {field} divergente: declarado='{declared}', recalculado='{recomputed}'.")
    abstention = raw.get("abstention_statement")
    abstention_present = isinstance(abstention, str) and abstention.strip() != ""
    if not abstention_present:
        errors.append("Declaração de abstenção científica ausente.")
    priv_raw = raw.get("private_fields_excluded")
    priv = [v for v in priv_raw if isinstance(v, str)] if isinstance(priv_raw, list) else []
    privacy_ok = not _has_forbidden_key(raw) and all(f in priv for f in PRIVATE_FIELDS_EXCLUDED)
    if not privacy_ok:
        errors.append("Exclusão declarada de campos privados (narrative/alias) ausente ou incompleta.")
    return {
        "attachment_kind": kind,
        "schema": schema,
        "digest_field": field,
        "declared_sha256": declared,
        "recomputed_sha256": recomputed,
        "digest_valid": digest_valid,
        "abstention_present": abstention_present,
        "privacy_ok": privacy_ok,
        "valid": not errors,
        "errors": errors,
    }


def _index_payload(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows = [
        {
            "attachment_kind": e["attachment_kind"],
            "schema": e["schema"],
            "digest_field": e["digest_field"],
            "declared_sha256": e["declared_sha256"],
        }
        for e in entries
    ]
    return sorted(rows, key=lambda r: r["attachment_kind"])


def build_envelope(archival_bundle: dict[str, Any], attachments: list[Any], exported_at: str) -> dict[str, Any]:
    """Monta o envelope (mesma estrutura do navegador) a partir de um pacote arquivável v1."""
    if not attachments:
        raise EnvelopeUsageError("Informe ao menos um anexo de matriz de catálogo.")
    entries = []
    seen: set[str] = set()
    for idx, raw in enumerate(attachments):
        check = verify_attachment(raw, f"Anexo {idx + 1}")
        if not check["valid"]:
            raise EnvelopeUsageError(f"Anexo {idx + 1} inválido: {' '.join(check['errors'])}")
        if check["attachment_kind"] in seen:
            raise EnvelopeUsageError(f"Anexo duplicado: {check['attachment_kind']}.")
        seen.add(check["attachment_kind"])
        entries.append({
            "attachment_kind": check["attachment_kind"],
            "schema": check["schema"],
            "digest_field": check["digest_field"],
            "declared_sha256": check["declared_sha256"],
            "artifact": copy.deepcopy(raw),
        })
    entries.sort(key=lambda e: e["attachment_kind"])
    return {
        "schema": ENVELOPE_SCHEMA,
        "version": "1.0.0",
        "exported_at": exported_at,
        "descriptive_only": True,
        "archival_bundle": archival_bundle,
        "catalog_attachments": entries,
        "attachment_index_sha256": sha256_canonical(_index_payload(entries)),
        "abstention_statement": ABSTENTION,
        "private_fields_excluded": list(PRIVATE_FIELDS_EXCLUDED),
    }


def verify_envelope(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict) or raw.get("schema") != ENVELOPE_SCHEMA:
        raise EnvelopeUsageError("O arquivo não é um envelope archival-catalog-attachment-bundle/v1.")
    errors: list[str] = []
    inner = raw.get("archival_bundle")
    inner_result: dict[str, Any] | None = None
    manifest_sha = ""
    if not isinstance(inner, dict) or inner.get("schema") != ARCHIVAL_BUNDLE_SCHEMA:
        errors.append("archival_bundle ausente ou com esquema diferente de archival-dossier-bundle/v1.")
    elif not isinstance(inner.get("manifest"), dict) or inner["manifest"].get("schema") != ARCHIVAL_MANIFEST_SCHEMA:
        errors.append("archival_bundle.manifest ausente ou com esquema diferente de archival-dossier-manifest/v1.")
    else:
        manifest_sha = str(inner["manifest"].get("manifest_sha256") or "")
        try:
            inner_result = vcd.verify_snapshot(inner)
        except Exception as exc:  # erro de esquema no pacote interno
            errors.append(f"Pacote arquivável interno não verificável: {exc}")
        if inner_result is not None and not inner_result.get("self_integrity_valid", False):
            errors.append("Pacote arquivável interno com divergência de integridade.")
    listing = raw.get("catalog_attachments")
    if not isinstance(listing, list) or not listing:
        errors.append("catalog_attachments ausente ou vazio.")
        listing = []
    checks: list[dict[str, Any]] = []
    index_entries: list[dict[str, Any]] = []
    seen: set[str] = set()
    for idx, entry in enumerate(listing):
        if not isinstance(entry, dict):
            errors.append(f"catalog_attachments[{idx}] não é um objeto.")
            continue
        try:
            check = verify_attachment(entry.get("artifact"), f"catalog_attachments[{idx}].artifact")
        except EnvelopeUsageError as exc:
            errors.append(str(exc))
            continue
        for field in ("attachment_kind", "schema", "digest_field", "declared_sha256"):
            if entry.get(field) != check[field]:
                check["errors"].append(f"Campo '{field}' do anexo não corresponde ao artefato.")
                check["valid"] = False
        if check["attachment_kind"] in seen:
            check["errors"].append("Anexo duplicado.")
            check["valid"] = False
        seen.add(check["attachment_kind"])
        if not check["valid"]:
            errors.append(f"catalog_attachments[{idx}] inválido: {' '.join(check['errors'])}")
        checks.append(check)
        index_entries.append({
            "attachment_kind": entry.get("attachment_kind") if isinstance(entry.get("attachment_kind"), str) else "",
            "schema": entry.get("schema") if isinstance(entry.get("schema"), str) else "",
            "digest_field": entry.get("digest_field") if isinstance(entry.get("digest_field"), str) else "",
            "declared_sha256": entry.get("declared_sha256") if isinstance(entry.get("declared_sha256"), str) else "",
        })
    declared_index = raw.get("attachment_index_sha256") if isinstance(raw.get("attachment_index_sha256"), str) else ""
    recomputed_index = sha256_canonical(_index_payload(index_entries))
    index_valid = is_sha256(declared_index) and declared_index == recomputed_index
    if not index_valid:
        errors.append("attachment_index_sha256 divergente ou ausente.")
    return {
        "schema": ENVELOPE_SCHEMA,
        "archival_manifest_sha256": manifest_sha,
        "archival_bundle_verification": inner_result,
        "attachments": checks,
        "attachment_count": len(checks),
        "declared_index_sha256": declared_index,
        "recomputed_index_sha256": recomputed_index,
        "index_valid": index_valid,
        "valid": not errors,
        "errors": errors,
        "abstention_statement": ABSTENTION,
    }


def _side(raw: Any, label: str) -> dict[str, Any]:
    if isinstance(raw, dict) and raw.get("schema") == ENVELOPE_SCHEMA:
        ver = verify_envelope(raw)
        return {
            "label": label,
            "envelope": True,
            "envelope_valid": ver["valid"],
            "attachments": ver["attachments"],
            "errors": ver["errors"],
        }
    return {"label": label, "envelope": False, "envelope_valid": None, "attachments": [], "errors": []}


def compare_attachments(raw_a: Any, raw_b: Any, label_a: str = "A", label_b: str = "B") -> dict[str, Any]:
    a = _side(raw_a, label_a)
    b = _side(raw_b, label_b)
    kinds = {kind: schema for schema, (kind, _) in ATTACHABLE.items()}
    for c in a["attachments"] + b["attachments"]:
        kinds[c["attachment_kind"]] = c["schema"]
    rows = []
    for kind in sorted(kinds):
        ca = next((c for c in a["attachments"] if c["attachment_kind"] == kind), None)
        cb = next((c for c in b["attachments"] if c["attachment_kind"] == kind), None)
        if ca and cb:
            status = "presente_identico" if ca["declared_sha256"] == cb["declared_sha256"] else "presente_divergente"
        elif ca:
            status = "ausente_em_b"
        elif cb:
            status = "ausente_em_a"
        else:
            status = "ausente_em_ambos"
        rows.append({
            "attachment_kind": kind,
            "schema": (ca or cb or {}).get("schema", kinds[kind]),
            "status": status,
            "sha256_a": ca["declared_sha256"] if ca else None,
            "sha256_b": cb["declared_sha256"] if cb else None,
            "valid_a": ca["valid"] if ca else None,
            "valid_b": cb["valid"] if cb else None,
        })
    return {
        "schema": "hirs-ultra.analysis.snapshot-catalog-attachment-comparison/v1",
        "descriptive_only": True,
        "a": a,
        "b": b,
        "rows": rows,
        "abstention_statement": ABSTENTION,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verifica o envelope archival-catalog-attachment-bundle/v1.")
    parser.add_argument("arquivo", nargs="?", help="envelope a verificar")
    parser.add_argument("--compare", nargs=2, metavar=("A", "B"), help="compara descritivamente os anexos de dois arquivos")
    parser.add_argument("--json", action="store_true", help="saída em JSON")
    args = parser.parse_args(argv)
    try:
        if bool(args.arquivo) == bool(args.compare):
            raise EnvelopeUsageError("Informe um envelope ou --compare A B.")
        if args.compare:
            pa, pb = Path(args.compare[0]), Path(args.compare[1])
            result = compare_attachments(load_json(pa), load_json(pb), pa.name, pb.name)
            ok = all(side["envelope_valid"] is not False for side in (result["a"], result["b"]))
        else:
            result = verify_envelope(load_json(Path(args.arquivo)))
            ok = result["valid"]
    except EnvelopeUsageError as exc:
        print(f"Erro: {exc}", file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True))
    elif args.compare:
        for side in (result["a"], result["b"]):
            print(f"{side['label']}: envelope={side['envelope']} íntegro={side['envelope_valid']}")
        for row in result["rows"]:
            print(f"- {row['attachment_kind']}: {row['status']}")
    else:
        print("Envelope íntegro." if ok else "Envelope com divergência.")
        for c in result["attachments"]:
            print(f"- {c['attachment_kind']} ({c['schema']}): {'válido' if c['valid'] else 'inválido'} {c['declared_sha256']}")
        for err in result["errors"]:
            print(f"  erro: {err}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
