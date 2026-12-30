# bank-sms-ir for Python

Parse Iranian bank SMS messages offline with Python 3.10 or later. No runtime dependencies.

Download the wheel from [GitHub release v0.3.2](https://github.com/Abolfazlrwm/bank-sms-ir/releases/tag/v0.3.2)
and install it from the download directory:

```sh
python -m pip install ./bank_sms_ir-0.3.2-py3-none-any.whl
```

```python
from bank_sms_ir import parse

sms = "واریز مبلغ 250,000 تومان\nمانده 3,000,000 تومان"
tx = parse(sms, sender="0999 998 7641")
if tx is not None and tx.kind == "transaction" and tx.sender_verified:
    print(tx.direction, tx.amount, tx.balance)
```

This prints `in 2500000 30000000`. The amounts are in rials, even though `tx.unit`
is `"toman"`. Use `tx.to_dict()` to get the [JSON fields](https://github.com/Abolfazlrwm/bank-sms-ir/blob/main/spec/SPEC.md).

`parse` returns `None` for an unrecognized message or, by default, an unknown sender.
Without a sender, or with `strict=False` for an unknown sender, the parser tries to
identify the bank from the text. `sender_verified` indicates a sender ID match,
not proof of payment. A balance notice has no transaction amount or direction.

## Command line

```sh
bank-sms-ir parse --sender "0999 998 7641" < sample.txt
bank-sms-ir anonymize < sample.txt
bank-sms-ir banks --json
```

The parsed output can contain full account or card numbers. Review any anonymized
sample before sharing it: dates, times, names and locations may remain.

[Project documentation](https://github.com/Abolfazlrwm/bank-sms-ir) · [Browser demo](https://abolfazlrwm.github.io/bank-sms-ir/)
