#!/usr/bin/env python3
"""Wait for the required HIRS checks on an exact pushed SHA and open PR."""
import argparse
import json
import re
import sqlite3
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import urlencode

if __package__:
    from .ci_incidents import IncidentError, Ledger, default_path
    from .engineering_failure_memory import FailureMemory
else:
    from ci_incidents import IncidentError, Ledger, default_path
    from engineering_failure_memory import FailureMemory

REPOSITORY = "gasparcsneto/HIRS-Ultra"
EVENTS = ("push", "pull_request")
REQUIRED_JOBS = ("Testes sintéticos", "Varredura de segredos", "Resultado da verificação")


class ApiUnavailable(Exception):
    """The authenticated API could not establish a result."""


def api(path):
    try:
        response = subprocess.run(
            ["gh", "api", f"repos/{REPOSITORY}/{path}"],
            check=True, capture_output=True, text=True, timeout=20,
        )
        return json.loads(response.stdout)
    except (OSError, subprocess.SubprocessError, ValueError) as error:
        raise ApiUnavailable(f"API indisponível para {path} ({type(error).__name__}).") from error


def latest_run(runs, event, sha, branch, pr):
    eligible = [
        run for run in runs
        if run["event"] == event and run["head_sha"] == sha and run["head_branch"] == branch
        and (event == "push" or any(item["number"] == pr for item in run["pull_requests"]))
    ]
    return max(eligible, key=lambda run: (run["run_number"], run["run_attempt"]), default=None)


def verdict(run, jobs):
    if run["status"] != "completed":
        return "pendente"
    if run["conclusion"] != "success":
        return "falha"
    for name in REQUIRED_JOBS:
        matches = [job for job in jobs if job["name"] == name]
        if len(matches) != 1 or matches[0]["status"] != "completed":
            return "ausente"
        if matches[0]["conclusion"] != "success":
            return "falha"
    return "aprovado"


def confirm_head(pr, sha):
    info = api(f"pulls/{pr}")
    head = info["head"]
    if info["state"] != "open" or head["sha"] != sha or head["repo"]["full_name"].lower() != REPOSITORY.lower():
        raise ApiUnavailable("O PR aberto não tem o SHA solicitado na branch deste repositório.")
    return head["ref"]


def inspect(event, sha, branch, pr, memory=None, evidence=None):
    query = urlencode({"event": event, "head_sha": sha, "branch": branch, "per_page": 100})
    runs = api(f"actions/workflows/ci.yml/runs?{query}")["workflow_runs"]
    run = latest_run(runs, event, sha, branch, pr)
    snapshot = {"state": "ausente"}
    if evidence is not None:
        evidence[event] = snapshot
    if run is None:
        return "ausente", (f"{event}: execução ausente",)
    run_id = run["id"]
    attempt = run["run_attempt"]
    status = f"{event}: {run['status']}/{run['conclusion'] or '—'} · {run['html_url']} · tentativa {attempt}"
    snapshot.update(run=run_id, attempt=attempt, state="pendente")
    if run["status"] != "completed":
        return "pendente", (status,)
    jobs = api(f"actions/runs/{run_id}/attempts/{attempt}/jobs?per_page=100")["jobs"]
    details = []
    for job in jobs:
        if job["conclusion"] == "success":
            continue
        details.append(f"  {job['name']}: {job['conclusion'] or job['status']} · {job['html_url']}")
        for step in job.get("steps", []):
            if step["conclusion"] in ("failure", "cancelled", "timed_out"):
                details.append(f"    {step['name']}: {step['conclusion']}")
        if job["conclusion"] in ("failure", "cancelled", "timed_out"):
            details.append(f"    gh run view {run_id} --repo {REPOSITORY} --job {job['id']} --log-failed")
    state = verdict(run, jobs)
    snapshot.update(state=state, jobs=[
        {key: job[key] for key in ("name", "status", "conclusion")} for job in jobs
    ])
    if state == "falha" and memory is not None:
        memory.observe(pr, run, jobs)
    return state, (f"{status} · {state}", *details)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sha", help="SHA completo de 40 caracteres publicado")
    parser.add_argument("--pr", type=int, required=True)
    parser.add_argument("--timeout", type=int, default=600, help="Limite de monitoramento em segundos")
    parser.add_argument("--ledger", type=Path, help="Caminho do histórico SQLite local")
    parser.add_argument("--json", action="store_true", help="Emita o comprovante estruturado da verificação")
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--remediation", choices=("correcao", "reexecucao"))
    options.add_argument("--history", action="store_true")
    args = parser.parse_args()
    if args.pr < 1 or not 0 <= args.timeout <= 1800 or (not args.history and not re.fullmatch(r"[0-9a-f]{40}", args.sha or "")):
        parser.error("Use SHA completo, PR positivo e timeout entre 0 e 1800.")
    deadline = time.monotonic() + args.timeout
    previous = None
    output = sys.stderr if args.json else sys.stdout
    try:
        ledger = Ledger(args.ledger or default_path())
        memory = FailureMemory(ledger)
        if args.history:
            for incident, initial, failed, resolved, attempts in ledger.history(args.pr):
                print(f"Incidente {incident}: {initial} → {failed} · resolução {resolved or 'aberto'}")
                for index, (sha, kind, timestamp) in enumerate(attempts, 1):
                    print(f"  {index}. {kind} · {sha} · {timestamp} UTC")
            return 0
        if args.remediation:
            branch = confirm_head(args.pr, args.sha)
            states = [inspect(event, args.sha, branch, args.pr, memory)[0] for event in EVENTS]
            if "falha" not in states:
                raise IncidentError("O SHA atual não tem uma falha terminal verificada.")
            confirm_head(args.pr, args.sha)
            ledger.failure(args.pr, args.sha)
            incident, attempt = ledger.reserve(args.pr, args.sha, args.remediation)
            print(f"Incidente {incident}, tentativa {attempt} reservada.", flush=True)
            return 0
        while True:
            branch = confirm_head(args.pr, args.sha)
            evidence = {}
            results = [inspect(event, args.sha, branch, args.pr, memory, evidence) for event in EVENTS]
            if results != previous:
                for _, lines in results:
                    print(*lines, sep="\n", flush=True, file=output)
                previous = results
            states = [state for state, _ in results]
            if "falha" in states:
                confirm_head(args.pr, args.sha)
                ledger.failure(args.pr, args.sha)
                if args.json:
                    print(json.dumps({"sha": args.sha, "pr": args.pr, "events": evidence}))
                return 1
            if states == ["aprovado", "aprovado"]:
                confirm_head(args.pr, args.sha)
                ledger.resolve(args.pr, args.sha)
                memory.resolve(args.pr, args.sha)
                if args.json:
                    print(json.dumps({"sha": args.sha, "pr": args.pr, "events": evidence}))
                print(f"SHA confirmado: {args.sha}", flush=True, file=output)
                return 0
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                if args.json:
                    print(json.dumps({"sha": args.sha, "pr": args.pr, "events": evidence}))
                print("Verificação incompleta no limite de tempo.", file=sys.stderr, flush=True)
                return 2
            time.sleep(min(20, remaining))
    except (ApiUnavailable, IncidentError, KeyError, TypeError, sqlite3.Error, OSError, subprocess.SubprocessError) as error:
        print(f"Verificação bloqueada. {error}", file=sys.stderr, flush=True)
        return 2


if __name__ == "__main__":
    sys.exit(main())
