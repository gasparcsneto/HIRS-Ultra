import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.ci_incidents import IncidentError, Ledger


class IncidentTests(unittest.TestCase):
    def test_budget_survives_new_sha_and_process_restart(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "ci.sqlite3"
            log = Ledger(path)
            log.failure(17, "a" * 40)
            incident, first = log.reserve(17, "a" * 40, "correcao")
            self.assertEqual(first, 1)
            log = Ledger(path)
            log.failure(17, "b" * 40)
            with self.assertRaises(IncidentError):
                log.reserve(17, "a" * 40, "reexecucao")
            self.assertEqual(log.reserve(17, "b" * 40, "reexecucao"), (incident, 2))
            self.assertEqual(log.reserve(17, "b" * 40, "correcao"), (incident, 3))
            with self.assertRaises(IncidentError):
                log.reserve(17, "b" * 40, "correcao")
            log.resolve(17, "c" * 40)
            log.failure(17, "d" * 40)
            new, count = log.reserve(17, "d" * 40, "correcao")
            self.assertGreater(new, incident)
            self.assertEqual(count, 1)
            self.assertEqual(len(list(log.history(17))[0][-1]), 3)

    def test_parallel_reservations_cannot_exceed_budget(self):
        with TemporaryDirectory() as tmp:
            ledger = Ledger(Path(tmp) / "ci.sqlite3")
            ledger.failure(17, "a" * 40)

            def attempt(_):
                try:
                    return ledger.reserve(17, "a" * 40, "reexecucao")[1]
                except IncidentError:
                    return None

            with ThreadPoolExecutor(max_workers=5) as workers:
                accepted = [value for value in workers.map(attempt, range(5)) if value]
            self.assertEqual(sorted(accepted), [1, 2, 3])
