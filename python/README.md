# bank-sms-ir for Python

Parse Iranian bank SMS messages offline with Python 3.10 or later. No runtime dependencies.

## Install

Install from [PyPI](https://pypi.org/project/bank-sms-ir/) and check the version:

```sh
python -m pip install --upgrade bank-sms-ir
python -m bank_sms_ir --version
```

The package name uses hyphens (`bank-sms-ir`); the import uses underscores (`bank_sms_ir`).

## Parse a transaction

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
not proof of payment.

## Upgrading from 0.3.2

Do not treat a rejected SMS as a zero-value transaction, or a missing separate fee as zero.
For example, `250,00 تومان` is rejected rather than read as 250 rials. When reprocessing
stored messages, reconcile the new result with the record for the same SMS before inserting
another entry. See the [upgrade notes](https://github.com/Abolfazlrwm/bank-sms-ir/blob/main/CHANGELOG.md#upgrading-from-032).

## Command line

Try a balance notice without a file:

```sh
python -m bank_sms_ir parse --sender "0999 992 0000" "مانده حساب شما: 9,000,000 ریال"
```

The result has `"balance": 9000000`. Both `amount` and `direction` are `null`.
`bank-sms-ir banks --json` lists bank IDs and names. In that listing, `senderVerified`
means the bank has at least one registered sender ID. The command does not check a message.

For private messages, use standard input to keep the text out of your shell history.
In Bash, redirect a UTF-8 file containing one message:

```sh
bank-sms-ir parse < sample.txt
bank-sms-ir anonymize < sample.txt
```

The parsed output can contain full account or card numbers. Review any anonymized
sample before sharing it: dates, times, names and locations may remain.

[Project documentation](https://github.com/Abolfazlrwm/bank-sms-ir) · [Browser demo](https://abolfazlrwm.github.io/bank-sms-ir/)
