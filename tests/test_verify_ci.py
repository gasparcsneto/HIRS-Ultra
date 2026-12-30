import unittest
from unittest.mock import patch

from scripts.verify_ci import ApiUnavailable, REQUIRED_JOBS, confirm_head, inspect, latest_run, verdict

SHA = "a" * 40
BRANCH = "feat/verification"


def run(event="pull_request", **changes):
    return {
        "event": event, "head_sha": SHA, "head_branch": BRANCH,
        "pull_requests": [{"number": 42}], "run_number": 1, "run_attempt": 1,
        "status": "completed", "conclusion": "success", **changes,
    }


def jobs():
    return [{"name": name, "status": "completed", "conclusion": "success"} for name in REQUIRED_JOBS]


class VerificationTest(unittest.TestCase):
    def test_run_matches_event_sha_branch_and_pull_request(self):
        candidates = [
            run("push", run_number=10),
            run(head_sha="b" * 40, run_number=9),
            run(head_branch="feat/other", run_number=8),
            run(pull_requests=[{"number": 43}], run_number=7),
            run(pull_requests=[], run_number=6),
        ]
        self.assertIsNone(latest_run(candidates, "pull_request", SHA, BRANCH, 42))
        correct = run(run_number=3)
        self.assertEqual(latest_run(candidates + [correct], "pull_request", SHA, BRANCH, 42), correct)
        self.assertEqual(latest_run(candidates, "push", SHA, BRANCH, 42), candidates[0])

    def test_latest_attempt_takes_precedence_over_previous_success(self):
        retry = run(run_attempt=2, status="queued", conclusion=None)
        self.assertEqual(latest_run([run(), retry], "pull_request", SHA, BRANCH, 42), retry)
        self.assertEqual(verdict(retry, jobs()), "pendente")

    def test_terminal_cancelled_failed_and_skipped_do_not_pass(self):
        for conclusion in ("failure", "cancelled", "timed_out", "stale"):
            self.assertEqual(verdict(run(conclusion=conclusion), jobs()), "falha")
        skipped = jobs()
        skipped[0]["conclusion"] = "skipped"
        self.assertEqual(verdict(run(), skipped), "falha")

    def test_success_requires_every_named_job_once(self):
        self.assertEqual(verdict(run(), jobs()), "aprovado")
        self.assertEqual(verdict(run(), jobs()[:-1]), "ausente")
        self.assertEqual(verdict(run(), jobs() + jobs()[:1]), "ausente")

    @patch("scripts.verify_ci.api")
    def test_structured_evidence_retains_attempt_and_sanitized_required_jobs(self, api):
        sensors = {}
        remote_jobs = [{**row, "private_fixture": "ignored"} for row in jobs()]
        api.side_effect = [{"workflow_runs": [run(id=991, run_attempt=2, html_url="https://github.com/run")]},
                           {"jobs": remote_jobs}]
        decision, _ = inspect("pull_request", SHA, BRANCH, 42, evidence=sensors)
        self.assertEqual(decision, "aprovado")
        self.assertEqual(sensors["pull_request"], {"run": 991, "attempt": 2, "state": "aprovado", "jobs": jobs()})

    @patch("scripts.verify_ci.api")
    def test_head_must_be_open_and_from_this_repository(self, api):
        api.return_value = {
            "state": "open",
            "head": {
                "sha": SHA, "ref": BRANCH, "repo": {"full_name": "gasparcsneto/HIRS-Ultra"},
            },
        }
        self.assertEqual(confirm_head(42, SHA), BRANCH)
        with self.assertRaises(ApiUnavailable):
            confirm_head(42, "b" * 40)
        api.return_value["state"] = "closed"
        with self.assertRaises(ApiUnavailable):
            confirm_head(42, SHA)
