const CHAR_MAP: Record<string, string> = {
  "\u064a": "\u06cc",
  "\u0649": "\u06cc",
  "\u0643": "\u06a9",
  "\u066c": ",",
  "\u066b": ".",
};
for (let i = 0; i < 10; i++) {
  CHAR_MAP[String.fromCharCode(0x06f0 + i)] = String(i);
  CHAR_MAP[String.fromCharCode(0x0660 + i)] = String(i);
}

const MAPPED = new RegExp(`[${Object.keys(CHAR_MAP).join("")}]`, "g");
const INVISIBLE = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const SPACES = /[\t\v\f\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g;

/**
 * One canonical spelling of letters, digits and whitespace: Arabic ي/ك → ی/ک,
 * Persian/Arabic-Indic digits → ASCII, Arabic separators → `,`/`.`, exotic spaces → " ".
 * Line breaks and ZWNJ are kept.
 */
export function normalize(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(INVISIBLE, "")
    .replace(MAPPED, (ch) => CHAR_MAP[ch] ?? ch)
    .replace(SPACES, " ");
}
