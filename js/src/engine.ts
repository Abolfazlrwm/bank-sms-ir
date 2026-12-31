import { jalaliToGregorian } from "./jalali.js";
import { normalize } from "./normalize.js";
import {
  ACCOUNT_HEADERS,
  ACCOUNT_LABELED,
  ACCOUNT_REF,
  AMOUNT_FIELD,
  BALANCE_LABEL,
  BALANCE_OWNER_HEADING,
  CHANNELS,
  CURRENT_BALANCE_FIELD,
  DATE_PATTERNS,
  DIRECTION_WORDS,
  EQUIVALENT,
  FEE_FIELD,
  FEE_LABEL,
  GROUPED_MONEY,
  INCOMING,
  KESHAVARZI_CARD,
  LAST_WORD,
  MASK_RUN,
  MONEY,
  MONEY_LABEL,
  NOT_ACCOUNT_BALANCE,
  REJECT,
  ROUTE_WORDS,
  SLASH_REF,
  TEJARAT_CARD_TRANSFER,
  TIME,
  UNIT_AFTER,
  URL,
} from "./patterns.js";
import { type Bank, bankByBody, bankBySender } from "./registry.js";
import type { AccountRef, Channel, Direction, ParseOptions, ParsedSms, PrintedDate, Unit } from "./types.js";


const POS_FIELD = /(?<![^\n؛;|])[ ]*(نام پذیرنده|پذیرنده|نام فروشگاه|فروشگاه|شماره پایانه|شناسه پایانه|کد پایانه)[ ]*[:：][ ]*([^\n؛;|]*)/g;
const SHOP_NAME = /^[A-Za-zآأإؤئءابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهةیۀ][A-Za-zآأإؤئءابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهةیۀ0-9 ‌\-]{0,63}$/;
const EMBEDDED_FIELD = /(?:^|[ ])(?:مانده|مبلغ|موجودی|پایانه|شناسه|شماره|تاریخ|ساعت|ریال|تومان)(?:[ 0-9]|$)|(?:^|[ ])(?:برداشت|واریز|خرید|کارمزد|حساب|کارت)[ ]*[0-9]/;

function posFields(body: string) {
  const shops = new Set<string>();
  const terminals = new Set<string>();
  const financial = body.replace(POS_FIELD, (field: string, label: string, raw: string) => {
    const value = raw.replace(/^ +| +$/g, "");
    if (label.endsWith("پایانه")) {
      if (!/^[0-9]{4,12}$/.test(value)) return field;
      terminals.add(value);
    } else if (SHOP_NAME.test(value) && !EMBEDDED_FIELD.test(value)) {
      shops.add(value);
    } else {
      return field;
    }
    return " ";
  });
  const only = (values: Set<string>): string | null => values.size === 1 ? [...values][0]! : null;
  return { financial, merchant: only(shops), terminalId: only(terminals) };
}

const BLANK = "\u0000";
const FEE_TOTAL = "جمع کارمزد";

interface Money {
  start: number;
  value: number;
  sign: string | undefined;
  unit: Unit;
  role: "amount" | "balance" | "fee";
  isAmountField: boolean;
  feeLabel: string | null;
}

const blank = (chars: string[], start: number, end: number): void => {
  for (let i = start; i < end; i++) if (chars[i] !== "\n") chars[i] = BLANK;
};
const clean = (segment: string): string => segment.split(BLANK).join("");
function validMonthDay(year: number | null, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > (month <= 6 ? 31 : 30)) return false;
  // Only reject Esfand 30 if the printed year makes it roll into Nowruz.
  if (year !== null && month === 12 && day === 30) {
    return gregorianOf(year, 12, 30) !== gregorianOf(year + 1, 1, 1);
  }
  return true;
}

const validTime = (hour: number, minute: number, second: number | null): boolean =>
  hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 && (second === null || (second >= 0 && second <= 59));
const toInt = (value: string | undefined): number | null => (value === undefined ? null : Number.parseInt(value, 10));
const pad = (value: number, width: number): string => String(value).padStart(width, "0");

function gregorianOf(year: number | null, month: number | null, day: number | null): string | null {
  if (year === null || month === null || day === null) return null;
  const [gy, gm, gd] = jalaliToGregorian(year, month, day);
  return `${pad(gy, 4)}-${pad(gm, 2)}-${pad(gd, 2)}`;
}

function extractDate(text: string, chars: string[]): PrintedDate | null {
  let found: Omit<PrintedDate, "gregorian"> | null = null;
  for (const [shape, pattern] of DATE_PATTERNS) {
    for (const match of chars.join("").matchAll(pattern)) {
      const g = match.slice(1) as (string | undefined)[];
      let year: number | null;
      let month: number;
      let day: number;
      let hour: string | undefined;
      let minute: string | undefined;
      let second: string | undefined;
      if (shape === "ymd") {
        year = Number(g[0]);
        month = Number(g[1]);
        day = Number(g[2]);
        [hour, minute, second] = [g[3], g[4], g[5]];
        if (year < 100) year += year <= 79 ? 1400 : 1300;
      } else if (shape === "mmdd") {
        year = null;
        month = Number(g[0]);
        day = Number(g[1]);
        [hour, minute, second] = [g[2], g[3], undefined];
      } else {
        year = null;
        month = Number(g[0]);
        day = Number(g[1]);
        [hour, minute, second] = [g[2], g[3], g[4]];
      }
      if (!validMonthDay(year, month, day)) continue;
      if (hour !== undefined && !validTime(Number(hour), Number(minute), toInt(second))) {
        hour = minute = second = undefined;
      }
      const start = match.index;
      const end = start + match[0].length;
      blank(chars, start, end);
      if (found === null) {
        found = {
          raw: text.slice(start, end).trim(),
          year,
          month,
          day,
          hour: toInt(hour),
          minute: toInt(minute),
          second: toInt(second),
        };
      }
    }
  }
  let timeMatch: RegExpExecArray | null = null;
  for (const match of chars.join("").matchAll(TIME)) {
    if (validTime(Number(match[1]), Number(match[2]), toInt(match[3]))) {
      blank(chars, match.index, match.index + match[0].length);
      if (timeMatch === null) timeMatch = match as RegExpExecArray;
    }
  }
  if (found === null && timeMatch === null) return null;
  const date = found ?? { raw: "", year: null, month: null, day: null, hour: null, minute: null, second: null };
  if (date.hour === null && timeMatch !== null) {
    date.hour = Number(timeMatch[1]);
    date.minute = Number(timeMatch[2]);
    date.second = toInt(timeMatch[3]);
    date.raw = `${date.raw} ${timeMatch[0]}`.trim();
  }
  return { ...date, gregorian: gregorianOf(date.year, date.month, date.day) };
}

function preposition(before: string): string | null {
  const match = LAST_WORD.exec(clean(before));
  return match && ["از", "به", "با"].includes(match[1] ?? "") ? (match[1] as string) : null;
}

const last4 = (number: string): string => (number.match(/[0-9*]/g) ?? []).slice(-4).join("");
const symbolCount = (number: string, pattern: RegExp): number => (number.match(pattern) ?? []).length;

function extractAccounts(text: string, chars: string[], bank: Bank | null): Array<[AccountRef, string | null]> {
  const accounts: Array<[number, AccountRef, string | null]> = [];
  let current = chars.join("");
  const header = bank ? ACCOUNT_HEADERS.get(bank.id)?.exec(text) : null;
  if (header) {
    const number = header[1] as string;
    const [start, end] = (header.indices as RegExpIndicesArray)[1] as [number, number];
    accounts.push([start, { kind: "account", number, last4: last4(number) }, null]);
    blank(chars, start, end);
  }
  for (const match of current.matchAll(ACCOUNT_LABELED)) {
    const number = match[2] as string;
    if (symbolCount(number, /[0-9*]/g) < 4) continue;
    const kind = match[1] === "کارت" ? "card" : "account";
    const suffix = bank?.id === "KESHAVARZI" && kind === "card" && KESHAVARZI_CARD.test(number)
      ? number.slice(0, 4)
      : last4(number);
    accounts.push([match.index, { kind, number, last4: suffix }, preposition(current.slice(0, match.index))]);
    const [numberStart, numberEnd] = (match.indices as RegExpIndicesArray)[2] as [number, number];
    blank(chars, numberStart, numberEnd);
  }
  current = chars.join("");
  for (const match of current.matchAll(ACCOUNT_REF)) {
    const number = match[0];
    if (GROUPED_MONEY.test(number) || symbolCount(number, /[0-9]/g) < 6) continue;
    if (number.includes(".") && !/[-*]/.test(number)) {
      const before = current.slice(0, match.index);
      const after = current.slice(match.index + number.length);
      const labeled = MONEY_LABEL.test(before) || BALANCE_LABEL.test(before) || FEE_LABEL.test(before);
      const signed = before.endsWith("+") || /^[+-]/.test(after);
      if (!/^ *[:：]/.test(after) && (labeled || signed || UNIT_AFTER.test(after.replace(/^[., ]+/, "")))) continue;
    }
    accounts.push([
      match.index,
      { kind: "account", number, last4: last4(number) },
      preposition(current.slice(0, match.index)),
    ]);
    blank(chars, match.index, match.index + number.length);
  }
  current = chars.join("");
  for (const pattern of [SLASH_REF, MASK_RUN]) {
    for (const match of current.matchAll(pattern)) blank(chars, match.index, match.index + match[0].length);
    current = chars.join("");
  }
  accounts.sort((a, b) => a[0] - b[0]);
  return accounts.map(([, ref, prep]) => [ref, prep]);
}

function feeLabel(field: RegExpExecArray): string {
  const service = (field[3] ?? "").replace(/ +/g, " ").trim();
  const total = (field[2] !== undefined && field[2] !== "مبلغ") || service === "کل";
  const label = total ? FEE_TOTAL : "کارمزد";
  return !service || service === "مبلغ" || service === "کل" ? label : `${label} ${service}`;
}

function extractMoney(masked: string): Money[] | null {
  const found: Money[] = [];
  let previousEnd = 0;
  for (const match of masked.matchAll(MONEY)) {
    const start = match.index;
    const end = start + match[0].length;
    const lineStart = masked.lastIndexOf("\n", start - 1) + 1;
    const segment = masked.slice(Math.max(lineStart, previousEnd), start);
    const before = clean(segment);
    const feeField = segment.includes("کارمزد")
      ? FEE_FIELD.exec(segment.replace(/\u200c/g, " ").replace(/[ :：]+$/, ""))
      : null;
    const sign = match[1] ?? match[3];
    const digits = match[2] as string;
    const unitMatch = UNIT_AFTER.exec(masked.slice(end));
    const unit: Unit = unitMatch ? (unitMatch[1] === "ریال" ? "rial" : "toman") : "none";
    const grouped = digits.includes(",") || digits.includes(".");
    const labeledFee = feeField !== null && /[:：] *$/.test(before);
    const marked = unitMatch !== null || sign !== undefined || MONEY_LABEL.test(before) || labeledFee;
    if (!(grouped || marked)) continue;
    previousEnd = end;
    if (EQUIVALENT.test(before) || feeField?.[1] !== undefined) continue;
    let role: Money["role"] = "amount";
    const balanceLabel = BALANCE_LABEL.exec(before);
    if (balanceLabel) {
      if (NOT_ACCOUNT_BALANCE.test(balanceLabel[1] ?? "")) continue;
      role = "balance";
    } else if (feeField !== null || FEE_LABEL.test(before)) {
      role = "fee";
    }
    if (grouped && !GROUPED_MONEY.test(digits)) {
      if (marked || role !== "amount" || /^ *$/.test(before)) return null;
      continue;
    }
    const isAmountField = role === "amount" && AMOUNT_FIELD.test(before);
    const label = role === "fee" && feeField !== null ? feeLabel(feeField) : null;
    found.push({ start, value: Number(digits.replace(/[.,]/g, "")), sign, unit, role, isAmountField, feeLabel: label });
  }
  return found;
}

function directionOf(text: string, amount: Money, bank: Bank | null): Direction | null {
  if (amount.sign === "+") return "in";
  if (amount.sign === "-") return "out";
  const hits = [...text.matchAll(DIRECTION_WORDS)].map(
    (m) => [m.index, INCOMING.has(m[0]) ? "in" : "out"] as [number, Direction],
  );
  const kinds = new Set(hits.map(([, kind]) => kind));
  if (kinds.size === 1) return [...kinds][0] as Direction;
  if (hits.length === 0) {
    const route = ROUTE_WORDS.exec(text);
    if (route) return route[1] === "از" ? "out" : "in";
    if (bank?.id === "TEJARAT") {
      const transfer = TEJARAT_CARD_TRANSFER.exec(text.slice(0, amount.start));
      if (transfer) return transfer[1] === "از شتابی" ? "out" : "in";
    }
    return null;
  }
  const before = hits.filter(([position]) => position < amount.start).map(([, kind]) => kind);
  return before.length > 0 ? (before[before.length - 1] as Direction) : (hits[0] as [number, Direction])[1];
}

function channelOf(text: string): Channel {
  for (const [name, pattern] of CHANNELS) if (pattern.test(text)) return name as Channel;
  return "unknown";
}

function rialFactor(money: Money, balanceUnit: Unit = "none"): number {
  const unit = money.role === "balance" && money.unit === "none" ? balanceUnit : money.unit;
  return unit === "toman" ? 10 : 1;
}

function rial(money: Money, balanceUnit: Unit = "none"): number {
  const value = money.value * rialFactor(money, balanceUnit);
  return money.role === "balance" && money.sign === "-" ? -value : value;
}

function distinctFees(fees: Money[]): Money[] | null {
  if (fees.length < 2) return fees;

  const byLabel = new Map<string, Money>();
  const unlabeled: Money[] = [];
  for (const fee of fees) {
    if (fee.feeLabel === null) {
      unlabeled.push(fee);
      continue;
    }
    const previous = byLabel.get(fee.feeLabel);
    if (previous) {
      if (rial(previous) !== rial(fee) || (previous.sign && fee.sign && previous.sign !== fee.sign)) return null;
      if (previous.sign || !fee.sign) continue;
    }
    byLabel.set(fee.feeLabel, fee);
  }
  const total = byLabel.get(FEE_TOTAL);
  return total ? [total] : [...byLabel.values(), ...unlabeled];
}

function conflictingBalances(
  text: string,
  balances: Money[],
  accounts: Array<[AccountRef, string | null]>,
  balanceUnit: Unit,
  hasCounterparty: boolean,
): boolean {
  if (balances.length < 2) return false;

  const references = new Set(accounts.map(([ref]) => `${ref.kind}:${ref.number}`));
  const sole = references.size === 1 ? accounts[0]![0] : undefined;
  let canInferOwner = references.size <= 1 && !hasCounterparty;
  if (canInferOwner) {
    const from = sole ? 0 : balances[0]!.start;
    const to = balances[balances.length - 1]!.start;
    for (const heading of text.slice(from, to).matchAll(BALANCE_OWNER_HEADING)) {
      const kind = heading[1] === "کارت" ? "card" : "account";
      const number = heading[2]!.replace(/^ +| +$/g, "");
      if (!references.has(`${kind}:${number}`)) {
        canInferOwner = false;
        break;
      }
    }
  }

  const seen = new Map<string, number>();
  let start = 0;
  for (const balance of balances) {
    const field = CURRENT_BALANCE_FIELD.exec(text.slice(start, balance.start));
    start = balance.start;
    if (!field) continue;
    const label = field[1];
    let kind = label === "کارت" ? "card" : "account";
    let number = field[2];
    if (number !== undefined) {
      if (!references.has(`${kind}:${number}`)) continue;
    } else if (!canInferOwner) {
      continue;
    } else if (sole) {
      if (label !== undefined && kind !== sole.kind) continue;
      kind = sole.kind;
      number = sole.number;
    }
    if (number && (number.includes("*") || number.replace(/[^0-9]/g, "").length <= 4)) continue;
    const key = `${kind}:${number ?? ""}`;
    const value = rial(balance, balanceUnit);
    const previous = seen.get(key);
    if (previous !== undefined && previous !== value) return true;
    seen.set(key, value);
  }
  return false;
}

/**
 * Parse one Iranian bank SMS.
 *
 * Returns `null` when no transaction or balance notice is recognized, or when strict
 * mode rejects an unknown, nonblank sender ID. A bank identified from the body alone
 * leaves `senderVerified` false.
 * An amount, balance or fee outside the safe integer range in rials rejects the whole message.
 */
export function parse(text: string, options: ParseOptions = {}): ParsedSms | null {
  const { sender = null, strict = true } = options;
  const body = normalize(text);
  let bank: Bank | null;
  let verified = false;
  if (sender !== null && sender.trim() !== "") {
    bank = bankBySender(sender);
    verified = bank !== null;
    if (bank === null) {
      if (strict) return null;
      bank = bankByBody(body);
    }
  } else {
    bank = bankByBody(body);
  }

  if (REJECT.test(body)) return null;
  const { financial: normalized, merchant, terminalId } = posFields(body);

  // UTF-16 code units, so array indices line up with RegExp match indices.
  const chars = normalized.split("");
  for (const match of normalized.matchAll(URL)) blank(chars, match.index, match.index + match[0].length);
  const date = extractDate(normalized, chars);
  const accounts = extractAccounts(normalized, chars, bank);
  const money = extractMoney(chars.join(""));
  if (money === null) return null;

  let fieldRials: number | undefined;
  let fieldSign: string | undefined;
  for (const m of money) {
    if (m.role === "balance") continue;
    if (m.value > Math.floor(Number.MAX_SAFE_INTEGER / rialFactor(m))) return null;
    if (m.isAmountField) {
      const rials = rial(m);
      if (fieldRials !== undefined && fieldRials !== rials) return null;
      if (m.sign !== undefined && fieldSign !== undefined && m.sign !== fieldSign) return null;
      fieldRials = rials;
      fieldSign = m.sign ?? fieldSign;
    }
  }

  const statedFees = money.filter((m) => m.role === "fee");
  const balances = money.filter((m) => m.role === "balance");
  const fees = distinctFees(statedFees);
  if (fees === null) return null;
  let fee = fees.length === 1 ? fees[0]! : null;
  let amount = money.find((m) => m.role === "amount") ?? null;
  if (amount === null && statedFees.length > 0) {
    if (fee === null) return null;
    const chosen = fee;
    if (balances.some((b) => b.unit === "none" && b.value !== 0)) {
      const factor = rialFactor(chosen);
      if (statedFees.some((m) => m.feeLabel === chosen.feeLabel && rialFactor(m) !== factor)) return null;
    }
    amount = chosen;
    fee = null;
  }
  let direction = amount ? directionOf(normalized, amount, bank) : null;
  const balanceMoney = balances[0] ?? null;

  let kind: ParsedSms["kind"];
  let unit: Unit;
  if (amount !== null && direction !== null) {
    kind = "transaction";
    unit = amount.unit;
  } else if (balanceMoney !== null) {
    kind = "balance";
    amount = null;
    direction = null;
    fee = null;
    unit = balanceMoney.unit;
  } else {
    return null;
  }

  const balanceUnit = amount?.unit ?? "none";
  if (balances.some((m) => m.value > Math.floor(Number.MAX_SAFE_INTEGER / rialFactor(m, balanceUnit)))) return null;

  let own: AccountRef | null = null;
  let counterparty: AccountRef | null = null;
  for (const [ref, prep] of accounts) {
    const isCounterparty = (prep === "از" && direction === "in") || (prep === "به" && direction === "out");
    if (isCounterparty && counterparty === null) counterparty = ref;
    else if (!isCounterparty && own === null) own = ref;
  }

  if (conflictingBalances(normalized, balances, accounts, balanceUnit, counterparty !== null)) return null;

  return {
    kind,
    bank: bank ? bank.id : null,
    bankName: bank ? bank.fa : null,
    senderVerified: verified,
    direction,
    amount: amount ? rial(amount) : null,
    balance: balanceMoney ? rial(balanceMoney, balanceUnit) : null,
    fee: fee ? rial(fee) : null,
    unit,
    channel: kind === "transaction" ? channelOf(normalized) : "unknown",
    account: own,
    counterparty,
    merchant: kind === "transaction" ? merchant : null,
    terminalId: kind === "transaction" ? terminalId : null,
    date,
  };
}
