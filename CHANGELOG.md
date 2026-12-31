# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [0.4.0] - 2026-12-31

### Upgrading from 0.3.2

The result fields are unchanged, but the same SMS can now be rejected or recognized as a
transaction instead of a balance notice. A rejected result (`null`, or `None` in Python) is
not a zero-value transaction. On a valid transaction, `fee: null` means no single separate
fee is known, not that the fee was zero. For example, 0.3.2 could report a repeated 2,000-rial
fee-only debit as `amount: 2000, fee: 2000`. The new result is `amount: 2000, fee: null`.

A Tejarat card transfer previously returned as a balance notice can now return
a debit or credit. If your application reprocesses stored messages, reconcile each new result
with the record for that same message before inserting or updating a ledger entry.

### Added

- Recognize Maskan ATM withdrawals and bill payments from `+9850004920` in strict mode.
- Recognize `986715000` alongside `SEPAH BANK` for Bank Sepah alerts. Strict mode previously rejected the numeric sender.

### Fixed

- Stop reporting the first fee when a message lists several charges. Matching repeats count once;
  conflicting repeats reject the message. Separate services need a printed total to populate `fee`.
  A fee-only transaction no longer reports the same charge as both its amount and its fee.
- Reject conflicting current balances for the same account. Different accounts, masked card endings
  and loan balances do not make a message inconsistent.
- Reject messages with conflicting `مبلغ` fields rather than returning the first amount or a balance notice.
- Reject the whole message if an amount, balance or fee has malformed thousands groups.
  Do not use a numeric prefix or fall back to a balance notice; for example, `250,00 تومان`
  is not a 250-rial deposit.
- Reject messages with amounts, balances or fees outside the safe integer range of ±9,007,199,254,740,991 rials.
  This prevents TypeScript rounding, Kotlin overflow and conversion errors on unusually long numbers.
- Format `date.gregorian` with ASCII digits in Kotlin, even under a Persian locale.
- Return the 12-digit account on Mehr Iran deposits and withdrawals with a signed amount and timestamp.
- Keep the 14-digit account on Parsian credits and debits without treating other leading numbers as accounts.
- Read compact dates and card endings on Keshavarzi withdrawals. A standalone `bki. ir` footer identifies the bank without verifying the sender.
- Read account, deposit and card numbers after a fullwidth colon, as in the Sepah `حساب：` label.
- Read Tejarat card transfers labelled `انتقال از شتابی` (debit) or `انتقال به محلی` (credit) as transactions instead of balance notices.
- Parse times written directly after `ساعت:` and preserve them during anonymization.

### Using this release

The Python distribution is `bank-sms-ir`. To pin this version from PyPI:

```sh
python -m pip install "bank-sms-ir==0.4.0"
python -m bank_sms_ir --version
```

For offline Python installs, use the attached `bank_sms_ir-0.4.0-py3-none-any.whl`.
The JavaScript tarball is a GitHub release asset, not an npm registry publication:
install the downloaded file with `npm install ./bank-sms-ir-0.4.0.tgz`. The JitPack
coordinate for this tag is `com.github.Abolfazlrwm:bank-sms-ir:v0.4.0`.

## [0.3.2] - 2026-12-29

### Fixed

- Keep the minus sign on an overdrawn balance (`مانده:-1,750,000`, `مانده:1,750,000-`). All three parsers used to report it as a positive balance (#19).

### Using this release

Download `bank_sms_ir-0.3.2-py3-none-any.whl` for Python or `bank-sms-ir-0.3.2.tgz` for Node; on Android use `com.github.Abolfazlrwm:bank-sms-ir:v0.3.2` from JitPack. `balance` can now be negative; no other output change.

## [0.3.1] - 2026-12-15

### Fixed

- Keep valid transaction amounts while rejecting impossible Esfand dates and invalid seconds in the Python, TypeScript and Kotlin parsers (#17).
- Preserve the last rial when the [Persian demo](https://abolfazlrwm.github.io/bank-sms-ir/) displays amounts in toman. Switch units without changing the JSON result.
- Improve narrow-screen layout and keyboard tabs. Check the sender and masked preview before opening an issue, and show copy feedback.

### Using this release

Download `bank_sms_ir-0.3.1-py3-none-any.whl` for Python or `bank-sms-ir-0.3.1.tgz` for Node. The three SDKs share the same version check. No output schema change.

## [0.3.0] - 2026-12-08

### Added
- Optional `merchant` and `terminalId` fields in all three parsers. Explicit labels only; leading zeroes in terminal IDs are retained. OTPs stay rejected and balance notices have no POS metadata.
- A Persian demo example and nine synthetic regression cases; the differential suite now compares 1,770 inputs.

## [0.2.0] - 2026-12-08

### Added
- Kotlin/JVM port (`kotlin/`): zero dependencies, JVM 11 bytecode, Android-ready, available through JitPack.
- `Jalali.fromGregorian` in the Kotlin library.
- Three-way differential test: Python ⇄ TypeScript ⇄ Kotlin over 1,500 inputs in CI.

### Changed
- Python support is now 3.10–3.14 (3.9 is end-of-life).

## [0.1.0] - 2026-12-08

### Added
- Bank-agnostic parsing engine: direction, amount, balance, fee, unit, channel, own/counterparty account and Jalali date with Gregorian conversion.
- Registry of 31 banks and credit institutions; 19 with sender IDs observed on real phones (strict sender verification).
- Rejection of non-transactions: OTPs, dynamic passwords that name an amount, pending transfers, wallet promos, adverts.
- `anonymize()` that randomises every figure while keeping the exact message shape.
- Python package (typed, `mypy --strict`, zero dependencies) with a `bank-sms-ir` CLI.
- TypeScript package (ESM, zero dependencies) with byte-identical output.
- Golden corpus of 50 cases and a Python ⇄ TypeScript differential test over 1,500 inputs.
- Persian web playground with an in-browser anonymiser and one-click sample submission.

[0.4.0]: https://github.com/Abolfazlrwm/bank-sms-ir/releases/tag/v0.4.0
[0.3.2]: https://github.com/Abolfazlrwm/bank-sms-ir/releases/tag/v0.3.2
[0.3.1]: https://github.com/Abolfazlrwm/bank-sms-ir/releases/tag/v0.3.1
[0.3.0]: https://github.com/Abolfazlrwm/bank-sms-ir/releases/tag/v0.3.0
[0.2.0]: https://github.com/Abolfazlrwm/bank-sms-ir/releases/tag/v0.2.0
[0.1.0]: https://github.com/Abolfazlrwm/bank-sms-ir/releases/tag/v0.1.0
