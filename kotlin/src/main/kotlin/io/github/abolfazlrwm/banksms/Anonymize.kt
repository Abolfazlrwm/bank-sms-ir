package io.github.abolfazlrwm.banksms

import kotlin.random.Random

private val GREETING = Regex("[$LETTER\u200c]+(?:[ ][$LETTER\u200c]+)?([ ]+)(عزیز|عزيز|گرامی|گرامي)")
private val URL_WITH_PATH = Regex("""(https?://[^/\s?#]+)\S*""")
private val DIGIT_BASES = charArrayOf('0', '\u06f0', '\u0660')

private fun digitBase(ch: Char): Char? = DIGIT_BASES.firstOrNull { ch in it..(it + 9) }

private fun protectedSpans(text: String): List<IntRange> {
    val indexMap = ArrayList<Int>(text.length)
    val normalized = StringBuilder(text.length)
    for ((index, ch) in text.withIndex()) {
        val mapped = normalize(ch.toString())
        if (mapped.length == 1) {
            normalized.append(mapped)
            indexMap += index
        }
    }
    val source = normalized.toString()
    val patterns = Patterns.DATE_PATTERNS.map { it.second } + Patterns.TIME
    return patterns.flatMap { pattern ->
        pattern.findAll(source).map { indexMap[it.range.first]..indexMap[it.range.last] }.toList()
    }
}

/**
 * Prepare [text] for manual review. Recognized dates and times are kept. Other ASCII, Persian
 * and Arabic-Indic digits are randomized in their original script without changing numeric
 * field lengths, signs or separators.
 *
 * In matched greetings, `کاربر` replaces up to two words before `عزیز` or `گرامی`. Matching
 * HTTP(S) links end in `/…` instead of their path, query or fragment. Before sharing, check
 * names elsewhere in the text, merchant or location details, timestamps and link hosts.
 *
 * @param seed Optional seed for repeatable substitutions on the same input in this implementation.
 */
public fun anonymizeSms(text: String, seed: Long? = null): String {
    val random = if (seed == null) Random.Default else Random(seed)
    var working = GREETING.replace(text) { "کاربر" + it.groupValues[1] + it.groupValues[2] }
    working = URL_WITH_PATH.replace(working) { it.groupValues[1] + "/…" }
    val spans = protectedSpans(working)
    val out = StringBuilder(working.length)
    var previousWasDigit = false
    for ((index, ch) in working.withIndex()) {
        val base = digitBase(ch)
        if (base == null || spans.any { index in it }) {
            out.append(ch)
            previousWasDigit = base != null
            continue
        }
        val digit = if (!previousWasDigit && ch != base) random.nextInt(1, 10) else random.nextInt(0, 10)
        out.append(base + digit)
        previousWasDigit = true
    }
    return out.toString()
}
