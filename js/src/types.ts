export interface BankRecord {
  readonly id: string;
  readonly fa: string;
  readonly en: string;
  readonly senders: readonly string[];
  readonly markers: readonly string[];
  readonly lineMarkers: readonly string[];
}

export type Direction = "in" | "out";
export type Kind = "transaction" | "balance";
export type Unit = "rial" | "toman" | "none";
export type Channel =
  | "fee"
  | "refund"
  | "interest"
  | "atm"
  | "pos"
  | "satna"
  | "paya"
  | "card_to_card"
  | "transfer"
  | "unknown";

export interface AccountRef {
  kind: "account" | "card";
  /** As printed, possibly masked: `841-800-2203117-1`, `6037****1234`. */
  number: string;
  last4: string;
}

export interface PrintedDate {
  /** The date/time exactly as printed in the message. */
  raw: string;
  /** Jalali year; `null` when the bank printed only month/day. */
  year: number | null;
  month: number | null;
  day: number | null;
  hour: number | null;
  minute: number | null;
  second: number | null;
  /** `YYYY-MM-DD`, only when the year is known. */
  gregorian: string | null;
}

/** Matches the fields and values of Python’s `ParsedSms.to_dict()`, independent of key order. */
export interface ParsedSms {
  kind: Kind;
  bank: string | null;
  bankName: string | null;
  /** True only when the sender ID matched a known bank sender. Never trust money from unverified messages. */
  senderVerified: boolean;
  direction: Direction | null;
  /** Always in Rial. */
  amount: number | null;
  /** Always in Rial; `null` when absent or masked. */
  balance: number | null;
  fee: number | null;
  /** Unit printed next to the amount. */
  unit: Unit;
  channel: Channel;
  account: AccountRef | null;
  counterparty: AccountRef | null;
  merchant: string | null;
  /** As text: leading zeroes are meaningful. */
  terminalId: string | null;
  date: PrintedDate | null;
}

export interface ParseOptions {
  /** Sender ID, e.g. `B.Pasargad` or `+989999987641`. */
  sender?: string | null;
  /** Default `true`: an unknown sender yields `null`. Set `false` to guess the bank from the body. */
  strict?: boolean;
}
