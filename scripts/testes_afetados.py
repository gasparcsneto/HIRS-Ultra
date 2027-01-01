#!/usr/bin/env python3
"""Seleção determinística de testes afetados durante um lote de desenvolvimento.

Auxílio ao desenvolvedor. Não substitui a bateria integral obrigatória ao fim
do lote nem a CI, que continua executando a suíte completa em push e
pull_request.

Uso:
  python3 scripts/testes_afetados.py [--base REF] [--json] [--executar]

Sem --base, usa a base de mesclagem entre HEAD e origin/main (ou main).
Os arquivos alterados incluem commits desde a base, alterações preparadas,
não preparadas e arquivos novos não rastreados.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path, PurePosixPath

ROOT_DIR = None

SUITES = ("rust", "python", "playwright")

PYTHON_ALL = "tests"

# Caminhos críticos: qualquer alteração exige a bateria integral imediatamente.
CRITICAL_PREFIXES = (
    (".github/", "workflow da CI"),
    ("server/migrations/", "migração"),
    ("server/src/storage", "armazenamento, criptografia ou consentimento"),
    ("web/e2e/start-server.sh", "inicialização do servidor de testes"),
)
CRITICAL_FILES = {
    "server/src/auth.rs": "autenticação e permissões",
    "server/src/http.rs": "autenticação, permissões e consentimento na API",
    "server/src/main.rs": "inicialização do servidor, acesso e permissões",
    "server/src/maintenance.rs": "manutenção, recuperação e permissões de arquivos",
    "web/src/access.tsx": "acesso local e autenticação na interface",
    "Cargo.toml": "manifesto de compilação",
    "Cargo.lock": "dependências travadas",
    "server/Cargo.toml": "manifesto de compilação",
    "rust-toolchain.toml": "versão do compilador",
    "web/package.json": "manifesto web",
    "web/package-lock.json": "dependências web travadas",
    "web/playwright.config.ts": "configuração dos testes de navegador",
    "scripts/preflight": "verificação obrigatória",
    "scripts/private_dirs.sh": "permissões de diretórios privados",
    "scripts/verify_ci.py": "verificação da CI",
    "scripts/verify_checksum.py": "verificação de integridade de download da CI",
    "scripts/hirs": "inicialização local",
    ".gitleaks.toml": "varredura de segredos",
    ".gitleaksignore": "varredura de segredos",
    ".gitignore": "arquivos rastreados",
    "AGENTS.md": "política do repositório",
}
CRITICAL_WORDS = (
    ("consent", "consentimento"),
    ("crypto", "criptografia"),
    ("cipher", "criptografia"),
    ("auth", "autenticação"),
    ("permission", "permissões"),
    ("permiss", "permissões"),
    ("migra", "migração"),
    ("secret", "segredos"),
    ("security", "segurança"),
    ("seguranca", "segurança"),
)

# Scripts Python e os módulos de teste que os exercitam.
SCRIPT_TESTS = {
    "scripts/classify_ontology.py": ("tests.test_catalogs",),
    "scripts/compare_serial_order.py": ("tests.test_catalogs",),
    "scripts/materialize_hmaa_guides.py": ("tests.test_catalogs",),
    "scripts/ci_incidents.py": ("tests.test_ci_incidents", "tests.test_engineering_failure_memory"),
    "scripts/engineering_failure_memory.py": ("tests.test_engineering_failure_memory",),
    "scripts/haes.py": ("tests.test_haes", "tests.test_haes_next_lot"),
    "scripts/haes_next_lot.py": ("tests.test_haes_next_lot",),
    "scripts/acquire_ontology.py": ("tests.test_ontology_expansion",),
    "scripts/audit_ontology_integrity.py": ("tests.test_ontology_integrity",),
    "scripts/audit_scientific_references.py": ("tests.test_scientific_references",),
    "scripts/audit_protocols_and_indicators.py": ("tests.test_protocols_and_indicators",),
    "scripts/audit_auxiliary_catalogs.py": ("tests.test_auxiliary_catalogs",),
    "scripts/audit_operational_catalogs.py": ("tests.test_operational_catalogs",),
    "scripts/build_protocol_indicator_matrix.py": ("tests.test_protocol_indicator_matrix",),
    "scripts/build_skae_lineage_matrix.py": ("tests.test_skae_lineage_matrix",),
    "scripts/build_hmaa_family_matrix.py": ("tests.test_hmaa_family_matrix",),
    "scripts/build_unified_catalog_matrix.py": ("tests.test_unified_catalog_matrix",),
    "scripts/build_curriculum_matrix.py": ("tests.test_curriculum_matrix",),
    "scripts/verify_archival_catalog_attachments.py": ("tests.test_archival_catalog_attachments",),
    "scripts/audit_catalog_governance.py": ("tests.test_audit_catalog_governance",),
    "scripts/audit_scientific_coverage.py": ("tests.test_ontology_expansion", "tests.test_scientific_coverage"),
    "scripts/review_ontology.py": ("tests.test_ontology_review",),
    "scripts/sire_review.py": ("tests.test_sire_pipeline", "tests.test_skae"),
    "scripts/sire_search.py": ("tests.test_sire_pipeline", "tests.test_skae"),
    "scripts/skae.py": ("tests.test_skae",),
    "scripts/tpae.py": ("tests.test_tpae", "tests.test_tpae_workbench"),
    "scripts/tpae_workbench.py": ("tests.test_tpae_workbench",),
    "scripts/verify_consolidated_dossier.py": ("tests.test_verify_consolidated_dossier",),
    "scripts/verify_local_rust_atlas.py": ("tests.test_verify_local_rust_atlas",),
    "scripts/testes_afetados.py": ("tests.test_testes_afetados",),
}

DOC_FILES = {"README.md", "HUMAN_ACTION_REQUIRED.md"}


def critical_reason(path: str) -> str | None:
    if path in CRITICAL_FILES:
        return CRITICAL_FILES[path]
    for prefix, reason in CRITICAL_PREFIXES:
        if path.startswith(prefix):
            return reason
    lowered = path.lower()
    # Palavras críticas no nome do arquivo, fora de docs e catálogos de dados.
    name = PurePosixPath(lowered).name
    if not (lowered.startswith("docs/") or lowered.startswith("catalog/") or lowered in DOC_FILES):
        for word, reason in CRITICAL_WORDS:
            if word in name:
                return reason
    return None


def classify(path: str):
    """Retorna (suites, módulos_python, motivo_integral)."""
    reason = critical_reason(path)
    if reason:
        return set(), set(), reason
    if path.startswith("docs/") or path in DOC_FILES or path == "catalog/NOTICE.md":
        return set(), set(), None
    if path.startswith("catalog/") or path.startswith("schemas/"):
        return {"rust", "python", "playwright"}, {PYTHON_ALL}, None
    if path.startswith("web/src/") or path in {"web/index.html", "web/tsconfig.json"}:
        if path == "web/src/style.css" or path == "web/tsconfig.json":
            return {"playwright"}, set(), None
        return {"python", "playwright"}, {"tests.test_integridade_links_internos", "tests.test_nomes_tabelas_interface"}, None
    if path.startswith("web/e2e/"):
        return {"playwright"}, set(), None
    if path == "server/src/research/hmaa.rs":
        return {"rust", "python", "playwright"}, {"tests.test_integridade_links_internos", "tests.test_nomes_tabelas_interface"}, None
    if path.startswith("server/src/") and path.endswith(".rs"):
        return {"rust", "playwright"}, set(), None
    if path.startswith("tests/") and path.endswith(".py"):
        name = PurePosixPath(path).name
        if name.startswith("test_"):
            return {"python"}, {"tests." + name[:-3]}, None
        return set(), set(), "caminho de teste Python não reconhecido"
    if path in SCRIPT_TESTS:
        return {"python"}, set(SCRIPT_TESTS[path]), None
    return set(), set(), "caminho desconhecido"


def select(paths):
    changed = sorted(set(p.strip() for p in paths if p.strip()))
    suites: set[str] = set()
    modules: set[str] = set()
    full_reasons = []
    details = []
    for path in changed:
        s, m, reason = classify(path)
        if reason:
            full_reasons.append({"arquivo": path, "motivo": reason})
        suites |= s
        modules |= m
        details.append({
            "arquivo": path,
            "suites": sorted(s),
            "python": sorted(m),
            "integral": reason,
        })
    full = bool(full_reasons)
    if full:
        suites = set(SUITES)
        modules = {PYTHON_ALL}
    if PYTHON_ALL in modules:
        modules = {PYTHON_ALL}
    python_modules = sorted(modules)
    commands = []
    if "rust" in suites:
        commands.append("cargo test --locked")
    if "python" in suites:
        if python_modules == [PYTHON_ALL]:
            commands.append("python3 -m unittest discover -s tests -v")
        elif python_modules:
            commands.append("python3 -m unittest -v " + " ".join(python_modules))
    if "playwright" in suites:
        commands.append("npm --prefix web run build")
        commands.append("cargo build --locked")
        commands.append("npm --prefix web test -- --retries=0")
    return {
        "modo": "integral" if full else ("parcial" if suites else "nenhum"),
        "arquivos": changed,
        "suites": [s for s in SUITES if s in suites],
        "python": python_modules,
        "motivos_integral": full_reasons,
        "detalhes": details,
        "comandos": commands,
        "aviso": "Auxílio durante o lote. Execute a bateria integral ao fim do lote; a CI executa sempre a suíte completa.",
    }


def git(root, *args) -> str:
    return subprocess.run(
        ["git", *args], cwd=root, check=True, capture_output=True, text=True
    ).stdout


def default_base(root) -> str:
    for ref in ("origin/main", "main"):
        try:
            return git(root, "merge-base", "HEAD", ref).strip()
        except subprocess.CalledProcessError:
            continue
    raise SystemExit("Não foi possível determinar a base; informe --base.")


# Artefatos locais de dependências e ferramentas. Diretórios com estes nomes também
# podem ser links simbólicos (por exemplo, worktrees que compartilham dependências).
LOCAL_ARTIFACT_DIRS = {
    "node_modules", "__pycache__", ".venv", "venv",
    ".pytest_cache", ".mypy_cache", ".ruff_cache",
}
LOCAL_ARTIFACT_ROOTS = (
    "target", "web/dist", "web/playwright-report", "web/test-results",
)
LOCAL_ARTIFACT_FILES = {".DS_Store", "Thumbs.db"}


def is_local_artifact(root, path: str) -> bool:
    """Identifica artefatos locais; a decisão de ignorá-los vale apenas para caminhos não rastreados."""
    clean = path.rstrip("/")
    posix = PurePosixPath(clean)
    if not clean or posix.is_absolute() or ".." in posix.parts:
        return False

    def container(prefix: str) -> bool:
        # Conteúdo de um diretório de artefatos, ou o próprio diretório/link simbólico.
        if clean != prefix:
            return True
        full = Path(root or ".") / clean
        return full.is_symlink() or full.is_dir()

    parts = posix.parts
    if posix.name in LOCAL_ARTIFACT_FILES:
        return True
    for root_name in LOCAL_ARTIFACT_ROOTS:
        if (clean == root_name or clean.startswith(root_name + "/")) and container(root_name):
            return True
    for i, part in enumerate(parts):
        if part in LOCAL_ARTIFACT_DIRS and container("/".join(parts[: i + 1])):
            return True
    return False


def ignored_untracked(root, untracked: set[str]) -> set[str]:
    """Retorna os caminhos não rastreados que o Git ignora. Em caso de erro, não descarta nenhum."""
    if not untracked:
        return set()
    proc = subprocess.run(
        ["git", "check-ignore", "-z", "--stdin"],
        cwd=root,
        input="\0".join(sorted(untracked)) + "\0",
        capture_output=True,
        text=True,
    )
    if proc.returncode not in (0, 1):
        return set()
    return {n for n in proc.stdout.split("\0") if n}


def changed_files(root, base: str):
    names = set()
    for args in (
        ("diff", "--name-only", "--no-renames", "-z", base, "--"),
        ("diff", "--name-only", "--no-renames", "-z", "--cached", "--"),
    ):
        names.update(n for n in git(root, *args).split("\0") if n)

    # Somente caminhos não rastreados podem ser descartados. Toda alteração rastreada,
    # preparada ou registrada desde a base continua sendo classificada.
    untracked = {n for n in git(root, "ls-files", "--others", "--exclude-standard", "-z").split("\0") if n}
    tracked = {n for n in git(root, "ls-files", "-z").split("\0") if n}
    candidates = untracked - names - tracked
    ignored = ignored_untracked(root, candidates)
    for path in untracked:
        if path in candidates and (path in ignored or is_local_artifact(root, path)):
            continue
        names.add(path)
    return sorted(names)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--base", help="referência Git de comparação")
    parser.add_argument("--json", action="store_true", help="saída em JSON")
    parser.add_argument("--executar", action="store_true", help="executa os comandos selecionados em sequência")
    parser.add_argument("--arquivo", action="append", default=[], help="classifica estes caminhos sem consultar o Git")
    args = parser.parse_args(argv)
    root = git(None, "rev-parse", "--show-toplevel").strip()
    if args.arquivo:
        paths = args.arquivo
        base = None
    else:
        base = args.base or default_base(root)
        paths = changed_files(root, base)
    plan = select(paths)
    plan["base"] = base
    if args.json:
        print(json.dumps(plan, ensure_ascii=False, indent=2, sort_keys=True))
    else:
        print(f"Modo: {plan['modo']}")
        if base:
            print(f"Base: {base}")
        print(f"Arquivos alterados: {len(plan['arquivos'])}")
        for item in plan["motivos_integral"]:
            print(f"  integral: {item['arquivo']} ({item['motivo']})")
        print("Suítes: " + (", ".join(plan["suites"]) or "nenhuma"))
        if plan["python"]:
            print("Python: " + ", ".join(plan["python"]))
        for command in plan["comandos"]:
            print("  " + command)
        print(plan["aviso"])
    if args.executar:
        for command in plan["comandos"]:
            print(f"+ {command}", flush=True)
            code = subprocess.run(["bash", "-o", "pipefail", "-c", command], cwd=root).returncode
            if code != 0:
                return code
    return 0


if __name__ == "__main__":
    sys.exit(main())
