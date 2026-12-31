"""Parse transactions and balance notices from Iranian bank SMS messages.

Mask dates and account references before looking for monetary values. A bank's
transaction type can resolve a direction left open by the amount and wording.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Optional

from .jalali import jalali_to_gregorian
from .normalize import normalize
from .registry import Bank, bank_by_body, bank_by_sender

LETTER = "A-Za-z\u0621-\u064a\u0671-\u06d3\u06fa-\u06ff"
BLANK = "\x00"
_MAX_RIAL = 9_007_199_254_740_991
_MAX_RIAL_DIGITS = len(str(_MAX_RIAL))

# Messages that carry a figure but are not a completed transaction.
# «رمز» must be a whole word: it also hides inside «کارمزد» (fee).
REJECT = re.compile(f"(?<![{LETTER}])رمز(?![{LETTER}])|یکبار مصرف|یک بار مصرف|کد تایید|کد تأیید|در حال بررسی|در انتظار")

URL = re.compile(r"https?://\S+")
TIME_TAIL = r"(?:[ ]*[-_]?[ ]*([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?(?![0-9:]))?"
DATE_PATTERNS = (
    ("ymd", re.compile(r"(?<![0-9/])([0-9]{4}|[0-9]{2})/([0-9]{1,2})/([0-9]{1,2})(?![0-9/])" + TIME_TAIL)),
    (
        "ymd",
        re.compile(
            r"(?<![0-9.])(?<![0-9.,],)(1[34][0-9]{2})\.([0-9]{1,2})\.([0-9]{1,2})"
            r"(?![0-9.]|,[.,]*[0-9]|[ ]*(?:ریال|تومان))" + TIME_TAIL
        ),
    ),
    ("ymd", re.compile(r"(?<![^\n])([0-9]{2})([0-9]{2})([0-9]{2})-([0-9]{2}):([0-9]{2})(?::([0-9]{2}))?(?=\r?\n|$)")),
    ("mmdd", re.compile(r"(?<![0-9])([0-9]{2})([0-9]{2})[ ]*-[ ]*([0-9]{1,2}):([0-9]{2})(?![0-9:])")),
    ("md", re.compile(r"(?<![0-9/])([0-9]{1,2})/([0-9]{1,2})(?![0-9/])" + TIME_TAIL)),
)
TIME = re.compile(r"(?:(?<![0-9:])|(?<=ساعت:))([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?(?![0-9:])")

ACCOUNT_LABELED = re.compile(
    f"(?<![{LETTER}])(حساب|سپرده|کارت)[ ]*[:：]?[ ]*([0-9*]+(?:[-.][0-9*]+)*)(?![0-9*,]|[.][.,]*[0-9]|[., ]*(?:ریال|تومان))"
)
ACCOUNT_HEADERS = {
    "PARSIAN": re.compile(r"^[ ]*([0-9]{14})[ ]*\n[ ]*مبلغ:[ ]*[0-9]+(?:,[0-9]{3})*[+-][ ]*\n[ ]*مانده:"),
    "MEHR_IRAN": re.compile(
        r"^[ ]*([0-9]{12})[ ]*\n[ ]*[0-9]{1,3}(?:,[0-9]{3})+[+-][ ]*\n"
        r"[ ]*[0-9]{4}/[0-9]{1,2}/[0-9]{1,2}-[0-9]{2}:[0-9]{2}[ ]*\n[ ]*مانده:"
    ),
}
KESHAVARZI_CARD = re.compile(r"[0-9]{4}\*")
ACCOUNT_REF = re.compile(r"(?<![0-9*,.\-])[0-9*]+(?:[-.][0-9*]+){2,}(?![0-9*,]|[.][.,]*[0-9])")
GROUPED_MONEY = re.compile(r"[0-9]{1,3}([.,])[0-9]{3}(?:\1[0-9]{3})*")
SLASH_REF = re.compile(r"(?<![0-9*])[0-9*]+(?:/[0-9*]+)+(?![0-9*])")
MASK_RUN = re.compile(r"\*{2,}")
LAST_WORD = re.compile(f"([{LETTER}\u200c]+)[^{LETTER}0-9]*$")

MONEY = re.compile(
    r"(?<![0-9A-Za-z.,])([+-])?([.,]*[0-9]+(?:[ ]*[.,][., ]*[0-9]+)*"
    r"(?:[ ]*[.,]+(?=[ ]*(?:ریال|تومان)|[+-]))?)([+-](?![0-9]))?"
)
UNIT_AFTER = re.compile(r"^[ ]*(ریال|تومان)")
MONEY_LABEL = re.compile("(?:مبلغ|مانده|موجودی|برداشت|واریز|سود|پایا|ساتنا|انتقال|خرید|کارمزد)[ :]*$")
EQUIVALENT = re.compile("(?:معادل|برابر)[^0-9\n]{0,6}$")
BALANCE_LABEL = re.compile(f"(?:مانده|موجودی)(?![{LETTER}])([^0-9\n]{{0,40}})$")
CURRENT_BALANCE_FIELD = re.compile(
    rf"(?:^|[\n؛;،|,.]|[0-9+-][ ]|(?<![{LETTER}])(?:ریال|تومان)[ ])[ ]*"
    r"(?:مانده|موجودی)(?:[ ]*(حساب|سپرده|کارت))?(?:[ ]+شما)?[ :：]*(?:([0-9*][0-9*.-]*)[ :：]*)?\Z"
)
BALANCE_OWNER_HEADING = re.compile(rf"(?:^|\n)[ ]*(حساب|سپرده|کارت)(?![{LETTER}])[ :：]*([^\n]*)")
NOT_ACCOUNT_BALANCE = re.compile("کیف|بدهی|وام|تسهیلات|قسط|اعتبار")
FEE_LABEL = re.compile("کارمزد[^0-9\n]{0,12}$")

FEE_FIELD = re.compile(
    rf"(?:^|[؛;،|,.(]|(?<![{LETTER}])(?:ریال|تومان|برداشت|پرداخت)[ ])[ ]*"
    r"(?:(معادل|برابر(?:[ ]+با)?|سقف|حداقل|حداکثر)[ ]+)?(?:(مبلغ|(?:جمع|مجموع)(?:[ ]+کل)?|کل)[ ]+)?کارمزد(?:[ ]?ها)?"
    rf"(?:[ ]+([{LETTER}][{LETTER} ]*))?\Z"
)
_FEE_TOTAL = "جمع کارمزد"

DIRECTION_WORDS = re.compile("بازپرداخت|واریز|نشست|دریافت|سود|عودت|برگشت|ابطال|برداشت|پرید|خرید|پرداخت|کارمزد|خودپرداز")
AMOUNT_FIELD = re.compile(
    f"(?:^|[؛;،|,.]|(?<![{LETTER}\u200c])(?:{DIRECTION_WORDS.pattern}|انتقال|به|ریال|تومان) )[ ]*مبلغ[ ]*[:：]?[ ]*$"
)
INCOMING = frozenset({"بازپرداخت", "واریز", "نشست", "دریافت", "سود", "عودت", "برگشت", "ابطال"})
# Weaker evidence, used only when no direction word is present: "from (our) account" vs "to account".
ROUTE_WORDS = re.compile("(از|به)[ ]+(?:حساب|کارت|سپرده)")
TEJARAT_CARD_TRANSFER = re.compile(
    r"(?:^|\n)کارت:[ ]*[0-9*]{4,}[ ]*\nنوع تراکنش:[ ]*انتقال (از شتابی|به محلی)[ ]*\nمبلغ:[ ]*\Z"
)

CHANNELS = (
    ("fee", re.compile("کارمزد")),
    ("refund", re.compile("ابطال|عودت|برگشت")),
    ("interest", re.compile(f"سود(?![{LETTER}])")),
    ("atm", re.compile("خودپرداز")),
    ("pos", re.compile(f"پایانه فروش|خرید|کارتخوان|پوز(?![{LETTER}])")),
    ("satna", re.compile("ساتنا")),
    ("paya", re.compile(f"پایا(?![{LETTER}])")),
    ("card_to_card", re.compile("کارت به کارت")),
    ("transfer", re.compile("انتقال|حواله")),
)


_POS_FIELD = re.compile(
    r"(?<![^\n؛;|])[ ]*(نام پذیرنده|پذیرنده|نام فروشگاه|فروشگاه|شماره پایانه|شناسه پایانه|کد پایانه)[ ]*[:：][ ]*([^\n؛;|]*)"
)
_SHOP_NAME = re.compile(
    r"[A-Za-zآأإؤئءابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهةیۀ][A-Za-zآأإؤئءابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهةیۀ0-9 ‌\-]{0,63}"
)
_EMBEDDED_FIELD = re.compile(
    r"(?:^|[ ])(?:مانده|مبلغ|موجودی|پایانه|شناسه|شماره|تاریخ|ساعت|ریال|تومان)(?:[ 0-9]|$)|(?:^|[ ])(?:برداشت|واریز|خرید|کارمزد|حساب|کارت)[ ]*[0-9]"
)
_TERMINAL_ID = re.compile(r"[0-9]{4,12}")


def _pos_fields(body: str) -> tuple[str, Optional[str], Optional[str]]:
    """Separate explicitly labelled POS metadata from the financial text."""
    shops: set[str] = set()
    terminals: set[str] = set()

    def collect(match: re.Match[str]) -> str:
        label, raw = match.groups()
        value = raw.strip(" ")
        if label.endswith("پایانه"):
            if not _TERMINAL_ID.fullmatch(value):
                return match[0]
            terminals.add(value)
        elif _SHOP_NAME.fullmatch(value) and not _EMBEDDED_FIELD.search(value):
            shops.add(value)
        else:
            return match[0]
        return " "

    financial = _POS_FIELD.sub(collect, body)
    return (
        financial,
        next(iter(shops)) if len(shops) == 1 else None,
        next(iter(terminals)) if len(terminals) == 1 else None,
    )


@dataclass(frozen=True)
class AccountRef:
    kind: str  # "account" | "card"
    number: str
    last4: str

    def to_dict(self) -> dict[str, Any]:
        return {"kind": self.kind, "number": self.number, "last4": self.last4}


@dataclass(frozen=True)
class PrintedDate:
    raw: str
    year: Optional[int]
    month: Optional[int]
    day: Optional[int]
    hour: Optional[int]
    minute: Optional[int]
    second: Optional[int]

    @property
    def gregorian(self) -> Optional[str]:
        if self.year is None or self.month is None or self.day is None:
            return None
        gy, gm, gd = jalali_to_gregorian(self.year, self.month, self.day)
        return f"{gy:04d}-{gm:02d}-{gd:02d}"

    def to_dict(self) -> dict[str, Any]:
        return {
            "raw": self.raw,
            "year": self.year,
            "month": self.month,
            "day": self.day,
            "hour": self.hour,
            "minute": self.minute,
            "second": self.second,
            "gregorian": self.gregorian,
        }


@dataclass(frozen=True)
class ParsedSms:
    """A parsed bank message with amounts in rials.

    ``sender_verified`` is true only when the supplied sender ID matched the bank
    registry. The match does not authenticate the message or confirm a payment.
    """

    kind: str  # "transaction" | "balance"
    bank: Optional[str]
    bank_name: Optional[str]
    sender_verified: bool
    direction: Optional[str]  # "in" | "out" | None for balance-only messages
    amount: Optional[int]
    balance: Optional[int]
    fee: Optional[int]
    unit: str  # unit printed next to the amount: "rial" | "toman" | "none"
    channel: str
    account: Optional[AccountRef]
    counterparty: Optional[AccountRef]
    date: Optional[PrintedDate]
    merchant: Optional[str] = None
    terminal_id: Optional[str] = None

    def to_dict(self) -> dict[str, Any]:
        """The canonical, language-independent JSON shape (see spec/SPEC.md)."""
        return {
            "kind": self.kind,
            "bank": self.bank,
            "bankName": self.bank_name,
            "senderVerified": self.sender_verified,
            "direction": self.direction,
            "amount": self.amount,
            "balance": self.balance,
            "fee": self.fee,
            "unit": self.unit,
            "channel": self.channel,
            "account": self.account.to_dict() if self.account else None,
            "merchant": self.merchant,
            "terminalId": self.terminal_id,
            "counterparty": self.counterparty.to_dict() if self.counterparty else None,
            "date": self.date.to_dict() if self.date else None,
        }


@dataclass
class _Money:
    start: int
    value: int
    sign: Optional[str]
    unit: str
    role: str  # "amount" | "balance" | "fee"
    is_amount_field: bool
    fee_label: Optional[str]


def _blank(chars: list[str], start: int, end: int) -> None:
    for i in range(start, end):
        if chars[i] != "\n":
            chars[i] = BLANK


def _clean(segment: str) -> str:
    return segment.replace(BLANK, "")


def _valid_md(year: Optional[int], month: int, day: int) -> bool:
    if not (1 <= month <= 12 and 1 <= day <= (31 if month <= 6 else 30)):
        return False
    # In a common year the arithmetic converter rolls Esfand 30 into Nowruz.
    # Without a printed year it could be a valid leap day.
    if year is not None and month == 12 and day == 30:
        return jalali_to_gregorian(year, 12, 30) != jalali_to_gregorian(year + 1, 1, 1)
    return True


def _valid_time(hour: int, minute: int, second: Optional[int]) -> bool:
    return 0 <= hour <= 23 and 0 <= minute <= 59 and (second is None or 0 <= second <= 59)


def _to_int(value: Optional[str]) -> Optional[int]:
    return int(value) if value is not None else None


def _extract_date(text: str, chars: list[str]) -> Optional[PrintedDate]:
    found: Optional[dict[str, Any]] = None
    for shape, pattern in DATE_PATTERNS:
        for match in pattern.finditer("".join(chars)):
            groups = match.groups()
            if shape == "ymd":
                year, month, day = int(groups[0]), int(groups[1]), int(groups[2])
                hour, minute, second = groups[3], groups[4], groups[5]
                if year < 100:
                    year += 1400 if year <= 79 else 1300
            elif shape == "mmdd":
                year, month, day = None, int(groups[0]), int(groups[1])
                hour, minute, second = groups[2], groups[3], None
            else:
                year, month, day = None, int(groups[0]), int(groups[1])
                hour, minute, second = groups[2], groups[3], groups[4]
            if not _valid_md(year, month, day):
                continue
            if hour is not None and not _valid_time(int(hour), int(minute), _to_int(second)):
                hour = minute = second = None
            _blank(chars, match.start(), match.end())
            if found is None:
                found = {
                    "raw": text[match.start() : match.end()].strip(),
                    "year": year,
                    "month": month,
                    "day": day,
                    "hour": _to_int(hour),
                    "minute": _to_int(minute),
                    "second": _to_int(second),
                }
    time_match = None
    for match in TIME.finditer("".join(chars)):
        if _valid_time(int(match.group(1)), int(match.group(2)), _to_int(match.group(3))):
            _blank(chars, match.start(), match.end())
            if time_match is None:
                time_match = match
    if found is None and time_match is None:
        return None
    if found is None:
        found = {"raw": "", "year": None, "month": None, "day": None, "hour": None, "minute": None, "second": None}
    if found["hour"] is None and time_match is not None:
        found["hour"] = int(time_match.group(1))
        found["minute"] = int(time_match.group(2))
        found["second"] = _to_int(time_match.group(3))
        found["raw"] = (found["raw"] + " " + time_match.group(0)).strip()
    return PrintedDate(**found)


def _preposition(before: str) -> Optional[str]:
    match = LAST_WORD.search(_clean(before))
    if match and match.group(1) in ("از", "به", "با"):
        return match.group(1)
    return None


def _last4(number: str) -> str:
    symbols = [ch for ch in number if ch.isdigit() or ch == "*"]
    return "".join(symbols[-4:])


def _extract_accounts(text: str, chars: list[str], bank: Optional[Bank]) -> list[tuple[AccountRef, Optional[str]]]:
    accounts: list[tuple[int, AccountRef, Optional[str]]] = []
    current = "".join(chars)
    pattern = ACCOUNT_HEADERS.get(bank.id) if bank else None
    header = pattern.match(text) if pattern else None
    if header:
        number = header.group(1)
        accounts.append((header.start(1), AccountRef("account", number, _last4(number)), None))
        _blank(chars, header.start(1), header.end(1))
    for match in ACCOUNT_LABELED.finditer(current):
        number = match.group(2)
        if sum(1 for ch in number if ch.isdigit() or ch == "*") < 4:
            continue
        kind = "card" if match.group(1) == "کارت" else "account"
        suffix = _last4(number)
        if bank and bank.id == "KESHAVARZI" and kind == "card" and KESHAVARZI_CARD.fullmatch(number):
            suffix = number[:4]
        accounts.append((match.start(), AccountRef(kind, number, suffix), _preposition(current[: match.start()])))
        _blank(chars, match.start(2), match.end(2))
    current = "".join(chars)
    for match in ACCOUNT_REF.finditer(current):
        number = match.group(0)
        if GROUPED_MONEY.fullmatch(number) or sum(1 for ch in number if ch.isdigit()) < 6:
            continue
        if "." in number and "-" not in number and "*" not in number:
            before, after = current[: match.start()], current[match.end() :]
            # An identifier can precede the balance's colon. In a monetary field,
            # leave the dots in place so the money parser can validate them.
            if not after.lstrip(" ").startswith((":", "：")) and (
                MONEY_LABEL.search(before)
                or BALANCE_LABEL.search(before)
                or FEE_LABEL.search(before)
                or before.endswith("+")
                or after.startswith(("+", "-"))
                or UNIT_AFTER.match(after.lstrip("., "))
            ):
                continue
        accounts.append(
            (match.start(), AccountRef("account", number, _last4(number)), _preposition(current[: match.start()]))
        )
        _blank(chars, match.start(), match.end())
    current = "".join(chars)
    for pattern in (SLASH_REF, MASK_RUN):
        for match in pattern.finditer(current):
            _blank(chars, match.start(), match.end())
        current = "".join(chars)
    accounts.sort(key=lambda item: item[0])
    return [(ref, prep) for _, ref, prep in accounts]


def _fee_label(field: re.Match[str]) -> str:
    service = " ".join((field.group(3) or "").split())
    total = field.group(2) not in (None, "مبلغ") or service == "کل"
    if service in ("مبلغ", "کل"):
        service = ""
    label = _FEE_TOTAL if total else "کارمزد"
    return f"{label} {service}" if service else label


def _extract_money(masked: str) -> Optional[list[_Money]]:
    found: list[_Money] = []
    previous_end = 0
    for match in MONEY.finditer(masked):
        start, end = match.start(), match.end()
        line_start = masked.rfind("\n", 0, start) + 1
        segment = masked[max(line_start, previous_end) : start]
        before = _clean(segment)
        # A masked reference inside a label must not make two service names look identical.
        fee_field = FEE_FIELD.search(segment.replace("\u200c", " ").rstrip(" :：")) if "کارمزد" in segment else None
        sign = match.group(1) or match.group(3)
        digits = match.group(2)
        unit_match = UNIT_AFTER.match(masked[end:])
        unit = {"ریال": "rial", "تومان": "toman"}[unit_match.group(1)] if unit_match else "none"
        grouped = "," in digits or "." in digits
        labeled_fee = fee_field is not None and before.rstrip(" ").endswith((":", "："))
        marked = bool(unit_match or sign or MONEY_LABEL.search(before) or labeled_fee)
        if not (grouped or marked):
            continue
        previous_end = end
        if EQUIVALENT.search(before) or (fee_field and fee_field.group(1)):
            continue
        role = "amount"
        balance_label = BALANCE_LABEL.search(before)
        if balance_label:
            if NOT_ACCOUNT_BALANCE.search(balance_label.group(1)):
                continue
            role = "balance"
        elif fee_field or FEE_LABEL.search(before):
            role = "fee"
        if grouped and not GROUPED_MONEY.fullmatch(digits):
            if marked or role != "amount" or not before.strip(" "):
                return None
            continue
        magnitude = digits.replace(",", "").replace(".", "").lstrip("0") or "0"
        if len(magnitude) > _MAX_RIAL_DIGITS:
            return None
        is_amount_field = role == "amount" and AMOUNT_FIELD.search(before) is not None
        fee_label = _fee_label(fee_field) if role == "fee" and fee_field else None
        found.append(_Money(start, int(magnitude), sign, unit, role, is_amount_field, fee_label))
    return found


def _direction(text: str, amount: _Money, bank: Optional[Bank]) -> Optional[str]:
    if amount.sign == "+":
        return "in"
    if amount.sign == "-":
        return "out"
    hits = [(m.start(), "in" if m.group(0) in INCOMING else "out") for m in DIRECTION_WORDS.finditer(text)]
    kinds = {kind for _, kind in hits}
    if len(kinds) == 1:
        return kinds.pop()
    if not hits:
        route = ROUTE_WORDS.search(text)
        if route:
            return "out" if route.group(1) == "از" else "in"
        if bank and bank.id == "TEJARAT":
            transfer = TEJARAT_CARD_TRANSFER.search(text, 0, amount.start)
            if transfer:
                return "out" if transfer.group(1) == "از شتابی" else "in"
        return None
    before = [kind for position, kind in hits if position < amount.start]
    return before[-1] if before else hits[0][1]


def _channel(text: str) -> str:
    for name, pattern in CHANNELS:
        if pattern.search(text):
            return name
    return "unknown"


def _rial_factor(money: _Money, balance_unit: str = "none") -> int:
    unit = balance_unit if money.role == "balance" and money.unit == "none" else money.unit
    return 10 if unit == "toman" else 1


def _rial(money: _Money, balance_unit: str = "none") -> int:
    value = money.value * _rial_factor(money, balance_unit)
    return -value if money.role == "balance" and money.sign == "-" else value


def _distinct_fees(fees: list[_Money]) -> Optional[list[_Money]]:
    """None means contradictory repeats; multiple items mean no single fee was stated."""
    if len(fees) < 2:
        return fees

    by_label: dict[str, _Money] = {}
    unlabeled: list[_Money] = []
    for fee in fees:
        label = fee.fee_label
        if label is None:
            unlabeled.append(fee)
            continue
        previous = by_label.get(label)
        if previous is not None:
            if _rial(previous) != _rial(fee) or (previous.sign and fee.sign and previous.sign != fee.sign):
                return None
            if previous.sign or not fee.sign:
                continue
        by_label[label] = fee
    if _FEE_TOTAL in by_label:
        return [by_label[_FEE_TOTAL]]
    return [*by_label.values(), *unlabeled]


def _conflicting_balances(
    text: str,
    balances: list[_Money],
    accounts: list[tuple[AccountRef, Optional[str]]],
    balance_unit: str,
    *,
    has_counterparty: bool,
) -> bool:
    if len(balances) < 2:
        return False

    references = {(ref.kind, ref.number) for ref, _ in accounts}
    sole = next(iter(references)) if len(references) == 1 else None
    can_infer_owner = len(references) <= 1 and not has_counterparty
    if can_infer_owner:
        start = 0 if sole else balances[0].start
        for heading in BALANCE_OWNER_HEADING.finditer(text, start, balances[-1].start):
            kind = "card" if heading.group(1) == "کارت" else "account"
            if (kind, heading.group(2).strip(" ")) not in references:
                can_infer_owner = False
                break

    seen: dict[tuple[str, str], int] = {}
    start = 0
    for balance in balances:
        field = CURRENT_BALANCE_FIELD.search(text, start, balance.start)
        start = balance.start
        if not field:
            continue
        label, number = field.groups()
        kind = "card" if label == "کارت" else "account"
        if number is not None:
            key = (kind, number)
            if key not in references:
                continue
        elif not can_infer_owner:
            continue
        elif sole is not None:
            if label is not None and kind != sole[0]:
                continue
            key = sole
        else:
            key = (kind, "")
        identifier = key[1]
        if identifier and ("*" in identifier or sum(ch.isdigit() for ch in identifier) <= 4):
            continue
        value = _rial(balance, balance_unit)
        if key in seen and seen[key] != value:
            return True
        seen[key] = value
    return False


def parse(text: str, sender: Optional[str] = None, *, strict: bool = True) -> Optional[ParsedSms]:
    """Parse one bank SMS.

    :param text: the message body, exactly as received (any digits, any yeh/kaf).
    :param sender: Sender ID to look up in the bank registry. If omitted or blank,
        the parser tries to identify the bank from the text.
    :param strict: Reject an unknown, nonblank sender ID by default. With ``False``,
        try the text instead. A body-only match leaves ``sender_verified`` false.
    :returns: a parsed transaction or balance notice, or ``None`` for a rejected message.
        An amount, balance or fee outside the safe integer range in rials rejects the whole message.
    """
    normalized = normalize(text)
    bank: Optional[Bank] = None
    verified = False
    if sender is not None and sender.strip():
        bank = bank_by_sender(sender)
        verified = bank is not None
        if bank is None:
            if strict:
                return None
            bank = bank_by_body(normalized)
    else:
        bank = bank_by_body(normalized)

    if REJECT.search(normalized):
        return None

    normalized, merchant, terminal_id = _pos_fields(normalized)
    chars = list(normalized)
    for match in URL.finditer(normalized):
        _blank(chars, match.start(), match.end())
    date = _extract_date(normalized, chars)
    accounts = _extract_accounts(normalized, chars, bank)
    money = _extract_money("".join(chars))
    if money is None:
        return None

    field_rials: Optional[int] = None
    field_sign: Optional[str] = None
    for m in money:
        if m.role == "balance":
            continue
        if m.value > _MAX_RIAL // _rial_factor(m):
            return None
        if m.is_amount_field:
            rials = _rial(m)
            if field_rials is not None and field_rials != rials:
                return None
            if m.sign is not None and field_sign is not None and m.sign != field_sign:
                return None
            field_rials = rials
            field_sign = m.sign or field_sign

    stated_fees = [m for m in money if m.role == "fee"]
    balances = [m for m in money if m.role == "balance"]
    fees = _distinct_fees(stated_fees)
    if fees is None:
        return None
    fee = fees[0] if len(fees) == 1 else None
    amount = next((m for m in money if m.role == "amount"), None)
    if amount is None and stated_fees:
        if fee is None:
            return None
        if any(b.unit == "none" and b.value != 0 for b in balances):
            factor = _rial_factor(fee)
            if any(m.fee_label == fee.fee_label and _rial_factor(m) != factor for m in stated_fees):
                return None
        amount, fee = fee, None
    direction = _direction(normalized, amount, bank) if amount else None
    balance_money = balances[0] if balances else None

    if amount is not None and direction is not None:
        kind = "transaction"
        unit = amount.unit
    elif balance_money is not None:
        kind, amount, direction, fee = "balance", None, None, None
        unit = balance_money.unit
    else:
        return None

    balance_unit = amount.unit if amount else "none"
    if any(m.value > _MAX_RIAL // _rial_factor(m, balance_unit) for m in balances):
        return None

    own: Optional[AccountRef] = None
    counterparty: Optional[AccountRef] = None
    for ref, preposition in accounts:
        is_counterparty = (preposition == "از" and direction == "in") or (preposition == "به" and direction == "out")
        if is_counterparty and counterparty is None:
            counterparty = ref
        elif not is_counterparty and own is None:
            own = ref

    if _conflicting_balances(normalized, balances, accounts, balance_unit, has_counterparty=counterparty is not None):
        return None

    return ParsedSms(
        kind=kind,
        bank=bank.id if bank else None,
        bank_name=bank.fa if bank else None,
        sender_verified=verified,
        direction=direction,
        amount=_rial(amount) if amount else None,
        balance=_rial(balance_money, balance_unit) if balance_money else None,
        fee=_rial(fee) if fee else None,
        unit=unit,
        channel=_channel(normalized) if kind == "transaction" else "unknown",
        account=own,
        counterparty=counterparty,
        date=date,
        merchant=merchant if kind == "transaction" else None,
        terminal_id=terminal_id if kind == "transaction" else None,
    )
