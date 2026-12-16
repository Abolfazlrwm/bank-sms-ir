#!/usr/bin/env python3
"""Differential test: the Python and TypeScript parsers must agree on every input.

Inputs are the golden corpus plus deterministic mutations of it (Persian digits, joined
lines, reversed lines, no sender, loose mode...), so the two engines are compared far
beyond the hand-written expectations.

    python tools/parity.py            # Python vs TypeScript (requires `npm run build` in js/)
    python tools/parity.py --kotlin   # ... and Kotlin (requires JDK 17)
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
    engines = {"typescript": js_results}

    if "--kotlin" in sys.argv:
        output = path + ".kotlin.json"
        gradlew = ROOT / "kotlin" / ("gradlew.bat" if os.name == "nt" else "gradlew")
        subprocess.run(
            [str(gradlew), "-q", "parityDump", f"-Pinput={path}", f"-Poutput={output}"],
            cwd=ROOT / "kotlin",
            check=True,
        )
        engines["kotlin"] = json.loads(Path(output).read_text(encoding="utf-8"))
        Path(output).unlink()
    Path(path).unlink()

    mismatches = 0
    python_results = []
    for item in inputs:
        result = parse(item["text"], item["sender"], strict=item["strict"])
        python_results.append(result.to_dict() if result else None)
    for name, results in engines.items():
        engine_mismatches = 0
        for item, expected, actual in zip(inputs, python_results, results):
            if expected != actual:
                engine_mismatches += 1
                if engine_mismatches <= 5:
                    print(f"MISMATCH python vs {name}:", json.dumps(item, ensure_ascii=False))
                    print("  python:", json.dumps(expected, ensure_ascii=False))
                    print(f"  {name}:", json.dumps(actual, ensure_ascii=False))
        parsed = sum(1 for r in results if r is not None)
        print(
            f"parity python ⇄ {name}: {len(inputs) - engine_mismatches}/{len(inputs)} identical "
            f"({parsed} parsed, {len(inputs) - parsed} rejected)"
        )
        mismatches += engine_mismatches
    return 1 if mismatches else 0


if __name__ == "__main__":
    raise SystemExit(main())
