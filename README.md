<div align="center">

# 💳 bank-sms-ir

**Parse Iranian bank SMS into structured, privacy-safe transactions.**
Offline · zero dependencies · **Python, TypeScript and Kotlin** from one spec and one golden corpus.

[![CI](https://github.com/Abolfazlrwm/bank-sms-ir/actions/workflows/ci.yml/badge.svg)](https://github.com/Abolfazlrwm/bank-sms-ir/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Abolfazlrwm/bank-sms-ir?sort=semver)](https://github.com/Abolfazlrwm/bank-sms-ir/releases)
[![Python](https://img.shields.io/badge/python-3.10%E2%80%933.14-3776ab)](python/)
[![TypeScript](https://img.shields.io/badge/TypeScript-zero%20deps-3178c6)](js/)
[![Kotlin](https://img.shields.io/badge/Kotlin-Android%20ready-7f52ff)](kotlin/)
[![JitPack](https://jitpack.io/v/Abolfazlrwm/bank-sms-ir.svg)](https://jitpack.io/#Abolfazlrwm/bank-sms-ir)
[![Demo](https://img.shields.io/badge/demo-live-38bdf8)](https://abolfazlrwm.github.io/bank-sms-ir)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[**▶ Live demo**](https://abolfazlrwm.github.io/bank-sms-ir) · [فارسی](README.fa.md) · [Spec](spec/SPEC.md) · [Contribute a sample](CONTRIBUTING.md)

![bank-sms-ir demo](docs/demo.png)

</div>

---

Every Iranian bank notifies you by SMS — and every bank writes it differently: labels glued to
figures (`برداشت500,000,000`), signs *behind* numbers (`4,100,000-`), Arabic `ي/ك`, Persian digits,
two-digit years, masked or overdrawn balances (`مانده:-1,750,000`), `پرید` / `نشست` instead of «withdrawal / deposit»…

`bank-sms-ir` turns all of that into one clean object:

```text
بانك سامان                                    {
واريز مبلغ  120,000,000ريال                     "kind": "transaction",  "bank": "SAMAN",
به  841-800-2203117-1                ──▶        "direction": "in",      "amount": 120000000,
مانده 905,330,214                               "balance": 905330214,   "unit": "rial",
1405/6/9                                        "account": { "kind": "account", "last4": "1171" },
10:03                                           "date": { "year": 1405, "month": 6, "day": 9, "gregorian": "2026-08-31" }
                                              }
```

**From a message to a ledger:** the [browser demo](https://abolfazlrwm.github.io/bank-sms-ir/)
runs TypeScript locally. [Hesab](https://github.com/Abolfazlrwm/hesab) uses the Kotlin
implementation in an offline Android expense ledger. Try a built-in example rather than a personal SMS.

## Why it is different

- **Bank-agnostic engine.** No regex-per-bank. It reads the vocabulary all banks share and first removes
  everything that only *looks* like money — dates, account numbers, references, masks, links.
- **Security first.** Money is only trusted from a **verified sender**. A stranger texting a bank-shaped
  message gets `null` in strict mode, and lettered headers are never reduced to digits (`Tel100031` ≠ Refah's `100031`).
- **Rejects what is not a transaction.** OTPs, dynamic passwords that *name an amount*, pending transfers,
  wallet promos, adverts (`موجودیت` is not `موجودی`).
- **Three implementations, checked on shared inputs.** Python, TypeScript and Kotlin share `spec/banks.json` and the golden corpus;
  CI runs a differential test over **1,830 test inputs** (61 [base cases](spec/corpus/), each run in 10 text variants and 3 sender modes) and requires identical output.
- **Review before sharing.** `anonymize()` randomises many figures but keeps dates and times.
  Prefer synthetic examples. Review remaining names, locations and the sender before creating a public issue.
- **Runs anywhere.** Android (Kotlin), Node, browsers, servers. The demo parses entirely in your browser.

## Install

Download the wheel for Python or the npm tarball for TypeScript from the
[same GitHub release](https://github.com/Abolfazlrwm/bank-sms-ir/releases/latest).
For version 0.3.2, run the appropriate command in the download directory:

```bash
python -m pip install ./bank_sms_ir-0.3.2-py3-none-any.whl
npm install ./bank-sms-ir-0.3.2.tgz
```

```kotlin
// Android / JVM — settings.gradle.kts: repositories { maven("https://jitpack.io") }
implementation("com.github.Abolfazlrwm:bank-sms-ir:v0.3.2")
```

For a development checkout use `python -m pip install ./python` or run
`npm ci && npm run build` in `js/`. The [demo](https://abolfazlrwm.github.io/bank-sms-ir/)
lets you switch between rial and toman without changing any JSON fields.

## Usage

### Python

```python
from bank_sms_ir import parse, anonymize

tx = parse(sms_body, sender="B.Pasargad")
if tx and tx.sender_verified and tx.kind == "transaction":
    print(tx.direction, tx.amount, tx.balance, tx.channel)  # 'out' 15000000 21330450 'unknown'
    print(tx.date.gregorian if tx.date else None)
    payload = tx.to_dict()                                   # canonical JSON shape

safe = anonymize(sms_body)   # share this, not the original
```

### TypeScript / JavaScript

```ts
import { parse, anonymize } from "bank-sms-ir";

const tx = parse(smsBody, { sender: "0999 998 7641" });
if (tx?.senderVerified && tx.kind === "transaction") {
  console.log(tx.direction, tx.amount, tx.balance);
}
```

### Kotlin (Android)

```kotlin
import io.github.abolfazlrwm.banksms.BankSms

val tx = BankSms.parse(body, sender = address)          // strict by default
if (tx != null && tx.senderVerified) {
    println("${tx.direction} ${tx.amount} ${tx.balance} ${tx.date?.gregorian}")
}
```

### CLI

```bash
$ bank-sms-ir parse --sender "Bank Mellat" "حساب3184402917
برداشت250,000,000
مانده86,410,552
05/06/14-09:41"
{ "kind": "transaction", "bank": "MELLAT", "direction": "out", "amount": 250000000, ... }

$ bank-sms-ir anonymize < my-real-sms.txt
$ bank-sms-ir banks
```

## Output

| field | type | notes |
|---|---|---|
| `kind` | `"transaction" \| "balance"` | balance-only notices are reported, never invented as movements |
| `bank`, `bankName` | `string \| null` | id from [`spec/banks.json`](spec/banks.json) |
| `senderVerified` | `boolean` | **only trust money when `true`** |
| `direction` | `"in" \| "out" \| null` | |
| `amount`, `balance`, `fee` | `number \| null` | **always Rial** (Toman × 10); masked or debt balances are `null` |
| `unit` | `"rial" \| "toman" \| "none"` | what was printed |
| `channel` | `pos atm paya satna card_to_card transfer interest fee refund unknown` | |
| `account`, `counterparty` | `{kind, number, last4} \| null` | `از`/`به` decide which side is yours |
| `merchant`, `terminalId` | `string \| null` | explicitly labelled shop name and terminal ID; leading zeroes preserved |
| `date` | Jalali parts + `gregorian` | two-digit and missing years handled |

Full contract: [`spec/SPEC.md`](spec/SPEC.md).

## Supported banks

31 banks and credit institutions are recognised; 19 have **observed sender IDs** (verified mode),
10 are covered by the golden corpus. Missing yours? [Send an anonymised sample](https://abolfazlrwm.github.io/bank-sms-ir) — it takes 30 seconds.

<details>
<summary>Full table</summary>

| Bank | نام | id | sender-verified | in corpus |
|---|---|---|:-:|:-:|
| Bank Mellat | بانک ملت | `MELLAT` | ✅ | ✅ |
| Bank Melli Iran | بانک ملی ایران | `MELLI` | ✅ | ✅ |
| Bank Saderat Iran | بانک صادرات ایران | `SADERAT` | ✅ | ✅ |
| Saman Bank | بانک سامان | `SAMAN` | ✅ | ✅ |
| Blu Bank | بلو بانک | `BLU` | ✅ | ✅ |
| Refah Bank | بانک رفاه کارگران | `REFAH` | ✅ | ✅ |
| Bank Pasargad | بانک پاسارگاد | `PASARGAD` | ✅ | ✅ |
| EN Bank | بانک اقتصاد نوین | `EGHTESAD_NOVIN` | ✅ | ✅ |
| Middle East Bank | بانک خاورمیانه | `KHAVARMIANEH` | ✅ | ✅ |
| Resalat Bank | بانک قرض‌الحسنه رسالت | `RESALAT` | ✅ | ✅ |
| Parsian Bank | بانک پارسیان | `PARSIAN` | ✅ | — |
| Day Bank | بانک دی | `DEY` | ✅ | — |
| Tejarat Bank | بانک تجارت | `TEJARAT` | ✅ | — |
| Bank Sepah | بانک سپه | `SEPAH` | ✅ | — |
| Bank Keshavarzi | بانک کشاورزی | `KESHAVARZI` | ✅ | — |
| Post Bank of Iran | پست بانک ایران | `POST_BANK` | ✅ | — |
| Bank Maskan | بانک مسکن | `MASKAN` | ✅ | — |
| Mehr Iran Bank | بانک قرض‌الحسنه مهر ایران | `MEHR_IRAN` | ✅ | — |
| Tose'e Ta'avon Bank | بانک توسعه تعاون | `TOSEE_TAAVON` | ✅ | — |
| Ayandeh Bank | بانک آینده | `AYANDEH` | — | — |
| Shahr Bank | بانک شهر | `SHAHR` | — | — |
| Sina Bank | بانک سینا | `SINA` | — | — |
| Tourism Bank | بانک گردشگری | `GARDESHGARI` | — | — |
| Sarmayeh Bank | بانک سرمایه | `SARMAYEH` | — | — |
| Karafarin Bank | بانک کارآفرین | `KARAFARIN` | — | — |
| Iran Zamin Bank | بانک ایران زمین | `IRAN_ZAMIN` | — | — |
| Bank of Industry and Mine | بانک صنعت و معدن | `SANAT_MADAN` | — | — |
| Export Development Bank of Iran | بانک توسعه صادرات | `TOSEE_SADERAT` | — | — |
| Melal Credit Institution | مؤسسه اعتباری ملل | `MELAL` | — | — |
| Noor Credit Institution | مؤسسه اعتباری نور | `NOOR` | — | — |
| Caspian Credit Institution | مؤسسه اعتباری کاسپین | `CASPIAN` | — | — |

</details>

## Project layout

```text
spec/         banks.json (single source of truth) · corpus/*.json (golden cases) · SPEC.md
python/       reference implementation · CLI · pytest (shared corpus + unit tests) · mypy --strict
js/           TypeScript port · node:test · zero runtime dependencies
kotlin/       Kotlin/JVM port for Android · kotlin.test · JitPack
demo/         Vite playground deployed to GitHub Pages / Vercel (parses in the browser)
tools/        sync_data.py (spec → packages) · parity.py (Python ⇄ TypeScript ⇄ Kotlin differential test)
```

## Roadmap

- [x] Kotlin/JVM port for Android (same corpus, same parity test)
- [ ] More banks: Tejarat, Sepah, Parsian, Maskan, Keshavarzi samples wanted
- [x] Explicit merchant names and terminal IDs
- [ ] Merchant category hints
- [ ] Publish to PyPI and npm
- [ ] **[Hesab](https://github.com/Abolfazlrwm/hesab)** — an offline Android expense tracker built on this library (no INTERNET permission)

## Credits

Message *formats* were first catalogued from the MIT-licensed test corpus of
[doxigo/muchToman](https://github.com/doxigo/muchToman); every personal figure in this repository's corpus
was replaced. Sender IDs listed are those observed on real phones — published service shortcodes are deliberately excluded.

## License

[MIT](LICENSE) © Abolfazl Ranjbaran
