# bank-sms-ir specification

This document is the contract both implementations (`python/`, `js/`) follow. When they
disagree, the spec — and the golden corpus — win.

## 1. Inputs

`parse(text, sender?, strict = true)`

| input | meaning |
|---|---|
| `text` | Message body exactly as received. Any digits (ASCII / Persian / Arabic-Indic), any yeh/kaf. |
| `sender` | Sender ID: shortcode, mobile number in any form, lettered header (`B.Pasargad`) or Android package for app notifications. |
| `strict` | When a sender is given but unknown: `true` → `null`; `false` → bank guessed from the body, `senderVerified = false`. |

**Security rule.** Only results with `senderVerified: true` may move money in a ledger.
Anyone can send an SMS whose body *looks* like a bank message.

## 2. Output (canonical JSON)

```jsonc
{
  "kind": "transaction" | "balance",
  "bank": "MELLAT" | … | null,          // id from spec/banks.json
  "bankName": "بانک ملت" | null,
  "senderVerified": true,
  "direction": "in" | "out" | null,     // null only for kind = "balance"
  "amount": 250000000 | null,           // Rial, always
  "balance": 86410552 | null,           // Rial; negative when the figure has a minus sign (overdrawn); null when absent, masked (*****) or debt (مانده بدهی)
  "fee": 5000 | null,                   // Rial, only when stated separately from the amount
  "unit": "rial" | "toman" | "none",    // unit printed next to the amount ("none" ⇒ Rial assumed)
  "channel": "fee" | "refund" | "interest" | "atm" | "pos" | "satna" | "paya" | "card_to_card" | "transfer" | "unknown",
  "account":      { "kind": "account" | "card", "number": "841-800-2203117-1", "last4": "1171" } | null,
  "counterparty": { … } | null,
  "merchant": "کتاب‌فروشی نمونه" | null,   // explicitly labelled, not inferred from text
  "terminalId": "000719" | null,           // ASCII digits; leading zeroes preserved
  "date": { "raw": "05/06/14-09:41", "year": 1405, "month": 6, "day": 14,
            "hour": 9, "minute": 41, "second": null, "gregorian": "2026-09-05" } | null
}
```

`null` is returned for everything that is not a completed transaction or balance notice:
OTP / dynamic passwords (`رمز`), pending transfers (`در حال بررسی`), adverts, text without money.

**POS fields.** Transactions may carry a colon-labelled `پذیرنده` / `نام پذیرنده` / `فروشگاه` / `نام فروشگاه`,
with a short Persian or Latin name, and `شماره پایانه` / `شناسه پایانه` / `کد پایانه`, with 4–12 digits.
Each must occupy its own line or a segment delimited by `؛`, `;` or `|`. Conflicting labels return `null`
for that field. Neither field makes a message a transaction; both are `null` for balance-only notices.
They describe what the SMS says, not who actually processed a payment. Fixtures are synthetic variants.

## 3. Algorithm (bank-agnostic)

1. **Normalise** — `ي ى → ی`, `ك → ک`, Persian/Arabic digits → ASCII, `٬ → ,`, bidi marks removed, exotic spaces → space.
2. **Identify the bank** — by sender key (lettered headers compared whole; numeric senders fold `+98`/`0098`/`0`), else by body markers (unverified).
3. **Reject** non-transactions (whole-word `رمز` — note `کارمزد` contains it —, one-time codes, pending).
4. **Remove look-alikes**, in order: links → dates and times → labelled accounts/cards (`حساب`, `کارت`, `سپرده`) → dashed/dotted account numbers → slashed references → mask runs.
5. **Money candidates** — grouped numbers, or bare numbers with a unit, sign, or money label right before them.
6. **Classify** each candidate by the label right before it on the same line: `مانده/موجودی` → balance (unless the gap says `کیف / بدهی / وام / تسهیلات / قسط / اعتبار`), `کارمزد` → fee, `معادل` → ignored, otherwise amount. A sign on a balance figure is kept (`مانده:-1,750,000` or `مانده:1,750,000-` → `-1750000`).
7. **Direction** — sign on the amount wins (`-30,000,000`, `4,100,000-`, `+`); else direction words (`واریز نشست دریافت سود بازپرداخت …` vs `برداشت پرید خرید پرداخت کارمزد خودپرداز`); if both, the nearest one before the amount; if none, `از حساب` (out) / `به حساب` (in).
8. **Accounts** — a reference preceded by `از` on a deposit, or `به` on a withdrawal, is the counterparty; everything else is the own account.
9. **Toman** amounts are multiplied by 10.

## 4. Golden corpus

`spec/corpus/*.json` — each case:

```jsonc
{ "id": "mellat-glued-labels", "sender": "Bank Mellat", "body": ["line 1", "line 2"],
  "source": "observed-shape" | "variation", "note": "why this case exists",
  "expect": { "kind", "bank", "senderVerified", "direction", "amount", "balance", "fee", "unit", "channel",
              "account": "account:2917" | "card:7731" | null, "counterparty": …,
              "date": "1405-06-14 09:41" | "?-06-18 12:07" | null } | null }
```

`observed-shape` cases reproduce the exact layout of a real message with every personal figure replaced.
`variation` cases are deliberate edge cases derived from real shapes.

## 5. Parity

`tools/parity.py` runs both engines over the corpus × 10 mutations × 3 sender modes and
requires byte-identical canonical JSON.
