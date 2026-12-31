# bank-sms-ir specification

These rules and the golden corpus define the expected output of the Python, TypeScript and Kotlin parsers.

## 1. Inputs

`parse(text, sender?, strict = true)`

| input | meaning |
|---|---|
| `text` | Message body exactly as received. Any digits (ASCII / Persian / Arabic-Indic), any yeh/kaf. |
| `sender` | Optional sender ID: a shortcode, mobile number, lettered header (`B.Pasargad`) or Android package name for app notifications. |
| `strict` | Applies to an unknown, nonblank sender ID. `true` (default) rejects the message; `false` lets the parser look for the bank in the body instead. |

On a parsed result, `senderVerified` is `true` only when the ID supplied by the caller matches
an entry in the [bank registry](banks.json). An omitted or blank ID uses body matching in either
mode. Body matching can identify a bank or leave `bank` null; it never sets `senderVerified` to `true`.

A registry match does not authenticate the message or confirm that money moved. Do not credit
an account or mark an order paid on the strength of a parsed SMS alone.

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
  "fee": 5000 | null,                   // Rial, a separately stated fee or printed fee total; null when no single fee is known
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

`date.gregorian` uses ASCII digits (`YYYY-MM-DD`) regardless of the device locale.
It is `null` if the Jalali year, month or day is missing.

**POS fields.** Transactions may carry a colon-labelled `پذیرنده` / `نام پذیرنده` / `فروشگاه` / `نام فروشگاه`,
with a short Persian or Latin name, and `شماره پایانه` / `شناسه پایانه` / `کد پایانه`, with 4–12 digits.
Each must occupy its own line or a segment delimited by `؛`, `;` or `|`. Conflicting labels return `null`
for that field. Neither field makes a message a transaction; both are `null` for balance-only notices.
They describe what the SMS says, not who actually processed a payment. Fixtures are synthetic variants.

## 3. Parsing rules

1. **Normalise** — `ي ى → ی`, `ك → ک`, Persian/Arabic digits → ASCII, `٬ → ,`, bidi marks removed, exotic spaces → space.
2. **Identify the bank** — by sender key (lettered headers compared whole; numeric senders fold `+98`/`0098`/`0`), else by body markers (unverified).
3. **Reject** non-transactions (whole-word `رمز` — note `کارمزد` contains it —, one-time codes, pending).
4. **Remove look-alikes**, in order: links → dates and times → labelled accounts/cards (`حساب`, `کارت`, `سپرده`) → dashed/dotted account numbers → slashed references → mask runs.
   The labels `حساب`, `سپرده` and `کارت` can precede a number with no colon, `:` or `：` (U+FF1A).
   A standalone `YYMMDD-HH:mm` line uses the same two-digit year rule as `YY/MM/DD`.
   A time can follow its label without a space (`ساعت:18:32`). The anonymizer leaves it intact.
5. **Money candidates** — grouped numbers, or bare numbers with a unit, sign, or money label right before them.
   After normalization, a grouped integer must use one separator (`,` or `.`), with 1–3 digits
   before the first separator and exactly 3 in every later group. `۲۵۰٬۰۰۰` and `250.000` both
   mean `250000`; `250,00`, `1,250.000` and `250, 000` are not amounts. Reject the whole message
   for malformed grouping in an amount, balance or fee, even when another field is valid. Do not
   return a prefix or fall back to a balance notice. A standalone number can itself be an amount;
   a dotted account such as `612.420.1501473.6` before the balance delimiter is an identifier.
   Punctuation can end a field (`250,000. مانده:`), but a separator before the unit leaves an
   empty group (`250, تومان`). Dates, accounts, equivalent amounts and debt balances are excluded.
   A tracking code such as `کد پیگیری 1,25` is not a reason to reject an otherwise valid payment.
6. **Classify** each candidate by the label right before it on the same line: `مانده/موجودی` → balance (unless the gap says `کیف / بدهی / وام / تسهیلات / قسط / اعتبار`), `کارمزد` → fee, `معادل` → ignored, otherwise amount. A sign on a balance figure is kept (`مانده:-1,750,000` or `مانده:1,750,000-` → `-1750000`).
7. **Direction** — sign on the amount wins (`-30,000,000`, `4,100,000-`, `+`); else direction words (`واریز نشست دریافت سود بازپرداخت …` vs `برداشت پرید خرید پرداخت کارمزد خودپرداز`); if both, the nearest one before the amount; if none, `از حساب` (out) / `به حساب` (in).
8. **Accounts** — a reference preceded by `از` on a deposit, or `به` on a withdrawal, is the counterparty; everything else is the own account.
   In a Keshavarzi card reference such as `کارت1108*`, keep `1108*` in `number` and use `1108` for `last4`.
9. **Units** — multiply toman by 10. A balance without a unit inherits the transaction unit.
   Other unmarked figures default to rials.
10. **Integer range** — reject the entire message if the absolute value of any amount, balance or fee
    exceeds `9,007,199,254,740,991` rials (`Number.MAX_SAFE_INTEGER` in JavaScript). This allows up to
    `900,719,925,474,099` whole toman. Check the magnitude before multiplying; leading zeroes do not count.
    Do not drop an oversized figure or return a balance notice instead. Account references, equivalent
    amounts and debt balances excluded in steps 4–6 are not subject to this limit.
11. **Repeated amount fields** — if two transaction fields labelled `مبلغ` differ in rials,
    reject the whole message, even if it contains a valid balance. Opposite explicit signs
    also conflict; an omitted sign does not. `مبلغ:12,000 تومان` and `مبلغ:120,000 ریال`
    agree. For matching repeats, keep the existing amount selection and its printed unit.
    Among recognised amount candidates, compare a standalone `مبلغ` label or one introduced by
    transaction wording such as `برداشت مبلغ` or `به مبلغ`. Balances, fees, equivalent figures,
    unlabelled numbers and qualified labels such as `سقف مبلغ` are not a second amount field.
12. **Repeated current balances** — `مانده` and `موجودی` must agree when they state the current
    balance of the same account. Compare signed rials after applying the transaction unit to
    an unmarked balance. A difference rejects the entire SMS, including balance-only notices.
    Match a reference printed in the balance field by its kind and normalized number, not its
    last four digits. A masked reference or one with at most four digits does not establish identity.
    Plain fields can share an unnamed account or the only identifiable own account; never assign
    them to a counterparty or choose between multiple references. An unresolved account heading
    between plain fields also prevents a match. Historical, available, loan and wallet balances
    are not competing current balances. If no conflict is established, keep the original selection.
13. **Repeated fees** — compare fee fields by their printed service label and value in rials.
    Ignore extra spacing in a service name, not differences in its wording. Different values or
    opposite explicit signs for the same fee reject the SMS, even if a total is present. An
    unsigned repeat is not a contradiction. A fee without a unit is in rials. A fee limit
    (`سقف کارمزد`) or an equivalent (`معادل کارمزد`) does not state a charge.

    With a separate transaction amount, equal repeats give one `fee`. Different service labels
    are not interchangeable, even when their prices match. For multiple services, leave `fee`
    null unless the SMS states a total such as `جمع کارمزد`, `مجموع کارمزدها` or `کارمزد کل`.
    A subtotal for one service is not a grand total. Read the total as printed, not as a sum.

    In a fee-only notice, the single charge or printed total supplies `amount`, never a second
    `fee`. Prefer an explicitly signed copy when agreeing repeats supply the direction. Without
    a unique charge or total, reject the notice rather than return a balance or invent a debit.
    If the selected charge appears in both rials and toman, a nonzero unmarked balance has no
    unambiguous unit and also rejects the fee-only notice.

**Tejarat card transfers.** If step 7 gives no direction and the bank resolves to `TEJARAT`,
look for three consecutive lines: `کارت:` with the card number, `نوع تراکنش:` and `مبلغ:`
with the selected amount. The transaction type `انتقال از شتابی` is a debit (`out`);
`انتقال به محلی` is a credit (`in`). Neither `انتقال` nor `شتاب` alone gives a direction.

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

The [Tejarat cases](corpus/tejarat.json) follow the card and POS layouts reported in
[HamedAlinzh/Expense-Manager](https://github.com/HamedAlinzh/Expense-Manager/tree/9d49fa0f201b7834d4a7c84f9820a0863eafd5d6/fixtures/sms/tejarat)
and the Shetab and payroll deposits in
[nos486/realrate](https://github.com/nos486/realrate/blob/db203be7d5b411d97d29852dc780878cc16cb6e8/api/tests/unit/bankSms.test.js#L124-L143).
All account and card digits, amounts, branch codes, dates and times were replaced.

The [Sepah cases](corpus/sepah.json) use the sender `986715000` reported with deposits and purchases in
[HamedAlinzh/Expense-Manager](https://github.com/HamedAlinzh/Expense-Manager/tree/9d49fa0f201b7834d4a7c84f9820a0863eafd5d6/fixtures/sms/sepah).
[AshkanRafiee/balance](https://github.com/AshkanRafiee/balance/blob/d36f9a2cd6a50f8da87c11610c4b4abfea0eb164/app/src/androidTest/java/com/ashkanrafiee/balance/SepahBankTest.java#L155-L165)
also associates this exact sender with Sepah. The
[reported Paya layout](https://github.com/AshkanRafiee/balance/blob/d36f9a2cd6a50f8da87c11610c4b4abfea0eb164/app/src/androidTest/java/com/ashkanrafiee/balance/SepahMessages.java#L67-L75)
uses the `SEPAH BANK` header and a fullwidth colon after `حساب`. The examples retain the sender IDs
but replace the financial figures, references and timestamps. A date without a year leaves both
`date.year` and `date.gregorian` null.

The [Keshavarzi withdrawals](corpus/keshavarzi.json) follow the layout recorded in
[taraz's field notes](https://github.com/njfamirm/taraz/blob/512b67e1f96803c47ecf9230d767400f01bc06d2/docs/research/bank-patterns.md#L1-L11).
The source identifies the bank by its footer, not by the test sender. One case supplies the
existing `KESHAVARZI` registry entry; the other checks recognition without a sender.

[Parsian's signed amounts](corpus/parsian.json) use the two account layouts reported in
[realrate](https://github.com/nos486/realrate/blob/f441243a975c168cc8376910e623bc227584faec/api/tests/unit/bankSms.test.js#L23-L37).
Only for Parsian, a 14-digit first line before a signed `مبلغ:` line and `مانده:` is an account.
The source omits the sender; the tests use the registered `PARSIANBANK` header and also check the message without it.

The sender `+9850004920` and [Maskan withdrawal and bill layouts](corpus/maskan.json) appear in
[reported Maskan examples](https://github.com/AshkanRafiee/balance/blob/29396c8208c3e28be54c0ac873e897f914f4dc5d/app/src/androidTest/java/com/ashkanrafiee/balance/MaskanReportedFormatsTest.java#L13-L37).
[MyPocket](https://github.com/HamedMasafi/MyPocket/blob/d181e57f146ef2b151d7aa2c3beadf59f3850501/assets/sms_patterns/maskan.json#L38-L42) also lists the sender.
Left-to-right marks surround the signed amounts. The short dates have no year.

The [Day Bank deposit](corpus/dey.json) comes from a single
[reported example](https://github.com/Shahabsh13/My-Money-Accounting/blob/d93470ccaf44db1c7a4291a2096a387ab8c4c791/app/src/main/assets/src/data/bank-sms-samples.js#L689-L710)
with the `DayBank` sender. The four asterisks after `کارت:` stand for the whole card reference;
no card digits are visible. The other two cases change only the sender.

The [Post Bank instalment](corpus/post-bank.json) follows the
[payment notice in realrate](https://github.com/nos486/realrate/blob/f441243a975c168cc8376910e623bc227584faec/api/tests/unit/bankSms.test.js#L231-L235).
`شماره تسهیلات:` is empty. The next line is the signed payment, not a facility number.
The source says `مانده:`. Only the test variant labels that figure as debt (`مانده بدهی:`).

For [Mehr Iran](corpus/mehr-iran.json), the first line is a 12-digit account only when followed by
three lines: a grouped amount with a trailing sign, `YYYY/M/D-HH:mm` and `مانده:`. The
[debit and credit examples in realrate](https://github.com/nos486/realrate/blob/f441243a975c168cc8376910e623bc227584faec/api/tests/unit/bankSms.test.js#L154-L164)
use `B.QMEHRIRAN`. Neither body names the bank, so without the sender both `bank` and `account` are null.

The [TTBANK cases](corpus/tosee-taavon.json) are `variation` only. A
[sender report](https://github.com/doxigo/muchToman/issues/70) identifies Tose'e Ta'avon but includes no SMS body.
The four fields in [`pasargad-signed-figure`](corpus/pasargad.json) also appear in a
[public parser test](https://github.com/oujekhial-cyber/Malino/blob/1b1e77964b506d35d0e9d92e76b2c185d6a566bd/app/src/test/java/ir/kharjyar/app/TtBankAutoDetectionTest.kt#L5-L11),
with the sign after the amount and the time before the date. The test does not establish that
this layout came from a received Tose'e Ta'avon message.

## 5. Parity

`python tools/parity.py --kotlin` compares the parsed JSON from all three implementations
for each case, using 10 message variants and 3 sender modes.

Each runner must return one result per input, in order. A rejected message takes a `null`
slot. A missing result or an extra one fails the comparison.

Object key order and whitespace between JSON tokens do not matter. Field names, types and
values must match, including nested fields. For example, `senderVerified: true` is not
`senderVerified: 1`, and an absent `fee` is not `fee: null`.
