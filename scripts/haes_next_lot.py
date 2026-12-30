#!/usr/bin/env python3
"""Carry the HAES frontier across batches in the active Codex Cloud session."""

import argparse
from contextlib import closing
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

if __package__:
    from . import haes
else:
    import haes


def next_lot(source, *, ordinal=1, clock=None):
    if not (source / "supervisor.sqlite3").is_file():
        raise haes.Blocked("Informe um estado existente do HAES.")
    with closing(haes.Supervisor(source, clock=clock).db) as database:
        return _handoff(source, database, ordinal, clock or haes.session_clock())


def _handoff(source, database, ordinal, clock):
    # Serialize rotation against claims and concurrent rotations of the same lot.
    with database:
        database.execute("BEGIN IMMEDIATE")
        marker = source / "origem-lote.json"
        previous = json.loads(marker.read_text(encoding="utf-8")) if marker.exists() else {}
        index = previous.get("lote", ordinal)
        name = source.name + ".proximo"
        name_limit = os.pathconf(source.parent, "PC_NAME_MAX")
        if 0 < name_limit < len(os.fsencode(name)):
            fingerprint = sha256(os.fsencode(source.name)).hexdigest()[:16]
            name = f"haes-lote{index + 1}-{fingerprint}"
        target = source.with_name(name)
        if target.exists():
            with closing(haes.private_connection(target)):
                origin = json.loads((target / marker.name).read_text(encoding="utf-8"))
            if origin.get("anterior") != str(source) or origin.get("lote") != index + 1:
                raise haes.Blocked("O destino contém outro histórico.")
            if database.execute("SELECT 1 FROM actions WHERE outcome IS NULL").fetchone():
                raise haes.Blocked("O lote anterior ainda tem uma reserva pendente.")
            database.execute("UPDATE campaign SET paused=1")
            return target

        config = database.execute("SELECT * FROM campaign").fetchone()
        if config["profile"] != "equilibrado" or config["paused"]:
            raise haes.Blocked("A transição exige um lote Equilibrado ativo.")
        if database.execute("SELECT 1 FROM actions WHERE outcome IS NULL").fetchone():
            raise haes.Blocked("Há uma reserva pendente. Reconcilie antes da transição.")
        if database.execute("SELECT 1 FROM tasks WHERE phase='blocked'").fetchone():
            raise haes.Blocked("Há uma decisão pendente no lote atual.")
        limits = json.loads(config["limits"])
        tasks = database.execute("SELECT * FROM tasks ORDER BY enrolled").fetchall()
        pending = [dict(task) for task in tasks if task["phase"] != "done"]
        if not pending:
            raise haes.Blocked("A fila aguarda um próximo escopo.")
        completed = len(tasks) - len(pending)
        dispatches = database.execute("SELECT count(*) FROM actions WHERE phase IN ('develop','review')").fetchone()[0]
        elapsed = config["started"] is not None and clock() - config["started"] >= limits[3] - 1
        active = next((task for task in pending if task["phase"] != "queued"), None)
        roles_exhausted = dispatches >= limits[1] and (active is None or active["phase"] in haes.ROLES)
        if not (elapsed or completed >= limits[0] or roles_exhausted):
            raise haes.Blocked("O lote atual ainda pode prosseguir.")

        review = database.execute("""
            SELECT a.result FROM actions a JOIN tasks t ON t.id=a.task
             WHERE a.phase='review' AND a.outcome='recorded' AND t.phase='done'
             ORDER BY a.rowid DESC LIMIT 1
        """).fetchone()
        guidance = json.loads(review[0]) if review else {}
        next_id = guidance.get("next_id")
        # Never displace work already started. Only promote an approved queued task.
        pending.sort(key=lambda task: (task["phase"] == "queued", task["id"] != next_id))
        with TemporaryDirectory(prefix=".haes-lote-", dir=source.parent) as parent:
            staging = Path(parent) / "estado"
            supervisor = haes.Supervisor(staging, limits=dict(enumerate(limits)))
            with closing(supervisor.db), supervisor.transaction():
                for order, task in enumerate(pending):
                    spec = json.loads(task["specification"])
                    if task["phase"] == "queued" and task["id"] == next_id and guidance.get("next_prompt"):
                        spec["goal"] = guidance["next_prompt"]
                    supervisor.db.execute("""
                        INSERT INTO tasks(id,specification,enrolled,phase,attempt,sha,risk,changes,summary)
                        VALUES(?,?,?,?,?,?,?,?,?)
                    """, (task["id"], haes.dump(haes.task_spec(spec)), order, task["phase"], task["attempt"],
                          task["sha"], task["risk"], task["changes"], task["summary"]))
            origin = {"anterior": str(source), "lote": index + 1, "ciclos_encerrados": completed,
                      "despachos_anteriores": dispatches + previous.get("despachos_anteriores", 0),
                      "revisao_ampla_ao_encerrar": (index + 1) % 5 == 0}
            path = staging / marker.name
            path.touch(mode=0o600)
            path.write_text(haes.dump(origin) + "\n", encoding="utf-8")
            catalogue = source / "model-catalog.json"
            if catalogue.is_file() and not catalogue.is_symlink():
                shutil.copyfile(catalogue, staging / catalogue.name)
                (staging / catalogue.name).chmod(0o600)
            staging.rename(target)
        database.execute("UPDATE campaign SET paused=1")
        return target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--state", type=Path, required=True)
    parser.add_argument("--ordinal", type=int, default=1)
    args = parser.parse_args()
    if args.ordinal < 1:
        parser.error("O número do lote deve ser positivo.")
    try:
        print(next_lot(args.state.absolute(), ordinal=args.ordinal))
    except (haes.Blocked, OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
