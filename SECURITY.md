# Security Policy

## Threat model

The application supplies both the SMS text and the sender ID. On a parsed result,
`senderVerified: true` means that ID matched the local bank registry. Lettered sender
IDs are not reduced to phone numbers. Strict mode rejects an unknown, nonblank ID;
it does not require an ID or authenticate the message. See the [input rules](spec/SPEC.md#1-inputs).

Before crediting an account or marking an order paid, confirm the transaction against
an independent bank or payment-provider record. A parsed SMS is not proof of payment,
even when the sender ID matches.

## Privacy

The library performs no I/O and no network access. The demo parses in the browser and sends nothing.
Never paste real, non-anonymised messages into issues — use `anonymize()` or the demo's anonymiser.

## Reporting a vulnerability

Please use GitHub's **private vulnerability reporting** (Security → Report a vulnerability) on this repository.
Do not open a public issue. You will get a response within 7 days.
