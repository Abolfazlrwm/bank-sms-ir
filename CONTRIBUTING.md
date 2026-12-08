# Contributing · مشارکت

<div dir="rtl">

## سریع‌ترین راه کمک: ارسال یک نمونه پیامک

۱. به [دمو](https://abolfazlrwm.github.io/bank-sms-ir) بروید و تب «ناشناس‌سازی و ارسال نمونه» را باز کنید.
۲. پیامک بانک خود و شماره‌ی فرستنده را بچسبانید. همه‌ی ارقام به‌صورت تصادفی عوض می‌شوند (داخل مرورگر خودتان).
۳. متن ناشناس‌شده را یک بار بخوانید و روی «ارسال در GitHub» بزنید.

**هرگز پیامک اصلی را بدون ناشناس‌سازی در issue نگذارید.**

</div>

## Development

```bash
git clone https://github.com/Abolfazlrwm/bank-sms-ir && cd bank-sms-ir

# Python
python -m venv .venv && . .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e "python[dev]"
pytest python
ruff check python && ruff format --check python && mypy --config-file python/pyproject.toml

# TypeScript
npm --prefix js ci && npm --prefix js test

# Both must agree
npm --prefix js run build && python tools/parity.py

# Demo
npm --prefix demo ci && npm --prefix demo run dev
```

## Adding a bank or a message shape

1. Add the bank (or a sender ID you have **seen on a real phone**) to `spec/banks.json`,
   then run `python tools/sync_data.py` to update both packages.
2. Add an anonymised case to `spec/corpus/<bank>.json` with a hand-written `expect`
   and a `note` explaining what makes the shape special.
3. If the engine needs a change, change **both** `python/src/bank_sms_ir/engine.py` and
   `js/src/{patterns,engine}.ts`, then run the parity test.

## Commit style

[Conventional Commits](https://www.conventionalcommits.org/): `feat(engine): …`, `fix(js): …`, `test(corpus): …`, `docs: …`.
