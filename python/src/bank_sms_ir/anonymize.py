"""Remove personal data from a bank SMS so it can be shared in a bug report or the corpus.

Every digit is replaced by a random digit *of the same script* (so Persian digits stay
Persian), keeping lengths, separators and signs, so the message keeps its exact shape while
amounts, balances, account and card numbers become meaningless. Printed dates and times are
kept (the parser needs them and they identify nobody). Names in greetings (``... عزیز``) are
replaced and link query strings are dropped.
"""

from __future__ import annotations

import random
import re
from typing import Optional

from .engine import DATE_PATTERNS, LETTER, TIME
from .normalize import normalize

_GREETING = re.compile(f"[{LETTER}\u200c]+(?:[ ][{LETTER}\u200c]+)?([ ]+)(عزیز|عزيز|گرامی|گرامي)")
_URL = re.compile(r"(https?://[^/\s?#]+)[^\s]*")
_DIGIT_BASES = (0x30, 0x06F0, 0x0660)


def _digit_base(ch: str) -> Optional[int]:
    code = ord(ch)
    for base in _DIGIT_BASES:
        if base <= code <= base + 9:
            return base
    return None


def _protected_spans(text: str) -> list[tuple[int, int]]:
    """Spans (in ``text`` coordinates) holding printed dates and times."""
    index_map: list[int] = []
    pieces: list[str] = []
    for index, ch in enumerate(text):
        mapped = normalize(ch)
        if len(mapped) == 1:
            pieces.append(mapped)
            index_map.append(index)
    normalized = "".join(pieces)
    spans: list[tuple[int, int]] = []
    for _, pattern in DATE_PATTERNS:
        for match in pattern.finditer(normalized):
            spans.append((index_map[match.start()], index_map[match.end() - 1] + 1))
    for match in TIME.finditer(normalized):
        spans.append((index_map[match.start()], index_map[match.end() - 1] + 1))
    return spans


def anonymize(text: str, seed: Optional[int] = None) -> str:
    """Return a copy of ``text`` that is safe to publish.

    :param seed: makes the output reproducible (useful in tests).
    """
    rng = random.Random(seed)
    text = _GREETING.sub(lambda m: "کاربر" + m.group(1) + m.group(2), text)
    text = _URL.sub(lambda m: m.group(1) + "/…", text)
    protected = _protected_spans(text)
    out: list[str] = []
    previous_was_digit = False
    for index, ch in enumerate(text):
        base = _digit_base(ch)
        if base is None or any(start <= index < end for start, end in protected):
            out.append(ch)
            previous_was_digit = base is not None
            continue
        if not previous_was_digit and ch not in "0\u06f0\u0660":
            digit = rng.randint(1, 9)
        else:
            digit = rng.randint(0, 9)
        out.append(chr(base + digit))
        previous_was_digit = True
    return "".join(out)
