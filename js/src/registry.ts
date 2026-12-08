import { BANK_RECORDS } from "./banks.generated.js";
import { LETTER } from "./patterns.js";
import { normalize } from "./normalize.js";
import type { BankRecord } from "./types.js";

export interface Bank {
  readonly id: string;
  readonly fa: string;
  readonly en: string;
  readonly senders: readonly string[];
  readonly markers: readonly string[];
  readonly lineMarkers: readonly string[];
}

/**
 * Canonical key for a sender ID. Lettered headers compare whole (case/spacing-insensitive)
 * and are never reduced to digits; numeric senders fold +98 / 0098 / 0 prefixes.
 */
export function senderKey(sender: string): string {
  const trimmed = sender.trim();
  if (/\p{L}/u.test(trimmed)) return trimmed.replace(/\s+/g, " ").toLowerCase();
  const digits = normalize(trimmed).replace(/[^0-9]/g, "");
  if (digits.length === 14 && digits.startsWith("0098")) return digits.slice(4);
  if (digits.length === 12 && digits.startsWith("98")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

const toBank = (record: BankRecord): Bank => ({
  id: record.id,
  fa: record.fa,
  en: record.en,
  senders: record.senders,
  markers: record.markers.map(normalize),
  lineMarkers: record.lineMarkers.map(normalize),
});

const BANKS: readonly Bank[] = BANK_RECORDS.map(toBank);
const BY_SENDER = new Map<string, Bank>();
for (const bank of BANKS) for (const sender of bank.senders) BY_SENDER.set(senderKey(sender), bank);

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const MARKER_PATTERNS = new Map<Bank, RegExp[]>(
  BANKS.map((bank) => [
    bank,
    bank.markers.map((marker) => new RegExp(`(?<![${LETTER}])${escapeRegExp(marker)}(?![${LETTER}])`)),
  ]),
);

export const banks = (): readonly Bank[] => BANKS;

export const getBank = (id: string): Bank | null => BANKS.find((bank) => bank.id === id) ?? null;

export function bankBySender(sender: string): Bank | null {
  const key = senderKey(sender);
  return key ? (BY_SENDER.get(key) ?? null) : null;
}

/** Guess the bank from an already-normalised body. Never treat this as proof. */
export function bankByBody(text: string): Bank | null {
  const lines = text.split("\n").map((line) => line.trim());
  for (const bank of BANKS) {
    if (lines.some((line) => bank.lineMarkers.includes(line))) return bank;
    if ((MARKER_PATTERNS.get(bank) ?? []).some((pattern) => pattern.test(text))) return bank;
  }
  return null;
}
