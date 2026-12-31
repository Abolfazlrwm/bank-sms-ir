#!/usr/bin/env python3
"""Compare full parser results for corpus cases and their input variations.

Build the TypeScript package first. Add --kotlin to check the JVM library too.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python" / "src"))

from bank_sms_ir import parse  # noqa: E402

PERSIAN_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
ARABIC_LETTERS = str.maketrans({"ی": "ي", "ک": "ك"})


def mutations(lines: list[str]) -> list[str]:
    body = "\n".join(lines)
    return [
        body,
        " ".join(lines),
        "\n".join(reversed(lines)),
        body.translate(PERSIAN_DIGITS),
        body.translate(ARABIC_LETTERS),
        body.replace(",", "٬"),
        body.replace(" ", "\u00a0"),
        body.replace("\n", "\r\n"),
        "\u200f" + body,
        body.replace("ریال", "تومان").replace("ريال", "تومان"),
    ]


def first_difference(expected: object, actual: object, path: str = "$") -> str | None:
    if type(expected) is not type(actual):
        return f"{path}: expected {type(expected).__name__}, got {type(actual).__name__}"
    if isinstance(expected, dict) and isinstance(actual, dict):
        for key, value in expected.items():
            if key not in actual:
                return f"{path}.{key}: missing field"
            difference = first_difference(value, actual[key], f"{path}.{key}")
            if difference:
                return difference
        if len(actual) != len(expected):
            return f"{path}: unexpected field"
    elif expected != actual:
        return f"{path}: values differ"
    return None


def compare(name: str, payload: str, expected: list[tuple[str, object]]) -> bool:
    try:
        results = json.loads(payload)
    except json.JSONDecodeError as error:
        print(f"{name}: invalid JSON at line {error.lineno}, column {error.colno}", file=sys.stderr)
        return False
    if not isinstance(results, list):
        print(f"{name}: expected a JSON array of results", file=sys.stderr)
        return False
    if len(results) != len(expected):
        print(f"{name}: expected {len(expected)} results, got {len(results)}", file=sys.stderr)
        return False

    mismatches = 0
    for (label, wanted), actual in zip(expected, results, strict=True):
        difference = first_difference(wanted, actual)
        if difference:
            mismatches += 1
            if mismatches <= 5:
                print(f"python vs {name}: {label}, {difference}", file=sys.stderr)
    parsed = sum(result is not None for result in results)
    total = len(results)
    print(
        f"parity python vs {name}: {total - mismatches}/{total} identical ({parsed} parsed, {total - parsed} rejected)"
    )
    return mismatches == 0


def run_engines(inputs: list[dict[str, object]], kotlin: bool) -> dict[str, str]:
    with tempfile.TemporaryDirectory(prefix="bank-sms-ir-") as directory:
        path = Path(directory) / "inputs.json"
        path.write_text(json.dumps(inputs, ensure_ascii=False), encoding="utf-8")
        completed = subprocess.run(
            ["node", str(ROOT / "js" / "scripts" / "parity.mjs"), str(path)],
            capture_output=True,
            check=True,
            encoding="utf-8",
        )
        outputs = {"typescript": completed.stdout}
        if kotlin:
            output = Path(directory) / "kotlin.json"
            gradlew = ROOT / "kotlin" / ("gradlew.bat" if os.name == "nt" else "gradlew")
            subprocess.run(
                [str(gradlew), "-q", "parityDump", f"-Pinput={path}", f"-Poutput={output}"],
                cwd=ROOT / "kotlin",
                check=True,
            )
            outputs["kotlin"] = output.read_text(encoding="utf-8")
        return outputs


def main() -> int:
    inputs: list[dict[str, object]] = []
    expected: list[tuple[str, object]] = []
    for file in sorted((ROOT / "spec" / "corpus").glob("*.json")):
        for case in json.loads(file.read_text(encoding="utf-8"))["cases"]:
            modes = [
                ("as supplied", case["sender"], True),
                ("no sender", None, True),
                ("loose", "+989121234567", False),
            ]
            for index, text in enumerate(mutations(case["body"]), start=1):
                for mode, sender, strict in modes:
                    inputs.append({"text": text, "sender": sender, "strict": strict})
                    result = parse(text, sender, strict=strict)
                    label = f"{case['id']} variant {index} ({mode})"
                    expected.append((label, result.to_dict() if result else None))

    if not inputs:
        print("parity: no corpus inputs found", file=sys.stderr)
        return 1
    try:
        outputs = run_engines(inputs, kotlin="--kotlin" in sys.argv)
    except subprocess.CalledProcessError as error:
        print(f"parity: {Path(error.cmd[0]).name} exited with status {error.returncode}", file=sys.stderr)
        return 1
    except OSError as error:
        print(f"parity: {error}", file=sys.stderr)
        return 1

    passed = True
    for name, payload in outputs.items():
        if not compare(name, payload, expected):
            passed = False
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
