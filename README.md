# bank-sms-ir

[فارسی](README.fa.md) · [Install](#install) · [Browser demo](https://abolfazlrwm.github.io/bank-sms-ir/) · [Specification](spec/SPEC.md) · [Changelog](CHANGELOG.md)

Extract transactions and balances from Iranian bank SMS messages in Python, TypeScript
or Kotlin. Pass one message and, if available, its sender ID. The parser accepts
Persian, Arabic-Indic and ASCII digits. It works offline without reading your inbox
or contacting a bank.

## Example

The [toman example](spec/corpus/shapes.json) uses the sender `0999 998 7641`:

```text
واریز مبلغ 250,000 تومان
مانده 3,000,000 تومان
```

The deposit is 250,000 toman. The parser returns 2,500,000 rials and keeps the printed
unit in `unit`:

```json
{
  "kind": "transaction",
  "bank": "BLU",
  "bankName": "بلو بانک",
  "senderVerified": true,
  "direction": "in",
  "amount": 2500000,
  "balance": 30000000,
  "fee": null,
  "unit": "toman",
  "channel": "unknown",
  "account": null,
  "merchant": null,
  "terminalId": null,
  "counterparty": null,
  "date": null
}
```

## Install

Python packages are distributed on [PyPI](https://pypi.org/project/bank-sms-ir/). For changes
in how messages are interpreted, see [upgrading from 0.3.2](CHANGELOG.md#upgrading-from-032).

The Python and JavaScript packages have no runtime dependencies.

**Python 3.10 or later**

Install from [PyPI](https://pypi.org/project/bank-sms-ir/) and check the version with the same interpreter:

```sh
python -m pip install --upgrade bank-sms-ir
python -m bank_sms_ir --version
```

Use `bank-sms-ir` with pip and `bank_sms_ir` in Python. The [latest GitHub release](https://github.com/Abolfazlrwm/bank-sms-ir/releases/latest)
includes a wheel for offline installation and the JavaScript tarball used below.

**TypeScript / JavaScript** — the package uses ES modules for Node.js 18+ and browser bundlers.
Run this in your project, replacing `VERSION` with the version in the downloaded filename:

```sh
npm install ./bank-sms-ir-VERSION.tgz
```

**Kotlin / Android** (JVM 11 target)

Add `maven("https://jitpack.io")` to `dependencyResolutionManagement.repositories` in `settings.gradle.kts`.
In the module's `build.gradle.kts`, replace `RELEASE_TAG` with the full GitHub release tag, including its `v` prefix:

```kotlin
dependencies {
    implementation("com.github.Abolfazlrwm:bank-sms-ir:RELEASE_TAG")
}
```

## Usage

Each example prints `in 2500000 30000000` for the message above.

### Python

```python
from bank_sms_ir import parse

sms = "واریز مبلغ 250,000 تومان\nمانده 3,000,000 تومان"
tx = parse(sms, sender="0999 998 7641")
if tx is not None and tx.kind == "transaction" and tx.sender_verified:
    print(tx.direction, tx.amount, tx.balance)
```

`tx.to_dict()` returns a dictionary with the [JSON field names shown above](#example).
To try the command line without a file, use this sample balance notice:

```sh
python -m bank_sms_ir parse --sender "0999 992 0000" "مانده حساب شما: 9,000,000 ریال"
```

The CLI returns `"kind": "balance"`. The 9,000,000 rials are the account balance, not a deposit.

### TypeScript / JavaScript

```ts
import { parse } from "bank-sms-ir";

const sms = "واریز مبلغ 250,000 تومان\nمانده 3,000,000 تومان";
const tx = parse(sms, { sender: "0999 998 7641" });
if (tx?.kind === "transaction" && tx.senderVerified) {
  console.log(tx.direction, tx.amount, tx.balance);
}
```

### Kotlin

```kotlin
import io.github.abolfazlrwm.banksms.BankSms
import io.github.abolfazlrwm.banksms.Kind

fun main() {
    val sms = "واریز مبلغ 250,000 تومان\nمانده 3,000,000 تومان"
    val tx = BankSms.parse(sms, sender = "0999 998 7641")
    if (tx != null && tx.kind == Kind.TRANSACTION && tx.senderVerified) {
        println("${tx.direction?.wire} ${tx.amount} ${tx.balance}")
    }
}
```

## Reading the result

- A `transaction` has an `amount` and a `direction` (`in` or `out`). Both fields
  are `null` for a `balance` notice. A balance can be negative. A missing balance is `null`, not zero.
- `amount`, `balance` and `fee` are in rials. An amount without a unit is treated as
  rials (`unit: "none"`). A balance without a unit inherits the transaction unit.
  `fee` is `null` unless the message states a separate charge.
- [Since 0.4.0](CHANGELOG.md#upgrading-from-032): if the absolute value of an amount, balance or fee
  exceeds 9,007,199,254,740,991 rials after conversion, the parser rejects the entire message.
  This keeps the last rial exact in all three languages.
- Dates can be partial. `date.gregorian` requires a complete Jalali date.
- The parser extracts `merchant` and `terminalId` only from explicit labels.
- If the parser finds no transaction or balance, it returns `null` (`None` in Python).
  It rejects known one-time password and pending transfer formats, but can misclassify unfamiliar text.

### What sender verification means

`senderVerified` (`sender_verified` in Python) is `true` when the supplied ID matches
an entry in the [bank registry](spec/banks.json). This does not authenticate the message
or prove that money moved. Never use an SMS alone as proof of payment.

An unknown sender is rejected by default. Omit the sender or disable strict mode
for an unknown sender (`strict=False` in Python, `strict: false` in TypeScript,
`strict = false` in Kotlin) to let the parser look for a bank in the text.
In either case `senderVerified` is `false` and `bank` may be `null`.

Editing a sample in the demo clears its preset sender. A sender you enter yourself
stays in place until you change it, clear both fields or choose another sample.

## Supported banks

The registry lists 31 banks and credit institutions. A [test case](spec/corpus/) covers
a particular layout, not every message a bank sends.

- **Sender IDs and reported examples (18):** Mellat, Melli, Saderat, Saman, Blu, Refah, Pasargad,
  Eghtesad Novin, Middle East, Resalat, Tejarat, Sepah, Keshavarzi,
  Parsian, Maskan, Day, Post Bank and Mehr Iran.
- **Sender ID, no observed SMS (1):** Tose'e Ta'avon. The
  [TTBANK cases](spec/corpus/tosee-taavon.json) come from a public parser test.
- **Text recognition only (12):** Ayandeh, Shahr, Sina, Tourism Bank, Sarmayeh, Karafarin,
  Iran Zamin, Bank of Industry and Mine, Export Development Bank of Iran, Melal, Noor and Caspian.

Version 0.3.2 reads the [Tejarat card transfers](spec/corpus/tejarat.json) as balance notices
and rejects [Sepah alerts](spec/corpus/sepah.json) from `986715000` in strict mode.
The [0.4.0 parser](CHANGELOG.md#upgrading-from-032) fixes both cases and preserves account numbers on
[Mehr Iran alerts](spec/corpus/mehr-iran.json).

## Reporting a message format

Do not post a personal SMS or its parsed JSON. The output can contain full account
or card numbers. In Bash, pass a UTF-8 file containing one message to the Python CLI:

```sh
bank-sms-ir anonymize < sample.txt
```

Recognized dates and times are preserved. Names, shop details and locations can also remain;
replace anything that identifies someone. The demo does not anonymize the sender ID. Leave it
blank or enter only a public bank sender ID.

The demo parses and anonymizes in your browser. Checking the review box only prepares a link.
Opening the GitHub draft sends the displayed sample, the optional sender ID and the parser
output for that sample to GitHub in the URL, even if you never submit the issue.

[Submit a reviewed sample](https://github.com/Abolfazlrwm/bank-sms-ir/issues/new?template=bank-sample.yml)
with the expected result. For code changes, see [Contributing](CONTRIBUTING.md).
[CI](.github/workflows/ci.yml) compares the three parsers on the shared examples and
[variations of each message](tools/parity.py).

## License

[MIT](LICENSE) © Abolfazl Ranjbaran. The initial message layouts and sender IDs came
from the MIT-licensed [doxigo/muchToman](https://github.com/doxigo/muchToman) test corpus.
