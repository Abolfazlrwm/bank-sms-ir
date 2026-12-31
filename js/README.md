# bank-sms-ir for TypeScript and JavaScript

Parse Iranian bank SMS messages offline in Node.js 18+ or a browser bundle.
The package ships ES modules and TypeScript types with no runtime dependencies.

Download the tarball from the [latest GitHub release](https://github.com/Abolfazlrwm/bank-sms-ir/releases/latest).
Run this in your project, replacing `VERSION` with the version in the downloaded filename:

```sh
npm install ./bank-sms-ir-VERSION.tgz
```

```ts
import { parse } from "bank-sms-ir";

const sms = "واریز مبلغ 250,000 تومان\nمانده 3,000,000 تومان";
const tx = parse(sms, { sender: "0999 998 7641" });
if (tx?.kind === "transaction" && tx.senderVerified) {
  console.log(tx.direction, tx.amount, tx.balance);
}
```

This prints `in 2500000 30000000`. The amounts are in rials, even though `tx.unit`
is `"toman"`. A balance notice has `null` for both `amount` and `direction`.

`parse` returns `null` for an unrecognized message or, by default, an unknown sender.
If you omit `sender` or pass `strict: false` for an unknown sender, the parser tries
to identify the bank from the text. `senderVerified` indicates a sender ID match,
not proof of payment.

The result can contain full account or card numbers. The package also exports
`anonymize`. Review its output before sharing it: dates, times, names and locations may remain.

[Output fields](https://github.com/Abolfazlrwm/bank-sms-ir/blob/main/spec/SPEC.md) · [Project documentation](https://github.com/Abolfazlrwm/bank-sms-ir) · [Browser demo](https://abolfazlrwm.github.io/bank-sms-ir/)
