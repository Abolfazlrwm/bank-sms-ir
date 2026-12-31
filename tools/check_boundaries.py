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
    yield Case("leading-zeroes", "واریز مبلغ " + "0" * 4301 + "123 ریال")
    yield Case("safe-rial", f"واریز مبلغ {JS_SAFE} ریال")
    yield Case("safe-toman", f"واریز مبلغ {JS_SAFE // 10} تومان")


def out_of_range() -> Iterator[Case]:
    for value in (JS_SAFE + 1, JS_SAFE + 2, JVM_MAX, JVM_MAX + 1):
        yield Case(f"rial-{value}", f"واریز مبلغ {value} ریال")
    yield Case("grouped", f"واریز مبلغ {JS_SAFE + 2:,} ریال")
    for value in (JS_SAFE // 10 + 1, JS_SAFE + 2, JVM_MAX // 10, JVM_MAX // 10 + 1, 10**18):
        yield Case(f"toman-{value}", f"واریز مبلغ {value} تومان")
    for length in (309, 4301):
        yield Case(f"{length}-digits", "واریز مبلغ " + "9" * length + " ریال")
    for value in (JS_SAFE + 2, JVM_MAX + 1):
        yield Case(f"fee-{value}", f"برداشت مبلغ 5,000,000 ریال\nکارمزد {value} ریال")
        yield Case(f"negative-{value}", f"مانده حساب شما: -{value} ریال")
    yield Case("inherited-toman", f"واریز مبلغ 250,000 تومان\nمانده {JVM_MAX // 10 + 1}")
    yield Case("large-fee", f"برداشت مبلغ 5,000,000 ریال\nکارمزد {10**18} تومان")
    yield Case("balance-trailing-minus", f"مانده:{JS_SAFE + 1:,}-")
    yield Case("second-amount", f"واریز مبلغ 1,000 ریال\nبرداشت مبلغ {JS_SAFE + 1} ریال")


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


def check_rejections(name: str, cases: list[Case], rows: list[object], report: bool) -> bool:
    failures = [case.name for case, result in zip(cases, rows, strict=True) if result is not None]
    if failures:
        print(f"{name}: expected null for {', '.join(failures)}")
    if report:
        print(f"{name}: {len(cases) - len(failures)}/{len(cases)} out-of-range messages rejected")
    return not failures


def main() -> int:
    from bank_sms_ir import parse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kotlin", action="store_true", help="check JVM output under en-US and fa-IR")
    parser.add_argument("--report-limits", action="store_true", help="show how many oversized messages were rejected")
    args = parser.parse_args()
    regular = list(controls())
    oversized = list(out_of_range())
    cases = regular + oversized
    expected: list[object] = []
    for case in cases:
        result = parse(case.text, case.sender, strict=case.strict)
        expected.append(result.to_dict() if result else None)

    count = len(regular)
    checks = [(case.name, row) for case, row in zip(regular, expected[:count], strict=True)]
    passed = check_rejections("python", oversized, expected[count:], args.report_limits)
    for name, batch in batches(cases, args.kotlin):
        if not parity.compare(name, json.dumps(batch[:count]), checks):
            passed = False
        if not check_rejections(name, oversized, batch[count:], args.report_limits):
            passed = False
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
