# bank-sms-ir (TypeScript)

Parse Iranian bank SMS into structured transactions. Zero dependencies, ESM, typed, Node ≥ 18 and browsers.

```bash
npm install bank-sms-ir
```

```ts
import { parse, anonymize } from "bank-sms-ir";

const tx = parse(smsBody, { sender: "B.Pasargad" });
if (tx?.senderVerified && tx.kind === "transaction") {
  tx.direction; // "in" | "out"
  tx.amount;    // Rial, always
  tx.balance;   // Rial or null
  tx.date?.gregorian;
}

const safe = anonymize(smsBody); // share this, never the original
```

Output is byte-for-byte identical to the Python package (verified in CI over 1,770 inputs).
Docs, spec and live demo: https://github.com/Abolfazlrwm/bank-sms-ir
