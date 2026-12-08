#!/usr/bin/env python3
"""Differential test: the Python and TypeScript parsers must agree on every input.

Inputs are the golden corpus plus deterministic mutations of it (Persian digits, joined
lines, reversed lines, no sender, loose mode...), so the two engines are compared far
beyond the hand-written expectations.

    python tools/parity.py   # requires `npm run build` in js/
"""

from __future__ import annotations

import json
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


def main() -> int:
    inputs = []
    for file in sorted((ROOT / "spec" / "corpus").glob("*.json")):
        for case in json.loads(file.read_text(encoding="utf-8"))["cases"]:
            for text in mutations(case["body"]):
                inputs.append({"text": text, "sender": case["sender"], "strict": True})
                inputs.append({"text": text, "sender": None, "strict": True})
                inputs.append({"text": text, "sender": "+989121234567", "strict": False})

    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as handle:
        json.dump(inputs, handle, ensure_ascii=False)
        path = handle.name
    completed = subprocess.run(
        ["node", str(ROOT / "js" / "scripts" / "parity.mjs"), path],
        capture_output=True,
        check=True,
        encoding="utf-8",
    )
    js_results = json.loads(completed.stdout)
    Path(path).unlink()

    mismatches = 0
    for item, js_result in zip(inputs, js_results):
        py = parse(item["text"], item["sender"], strict=item["strict"])
        py_result = py.to_dict() if py else None
        if py_result != js_result:
            mismatches += 1
            if mismatches <= 5:
                print("MISMATCH", json.dumps(item, ensure_ascii=False))
                print("  python:", json.dumps(py_result, ensure_ascii=False))
                print("  ts:    ", json.dumps(js_result, ensure_ascii=False))
    parsed = sum(1 for r in js_results if r is not None)
    print(f"parity: {len(inputs) - mismatches}/{len(inputs)} identical ({parsed} parsed, {len(inputs) - parsed} rejected)")
    return 1 if mismatches else 0


if __name__ == "__main__":
    raise SystemExit(main())
