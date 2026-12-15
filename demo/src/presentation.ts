/** Display only. The parser and its JSON output always use integer rial. */
export type DisplayUnit = "toman" | "rial";
const fa = new Intl.NumberFormat("fa-IR");

export function money(value: number | null, unit: DisplayUnit): string {
  if (value === null) return "—";
  if (!Number.isSafeInteger(value)) return "مبلغ خارج از محدودهٔ دقیق";
  if (unit === "rial") return `${fa.format(value)} ریال`;
  // Split integer rial rather than rounding to the nearest whole toman.
  // The last rial must survive, even for amounts near MAX_SAFE_INTEGER.
  const amount = BigInt(value);
  const magnitude = amount < 0n ? -amount : amount;
  const tail = magnitude % 10n;
  const sign = amount < 0n ? "−" : "";
  const fraction = tail === 0n ? "" : `٫${fa.format(tail)}`;
  return `${sign}${fa.format(magnitude / 10n)}${fraction} تومان`;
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
