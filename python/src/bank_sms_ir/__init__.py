"""bank-sms-ir: parse Iranian bank SMS into structured, privacy-safe transactions."""

from .anonymize import anonymize
from .engine import AccountRef, ParsedSms, PrintedDate, parse
from .jalali import jalali_to_gregorian
from .normalize import normalize
from .registry import Bank, bank_by_body, bank_by_sender, banks, get_bank, sender_key

__all__ = [
    "AccountRef",
    "Bank",
    "ParsedSms",
    "PrintedDate",
    "anonymize",
    "bank_by_body",
    "bank_by_sender",
    "banks",
    "get_bank",
    "jalali_to_gregorian",
    "normalize",
    "parse",
    "sender_key",
]
__version__ = "0.3.0"
