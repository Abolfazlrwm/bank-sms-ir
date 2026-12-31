import type { PrintedDate } from "bank-sms-ir";

export type DisplayUnit = "toman" | "rial";
const fa = new Intl.NumberFormat("fa-IR");
const plain = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const months = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
];

export function dateText(date: PrintedDate): string {
  const { year, month, day, hour, minute, second } = date;
  const parts: string[] = [];
  if (month !== null && day !== null) {
    const suffix = year === null ? "" : ` ${plain.format(year)}`;
    parts.push(`${plain.format(day)} ${months[month - 1]}${suffix}`);
  }
  if (hour !== null && minute !== null) {
    const clock = [hour, minute];
    if (second !== null) clock.push(second);
    parts.push(clock.map((n) => plain.format(n).padStart(2, "۰")).join(":"));
  }
  return parts.join("، ");
}

export function moneyParts(value: number | null, unit: DisplayUnit): [string, string] {
  if (value === null) return ["—", ""];
  if (!Number.isSafeInteger(value)) return ["مبلغ خارج از محدودهٔ دقیق", ""];
  if (unit === "rial") return [fa.format(value), "ریال"];

  // Dividing a large rial amount as a float can round away its final digit.
  const amount = BigInt(value);
  const magnitude = amount < 0n ? -amount : amount;
  const tail = magnitude % 10n;
  const sign = amount < 0n ? "−" : "";
  const fraction = tail === 0n ? "" : `٫${fa.format(tail)}`;
  return [`${sign}${fa.format(magnitude / 10n)}${fraction}`, "تومان"];
}

export function money(value: number | null, unit: DisplayUnit): string {
  return moneyParts(value, unit).join(" ").trimEnd();
}

/** Move through horizontal tabs in visual order, including in RTL layouts. */
export function nextTab(key: string, index: number, count: number, rtl: boolean): number | null {
  if (count < 1) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key !== "ArrowRight" && key !== "ArrowLeft") return null;
  const step = (key === "ArrowLeft") === rtl ? 1 : -1;
  return (index + step + count) % count;
}
