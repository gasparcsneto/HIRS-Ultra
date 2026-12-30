from contextlib import closing
import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from scripts import haes
from scripts.haes_next_lot import next_lot


def specification(identifier, base):
    return {"id": identifier, "goal": "Ensaio sintético", "base": base * 40, "pr": 42,
            "branch": "feat/research", "scope": ["server/src/research.rs"]}


class NextLotTest(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.state = Path(folder.name) / "campaign"
        self.now = 1000.
        self.supervisor = haes.Supervisor(self.state, clock=lambda: self.now)
        self.addCleanup(self.supervisor.db.close)
        for i, letter in enumerate(("a", "b", "c"), 1):
            self.supervisor.enroll(specification(f"work-{i}", letter))

    def test_exhausted_window_carries_ci_without_recreating_development(self):
        action = self.supervisor.claim()
        self.supervisor.finish(action["lease"], "ci", {"sha": "f" * 40, "risk": "advanced"})
        self.now += 5400
        path = next_lot(self.state, ordinal=4, clock=lambda: self.now)
        self.assertEqual(path, next_lot(self.state, ordinal=4, clock=lambda: self.now))
        self.assertEqual(self.supervisor.claim()["state"], "paused")
        with closing(haes.Supervisor(path, clock=lambda: self.now).db) as db:
            task = db.execute("SELECT * FROM tasks ORDER BY enrolled LIMIT 1").fetchone()
            self.assertEqual((task["phase"], task["sha"], task["risk"]), ("ci", "f" * 40, "advanced"))
            self.assertEqual(db.execute("SELECT count(*) FROM actions").fetchone()[0], 0)
        origin = json.loads((path / "origem-lote.json").read_text())
        self.assertEqual(origin["lote"], 5)
        self.assertTrue(origin["revisao_ampla_ao_encerrar"])
        self.assertEqual(origin["despachos_anteriores"], 1)

    def test_completed_cycles_continue_with_the_reviewed_instruction(self):
        for i in (1, 2):
            development = self.supervisor.claim()
            self.supervisor.finish(development["lease"], "review", {"sha": str(i) * 40})
            review = self.supervisor.claim()
            fields = {"decision": "approve"}
            if i == 2:
                fields.update(next_id="work-3", next_prompt="Conferir a próxima hipótese.")
            self.supervisor.finish(review["lease"], "done", fields)
        self.assertEqual(self.supervisor.claim()["resource"], "cycles")
        path = next_lot(self.state, clock=lambda: self.now)
        resumed = haes.Supervisor(path, clock=lambda: self.now)
        with closing(resumed.db):
            packet = resumed.claim()
        self.assertEqual(packet["phase"], "develop")
        self.assertEqual(packet["task"]["goal"], "Conferir a próxima hipótese.")

    def test_active_reservations_are_rejected(self):
        with self.assertRaisesRegex(haes.Blocked, "ainda pode prosseguir"):
            next_lot(self.state, clock=lambda: self.now)
        self.supervisor.claim()
        self.now += 6000
        with self.assertRaisesRegex(haes.Blocked, "reserva pendente"):
            next_lot(self.state, clock=lambda: self.now)
        self.assertFalse(self.state.with_name(self.state.name + ".proximo").exists())

    def test_concurrent_handoffs_reuse_one_successor(self):
        action = self.supervisor.claim()
        self.supervisor.finish(action["lease"], "ci", {"sha": "f" * 40})
        self.now += 5400
        with ThreadPoolExecutor(max_workers=2) as workers:
            paths = list(workers.map(lambda _: next_lot(self.state, clock=lambda: self.now), range(2)))
        self.assertEqual(paths, [self.state.with_name(self.state.name + ".proximo")] * 2)

    def test_lot_continues_when_the_original_suffix_would_exceed_the_filename_limit(self):
        limit = os.pathconf(self.state.parent, "PC_NAME_MAX")
        source = self.state.with_name("h" * (limit - 2))
        supervisor = haes.Supervisor(source, clock=lambda: self.now)
        with closing(supervisor.db):
            supervisor.enroll(specification("work-in-progress", "a"))
            supervisor.enroll(specification("work-next", "b"))
            action = supervisor.claim()
            supervisor.finish(action["lease"], "ci", {"sha": "f" * 40, "risk": "advanced"})
        self.now += 5400
        with ThreadPoolExecutor(max_workers=2) as workers:
            paths = list(workers.map(lambda _: next_lot(source, ordinal=153, clock=lambda: self.now), range(2)))
        target, repeated = paths
        self.assertEqual(target, repeated)
        self.assertEqual(target.parent, source.parent)
        self.assertLessEqual(len(os.fsencode(target.name)), limit)
        self.assertEqual(target.stat().st_mode & 0o777, 0o700)
        marker = json.loads((target / "origem-lote.json").read_text())
        self.assertEqual((marker["anterior"], marker["lote"]), (str(source), 154))
        resumed = haes.Supervisor(target, clock=lambda: self.now)
        with closing(resumed.db):
            task = resumed.claim()
            self.assertEqual((task["phase"], task["task"]["id"], task["sha"]),
                             ("ci", "work-in-progress", "f" * 40))


if __name__ == "__main__":
    unittest.main()
