"""Compare JVM results with the previous release on the candidate's shared corpus."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZipFile

from tools import parity
from tools.check_boundaries import LOCALES

ROOT = parity.ROOT
PROBE = Path("src/test/kotlin/io/github/abolfazlrwm/banksms/ParityDump.kt")


def versions() -> tuple[str, str]:
    headings = re.findall(r"^## \[(\d+\.\d+\.\d+)\]", (ROOT / "CHANGELOG.md").read_text(encoding="utf-8"), re.MULTILINE)
    candidate = json.loads((ROOT / "js/package.json").read_text(encoding="utf-8"))["version"]
    if len(headings) < 2 or headings[0] != candidate or headings[1] == candidate:
        raise ValueError("expected the candidate and previous version in CHANGELOG.md")
    return candidate, "v" + headings[1]


def dump(project: Path, inputs: Path, output: Path, count: int) -> list[dict[str, object]]:
    wrapper = project / ("gradlew.bat" if os.name == "nt" else "gradlew")
    subprocess.run(
        [str(wrapper), "-q", "parityDump", f"-Pinput={inputs}", f"-Poutput={output}"], cwd=project, check=True
    )
    rows: object = json.loads(output.read_text(encoding="utf-8"))
    if (
        not isinstance(rows, list)
        or len(rows) != count
        or any(not isinstance(row, dict) or set(row) != set(LOCALES) for row in rows)
    ):
        raise ValueError("JVM runner did not return one result per case and locale")
    return rows


def signature(rows: list[object]) -> str:
    wire = json.dumps(rows, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)
    return hashlib.sha256(wire.encode("ascii")).hexdigest()


def main() -> int:
    from bank_sms_ir import parse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch-baseline", action="store_true", help="fetch just the previous tag into FETCH_HEAD")
    args = parser.parse_args()
    version, tag = versions()
    ref = f"refs/tags/{tag}"
    if args.fetch_baseline:
        subprocess.run(["git", "fetch", "--no-tags", "--depth=1", "origin", ref], cwd=ROOT, check=True)
        ref = "FETCH_HEAD"
    commit = subprocess.check_output(["git", "rev-parse", "--verify", ref + "^{commit}"], cwd=ROOT, text=True).strip()

    cases = [
        case
        for path in sorted((ROOT / "spec/corpus").glob("*.json"))
        for case in json.loads(path.read_text(encoding="utf-8"))["cases"]
    ]
    if not cases:
        raise ValueError("empty corpus")
    inputs: list[dict[str, object]] = []
    expected: list[tuple[str, object]] = []
    for case in cases:
        text = "\n".join(case["body"])
        sender = case["sender"]
        inputs.append({"text": text, "sender": sender, "strict": True, "probeLocales": LOCALES})
        result = parse(text, sender, strict=True)
        expected.append((case["id"], result.to_dict() if result is not None else None))

    with tempfile.TemporaryDirectory(prefix="bank-sms-upgrade-") as temp:
        work = Path(temp).resolve()
        archive = work / "previous.zip"
        subprocess.run(
            ["git", "archive", "--format=zip", "-o", str(archive), commit, "--", "kotlin"], cwd=ROOT, check=True
        )
        with ZipFile(archive) as package:
            package.extractall(work)
        previous = work / "kotlin"
        (previous / "gradlew").chmod(0o755)
        # Apply the same JSON serializer and locale settings to both production parsers.
        shutil.copyfile(ROOT / "kotlin" / PROBE, previous / PROBE)
        input_file = work / "inputs.json"
        input_file.write_text(json.dumps(inputs, ensure_ascii=False), encoding="utf-8")
        before = dump(previous, input_file, work / "before.json", len(cases))
        after = dump(ROOT / "kotlin", input_file, work / "after.json", len(cases))

    print(f"Upgrade baseline: {tag} at {commit}; candidate: {version}")
    passed = True
    for locale in LOCALES:
        old = [row[locale] for row in before]
        new = [row[locale] for row in after]
        changed = [
            c["id"] for c, a, b in zip(cases, old, new, strict=True) if parity.first_difference(a, b) is not None
        ]
        print(f"JVM {locale}: {len(changed)}/{len(cases)} changed: {', '.join(changed)}")
        print(f"Corpus results {tag} {locale}: {signature(old)}")
        print(f"Corpus results {version} {locale}: {signature(new)}")
        if not parity.compare(f"candidate JVM {locale}", json.dumps(new), expected):
            passed = False
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
