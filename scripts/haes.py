#!/usr/bin/env python3
"""Supervise public engineering work through two Codex roles and deterministic gates."""
import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path, PurePosixPath
import re
import signal
import sqlite3
import stat
import subprocess
import sys
import time
from uuid import uuid4

if __package__:
    from . import verify_ci
else:
    import verify_ci

ROOT = Path(__file__).resolve().parents[1]
PROFILES = {
    # cycles, model dispatches, correction attempts, elapsed seconds, per role seconds
    "economico": (2, 5, 1, 3600, 420),
    "equilibrado": (2, 8, 2, 5400, 600),
    "maxima-qualidade": (2, 10, 3, 7200, 900),
}
ROLES = {"develop": "developer", "review": "strategic_review"}
USAGE = ("input_tokens", "output_tokens", "reasoning_tokens", "cached_input_tokens")
GUIDANCE = ["AGENTS.md", "docs/plano-diretor.md", "docs/engenharia-ci.md", "docs/efm.md"]
# Only these known engineering docs qualify for deterministic-only review.
LOW_RISK = {"README.md", "docs/engenharia-ci.md", "docs/efm.md"}
GATE_FILES = {".gitleaks.toml", "AGENTS.md", "scripts/preflight", "scripts/verify_ci.py",
              "scripts/haes.py", "scripts/ci_incidents.py", "scripts/engineering_failure_memory.py",
              "scripts/private_dirs.sh", "web/e2e/start-server.sh", "web/playwright.config.ts"}
TEST_ENV = {"PATH", "TMPDIR", "LANG", "LC_ALL", "TERM", "LD_LIBRARY_PATH", "SSL_CERT_FILE",
            "CARGO_HOME", "CARGO_TARGET_DIR", "RUSTUP_HOME", "PLAYWRIGHT_BROWSERS_PATH",
            "PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS", "HIRS_PYTHON", "HIRS_GITLEAKS",
            "npm_config_cache"}
SHA = re.compile(r"[a-f0-9]{40}")
SLUG = re.compile(r"[a-z0-9][a-z0-9_-]{0,47}")
SAFE_PATH = re.compile(r"[a-zA-Z0-9_./-]{1,180}")
PROTECTED_BRANCHES = {"feat/mobile-private-alpha", "main", "master"}
SCHEMA = """
CREATE TABLE IF NOT EXISTS campaign (
    id INTEGER PRIMARY KEY CHECK(id=1), profile TEXT NOT NULL, started REAL,
    paused INTEGER NOT NULL DEFAULT 0, limits TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY, specification TEXT NOT NULL, enrolled INTEGER NOT NULL,
    phase TEXT NOT NULL DEFAULT 'queued', attempt INTEGER NOT NULL DEFAULT 0,
    sha TEXT, risk TEXT, changes TEXT, summary TEXT, recommendation TEXT
);
CREATE TABLE IF NOT EXISTS actions (
    id TEXT PRIMARY KEY, task TEXT NOT NULL REFERENCES tasks(id),
    phase TEXT NOT NULL, sha TEXT NOT NULL, attempt INTEGER NOT NULL,
    started REAL NOT NULL, deadline REAL NOT NULL, outcome TEXT,
    completed REAL, result TEXT, request TEXT NOT NULL, running INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_action ON actions((1)) WHERE outcome IS NULL;
"""


class Blocked(ValueError):
    """A missing authorization, proof or available budget stopped execution."""


def session_clock():
    anchor = time.time() - time.monotonic()
    return lambda: anchor + time.monotonic()


def dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def checked_string(value, max_chars):
    if not isinstance(value, str) or not value.strip() or len(value) > max_chars or "\x00" in value:
        raise Blocked("Texto ausente ou fora do tamanho permitido.")
    return value.strip()


def checked_sha(value):
    if not isinstance(value, str) or SHA.fullmatch(value) is None:
        raise Blocked("Informe o SHA completo.")
    return value


def safe_path(value):
    if not isinstance(value, str) or not SAFE_PATH.fullmatch(value):
        raise Blocked("Caminho inválido.")
    path = PurePosixPath(value)
    if str(path) != value or path.is_absolute() or any(part.startswith(".") for part in path.parts):
        # Only the CI's explicitly versioned files under .github are allowed.
        if not value.startswith(".github/workflows/") or any(p in {".", ".."} for p in value.split("/")):
            raise Blocked("Caminho fora da superfície revisável.")
    return value


def task_spec(value):
    keys = {"id", "goal", "base", "pr", "branch", "scope"}
    if not isinstance(value, dict) or value.keys() != keys:
        raise Blocked("A tarefa deve declarar id, goal, base, pr, branch e scope.")
    branch = value["branch"]
    if (not isinstance(branch, str) or branch in PROTECTED_BRANCHES
            or not re.fullmatch(r"(?:feat|fix|docs|chore|haes)/[a-z0-9][a-z0-9_-]{0,62}", branch)):
        raise Blocked("Use uma branch de desenvolvimento distinta da prévia estável.")
    if not isinstance(value["id"], str) or not SLUG.fullmatch(value["id"]):
        raise Blocked("Identificador de tarefa inválido.")
    if type(value["pr"]) is not int or value["pr"] < 1:
        raise Blocked("O PR precisa ser identificado antes da entrada na fila.")
    scope = value["scope"]
    if not isinstance(scope, list) or not 1 <= len(scope) <= 64:
        raise Blocked("Delimite um conjunto de até 64 arquivos de engenharia.")
    return {**value, "scope": sorted(set(map(safe_path, scope))),
            "goal": checked_string(value["goal"], 500), "base": checked_sha(value["base"])}


def private_connection(folder):
    if not folder.is_absolute():
        raise Blocked("Informe um diretório absoluto e privado para o estado.")
    if folder.resolve().is_relative_to(ROOT):
        raise Blocked("Mantenha o estado fora do checkout.")
    folder.mkdir(mode=0o700, exist_ok=True)
    info = folder.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise Blocked("O diretório de estado deve pertencer ao operador e ter modo 0700.")
    path = folder / "supervisor.sqlite3"
    descriptor = os.open(path, os.O_RDONLY | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    try:
        info = os.fstat(descriptor)
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
                or info.st_mode & 0o077 or info.st_nlink != 1):
            raise Blocked("Arquivo de estado incompatível com armazenamento privado.")
    finally:
        os.close(descriptor)
    db = sqlite3.connect(path, timeout=7)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


def model_route(profile, role, risk, models):
    """Rank only the platform-provided model/effort combinations."""
    effort = "high" if risk == "advanced" else "medium"
    if profile == "economico" and risk == "standard":
        effort = "low"
    slugs = ("gpt-6.2-astra", "gpt-6.2-sol") if profile == "maxima-qualidade" and effort == "high" else (
        ("gpt-6-luna", "gpt-6.2-sol") if effort == "low" else ("gpt-6.2-sol", "gpt-6.2-astra")
    )
    for slug in (*slugs, *sorted(models)):
        if effort in models.get(slug, ()):
            return {"role": role, "model": slug, "effort": effort}
    return {"role": role, "model": None, "effort": effort}


def validate_usage(value):
    if value is None:
        return None
    if not isinstance(value, dict) or set(value) - set(USAGE):
        raise Blocked("Formato de telemetria incompatível.")
    for n in value.values():
        if type(n) is not int or n < 0:
            raise Blocked("Telemetria inválida.")
    if (value.get("cached_input_tokens", 0) > value.get("input_tokens", float("inf"))
            or value.get("reasoning_tokens", 0) > value.get("output_tokens", float("inf"))):
        raise Blocked("Totais de telemetria incompatíveis.")
    return value


class Supervisor:
    def __init__(self, folder, profile="equilibrado", clock=None, limits=None):
        self.db = private_connection(folder)
        self.folder = folder
        self.clock = clock or session_clock()
        self.db.executescript(SCHEMA)
        ceiling = PROFILES[profile]
        limits = limits or {}
        configured = tuple(limits.get(index, default) for index, default in enumerate(ceiling))
        if any(not 1 <= value <= default for value, default in zip(configured, ceiling)):
            raise Blocked("Os limites locais devem ser positivos e estão limitados pelo perfil selecionado.")
        with self.db:
            self.db.execute("INSERT OR IGNORE INTO campaign(id,profile,limits) VALUES(1,?,?)",
                            (profile, dump(configured)))
        if limits and tuple(json.loads(self.config()["limits"])) != configured:
            raise Blocked("Os limites de uma campanha existente são imutáveis.")

    def limits(self):
        return json.loads(self.config()["limits"])

    @contextmanager
    def transaction(self):
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            yield

    def config(self):
        return self.db.execute("SELECT * FROM campaign").fetchone()

    def enroll(self, specification):
        spec = task_spec(specification)
        with self.transaction():
            existing = [json.loads(row[0]) for row in self.db.execute("SELECT specification FROM tasks")]
            if any(item["pr"] == spec["pr"] and item["base"] == spec["base"] for item in existing):
                raise Blocked("Já existe uma tarefa para este PR e base. Consolide as alterações relacionadas.")
            order = self.db.execute("SELECT count(*) FROM tasks").fetchone()[0]
            self.db.execute("INSERT INTO tasks(id,specification,enrolled) VALUES(?,?,?)",
                            (spec["id"], dump(spec), order))

    def set_pause(self, value):
        with self.transaction():
            self.db.execute("UPDATE campaign SET paused=?", (int(value),))

    def claim(self, models=None):
        with self.transaction():
            config = self.config()
            if config["paused"]:
                return {"state": "paused"}
            action = self.db.execute("SELECT * FROM actions WHERE outcome IS NULL").fetchone()
            if action:
                if self.clock() >= action["deadline"]:
                    return {"state": "reconcile", "lease": action["id"], "task": action["task"], "phase": action["phase"]}
                if action["phase"] in ROLES or action["running"]:
                    return {"state": "busy", "lease": action["id"], "task": action["task"], "phase": action["phase"]}
                return json.loads(action["request"])
            last = self.db.execute("SELECT recommendation FROM tasks WHERE phase='done' AND recommendation IS NOT NULL ORDER BY rowid DESC LIMIT 1").fetchone()
            recommendation = last[0] if last else None
            queued = self.db.execute(
                """SELECT * FROM tasks WHERE phase NOT IN ('done','blocked')
                   ORDER BY phase='queued', id!=?, enrolled LIMIT 1""", (recommendation or "",),
            ).fetchone()
            if not queued:
                state = "blocked" if self.db.execute("SELECT 1 FROM tasks WHERE phase='blocked'").fetchone() else "empty"
                return {"state": state}
            maximum, calls, _, seconds, role_seconds = self.limits()
            now = self.clock()
            latest = self.db.execute("SELECT max(coalesce(completed,started)) FROM actions").fetchone()[0]
            if latest is not None and now < latest:
                raise Blocked("O relógio recuou em relação ao histórico persistente.")
            if config["started"] is not None:
                seconds -= now - config["started"]
            if seconds < 1:
                return {"state": "budget", "resource": "elapsed_seconds"}
            phase = queued["phase"]
            if phase == "queued":
                count = self.db.execute("SELECT count(*) FROM tasks WHERE phase!='queued'").fetchone()[0]
                if count >= maximum:
                    return {"state": "budget", "resource": "cycles"}
                phase = "develop"
            if phase in ROLES:
                count = self.db.execute("SELECT count(*) FROM actions WHERE phase IN ('develop','review')").fetchone()[0]
                if count >= calls:
                    return {"state": "budget", "resource": "dispatches"}
            spec = json.loads(queued["specification"])
            sha = queued["sha"] or spec["base"]
            scoped_risk = "standard" if set(spec["scope"]) <= LOW_RISK else "advanced"
            risk = queued["risk"] or scoped_risk
            lease = uuid4().hex
            allowance = max(1, int(min(seconds, role_seconds if phase in ROLES else (1200 if phase == "local" else 660))))
            self.db.execute("UPDATE campaign SET started=coalesce(started,?)", (now,))
            self.db.execute("UPDATE tasks SET phase=? WHERE id=?", (phase, spec["id"]))
            recent = self.db.execute("SELECT id,sha,summary FROM tasks WHERE phase='done' ORDER BY rowid DESC LIMIT 1").fetchone()
            packet = {"state": "claimed", "lease": lease, "task": spec, "phase": phase, "sha": sha,
                      "attempt": queued["attempt"], "max_seconds": allowance, "deadline": now + allowance}
            if phase in ROLES:
                guidance = None
                if recent:
                    prior = self.db.execute(
                        "SELECT result FROM actions WHERE task=? AND phase='review' AND outcome='recorded' ORDER BY rowid DESC LIMIT 1",
                        (recent["id"],),
                    ).fetchone()
                    if prior:
                        guide = json.loads(prior["result"])
                        if guide.get("next_id") == spec["id"]:
                            guidance = guide.get("next_prompt")
                packet.update(
                    route=model_route(config["profile"], ROLES[phase], risk, models or {}),
                    guidance=GUIDANCE, risk=risk, changes=json.loads(queued["changes"] or "[]"),
                    previous=dict(recent) if recent else None,
                    proposed_context=guidance,
                    pending=[r[0] for r in self.db.execute("SELECT id FROM tasks WHERE phase='queued' ORDER BY enrolled LIMIT 8")],
                    contract=(
                        "Entregue SHA, resumo e telemetria observada. Preserve a branch e os gates."
                        if phase == "develop" else
                        "Revise o diff e as evidências do SHA. Registre approve, changes ou human, com justificativa e próxima tarefa autorizada."
                    ),
                )
            self.db.execute("""INSERT INTO actions(id,task,phase,sha,attempt,started,deadline,request)
                               VALUES(?,?,?,?,?,?,?,?)""",
                            (lease, spec["id"], phase, sha, queued["attempt"], now, now + allowance, dump(packet)))
            return packet

    def action(self, lease, *, expired=False):
        row = self.db.execute("SELECT * FROM actions WHERE id=? AND outcome IS NULL", (lease,)).fetchone()
        if row is None:
            raise Blocked("Reserva ausente ou já liquidada.")
        if not expired and self.clock() >= row["deadline"]:
            raise Blocked("Reserva expirada. Reconcilie antes de executar de novo.")
        return row

    def start_program(self, lease):
        with self.transaction():
            action = self.action(lease)
            if action["phase"] in ROLES:
                raise Blocked("Esta fase exige a entrega de um dos agentes.")
            if action["running"]:
                raise Blocked("Programa já iniciado para esta reserva.")
            if self.config()["paused"]:
                raise Blocked("A campanha está pausada.")
            self.db.execute("UPDATE actions SET running=1 WHERE id=?", (lease,))
            return action

    def finish(self, lease, phase, result, *, expected=None):
        with self.transaction():
            action = self.action(lease)
            if expected and action["phase"] != expected:
                raise Blocked("Resultado incompatível com a fase reservada.")
            self.db.execute("UPDATE actions SET outcome=?,completed=?,result=? WHERE id=?",
                            ("recorded", self.clock(), dump(result), lease))
            self.db.execute("""UPDATE tasks SET phase=?, sha=coalesce(?,sha), risk=coalesce(?,risk),
                               changes=coalesce(?,changes), summary=coalesce(?,summary),
                               recommendation=coalesce(?,recommendation) WHERE id=?""",
                            (phase, result.get("sha"), result.get("risk"),
                             dump(result["changes"]) if "changes" in result else None,
                             result.get("summary"), result.get("next_id"), action["task"]))
            if phase == "develop" and action["phase"] in {"remediate", "local", "review"}:
                self.db.execute("UPDATE tasks SET attempt=attempt+1 WHERE id=?", (action["task"],))

    def reconcile(self, lease):
        """Void an uncertain lease after the operator confirms the worker ended."""
        with self.transaction():
            row = self.action(lease, expired=True)
            if self.clock() < row["deadline"]:
                raise Blocked("A reserva ainda está dentro do prazo.")
            self.db.execute("UPDATE actions SET outcome='unconfirmed',completed=? WHERE id=?", (self.clock(), lease))
            # An uncertain publication/remediation may have already mutated remote state.
            if row["running"] and row["phase"] in {"publish", "remediate"}:
                self.db.execute("UPDATE tasks SET phase='blocked' WHERE id=?", (row["task"],))

    def report(self):
        config = dict(self.config())
        config["limits"] = self.limits()
        tasks = [dict(row) for row in self.db.execute("SELECT id,phase,attempt,sha,risk,summary,recommendation FROM tasks ORDER BY enrolled")]
        actions = [dict(row) for row in self.db.execute("SELECT * FROM actions ORDER BY rowid")]
        totals = {name: None for name in USAGE}
        models = {}
        roles = 0
        for row in actions:
            del row["request"]
            row["result"] = json.loads(row["result"]) if row["result"] else None
            if row["phase"] in ROLES:
                roles += 1
                result = row["result"] or {}
                model = result.get("model")
                if model:
                    models[model] = models.get(model, 0) + 1
                for name, amount in (result.get("usage") or {}).items():
                    totals[name] = (totals[name] or 0) + amount
        completed_tasks = sum(task["phase"] == "done" for task in tasks)
        return {"campaign": config, "tasks": tasks, "actions": actions,
                "summary": {"completed_tasks": completed_tasks, "reserved_agent_dispatches": roles,
                            "reported_calls_by_model": models, "reported_tokens": totals,
                            "timed_seconds": round(sum(row["completed"] - row["started"] for row in actions if row["completed"])),
                            "estimated_money": None, "cost_per_completed_task": None, "subscription_limit": None,
                            "tasks_per_reserved_dispatch": completed_tasks / roles if roles else None}}


def run_command(args, root, seconds, *, capture=False, env=None):
    """Run only supervisor-owned commands. Interrupt the process group on timeout."""
    with subprocess.Popen(args, cwd=root, start_new_session=True, text=True, env=env,
                          stdout=subprocess.PIPE if capture else sys.stderr) as child:
        try:
            stdout, _ = child.communicate(timeout=seconds)
        except (subprocess.TimeoutExpired, KeyboardInterrupt) as error:
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            child.communicate()
            if isinstance(error, KeyboardInterrupt):
                raise
            return 124, ""
        return child.returncode, stdout or ""


def inspect_changes(root, spec, sha, remaining=lambda: 15):
    checked_sha(sha)
    ancestry = run_command(["git", "merge-base", "--is-ancestor", spec["base"], sha], root, min(15, remaining()))[0]
    code, raw = run_command(["git", "diff", "--name-only", "--no-renames", "-z", spec["base"], sha],
                            root, min(15, remaining()), capture=True)
    changes = sorted(set(filter(None, raw.split("\x00"))))
    if ancestry or code or not changes or not set(changes) <= set(spec["scope"]):
        raise Blocked("O SHA precisa descender da base e modificar somente arquivos autorizados.")
    risk = "standard" if set(changes) <= LOW_RISK else "advanced"
    return changes, risk


def exact_checkout(root, sha, remaining):
    status, actual = run_command(["git", "rev-parse", "HEAD"], root, min(10, remaining()), capture=True)
    dirty, changes = run_command(["git", "status", "--porcelain"], root, min(10, remaining()), capture=True)
    if status or actual.strip() != sha or dirty or changes:
        raise Blocked("A verificação local exige uma árvore limpa no SHA registrado.")


def due(supervisor, action):
    remaining = int(action["deadline"] - supervisor.clock())
    if remaining < 1:
        raise Blocked("Orçamento da reserva esgotado.")
    return remaining


def verify_upload_range(root, old_sha, sha, scope, remaining):
    checked_sha(old_sha)
    code, history = run_command(["git", "rev-list", "--max-count=13", "--parents", f"{old_sha}..{sha}"],
                                root, min(15, remaining()), capture=True)
    commits = [row.split() for row in history.splitlines()]
    if code or not 1 <= len(commits) <= 12 or any(len(row) != 2 for row in commits) or commits[-1][1] != old_sha:
        raise Blocked("A publicação exige sequência linear de até 12 commits sobre o SHA remoto atual.")
    for candidate, parent in commits:
        code, files = run_command(["git", "diff", "--name-only", "--no-renames", "-z", parent, candidate],
                                  root, min(15, remaining()), capture=True)
        if code or not files or not set(filter(None, files.split("\x00"))) <= set(scope):
            raise Blocked("Um commit intermediário contém arquivos fora do escopo autorizado.")


def deterministic(supervisor, lease, root, *, allow_publish=False, trusted_local=False):
    action = supervisor.action(lease)
    phase, sha = action["phase"], action["sha"]
    row = supervisor.db.execute("SELECT * FROM tasks WHERE id=?", (action["task"],)).fetchone()
    spec = json.loads(row["specification"])
    pr = spec["pr"]
    changes = json.loads(row["changes"] or "[]")
    gates = any(path in GATE_FILES or path.startswith(".github/") for path in changes)
    proof = None
    remaining = lambda: due(supervisor, action)
    if phase == "local":
        exact_checkout(root, sha, remaining)
        baseline_check = run_command(["git", "diff", "--quiet", spec["base"], sha, "--", "scripts/preflight"],
                                     root, min(10, remaining()))[0]
        if gates or baseline_check:
            raise Blocked("Revisões nos gates requerem validação humana fora da automação.")
        if not trusted_local:
            raise Blocked("O preflight requer um checkout e executor confiáveis. Confirme --trusted-local.")
        target = root / "target"
        configured_target = root / os.environ.get("CARGO_TARGET_DIR", "target")
        binary = target / "debug/hirs-server"
        if configured_target.resolve() != target or target.resolve() != target or binary.resolve() != binary:
            raise Blocked("Use target e o binário de navegador exclusivos deste checkout.")
        supervisor.start_program(lease)
        # Run in the authorized worktree, with only toolchain settings inherited.
        local_env = {key: value for key, value in os.environ.items() if key in TEST_ENV}
        code, _ = run_command(["bash", "scripts/preflight"], root, due(supervisor, action), env=local_env)
        if not code and any(path.rsplit("/", 1)[-1] in {"Cargo.lock", "Cargo.toml", "package-lock.json", "package.json"}
                            for path in changes):
            for command in (["cargo", "audit", "--json"], ["npm", "--prefix", "web", "audit", "--json"]):
                code, _ = run_command(command, root, due(supervisor, action), capture=True, env=local_env)
                if code:
                    break
        exact_checkout(root, sha, remaining)
        configured = supervisor.limits()[2]
        target = "publish" if code == 0 else ("develop" if code not in {124, 126, 127} and row["attempt"] < configured else "blocked")
    elif phase == "publish":
        head = verify_ci.api(f"pulls/{pr}")
        remote = head["head"]
        if (head["state"] != "open" or not head["draft"] or remote["ref"] != spec["branch"]
                or remote["repo"]["full_name"].lower() != verify_ci.REPOSITORY.lower()):
            raise Blocked("Publicação exige PR aberto em rascunho na branch autorizada.")
        if remote["sha"] != sha:
            if not allow_publish:
                raise Blocked("A publicação requer autorização para este PR.")
            if gates:
                raise Blocked("Alterações nos gates de engenharia exigem publicação humana.")
            exact_checkout(root, sha, remaining)
            verify_upload_range(root, remote["sha"], sha, spec["scope"], remaining)
            supervisor.start_program(lease)
            # Explicit target URL, no force, no deletion and no merge operations.
            code, _ = run_command(["git", "push", f"https://github.com/{verify_ci.REPOSITORY}.git",
                                   f"{sha}:refs/heads/{spec['branch']}"], root, due(supervisor, action))
            if code:
                raise Blocked("Publicação sem confirmação. Reconcilie o SHA remoto.")
        if verify_ci.confirm_head(pr, sha) != spec["branch"]:
            raise Blocked("A branch remota mudou.")
        code, target = 0, "ci"
    elif phase in {"ci", "remediate"}:
        command = [sys.executable, str(ROOT / "scripts/verify_ci.py"), "--sha", sha, "--pr", str(pr)]
        if phase == "remediate":
            command += ["--remediation", "correcao"]
        else:
            command.append("--json")
        supervisor.start_program(lease)
        logged = due(supervisor, action)
        command += ["--timeout", str(min(600, max(0, logged - 20)))]
        code, output = run_command(command, root, logged, capture=True)
        if phase == "ci" and output:
            proof = json.loads(output)
        if phase == "ci" and code == 0 and (
                not proof or proof.get("sha") != sha or proof.get("pr") != pr
                or {event for event, evidence in proof["events"].items() if evidence["state"] == "aprovado"} != set(verify_ci.EVENTS)):
            raise Blocked("O verificador não entregou prova dos dois eventos.")
        if phase == "remediate":
            target = "develop" if code == 0 else "blocked"
        elif code == 0:
            target = "review" if row["risk"] == "advanced" else "done"
        elif code == 1:
            maximum = supervisor.limits()[2]
            target = "remediate" if row["attempt"] < maximum else "blocked"
        else:
            target = "ci"
    else:
        raise Blocked("Esta fase exige a entrega de um dos agentes.")
    result = {"exit_code": code}
    if proof:
        result["ci"] = proof
    supervisor.finish(lease, target, result, expected=phase)
    return {"state": target, "sha": sha, "exit_code": code}


def accept_receipt(supervisor, root, value):
    keys = {"lease", "role", "sha", "summary", "model", "usage", "decision", "next_id", "next_prompt"}
    if not isinstance(value, dict) or set(value) - keys or not {"lease", "role", "sha", "summary"} <= value.keys():
        raise Blocked("Entrega inválida.")
    action = supervisor.action(value["lease"])
    phase = action["phase"]
    if ROLES.get(phase) != value["role"] or phase not in ROLES:
        raise Blocked("Papel incompatível com a reserva.")
    sha = checked_sha(value["sha"])
    result = {"summary": checked_string(value["summary"], 500), "usage": validate_usage(value.get("usage"))}
    if value.get("model"):
        result["model"] = checked_string(value["model"], 60)
    row = supervisor.db.execute("SELECT * FROM tasks WHERE id=?", (action["task"],)).fetchone()
    spec = json.loads(row["specification"])
    if phase == "develop":
        if {"decision", "next_id", "next_prompt"} & value.keys():
            raise Blocked("A entrega de desenvolvimento não registra parecer ou continuidade.")
        if row["sha"] == sha or sha == spec["base"]:
            raise Blocked("O desenvolvimento precisa entregar um novo SHA abaixo da base autorizada.")
        changes, risk = inspect_changes(root, spec, sha, lambda: due(supervisor, action))
        result.update(sha=sha, changes=changes, risk=risk)
        target = "local"
    else:
        pr = spec["pr"]
        branch = verify_ci.confirm_head(pr, sha)
        if sha != action["sha"] or branch != spec["branch"]:
            raise Blocked("Revisão fora do SHA atual.")
        proof = {}
        if any(verify_ci.inspect(event, sha, branch, pr, evidence=proof)[0] != "aprovado" for event in verify_ci.EVENTS):
            raise Blocked("A revisão depende dos checks atuais nos dois eventos.")
        verify_ci.confirm_head(pr, sha)
        decision = value.get("decision")
        if decision not in {"approve", "changes", "human"}:
            raise Blocked("O Strategic Review Agent deve registrar uma decisão explícita.")
        next_id = value.get("next_id")
        if next_id:
            if not isinstance(next_id, str) or not SLUG.fullmatch(next_id):
                raise Blocked("A próxima tarefa requer identificador válido.")
            candidate = supervisor.db.execute("SELECT phase FROM tasks WHERE id=?", (next_id,)).fetchone()
            if not candidate or candidate["phase"] != "queued":
                raise Blocked("A próxima tarefa precisa pertencer à fila autorizada.")
        next_prompt = value.get("next_prompt")
        if next_prompt is not None:
            if decision != "approve":
                raise Blocked("A orientação estratégica exige parecer favorável.")
            next_prompt = checked_string(next_prompt, 400)
        result.update(decision=decision, next_id=next_id, ci={"sha": sha, "pr": pr, "events": proof})
        if next_prompt:
            result["next_prompt"] = next_prompt
        maximum = supervisor.limits()[2]
        target = "done" if decision == "approve" else (
            "develop" if decision == "changes" and row["attempt"] < maximum else "blocked"
        )
    supervisor.finish(value["lease"], target, result, expected=phase)
    return {"state": target, "sha": sha}


def catalog_models(path):
    """Read the effective or configured Codex CLI catalog; selection spends nothing."""
    if path is None:
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    return {
        item["slug"]: {level["effort"] for level in item["supported_reasoning_levels"]}
        for item in data["models"] if item.get("visibility") == "list"
    }


def send_packet(folder, packet):
    """Use atomic publication so the active worker sees a complete request."""
    lease = packet["lease"]
    destination = folder / f"{lease}.request.json"
    temporary = folder / f".{uuid4().hex}.tmp"
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
            stream.write(dump(packet) + "\n")
        os.replace(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)


def mailbox_receipt(folder, lease):
    path = folder / f"{lease}.receipt.json"
    try:
        descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except FileNotFoundError:
        return None
    with os.fdopen(descriptor, "r", encoding="utf-8") as reader:
        info = os.fstat(reader.fileno())
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
                or info.st_mode & 0o077 or info.st_nlink != 1 or info.st_size > 4096):
            raise Blocked("Entrega da caixa postal fora dos limites privados.")
        data = json.loads(reader.read(4097))
    if not isinstance(data, dict) or data.get("lease") != lease:
        raise Blocked("A entrega da caixa postal não corresponde à reserva.")
    return data


def drive(supervisor, root, *, models=None, trusted_local=False):
    """Perform deterministic steps until one role, an external wait or a limit."""
    while True:
        packet = supervisor.claim(models)
        if packet["state"] == "busy" and packet["phase"] in ROLES:
            path = supervisor.folder / f"{packet['lease']}.request.json"
            if not path.exists():
                action = supervisor.action(packet["lease"])
                send_packet(supervisor.folder, json.loads(action["request"]))
            delivery = mailbox_receipt(supervisor.folder, packet["lease"])
            if delivery is not None:
                accept_receipt(supervisor, root, delivery)
                continue
        if packet["state"] == "claimed" and packet["phase"] in ROLES:
            send_packet(supervisor.folder, packet)
        if packet["state"] != "claimed" or packet["phase"] in ROLES:
            return packet
        if packet["phase"] == "publish":
            pr = packet["task"]["pr"]
            head = verify_ci.api(f"pulls/{pr}")["head"]
            if head["sha"] != packet["sha"]:
                return packet
        result = deterministic(supervisor, packet["lease"], root, trusted_local=trusted_local)
        if result["exit_code"] or result["state"] == "blocked":
            return result


def watch(supervisor, root, *, models=None, trusted_local=False):
    """Keep the mailbox moving while authorized workers share the active executor."""
    while True:
        packet = drive(supervisor, root, models=models, trusted_local=trusted_local)
        if packet["state"] not in {"claimed", "busy"} or packet["phase"] not in ROLES:
            return packet
        action = supervisor.action(packet["lease"], expired=True)
        delay = action["deadline"] - supervisor.clock()
        if delay > 0:
            time.sleep(min(delay, 2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--state", type=Path, required=True)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--profile", choices=PROFILES, default="equilibrado")
    parser.add_argument("--cycles", type=int)
    parser.add_argument("--dispatches", type=int)
    parser.add_argument("--corrections", type=int)
    parser.add_argument("--seconds", type=int)
    parser.add_argument("--role-seconds", type=int)
    parser.add_argument("--catalog", type=Path)
    sub = parser.add_subparsers(dest="operation", required=True)
    enqueue = sub.add_parser("enqueue")
    enqueue.add_argument("task", type=Path)
    sub.add_parser("next")
    advance = sub.add_parser("drive")
    advance.add_argument("--trusted-local", action="store_true")
    listener = sub.add_parser("watch")
    listener.add_argument("--trusted-local", action="store_true")
    sub.add_parser("report")
    sub.add_parser("pause")
    sub.add_parser("resume")
    run = sub.add_parser("run")
    run.add_argument("lease")
    run.add_argument("--allow-publish", action="store_true")
    run.add_argument("--trusted-local", action="store_true")
    receipt = sub.add_parser("receipt")
    receipt.add_argument("file", type=Path)
    reconcile = sub.add_parser("reconcile")
    reconcile.add_argument("lease")
    reconcile.add_argument("--worker-stopped", action="store_true", required=True)
    args = parser.parse_args()
    try:
        limits = {index: value for index, value in enumerate(
            (args.cycles, args.dispatches, args.corrections, args.seconds, args.role_seconds)
        ) if value is not None}
        supervisor = Supervisor(args.state, args.profile, limits=limits)
        root = args.root.resolve()
        if args.operation == "enqueue":
            supervisor.enroll(json.loads(args.task.read_text(encoding="utf-8")))
            result = {"state": "queued"}
        elif args.operation == "next":
            result = supervisor.claim(catalog_models(args.catalog))
        elif args.operation == "drive":
            result = drive(supervisor, root, models=catalog_models(args.catalog), trusted_local=args.trusted_local)
        elif args.operation == "watch":
            result = watch(supervisor, root, models=catalog_models(args.catalog), trusted_local=args.trusted_local)
        elif args.operation == "report":
            result = supervisor.report()
        elif args.operation in {"pause", "resume"}:
            supervisor.set_pause(args.operation == "pause")
            result = {"state": "paused" if args.operation == "pause" else "resumed"}
        elif args.operation == "run":
            result = deterministic(supervisor, args.lease, root, allow_publish=args.allow_publish,
                                   trusted_local=args.trusted_local)
        elif args.operation == "receipt":
            result = accept_receipt(supervisor, root, json.loads(args.file.read_text(encoding="utf-8")))
        else:
            supervisor.reconcile(args.lease)
            result = {"state": "reconciled"}
        print(json.dumps(result, ensure_ascii=False, indent=2))
    except (Blocked, verify_ci.ApiUnavailable, ValueError, sqlite3.Error, OSError) as error:
        # Fail closed and keep any outstanding reservation for reconciliation.
        print(f"HAES bloqueado. {type(error).__name__}: {error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
