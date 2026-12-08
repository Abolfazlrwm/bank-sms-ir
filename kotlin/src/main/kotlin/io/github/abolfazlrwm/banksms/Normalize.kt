package io.github.abolfazlrwm.banksms

private fun isInvisible(ch: Char): Boolean =
    ch == '\u061c' || ch == '\u200e' || ch == '\u200f' || ch in '\u202a'..'\u202e' ||
        ch in '\u2066'..'\u2069' || ch == '\ufeff'

private fun isExoticSpace(ch: Char): Boolean =
    ch == '\t' || ch == '\u000b' || ch == '\u000c' || ch == '\u00a0' || ch == '\u1680' ||
        ch in '\u2000'..'\u200a' || ch == '\u202f' || ch == '\u205f' || ch == '\u3000'

/**
 * One canonical spelling: Arabic ي/ى/ك → ی/ک, Persian and Arabic-Indic digits → ASCII,
 * Arabic separators → `,`/`.`, bidi marks removed, exotic spaces → " ". Newlines and ZWNJ are kept.
 */
public fun normalize(text: String): String {
    val unified = text.replace("\r\n", "\n").replace('\r', '\n')
    val out = StringBuilder(unified.length)
    for (ch in unified) {
        when {
            isInvisible(ch) -> Unit
            ch == '\u064a' || ch == '\u0649' -> out.append('\u06cc')
            ch == '\u0643' -> out.append('\u06a9')
            ch == '\u066c' -> out.append(',')
            ch == '\u066b' -> out.append('.')
            ch in '\u06f0'..'\u06f9' -> out.append('0' + (ch - '\u06f0'))
            ch in '\u0660'..'\u0669' -> out.append('0' + (ch - '\u0660'))
            isExoticSpace(ch) -> out.append(' ')
            else -> out.append(ch)
        }
    }
    return out.toString()
}
