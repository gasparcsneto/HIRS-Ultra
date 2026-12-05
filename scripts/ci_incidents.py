"""Durable, checkout-local accounting for the HIRS CI remediation budget."""
import sqlite3
import subprocess
from contextlib import closing
from pathlib import Path

LIMIT = 3
SCHEMA = """
CREATE TABLE IF NOT EXISTS incidents (
    id INTEGER PRIMARY KEY, pr INTEGER NOT NULL, initial_sha TEXT NOT NULL,
    failed_sha TEXT NOT NULL, opened_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_sha TEXT, resolved_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS active_incident
    ON incidents(pr) WHERE resolved_at IS NULL;
CREATE TABLE IF NOT EXISTS attempts (
    id INTEGER PRIMARY KEY, incident INTEGER NOT NULL REFERENCES incidents(id),
    sha TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('correcao', 'reexecucao')),
    reserved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""


class IncidentError(Exception):
    pass


def default_path():
    directory = subprocess.run(
        ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
        capture_output=True, check=True, text=True, timeout=10,
    ).stdout.strip()
    return Path(directory) / "hirs-ci-incidents.sqlite3"


class Ledger:
    def __init__(self, path):
        self.path = path
        with closing(self.connect()) as db:
            db.executescript(SCHEMA)

    def connect(self):
        db = sqlite3.connect(self.path, timeout=5)
        db.execute("PRAGMA foreign_keys = ON")
        return db

    def failure(self, pr, sha):
        with closing(self.connect()) as db, db:
            db.execute(
                "INSERT INTO incidents(pr, initial_sha, failed_sha) VALUES (?, ?, ?) "
                "ON CONFLICT(pr) WHERE resolved_at IS NULL DO UPDATE SET failed_sha=excluded.failed_sha",
                (pr, sha, sha),
            )

    def resolve(self, pr, sha):
        with closing(self.connect()) as db, db:
            db.execute(
                "UPDATE incidents SET resolved_sha=?, resolved_at=CURRENT_TIMESTAMP "
                "WHERE pr=? AND resolved_at IS NULL",
                (sha, pr),
            )

    def reserve(self, pr, sha, kind):
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            incident = db.execute(
                "SELECT id, failed_sha FROM incidents WHERE pr=? AND resolved_at IS NULL", (pr,),
            ).fetchone()
            if incident is None or incident[1] != sha:
                raise IncidentError("Registre primeiro a falha do SHA atual com o verificador.")
            count = db.execute("SELECT count(*) FROM attempts WHERE incident=?", (incident[0],)).fetchone()[0]
            if count >= LIMIT:
                raise IncidentError(f"Incidente {incident[0]} atingiu o limite de {LIMIT} tentativas.")
            db.execute("INSERT INTO attempts(incident, sha, kind) VALUES (?, ?, ?)", (incident[0], sha, kind))
            return incident[0], count + 1

    def history(self, pr):
        with closing(self.connect()) as db:
            incidents = db.execute(
                "SELECT id, initial_sha, failed_sha, resolved_sha FROM incidents WHERE pr=? ORDER BY id", (pr,),
            ).fetchall()
            for incident, initial, failed, resolved in incidents:
                attempts = db.execute(
                    "SELECT sha, kind, reserved_at FROM attempts WHERE incident=? ORDER BY id", (incident,),
                ).fetchall()
                yield incident, initial, failed, resolved, attempts
