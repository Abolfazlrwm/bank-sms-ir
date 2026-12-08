from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Optional

SPEC = Path(__file__).resolve().parents[2] / "spec"


def corpus_cases() -> list[dict[str, Any]]:
    cases: list[dict[str, Any]] = []
    for file in sorted((SPEC / "corpus").glob("*.json")):
        cases.extend(json.loads(file.read_text(encoding="utf-8"))["cases"])
    return cases


def flatten(result: Optional[dict[str, Any]]) -> Optional[dict[str, Any]]:
    """Reduce a canonical result to the flat `expect` shape used by the corpus (spec/SPEC.md)."""
    if result is None:
        return None

    def ref(value: Optional[dict[str, Any]]) -> Optional[str]:
        return f"{value['kind']}:{value['last4']}" if value else None

    date = result["date"]
    date_text = None
    if date:
        parts = []
        if date["month"] is not None:
            year = str(date["year"]) if date["year"] is not None else "?"
            parts.append(f"{year}-{date['month']:02d}-{date['day']:02d}")
        if date["hour"] is not None:
            clock = f"{date['hour']:02d}:{date['minute']:02d}"
            if date["second"] is not None:
                clock += f":{date['second']:02d}"
            parts.append(clock)
        date_text = " ".join(parts) or None
    return {
        **{key: result[key] for key in ("merchant", "terminalId") if result[key] is not None},
        "kind": result["kind"],
        "bank": result["bank"],
        "senderVerified": result["senderVerified"],
        "direction": result["direction"],
        "amount": result["amount"],
        "balance": result["balance"],
        "fee": result["fee"],
        "unit": result["unit"],
        "channel": result["channel"],
        "account": ref(result["account"]),
        "counterparty": ref(result["counterparty"]),
        "date": date_text,
    }
