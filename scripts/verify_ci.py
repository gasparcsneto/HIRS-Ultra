#!/usr/bin/env python3
"""Wait for the required HIRS checks on an exact pushed SHA and open PR."""
import argparse
import json
import re
import subprocess
import sys
import time
from urllib.parse import urlencode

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


def inspect(event, sha, branch, pr):
    query = urlencode({"event": event, "head_sha": sha, "branch": branch, "per_page": 100})
    runs = api(f"actions/workflows/ci.yml/runs?{query}")["workflow_runs"]
    run = latest_run(runs, event, sha, branch, pr)
    if run is None:
        return "ausente", (f"{event}: execução ausente",)
    run_id = run["id"]
    attempt = run["run_attempt"]
    status = f"{event}: {run['status']}/{run['conclusion'] or '—'} · {run['html_url']} · tentativa {attempt}"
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
    return state, (f"{status} · {state}", *details)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sha", required=True, help="SHA completo de 40 caracteres publicado")
    parser.add_argument("--pr", type=int, required=True)
    parser.add_argument("--timeout", type=int, default=600, help="Limite de monitoramento em segundos")
    args = parser.parse_args()
    if not re.fullmatch(r"[0-9a-f]{40}", args.sha) or args.pr < 1 or not 0 <= args.timeout <= 1800:
        parser.error("Use SHA completo, PR positivo e timeout entre 0 e 1800.")
    deadline = time.monotonic() + args.timeout
    previous = None
    try:
        while True:
            branch = confirm_head(args.pr, args.sha)
            results = [inspect(event, args.sha, branch, args.pr) for event in EVENTS]
            if results != previous:
                for _, lines in results:
                    print(*lines, sep="\n", flush=True)
                previous = results
            states = [state for state, _ in results]
            if "falha" in states:
                return 1
            if states == ["aprovado", "aprovado"]:
                print(f"SHA confirmado: {args.sha}", flush=True)
                return 0
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                print("Verificação incompleta no limite de tempo.", file=sys.stderr, flush=True)
                return 2
            time.sleep(min(20, remaining))
    except (ApiUnavailable, KeyError, TypeError) as error:
        print(f"Verificação bloqueada. {error}", file=sys.stderr, flush=True)
        return 2


if __name__ == "__main__":
    sys.exit(main())
