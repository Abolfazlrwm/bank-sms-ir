"""Run from the repository root with python -m tools.check_boundaries [--kotlin] [--report-limits]."""

from __future__ import annotations

import argparse
import json
from collections.abc import Iterator
from typing import NamedTuple

from tools import parity

JS_SAFE = 2**53 - 1
JVM_MAX = 2**63 - 1
LOCALES = ("en-US", "fa-IR")


class Case(NamedTuple):
    name: str
    text: str
    sender: str | None = None
    strict: bool = True


def controls() -> Iterator[Case]:
    corpus: dict[str, str] = {}
    for path in sorted((parity.ROOT / "spec" / "corpus").glob("*.json")):
        for item in json.loads(path.read_text(encoding="utf-8"))["cases"]:
            body = "\n".join(item["body"])
            corpus[item["id"]] = body
            yield Case(item["id"], body, item["sender"])

    dates = {
        "new-year": "1405/01/01 00:00:00",
        "known": "1405/6/9 10:03",
        "leap": "۱۴۰۳/۱۲/۳۰ ۲۳:۵۹:۵۹",
        "leap-arabic": "١٤٠٣/١٢/٣٠ ٢٣:٥٩:٥٩",
        "nonleap": "1404/12/30",
        "yearless": "12/30",
        "yearless-time": "٧/٨-٩:٤١",
        "one-digit": "1404/1/2-0:00",
        "invalid-seconds": "1404/12/29 18:01:60",
        "invalid-hour": "1405/01/01 24:00",
        "invalid-minute": "1405/01/01 01:60",
        "invalid-time": "24:00:00",
        "invalid-month": "1404/13/01",
        "invalid-day": "1404/07/31",
        "zero-day": "1405/1/0",
        "month-end": "1405/06/31-23:59",
        "year-00": "00/01/01",
        "year-79": "79/01/01",
        "year-80": "80/01/01",
        "year-99": "99/01/01",
        "compact": "050609-10:03",
        "dotted": "۱۴۰۵.۰۶.۱۱",
        "time-only": "ساعت:۱۸:۳۲",
        "time-first": "10:03\n1405/6/9",
        "crlf": "1405/6/9\r\n10:03:02",
    }
    for label, stamp in dates.items():
        yield Case(f"date-{label}", f"واریز مبلغ 1,000 ریال\n{stamp}")

    debit = "برداشت مبلغ 5,000,000 ریال\nمانده -200,000,000 ریال\nکارمزد 500 تومان\n1405/6/9-10:03"
    alphabets = {"ascii": "0123456789", "persian": "۰۱۲۳۴۵۶۷۸۹", "arabic": "٠١٢٣٤٥٦٧٨٩", "mixed": "0۱٢3۴٥6۷٨9"}
    for script, digits in alphabets.items():
        for label, separator in (("comma", ","), ("arabic", "٬"), ("dot", ".")):
            table = str.maketrans("0123456789,", digits + separator)
            yield Case(f"{script}-{label}", debit.translate(table), "6104".translate(table))

    for index, body in enumerate(("", " \t\r\n", "جلسه فردا ساعت 10:30", "۱۴۰۳/۱۲/۳۰ ۲۳:۵۹:۵۹", "واریز مبلغ ریال"), 1):
        yield Case(f"no-amount-{index}", body)
    for strict in (True, False):
        for name in ("refah-deposit", "rejected-dynamic-password-with-amount", "rejected-blu-under-review"):
            yield Case(f"{name}-strict-{strict}", corpus[name], "unknown", strict)
    yield Case("reject-otp-first", f"رمز پویا: ۱۲۳۴\nمبلغ: {JVM_MAX + 1} ریال")
    yield Case("reject-sender-first", f"واریز مبلغ {JVM_MAX + 1} ریال", "unknown")
    yield Case("zero", "واریز مبلغ 0 ریال")
    yield Case("leading-zeroes", "واریز مبلغ 0000000000000000000000000123 ریال")
    yield Case("safe-rial", f"واریز مبلغ {JS_SAFE} ریال")
    yield Case("safe-toman", f"واریز مبلغ {JS_SAFE // 10} تومان")


def limits() -> Iterator[Case]:
    # These probes describe out-of-range results, not an acceptance policy.
    for value in (JS_SAFE + 1, JS_SAFE + 2, JVM_MAX, JVM_MAX + 1):
        yield Case(f"rial-{value}", f"واریز مبلغ {value} ریال")
    yield Case("grouped", f"واریز مبلغ {JS_SAFE + 2:,} ریال")
    for value in (JS_SAFE // 10 + 1, JS_SAFE + 2, JVM_MAX // 10, JVM_MAX // 10 + 1, 10**18):
        yield Case(f"toman-{value}", f"واریز مبلغ {value} تومان")
    yield Case("309-digits", "واریز مبلغ " + "9" * 309 + " ریال")
    for value in (JS_SAFE + 2, JVM_MAX + 1):
        yield Case(f"fee-{value}", f"برداشت مبلغ 5,000,000 ریال\nکارمزد {value} ریال")
        yield Case(f"negative-{value}", f"مانده حساب شما: -{value} ریال")
    yield Case("inherited-toman", f"واریز مبلغ 250,000 تومان\nمانده {JVM_MAX // 10 + 1}")
    yield Case("large-fee", f"برداشت مبلغ 5,000,000 ریال\nکارمزد {10**18} تومان")


def batches(cases: list[Case], kotlin: bool) -> Iterator[tuple[str, list[object]]]:
    inputs: list[dict[str, object]] = [
        {"text": case.text, "sender": case.sender, "strict": case.strict, "probeLocales": LOCALES} for case in cases
    ]
    payloads = parity.run_engines(inputs, kotlin)
    engines = ("typescript", "kotlin") if kotlin else ("typescript",)
    for engine in engines:
        rows = json.loads(payloads[engine])
        if not isinstance(rows, list) or len(rows) != len(inputs):
            raise ValueError(f"{engine}: expected {len(inputs)} results")
        if engine == "kotlin":
            for locale in LOCALES:
                yield f"kotlin {locale}", [row[locale] for row in rows]
        else:
            yield engine, rows


def report_limits(name: str, labels: list[str], expected: list[object], actual: list[object]) -> None:
    differences = 0
    for label, reference, result in zip(labels, expected, actual, strict=True):
        difference = parity.first_difference(reference, result)
        if not difference:
            continue
        differences += 1
        detail = difference
        if isinstance(result, dict) and "error" in result:
            detail = result["error"]
        elif isinstance(result, dict) and isinstance(reference, dict):
            for field in ("amount", "balance", "fee"):
                if field in result and result[field] != reference[field]:
                    detail = f"{field}={json.dumps(result[field])}"
                    break
        print(f"{name}: {label}: {detail}")
    print(f"{name}: {differences}/{len(labels)} large-number probes differ from Python (informational)")


def main() -> int:
    from bank_sms_ir import parse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kotlin", action="store_true", help="check JVM output under en-US and fa-IR")
    parser.add_argument("--report-limits", action="store_true", help="also print non-gating large integer differences")
    args = parser.parse_args()
    cases = list(controls())
    count = len(cases)
    if args.report_limits:
        cases.extend(limits())
    expected: list[object] = []
    for case in cases:
        result = parse(case.text, case.sender, strict=case.strict)
        expected.append(result.to_dict() if result else None)

    labels = [case.name for case in cases]
    checks = list(zip(labels[:count], expected[:count], strict=True))
    passed = True
    for name, batch in batches(cases, args.kotlin):
        if not parity.compare(name, json.dumps(batch[:count]), checks):
            passed = False
        if args.report_limits:
            example = batch[labels.index("date-known")]
            if isinstance(example, dict) and example.get("date"):
                print(f"{name}: date-known gregorian={example['date']['gregorian']}")
            report_limits(name, labels[count:], expected[count:], batch[count:])
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
