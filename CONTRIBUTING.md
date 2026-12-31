# Contributing

## Reporting an SMS format

1. Open the [demo](https://abolfazlrwm.github.io/bank-sms-ir/) and select **ناشناس‌سازی نمونه**.
   Paste the SMS into the input. The sender ID is optional and is not anonymized; leave it blank
   unless it is a public bank sender ID.
2. Read the preview. Dates, times, names and places may still identify someone. If necessary,
   edit the input and review the new preview. Do not post the original SMS or its raw JSON.
3. Check the review box to prepare the link in your browser. Opening **باز کردن پیش‌نویس در GitHub**
   sends the preview, sender ID and parser output for the preview to GitHub in the URL, even if
   you never submit the issue.
4. In the GitHub draft, describe what you expected the parser to return before submitting.

## Development

```bash
git clone https://github.com/Abolfazlrwm/bank-sms-ir && cd bank-sms-ir

# Python
python -m venv .venv && . .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e "python[dev]"
pytest python
(cd python && ruff check . && ruff format --check . && mypy)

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
