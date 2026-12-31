from __future__ import annotations

import io
import json
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch

from tools import parity


class ParityTests(unittest.TestCase):
    def setUp(self) -> None:
        from bank_sms_ir import parse

        corpus = parity.ROOT / "spec" / "corpus" / "blu.json"
        cases = json.loads(corpus.read_text(encoding="utf-8"))["cases"]
        sample = next(case for case in cases if case["id"] == "blu-deposit")
        self.body = "\n".join(sample["body"])
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.root = Path(self.folder.name)
        target = self.root / "spec" / "corpus"
        target.mkdir(parents=True)
        (target / "one.json").write_text(json.dumps({"cases": [sample]}), encoding="utf-8")
        self.results = []
        for sender, strict in [(sample["sender"], True), (None, True), ("unknown", False)]:
            result = parse(self.body, sender, strict=strict)
            assert result is not None
            self.results.append(result.to_dict())

    def check_runner(self, payload: str) -> tuple[int, str]:
        log = io.StringIO()
        with (
            patch.object(parity, "ROOT", self.root),
            patch.object(parity, "mutations", return_value=[self.body]),
            patch.object(sys, "argv", ["parity.py"]),
            patch.object(subprocess, "run", return_value=subprocess.CompletedProcess([], 0, stdout=payload)),
            redirect_stdout(log),
            redirect_stderr(log),
        ):
            status = parity.main()
        return status, log.getvalue()

    def test_key_order_is_not_part_of_the_contract(self) -> None:
        status, _ = self.check_runner(json.dumps(self.results, sort_keys=True))
        self.assertEqual(status, 0)

    def test_requires_one_result_per_input(self) -> None:
        for rows in ([], self.results[:-1], [*self.results, None]):
            with self.subTest(length=len(rows)):
                status, log = self.check_runner(json.dumps(rows))
                self.assertNotEqual(status, 0)
                self.assertNotIn("3/3 identical", log)

    def test_boolean_is_not_an_integer(self) -> None:
        self.results[0]["senderVerified"] = 1
        status, log = self.check_runner(json.dumps(self.results))
        self.assertNotEqual(status, 0)
        self.assertIn("senderVerified", log)

    def test_nested_difference_names_the_case_and_field_not_the_sms(self) -> None:
        self.results[0]["date"]["year"] += 1
        status, log = self.check_runner(json.dumps(self.results))
        self.assertNotEqual(status, 0)
        self.assertIn("blu-deposit", log)
        self.assertIn("date.year", log)
        self.assertNotIn(self.body.splitlines()[2], log)
        self.assertNotIn(str(self.results[0]["amount"]), log)

    def test_missing_is_not_null(self) -> None:
        del self.results[0]["fee"]
        status, log = self.check_runner(json.dumps(self.results))
        self.assertNotEqual(status, 0)
        self.assertIn("fee", log)

    def test_rejects_malformed_output(self) -> None:
        for payload in ("null", "{}", "not JSON"):
            with self.subTest(payload=payload):
                status, _ = self.check_runner(payload)
                self.assertNotEqual(status, 0)

    def test_unexpected_field_is_not_ignored(self) -> None:
        self.results[0]["date"]["extra"] = None
        status, log = self.check_runner(json.dumps(self.results))
        self.assertNotEqual(status, 0)
        self.assertIn("date: unexpected field", log)

    def test_no_inputs_is_not_a_successful_comparison(self) -> None:
        with patch.object(parity, "ROOT", self.root / "empty"), redirect_stderr(io.StringIO()):
            self.assertEqual(parity.main(), 1)

    def test_failed_runner_leaves_no_input_file(self) -> None:
        failure = subprocess.CalledProcessError(1, ["node"])
        with patch.object(subprocess, "run", side_effect=failure) as run:
            with self.assertRaises(subprocess.CalledProcessError):
                parity.run_engines([], kotlin=False)
        input_file = Path(run.call_args.args[0][-1])
        self.assertFalse(input_file.exists())
