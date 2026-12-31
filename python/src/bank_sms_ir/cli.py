"""Command-line interface: ``bank-sms-ir parse | anonymize | banks``."""

from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Sequence
from typing import Optional

from . import __version__
from .anonymize import anonymize
from .engine import parse
from .registry import banks


def _read_text(value: Optional[str]) -> str:
    if value is not None and value != "-":
        return value
    return sys.stdin.read()


def main(argv: Optional[Sequence[str]] = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(prog="bank-sms-ir", description="Parse Iranian bank SMS messages.")
    parser.add_argument("--version", action="version", version=f"%(prog)s {__version__}")
    commands = parser.add_subparsers(dest="command", required=True)

    parse_cmd = commands.add_parser("parse", help="parse one message and print JSON")
    parse_cmd.add_argument("text", nargs="?", help="message body (reads stdin when omitted or '-')")
    parse_cmd.add_argument("-s", "--sender", help="sender ID, e.g. B.Pasargad or +989999987641")
    parse_cmd.add_argument("--loose", action="store_true", help="accept unknown senders (bank guessed from body)")

    anon_cmd = commands.add_parser(
        "anonymize",
        help="prepare an SMS sample for manual review",
        description=(
            "Randomize digits outside recognized dates and times. "
            "Review the result for names, locations and other identifying details before sharing."
        ),
    )
    anon_cmd.add_argument("text", nargs="?", help="message body (reads stdin when omitted or '-')")
    anon_cmd.add_argument("--seed", type=int, help="reproducible output")

    banks_cmd = commands.add_parser("banks", help="list supported banks")
    banks_cmd.add_argument("--json", action="store_true", help="machine-readable output")

    args = parser.parse_args(argv)

    if args.command == "parse":
        result = parse(_read_text(args.text), args.sender, strict=not args.loose)
        print(json.dumps(result.to_dict() if result else None, ensure_ascii=False, indent=2))
        return 0 if result else 1
    if args.command == "anonymize":
        print(anonymize(_read_text(args.text), seed=args.seed))
        return 0
    rows = [{"id": b.id, "fa": b.fa, "en": b.en, "senderVerified": bool(b.senders)} for b in banks()]
    if args.json:
        print(json.dumps(rows, ensure_ascii=False, indent=2))
    else:
        for row in rows:
            mark = "✓" if row["senderVerified"] else "·"
            print(f"{mark} {row['id']:<16} {row['fa']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
