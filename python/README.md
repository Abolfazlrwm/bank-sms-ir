# bank-sms-ir (Python)

Parse Iranian bank SMS into structured transactions. Offline, zero dependencies, typed.

```bash
pip install bank-sms-ir
```

```python
from bank_sms_ir import parse

sms = "بانك سامان\nواريز مبلغ 120,000,000ريال\nبه 841-800-2203117-1\nمانده 905,330,214\n1405/6/9\n10:03"
tx = parse(sms, sender="0999 992 0000")
tx.direction, tx.amount, tx.balance  # ('in', 120000000, 905330214)  — always Rial
tx.date.gregorian  # '2026-08-31'
tx.to_dict()  # canonical JSON shape, identical to the JS port
```

```bash
bank-sms-ir parse --sender B.Pasargad < sms.txt
bank-sms-ir anonymize "..."   # strip personal data before sharing a sample
bank-sms-ir banks
```

Full documentation, the spec and the live demo: https://github.com/Abolfazlrwm/bank-sms-ir
