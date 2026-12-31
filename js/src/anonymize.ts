import { normalize } from "./normalize.js";
import { DATE_PATTERNS, LETTER, TIME } from "./patterns.js";

const GREETING = new RegExp(`[${LETTER}\u200c]+(?:[ ][${LETTER}\u200c]+)?([ ]+)(عزیز|عزيز|گرامی|گرامي)`, "g");
const URL_WITH_PATH = /(https?:\/\/[^/\s?#]+)[^\s]*/g;
const DIGIT_BASES = [0x30, 0x06f0, 0x0660];

const digitBase = (ch: string): number | null => {
  const code = ch.charCodeAt(0);
  for (const base of DIGIT_BASES) if (code >= base && code <= base + 9) return base;
  return null;
};

/** Small deterministic PRNG (mulberry32) so a seed gives reproducible output. */
function makeRandom(seed?: number): () => number {
  if (seed === undefined) return Math.random;
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function protectedSpans(text: string): Array<[number, number]> {
  const indexMap: number[] = [];
  let normalized = "";
  for (let i = 0; i < text.length; i++) {
    const mapped = normalize(text[i] as string);
    if (mapped.length === 1) {
      normalized += mapped;
      indexMap.push(i);
    }
  }
  const spans: Array<[number, number]> = [];
  for (const pattern of [...DATE_PATTERNS.map(([, p]) => p), TIME]) {
    for (const match of normalized.matchAll(pattern)) {
      const end = match.index + match[0].length;
      spans.push([indexMap[match.index] as number, (indexMap[end - 1] as number) + 1]);
    }
  }
  return spans;
}

/**
 * Prepare a bank SMS sample for manual review.
 *
 * Outside recognized dates and times, ASCII, Persian and Arabic-Indic digits are randomized
 * in the same script, preserving numeric field lengths, signs and separators. In matched
 * greetings, `کاربر` replaces up to two words before `عزیز` or `گرامی`. Matching HTTP(S) links
 * end in `/…` in place of their path, query or fragment.
 *
 * Check the remaining text before sharing: names outside greetings, shop or location details,
 * timestamps and link hosts may still identify someone.
 * @param seed Optional seed for repeatable substitutions on the same input in this implementation.
 */
export function anonymize(text: string, seed?: number): string {
  const random = makeRandom(seed);
  const randomDigit = (min: number): number => min + Math.floor(random() * (10 - min));
  text = text.replace(GREETING, (_m, spaces: string, word: string) => `کاربر${spaces}${word}`);
  text = text.replace(URL_WITH_PATH, (_m, origin: string) => `${origin}/…`);
  const spans = protectedSpans(text);
  let out = "";
  let previousWasDigit = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    const base = digitBase(ch);
    if (base === null || spans.some(([start, end]) => start <= i && i < end)) {
      out += ch;
      previousWasDigit = base !== null;
      continue;
    }
    const digit = !previousWasDigit && !"0\u06f0\u0660".includes(ch) ? randomDigit(1) : randomDigit(0);
    out += String.fromCharCode(base + digit);
    previousWasDigit = true;
  }
  return out;
}
