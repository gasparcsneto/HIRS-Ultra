import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier, Thread
import unittest
from unittest.mock import patch

from scripts import haes, verify_ci

BASE = "a" * 40
SHA = "b" * 40
BRANCH = "feat/research"


def task(identifier="research", *, scope=None, branch=BRANCH):
    return {"id": identifier, "goal": "Verificação sintética", "base": BASE,
            "pr": 42, "branch": branch, "scope": ["server/src/research.rs"] if scope is None else scope}


def ci_proof():
    jobs = [{"name": name, "status": "completed", "conclusion": "success"} for name in verify_ci.REQUIRED_JOBS]
    return {"sha": SHA, "pr": 42, "events": {
        "push": {"run": 100, "attempt": 1, "state": "aprovado", "jobs": jobs},
        "pull_request": {"run": 101, "attempt": 2, "state": "aprovado", "jobs": jobs},
    }}


class SupervisorTest(unittest.TestCase):
    def setUp(self):
        private = TemporaryDirectory()
        self.addCleanup(private.cleanup)
        self.path = Path(private.name) / "state"
        self.now = 1000.
        self.s = self.open()
        self.addCleanup(self.s.db.close)

    def open(self, **options):
        return haes.Supervisor(self.path, clock=lambda: self.now, **options)

    def develop(self, scope=None):
        self.s.enroll(task(scope=scope))
        packet = self.s.claim()
        self.assertEqual(packet["route"]["role"], "developer")
        with patch.object(haes, "inspect_changes", return_value=(scope or ["server/src/research.rs"],
                            "standard" if scope else "advanced")):
            receipt = {"lease": packet["lease"], "role": "developer", "sha": SHA,
                       "summary": "Correção de teste sintético", "usage": None}
            self.assertEqual(haes.accept_receipt(self.s, Path("/work"), receipt)["state"], "local")
            with self.assertRaises(haes.Blocked):
                haes.accept_receipt(self.s, Path("/work"), receipt)

    def local_and_publish(self):
        local = self.s.claim()
        with patch.object(haes, "exact_checkout"), patch.object(haes, "run_command", return_value=(0, "")):
            self.assertEqual(haes.deterministic(self.s, local["lease"], Path("/work"), trusted_local=True)["state"], "publish")
        publication = self.s.claim()
        data = {"draft": True, "state": "open", "head": {"sha": BASE, "ref": BRANCH, "repo": {
            "full_name": verify_ci.REPOSITORY,
        }}}
        with patch.object(verify_ci, "api", return_value=data), patch.object(verify_ci, "confirm_head", return_value=BRANCH):
            with self.assertRaises(haes.Blocked):
                haes.deterministic(self.s, publication["lease"], Path("/work"))
            self.assertEqual(self.s.action(publication["lease"])["running"], 0)
            data["head"]["sha"] = SHA
            self.assertEqual(haes.deterministic(self.s, publication["lease"], Path("/work"))["state"], "ci")

    def ci(self, code, proof=None):
        check = self.s.claim()
        self.assertEqual(check["phase"], "ci")
        with patch.object(haes, "run_command", return_value=(code, json.dumps(proof) if proof else "")) as program:
            result = haes.deterministic(self.s, check["lease"], Path("/work"))
        self.assertIn("--json", program.call_args.args[0])
        return result

    def test_advanced_receipt_requires_both_current_ci_runs(self):
        self.develop()
        self.local_and_publish()
        self.assertEqual(self.ci(2)["state"], "ci")
        self.assertEqual(self.ci(0, ci_proof())["state"], "review")
        packet = self.s.claim()
        self.assertEqual(packet["route"]["role"], "strategic_review")
        receipt = {"lease": packet["lease"], "role": "strategic_review", "sha": SHA,
                   "summary": "Aceita após verificação", "decision": "approve", "usage": None}
        with patch.object(verify_ci, "confirm_head", return_value=BRANCH), patch.object(verify_ci, "inspect") as check:
            check.side_effect = [("aprovado", ()), ("pendente", ())]
            with self.assertRaisesRegex(haes.Blocked, "checks atuais"):
                haes.accept_receipt(self.s, Path("/work"), receipt)
            def inspected(event, *args, evidence):
                evidence[event] = ci_proof()["events"][event]
                return "aprovado", ()
            check.side_effect = inspected
            self.assertEqual(haes.accept_receipt(self.s, Path("/work"), receipt)["state"], "done")
        report = self.s.report()
        self.assertEqual(report["summary"]["completed_tasks"], 1)
        self.assertEqual(report["summary"]["reserved_agent_dispatches"], 2)
        self.assertIsNone(report["summary"]["reported_tokens"]["input_tokens"])
        self.assertEqual(report["actions"][-1]["result"]["ci"], ci_proof())

    def test_operational_documentation_uses_no_review_dispatch(self):
        self.develop(["docs/efm.md"])
        self.local_and_publish()
        self.assertEqual(self.ci(0, ci_proof())["state"], "done")
        self.assertEqual(self.s.claim()["state"], "empty")
        self.assertEqual(self.s.report()["summary"]["reserved_agent_dispatches"], 1)

    def test_publication_gate_changes_stop_before_running_local_code(self):
        self.develop(["AGENTS.md"])
        lease = self.s.claim()["lease"]
        with patch.object(haes, "exact_checkout"), patch.object(haes, "run_command", return_value=(0, "")) as runner:
            with self.assertRaisesRegex(haes.Blocked, "validação humana"):
                haes.deterministic(self.s, lease, Path("/work"))
        self.assertEqual(runner.call_count, 1)
        self.assertEqual(runner.call_args.args[0][:2], ["git", "diff"])
        self.assertFalse(self.s.action(lease)["running"])

    def test_lost_worker_consumes_reservation_and_budget_persists_after_restart(self):
        private = TemporaryDirectory()
        self.addCleanup(private.cleanup)
        self.path = Path(private.name) / "state"
        original = self.open(limits={1: 1})
        self.addCleanup(original.db.close)
        original.enroll(task())
        p = original.claim()
        with self.assertRaisesRegex(haes.Blocked, "dentro do prazo"):
            original.reconcile(p["lease"])
        self.now += p["max_seconds"] + 1
        resumed = self.open()
        self.addCleanup(resumed.db.close)
        self.assertEqual(resumed.claim()["state"], "reconcile")
        resumed.reconcile(p["lease"])
        self.assertEqual(resumed.claim(), {"state": "budget", "resource": "dispatches"})
        self.assertEqual(resumed.report()["summary"]["reserved_agent_dispatches"], 1)

    def test_concurrent_claims_share_one_reservation_and_pause_survives_restart(self):
        self.s.enroll(task())
        barrier = Barrier(2, timeout=5)
        states = []
        def claim():
            worker = self.open()
            try:
                barrier.wait()
                states.append(worker.claim()["state"])
            finally:
                worker.db.close()
        workers = [Thread(target=claim) for _ in range(2)]
        for worker in workers:
            worker.start()
        for worker in workers:
            worker.join(5)
        self.assertCountEqual(states, ["claimed", "busy"])
        self.s.set_pause(True)
        resumed = self.open()
        self.addCleanup(resumed.db.close)
        self.assertEqual(resumed.claim()["state"], "paused")

    def test_deadline_and_source_authorization(self):
        for branch in ("main", "feat/mobile-private-alpha", "feat/../main"):
            with self.assertRaises(haes.Blocked):
                self.s.enroll(task(branch=branch))
        with self.assertRaises(haes.Blocked):
            self.s.enroll(task(scope=["../secrets"]))
        with patch.object(haes, "run_command", side_effect=[(0, ""), (0, "server/hidden.rs\x00")]):
            with self.assertRaises(haes.Blocked):
                haes.inspect_changes(Path("/work"), task(), SHA)
        self.s.enroll(task())
        item = self.s.claim()
        self.now += item["max_seconds"]
        with self.assertRaises(haes.Blocked):
            self.s.action(item["lease"])

    def test_mailbox_is_private_bounded_and_bound_to_one_lease(self):
        self.s.enroll(task())
        packet = self.s.claim()
        path = self.path / (packet["lease"] + ".request.json")
        self.assertFalse(path.exists())
        self.assertEqual(haes.drive(self.s, Path("/work"))["state"], "busy")
        self.assertEqual(path.stat().st_mode & 0o777, 0o600)
        self.assertEqual(json.loads(path.read_text())["lease"], packet["lease"])
        receipt = self.path / (packet["lease"] + ".receipt.json")
        receipt.write_text(json.dumps({"lease": "invalid"}))
        os.chmod(receipt, 0o600)
        with self.assertRaises(haes.Blocked):
            haes.mailbox_receipt(self.path, packet["lease"])

    def test_upload_checks_every_commit_in_the_unpublished_range(self):
        intermediate = "c" * 40
        with patch.object(haes, "run_command", side_effect=[
            (0, f"{SHA} {intermediate}\n{intermediate} {BASE}"),
            (0, "README.md\x00"),
            (0, "docs/efm.md\x00"),
        ]):
            with self.assertRaisesRegex(haes.Blocked, "intermediário"):
                haes.verify_upload_range(Path("/work"), BASE, SHA, {"README.md"}, lambda: 15)

    def test_unstarted_deterministic_action_recovers_without_a_new_lease(self):
        self.develop()
        first = self.s.claim()
        self.assertEqual(first["phase"], "local")
        resumed = self.open()
        self.addCleanup(resumed.db.close)
        self.assertEqual(resumed.claim()["lease"], first["lease"])
        resumed.start_program(first["lease"])
        with self.assertRaises(haes.Blocked):
            self.s.start_program(first["lease"])
        self.assertEqual(self.s.claim()["state"], "busy")

    def test_shared_cargo_artifact_is_rejected_before_preflight(self):
        self.develop()
        local = self.s.claim()
        work = self.path / "work"
        work.mkdir()
        (work / "target").symlink_to(self.path / "another-build")
        with patch.object(haes, "exact_checkout"), patch.object(haes, "run_command", return_value=(0, "")) as runner:
            with self.assertRaisesRegex(haes.Blocked, "exclusivos deste checkout"):
                haes.deterministic(self.s, local["lease"], work, trusted_local=True)
        self.assertEqual(runner.call_count, 1)
        self.assertFalse(self.s.action(local["lease"])["running"])

    def test_watcher_consumes_receipt_without_a_manual_transition(self):
        self.s.enroll(task())
        def worker_delivers(_delay):
            request = next(self.path.glob("*.request.json"))
            packet = json.loads(request.read_text())
            receipt = self.path / (packet["lease"] + ".receipt.json")
            receipt.write_text(json.dumps({"lease": packet["lease"], "role": "developer",
                                           "sha": SHA, "summary": "Entrega sintética"}))
            os.chmod(receipt, 0o600)
        with (patch.object(haes.time, "sleep", side_effect=worker_delivers),
              patch.object(haes, "inspect_changes", return_value=(["server/src/research.rs"], "advanced")),
              patch.object(haes, "deterministic", return_value={"state": "blocked", "exit_code": 2}) as command):
            self.assertEqual(haes.watch(self.s, Path("/work"))["state"], "blocked")
        self.assertEqual(self.s.action(command.call_args.args[1])["phase"], "local")

    def test_ci_terminal_failure_reserves_existing_efm_remediation(self):
        self.develop()
        self.local_and_publish()
        self.assertEqual(self.ci(1, ci_proof())["state"], "remediate")
        packet = self.s.claim()
        with patch.object(haes, "run_command", return_value=(0, "reserva de EFM")) as program:
            result = haes.deterministic(self.s, packet["lease"], Path("/work"))
        self.assertIn("--remediation", program.call_args.args[0])
        self.assertEqual(result["state"], "develop")
        self.assertEqual(self.s.claim()["attempt"], 1)

    def test_routing_uses_available_effort_and_usage_is_not_double_counted(self):
        profiles = {"gpt-6.2-sol": {"medium", "high"}, "gpt-6-luna": {"low"}}
        self.assertEqual(haes.model_route("economico", "developer", "standard", profiles)["model"], "gpt-6-luna")
        self.assertEqual(haes.model_route("economico", "strategic_review", "advanced", profiles)["effort"], "high")
        self.assertIsNone(haes.model_route("equilibrado", "developer", "advanced", {})["model"])
        with self.assertRaises(haes.Blocked):
            haes.validate_usage({"input_tokens": 5, "cached_input_tokens": 8})
        self.s.enroll(task())
        packet = self.s.claim()
        with patch.object(haes, "inspect_changes", return_value=(["server/src/research.rs"], "advanced")):
            haes.accept_receipt(self.s, Path("/work"), {
                "lease": packet["lease"], "role": "developer", "sha": SHA, "model": "gpt-6.2-sol",
                "summary": "Entregue", "usage": {"input_tokens": 10, "cached_input_tokens": 4,
                                                "output_tokens": 5, "reasoning_tokens": 3},
            })
        summary = self.s.report()["summary"]
        self.assertEqual(summary["reported_tokens"]["output_tokens"], 5)
        self.assertEqual(summary["reported_tokens"]["reasoning_tokens"], 3)
        self.assertEqual(summary["reported_calls_by_model"], {"gpt-6.2-sol": 1})
