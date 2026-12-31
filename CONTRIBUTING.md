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

## Adding a bank or a message shape

1. Add the reviewed sample to the `cases` array of the appropriate file in
   [the shared corpus](spec/corpus/). Give it a unique `id`, put one SMS line per `body`
   entry, and explain the case in `note`.
   For a body-only case, use `"sender": ""` rather than inventing a sender ID. Use `observed-shape`
   for an anonymized layout from a real message and `variation` for an edge case derived from
   a known layout.
2. Write `expect` by hand using the [corpus format](spec/SPEC.md#4-golden-corpus). It is a flat
   expectation, not a copy of the parser's JSON. Write monetary values in rials even when
   `unit` is `toman`. Use `"expect": null` for a message that must be rejected. See the
   [Mellat fixtures](spec/corpus/mellat.json) for an example.
3. Edit [the registry](spec/banks.json) only if bank identification needs to change. Register
   a public sender ID only with evidence that the bank uses it. Run `python tools/sync_data.py`
   and include the generated [Python data](python/src/bank_sms_ir/data/banks.json),
   [TypeScript records](js/src/banks.generated.ts) and
   [Kotlin records](kotlin/src/main/kotlin/io/github/abolfazlrwm/banksms/BanksGenerated.kt)
   in the same PR. Do not edit these files by hand or regenerate them for a corpus-only change.
4. Run the focused test below before changing an engine. If all three parsers already handle
   the format, keep the fixture without adding a special case. Otherwise, document the rule in
   [the specification](spec/SPEC.md#3-parsing-rules) and implement the same behavior in
   [Python](python/src/bank_sms_ir/), [TypeScript](js/src/) and
   [Kotlin](kotlin/src/main/kotlin/io/github/abolfazlrwm/banksms/).

## Development

Run the commands below from the repository root. Reuse your development environment. If pytest
is already installed, set `PYTHONPATH` to `python/src` (`export PYTHONPATH=python/src` in a POSIX
shell or `$env:PYTHONPATH = "python/src"` in PowerShell). For a fresh setup, create and activate
a Python 3.10+ virtual environment, then run `python -m pip install -e "python[dev]"` once instead.

### Local checks

To run just one corpus case, replace `mellat-glued-labels` with the case ID you are working on:

```sh
python -m pytest "python/tests/test_corpus.py::test_corpus_case[mellat-glued-labels]"
```

Then check the Python suite and the generated registry files. `--check` does not write anything:

```sh
python -m pytest python
python tools/sync_data.py --check
```

For Python source changes, run `ruff check .`, `ruff format --check .` and `mypy` from `python/`.
For TypeScript and local parity, use the existing `js` development dependencies. On a fresh JS
setup, `npm --prefix js ci` installs the locked versions. Build before comparing outputs:

```sh
npm --prefix js run build
npm --prefix js test
python tools/parity.py
```

The corpus tests check the hand-written `expect`. Local parity compares the full Python and
TypeScript results across message variations and sender modes. Agreement alone does not mean
that the result is correct.

### Kotlin and CI

[CI](.github/workflows/ci.yml) builds the JVM library with JDK 17 and runs its corpus tests.
The parity job runs `python tools/parity.py --kotlin` to compare all three implementations.
It also runs `python -m tools.check_boundaries --kotlin --report-limits` with JVM checks under
`en-US` and `fa-IR`. If you don't have the JVM toolchain, leave these runs to CI; no Android
SDK or emulator is needed for a parser change.

The demo is separate. Only for demo work, install its dependencies if missing with
`npm --prefix demo ci`, then start it with `npm --prefix demo run dev`.

## Commit style

[Conventional Commits](https://www.conventionalcommits.org/): `feat(engine): …`, `fix(js): …`, `test(corpus): …`, `docs: …`.
