#!/usr/bin/env python3
"""Classificação e memória local das falhas observadas pelo supervisor de CI."""

import argparse
from contextlib import closing
import json
import sqlite3
from pathlib import Path

if __package__:
    from .ci_incidents import Ledger, default_path
else:
    from ci_incidents import Ledger, default_path

KNOWLEDGE = Path(__file__).resolve().parents[1] / "catalog/engineering-failures.json"
CAUSES = ("fixture_diretorio_privado", "formato_checksum", "infraestrutura",
          "compilacao", "regressao", "dependencia", "configuracao", "indeterminada")
SCHEMA = """
CREATE TABLE IF NOT EXISTS engineering_failures (
    run INTEGER NOT NULL, attempt INTEGER NOT NULL, job TEXT NOT NULL, step TEXT NOT NULL,
    pr INTEGER NOT NULL, sha TEXT NOT NULL, event TEXT NOT NULL, outcome TEXT NOT NULL,
    cause TEXT NOT NULL DEFAULT 'indeterminada', resolved_sha TEXT,
    observed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(run, attempt, job, step)
);
"""


class FailureMemory:
    def __init__(self, ledger):
        self.ledger = ledger
        with closing(ledger.connect()) as db, db:
            db.executescript(SCHEMA)
            for case in json.loads(KNOWLEDGE.read_text(encoding="utf-8"))["cases"]:
                for event, run in case["runs"].items():
                    db.execute(
                        "INSERT OR IGNORE INTO engineering_failures "
                        "(run,attempt,job,step,pr,sha,event,outcome,cause,resolved_sha) "
                        "VALUES (?,1,?,?,?,?,?,'failure',?,?)",
                        (run, case["job"], case["step"], case["pr"], case["failed_sha"],
                         event, case["cause"], case["resolved_sha"]),
                    )

    def observe(self, pr, run, jobs):
        actionable = [job for job in jobs if job["name"] != "Resultado da verificação"
                      and job["conclusion"] in {"failure", "timed_out", "cancelled", "action_required"}]
        rows = [(job["name"], step) for job in actionable for step in [
            item["name"] for item in job.get("steps", [])
            if item["conclusion"] in {"failure", "timed_out", "cancelled"}
        ] or ["etapa indisponível"]]
        with closing(self.ledger.connect()) as db, db:
            for job, step in rows or [("workflow", "diagnóstico pendente")]:
                db.execute(
                    "INSERT OR IGNORE INTO engineering_failures "
                    "(run,attempt,job,step,pr,sha,event,outcome) VALUES (?,?,?,?,?,?,?,?)",
                    (run["id"], run["run_attempt"], job, step, pr, run["head_sha"],
                     run["event"], run["conclusion"]),
                )

    def resolve(self, pr, sha):
        with closing(self.ledger.connect()) as db, db:
            db.execute("UPDATE engineering_failures SET resolved_sha=? WHERE pr=? AND resolved_sha IS NULL",
                       (sha, pr))

    def classify(self, run, cause):
        if cause not in CAUSES:
            raise ValueError("causa desconhecida")
        with closing(self.ledger.connect()) as db, db:
            changed = db.execute("UPDATE engineering_failures SET cause=? WHERE run=?", (cause, run)).rowcount
            if not changed:
                raise ValueError("execução ausente na memória")

    def report(self):
        with closing(self.ledger.connect()) as db:
            db.row_factory = sqlite3.Row
            failures = db.execute("SELECT * FROM engineering_failures ORDER BY run,attempt,job,step")
            classes = db.execute(
                "SELECT cause,count(DISTINCT sha) AS shas,count(*) AS observations "
                "FROM engineering_failures GROUP BY cause ORDER BY cause"
            )
            return {"failures": list(map(dict, failures)), "causes": list(map(dict, classes))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ledger", type=Path)
    parser.add_argument("--classify-run", type=int)
    parser.add_argument("--cause", choices=CAUSES)
    args = parser.parse_args()
    if bool(args.classify_run) != bool(args.cause):
        parser.error("informe execução e causa juntas")
    memory = FailureMemory(Ledger(args.ledger or default_path()))
    if args.classify_run:
        memory.classify(args.classify_run, args.cause)
    print(json.dumps(memory.report(), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
