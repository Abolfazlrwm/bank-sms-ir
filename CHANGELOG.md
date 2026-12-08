# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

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

[Unreleased]: https://github.com/Abolfazlrwm/bank-sms-ir/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/Abolfazlrwm/bank-sms-ir/releases/tag/v0.3.0
[0.2.0]: https://github.com/Abolfazlrwm/bank-sms-ir/releases/tag/v0.2.0
[0.1.0]: https://github.com/Abolfazlrwm/bank-sms-ir/releases/tag/v0.1.0
