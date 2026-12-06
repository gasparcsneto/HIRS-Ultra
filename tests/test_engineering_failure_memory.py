from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from scripts.ci_incidents import Ledger
from scripts.engineering_failure_memory import FailureMemory
from scripts.verify_checksum import verify


class EngineeringMemoryTest(TestCase):
    def test_historical_events_distinguish_repetition_from_duplicate_triggers(self):
        with TemporaryDirectory() as root:
            path = Path(root) / "memory.sqlite3"
            memory = FailureMemory(Ledger(path))
            report = memory.report()
            policies = {row["cause"]: row for row in report["causes"]}
            self.assertEqual(policies["fixture_diretorio_privado"]["shas"], 2)
            self.assertEqual(policies["fixture_diretorio_privado"]["observations"], 4)
            mobile = [row for row in report["failures"] if row["pr"] == 18]
            self.assertCountEqual([row["event"] for row in mobile], ["push", "pull_request"])
            self.assertEqual({row["cause"] for row in mobile}, {"regressao"})
            self.assertEqual(FailureMemory(Ledger(path)).report(), report)

    def test_records_and_closes_terminal_failure_without_exporting_log(self):
        with TemporaryDirectory() as root:
            memory = FailureMemory(Ledger(Path(root) / "memory.sqlite3"))
            run = {"id": 9, "run_attempt": 3, "head_sha": "a"*40, "event": "push", "conclusion": "failure"}
            jobs = [{"name": "Testes sintéticos", "conclusion": "failure", "steps": [
                {"name": "Testes", "conclusion": "failure", "raw_log": "marcador privado sintético"}
            ]}, {"name": "Resultado da verificação", "conclusion": "failure"}]
            memory.observe(12, run, jobs)
            memory.observe(12, run, jobs)
            memory.classify(9, "regressao")
            memory.resolve(12, "b"*40)
            rows = [item for item in memory.report()["failures"] if item["run"] == 9]
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["resolved_sha"], "b"*40)
            self.assertEqual(rows[0]["cause"], "regressao")
            self.assertNotIn("raw_log", rows[0])

    def test_checksum_verifier_accepts_spaces_and_rejects_mismatch_or_format(self):
        with TemporaryDirectory() as root:
            artifact = Path(root) / "artefato sintético.tar.gz"
            artifact.write_bytes(b"fixture")
            self.assertTrue(verify(artifact, sha256(b"fixture").hexdigest()))
            self.assertFalse(verify(artifact, sha256(b"alteracao").hexdigest()))
            with self.assertRaises(ValueError):
                verify(artifact, sha256(b"fixture").hexdigest() + "  arquivo")
