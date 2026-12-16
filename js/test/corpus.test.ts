import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { parse, type ParsedSms } from "../src/index.js";

const SPEC = fileURLToPath(new URL("../../../spec/", import.meta.url));

interface CorpusCase {
  id: string;
  sender: string;
  body: string[];
  expect: Record<string, unknown> | null;
}

const cases: CorpusCase[] = readdirSync(join(SPEC, "corpus"))
  .filter((name) => name.endsWith(".json"))
  .sort()
  .flatMap((name) => JSON.parse(readFileSync(join(SPEC, "corpus", name), "utf-8")).cases as CorpusCase[]);

const pad = (value: number): string => String(value).padStart(2, "0");

/** Same reduction as python/tests/conftest.py::flatten (see spec/SPEC.md). */
export function flatten(result: ParsedSms | null): Record<string, unknown> | null {
  if (result === null) return null;
  const ref = (value: ParsedSms["account"]): string | null => (value ? `${value.kind}:${value.last4}` : null);
  let date: string | null = null;
  if (result.date) {
    const parts: string[] = [];
    const d = result.date;
    if (d.month !== null && d.day !== null) parts.push(`${d.year ?? "?"}-${pad(d.month)}-${pad(d.day)}`);
    if (d.hour !== null && d.minute !== null) {
      parts.push(`${pad(d.hour)}:${pad(d.minute)}${d.second !== null ? `:${pad(d.second)}` : ""}`);
    }
    date = parts.join(" ") || null;
  }
  return {
    ...(result.merchant !== null ? { merchant: result.merchant } : {}),
    ...(result.terminalId !== null ? { terminalId: result.terminalId } : {}),
    kind: result.kind,
    bank: result.bank,
    senderVerified: result.senderVerified,
    direction: result.direction,
    amount: result.amount,
    balance: result.balance,
    fee: result.fee,
    unit: result.unit,
    channel: result.channel,
    account: ref(result.account),
    counterparty: ref(result.counterparty),
    date,
  };
}

test("corpus is not empty", () => {
  assert.ok(cases.length >= 50);
});

for (const item of cases) {
  test(`corpus: ${item.id}`, () => {
    assert.deepEqual(flatten(parse(item.body.join("\n"), { sender: item.sender })), item.expect);
  });
}
