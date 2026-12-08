"""Golden corpus: every case in spec/corpus must parse exactly as its `expect` says."""

from __future__ import annotations

import pytest

from bank_sms_ir import parse

from .conftest import corpus_cases, flatten

CASES = corpus_cases()


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_corpus_case(case: dict) -> None:
    result = parse("\n".join(case["body"]), case["sender"])
    assert flatten(result.to_dict() if result else None) == case["expect"]


def test_corpus_ids_are_unique() -> None:
    ids = [c["id"] for c in CASES]
    assert len(ids) == len(set(ids))


def test_corpus_covers_every_bank_with_senders() -> None:
    from bank_sms_ir import banks

    covered = {c["expect"]["bank"] for c in CASES if c["expect"]}
    with_senders = {b.id for b in banks() if b.senders}
    # Not every sender-verified bank has a public sample yet; this list only ever shrinks.
    missing = with_senders - covered
    assert missing <= {
        "PARSIAN",
        "DEY",
        "TEJARAT",
        "SEPAH",
        "KESHAVARZI",
        "POST_BANK",
        "MASKAN",
        "MEHR_IRAN",
        "TOSEE_TAAVON",
    }
