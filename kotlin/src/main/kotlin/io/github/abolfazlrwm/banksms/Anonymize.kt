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
 * Return a copy of a bank SMS that is safe to publish: every digit is randomised (keeping its
 * script, length, separators and signs); names in greetings and link query strings are removed.
 * Printed dates and times are kept.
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
