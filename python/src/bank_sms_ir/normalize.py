"""Text normalisation shared by every other module.

Bank SMS arrive with Arabic letters (ي ك), Persian or Arabic-Indic digits, Arabic thousands
separators, non-breaking spaces and invisible bidi marks. Everything downstream works on the
output of :func:`normalize`, so the rest of the parser only ever sees one spelling.
"""

from __future__ import annotations

import re

_CHAR_MAP = {
    "\u064a": "\u06cc",  # ي Arabic yeh  -> ی
    "\u0649": "\u06cc",  # ى alef maksura -> ی
    "\u0643": "\u06a9",  # ك Arabic kaf  -> ک
    "\u066c": ",",  # ٬ Arabic thousands separator
    "\u066b": ".",  # ٫ Arabic decimal separator
}
for _i in range(10):
    _CHAR_MAP[chr(0x06F0 + _i)] = str(_i)  # Persian digits
    _CHAR_MAP[chr(0x0660 + _i)] = str(_i)  # Arabic-Indic digits

_TRANSLATION = str.maketrans(_CHAR_MAP)
_INVISIBLE = re.compile("[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]")
_SPACES = re.compile("[\t\v\f\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]")


def normalize(text: str) -> str:
    """Return ``text`` with one canonical spelling of letters, digits and whitespace.

    Line breaks are kept (many banks put one field per line); every other kind of
    whitespace becomes a plain space. ZWNJ (U+200C) is kept because it is part of Persian words.
    """
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = _INVISIBLE.sub("", text)
    text = text.translate(_TRANSLATION)
    return _SPACES.sub(" ", text)
