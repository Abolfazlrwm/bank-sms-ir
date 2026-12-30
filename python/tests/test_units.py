from __future__ import annotations

import json

import pytest

from bank_sms_ir import anonymize, bank_by_sender, get_bank, jalali_to_gregorian, normalize, parse, sender_key
from bank_sms_ir.cli import main


class TestNormalize:
    def test_arabic_letters_and_digits(self) -> None:
        assert normalize("بانك ملي ۱٬۲۰۰") == "بانک ملی 1,200"

    def test_arabic_indic_digits(self) -> None:
        assert normalize("\u0661\u0662\u0663") == "123"

    def test_invisible_marks_and_spaces(self) -> None:
        assert normalize("a\u200fb\u00a0c\r\nd") == "ab c\nd"

    def test_zwnj_is_kept(self) -> None:
        assert normalize("همراه\u200cبانک") == "همراه\u200cبانک"


class TestSenderKey:
    @pytest.mark.parametrize(
        "sender", ["+989999987641", "989999987641", "09999987641", "0999 998 7641", "00989999987641"]
    )
    def test_mobile_forms_fold(self, sender: str) -> None:
        assert sender_key(sender) == "9999987641"

    def test_lettered_header_is_case_and_space_insensitive(self) -> None:
        assert sender_key("Refah  Bank") == sender_key("refah bank")

    def test_lettered_header_is_never_reduced_to_digits(self) -> None:
        assert sender_key("Tel100031") != sender_key("100031")
        assert bank_by_sender("Tel100031") is None

    def test_persian_digits_in_sender(self) -> None:
        assert bank_by_sender("۶۱۰۴") is get_bank("MELLAT")


class TestJalali:
    @pytest.mark.parametrize(
        ("jalali", "gregorian"),
        [
            ((1399, 1, 1), (2020, 3, 20)),
            ((1399, 12, 30), (2021, 3, 20)),
            ((1402, 1, 1), (2023, 3, 21)),
            ((1403, 1, 1), (2024, 3, 20)),
            ((1403, 12, 30), (2025, 3, 20)),
            ((1404, 1, 1), (2025, 3, 21)),
            ((1405, 1, 1), (2026, 3, 21)),
            ((1405, 6, 9), (2026, 8, 31)),
            ((1405, 9, 17), (2026, 12, 8)),
        ],
    )
    def test_known_dates(self, jalali: tuple[int, int, int], gregorian: tuple[int, int, int]) -> None:
        assert jalali_to_gregorian(*jalali) == gregorian


class TestParse:
    def test_without_sender_bank_is_guessed_but_not_verified(self) -> None:
        result = parse("بانک رفاه\nواریز مبلغ 8,000,000 ریال\nمانده 64,000,000 ریال")
        assert result is not None
        assert result.bank == "REFAH"
        assert result.sender_verified is False

    def test_unknown_sender_rejected_in_strict_mode(self) -> None:
        assert parse("بانک رفاه\nواریز مبلغ 8,000,000 ریال", "+989121234567") is None

    def test_unknown_sender_accepted_in_loose_mode(self) -> None:
        result = parse("بانک رفاه\nواریز مبلغ 8,000,000 ریال", "+989121234567", strict=False)
        assert result is not None
        assert result.bank == "REFAH"
        assert result.sender_verified is False

    def test_unknown_bank_still_parses(self) -> None:
        result = parse("برداشت مبلغ 1,000,000 ریال\nمانده 9,000,000 ریال")
        assert result is not None
        assert result.bank is None
        assert (result.direction, result.amount, result.balance) == ("out", 1000000, 9000000)

    def test_text_without_money_is_none(self) -> None:
        assert parse("سلام، جلسه فردا ساعت 10:30 است") is None

    def test_gregorian_date_in_output(self) -> None:
        result = parse("بانك سامان\nواريز مبلغ 1,000 ريال\n1405/6/9\n10:03", "0999 992 0000")
        assert result is not None
        assert result.to_dict()["date"]["gregorian"] == "2026-08-31"

    @pytest.mark.parametrize("stamp", ["1404/12/30", "04/12/30", "1404.12.30"])
    def test_non_leap_esfand_does_not_roll_into_next_year(self, stamp: str) -> None:
        result = parse(f"واریز مبلغ 1,000 ریال\n{stamp}")
        assert result is not None and result.amount == 1000
        assert result.date is None

    def test_keep_leap_and_yearless_esfand_30(self) -> None:
        leap = parse("واریز مبلغ 1,000 ریال\n۱۴۰۳/۱۲/۳۰ 23:59:59")
        assert leap is not None and leap.date is not None
        assert leap.to_dict()["date"]["gregorian"] == "2025-03-20"
        assert leap.date.second == 59
        partial = parse("واریز مبلغ 1,000 ریال\n12/30")
        assert partial is not None and partial.date is not None
        assert (partial.date.year, partial.date.month, partial.date.day) == (None, 12, 30)

    def test_invalid_seconds_do_not_discard_a_valid_date(self) -> None:
        result = parse("واریز مبلغ 1,000 ریال\n1404/12/29 18:01:60")
        assert result is not None and result.date is not None
        assert result.date.day == 29
        assert (result.date.hour, result.date.minute, result.date.second) == (None, None, None)
        standalone = parse("واریز مبلغ 1,000 ریال\n18:59:99")
        assert standalone is not None and standalone.date is None

    def test_to_dict_is_json_serialisable(self) -> None:
        result = parse("برداشت 50,000 ریال\nمانده 1,000,000 ریال")
        assert result is not None
        json.dumps(result.to_dict(), ensure_ascii=False)


class TestAnonymize:
    BODY = "بلو\nمریم عزیز، 750,000,000 ریال به حساب ۱۲۳-۴۵۶ نشست.\nموجودی: 1,204,880,600 ریال\n۱۸:۳۲\n۱۴۰۵.۰۶.۱۱\nhttps://app.blubank.com/x?id=123"

    def test_digits_change_but_shape_does_not(self) -> None:
        out = anonymize(self.BODY, seed=7)
        assert "750,000,000" not in out
        assert "1,204,880,600" not in out
        assert len(out.split("\n")) == len(self.BODY.split("\n"))
        assert out.count(",") == self.BODY.count(",")

    def test_name_link_and_dates(self) -> None:
        out = anonymize(self.BODY, seed=7)
        assert "مریم" not in out and "کاربر عزیز" in out
        assert "id=123" not in out and "https://app.blubank.com/…" in out
        assert "۱۸:۳۲" in out and "۱۴۰۵.۰۶.۱۱" in out
        assert anonymize("ساعت:۱۸:۳۲", seed=7) == "ساعت:۱۸:۳۲"

    def test_persian_digits_stay_persian(self) -> None:
        out = anonymize(self.BODY, seed=7)
        line = out.split("\n")[1]
        assert all(not ("0" <= ch <= "9") for ch in line.split("حساب")[1])

    def test_anonymized_message_still_parses_the_same_way(self) -> None:
        original = parse(self.BODY, "0999 998 7641")
        masked = parse(anonymize(self.BODY, seed=1), "0999 998 7641")
        assert original is not None and masked is not None
        assert (masked.kind, masked.direction, masked.channel, masked.date) == (
            original.kind,
            original.direction,
            original.channel,
            original.date,
        )

    def test_seed_is_reproducible(self) -> None:
        assert anonymize(self.BODY, seed=3) == anonymize(self.BODY, seed=3)


class TestCli:
    def test_parse(self, capsys: pytest.CaptureFixture[str]) -> None:
        code = main(["parse", "برداشت مبلغ 1,000 ریال", "--sender", "0999 992 0000"])
        assert code == 0
        assert json.loads(capsys.readouterr().out)["amount"] == 1000

    def test_parse_rejected_exit_code(self, capsys: pytest.CaptureFixture[str]) -> None:
        assert main(["parse", "رمز یکبار مصرف: 1234"]) == 1
        assert capsys.readouterr().out.strip() == "null"

    def test_banks(self, capsys: pytest.CaptureFixture[str]) -> None:
        assert main(["banks", "--json"]) == 0
        assert any(row["id"] == "MELLAT" for row in json.loads(capsys.readouterr().out))
