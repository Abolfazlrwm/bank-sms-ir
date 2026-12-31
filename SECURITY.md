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

The parser and anonymizer do not transmit the SMS. In the demo, both run in your browser.
Review the preview before sharing it: recognized dates and times are preserved, and names or
locations may remain. The sender ID is not anonymized. Leave it blank or use a public bank
sender ID, not a personal phone number.

Checking the review box prepares a link locally. Opening the GitHub draft sends the displayed
sample, the sender ID you supplied and the JSON parsed from that sample to GitHub in the URL.
GitHub receives these values even if you close the draft without submitting the issue. Treat
the draft URL as a copy of the sample; do not share one that contains personal data.

## Reporting a vulnerability

Please use GitHub's **private vulnerability reporting** (Security → Report a vulnerability) on this repository.
Do not open a public issue. You will get a response within 7 days.
