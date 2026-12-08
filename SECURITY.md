# Security Policy

## Threat model

Bank SMS are trivially spoofable in *content*: anyone can text a message that looks like a deposit.
`bank-sms-ir` therefore:

- returns `senderVerified: true` **only** when the sender ID matches an observed bank sender;
- in strict mode (default) returns `null` for unknown senders;
- never reduces lettered headers to digits (prevents `Tel100031` impersonating `100031`).

Applications must only update balances from results with `senderVerified: true`.

## Privacy

The library performs no I/O and no network access. The demo parses in the browser and sends nothing.
Never paste real, non-anonymised messages into issues — use `anonymize()` or the demo's anonymiser.

## Reporting a vulnerability

Please use GitHub's **private vulnerability reporting** (Security → Report a vulnerability) on this repository.
Do not open a public issue. You will get a response within 7 days.
