"""Bank registry: which bank sent a message, by sender ID or (unverified) by body text."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from importlib import resources

from .normalize import normalize

_WHITESPACE = re.compile(r"\s+")
_LETTER = re.compile(r"[^\W\d_]")
_PERSIAN_OR_LATIN_LETTER = "A-Za-z\u0621-\u064a\u0671-\u06d3\u06fa-\u06ff"


@dataclass(frozen=True)
class Bank:
    id: str
    fa: str
    en: str
    senders: tuple[str, ...]
    markers: tuple[str, ...]
    line_markers: tuple[str, ...]


def sender_key(sender: str) -> str:
    """Canonical key for a sender ID.

    A lettered header (``B.Pasargad``, ``Refah Bank``) is compared as a whole, case- and
    spacing-insensitively; it is never reduced to its digits, otherwise ``Tel100031`` would
    impersonate Refah's ``100031``. A numeric sender is compared by its digits, with the
    ``+98`` / ``0098`` / ``0`` prefixes of a mobile line folded together.
    """
    trimmed = sender.strip()
    if _LETTER.search(trimmed):
        return _WHITESPACE.sub(" ", trimmed).lower()
    digits = "".join(ch for ch in normalize(trimmed) if ch.isdigit())
    if len(digits) == 14 and digits.startswith("0098"):
        return digits[4:]
    if len(digits) == 12 and digits.startswith("98"):
        return digits[2:]
    if len(digits) == 11 and digits.startswith("0"):
        return digits[1:]
    return digits


@lru_cache(maxsize=1)
def banks() -> tuple[Bank, ...]:
    """All banks in the registry, in registry order."""
    raw = json.loads(resources.files("bank_sms_ir").joinpath("data/banks.json").read_text("utf-8"))
    return tuple(
        Bank(
            id=item["id"],
            fa=item["fa"],
            en=item["en"],
            senders=tuple(item["senders"]),
            markers=tuple(normalize(m) for m in item["markers"]),
            line_markers=tuple(normalize(m) for m in item["lineMarkers"]),
        )
        for item in raw["banks"]
    )


@lru_cache(maxsize=1)
def _by_sender() -> dict[str, Bank]:
    table: dict[str, Bank] = {}
    for bank in banks():
        for sender in bank.senders:
            table[sender_key(sender)] = bank
    return table


def get_bank(bank_id: str) -> Bank | None:
    return next((b for b in banks() if b.id == bank_id), None)


def bank_by_sender(sender: str) -> Bank | None:
    key = sender_key(sender)
    return _by_sender().get(key) if key else None


def bank_by_body(text: str) -> Bank | None:
    """Guess the bank from words in an already-normalised body. Never treat this as proof."""
    lines = [line.strip() for line in text.split("\n")]
    for bank in banks():
        if any(line in bank.line_markers for line in lines):
            return bank
        for marker in bank.markers:
            pattern = f"(?<![{_PERSIAN_OR_LATIN_LETTER}]){re.escape(marker)}(?![{_PERSIAN_OR_LATIN_LETTER}])"
            if re.search(pattern, text):
                return bank
    return None
