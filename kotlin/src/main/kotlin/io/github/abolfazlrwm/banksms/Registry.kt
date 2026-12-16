package io.github.abolfazlrwm.banksms

/** A bank or credit institution from `spec/banks.json`. */
public data class Bank(
    val id: String,
    val fa: String,
    val en: String,
    val senders: List<String>,
    val markers: List<String>,
    val lineMarkers: List<String>,
)

public object Banks {
    private val WHITESPACE = Regex("""\s+""")

    /** All banks, in registry order (markers already normalised). */
    @JvmStatic
    public val all: List<Bank> = BANK_RECORDS.map { record ->
        record.copy(markers = record.markers.map(::normalize), lineMarkers = record.lineMarkers.map(::normalize))
    }

    private val bySender: Map<String, Bank> = buildMap {
        for (bank in all) for (sender in bank.senders) put(senderKey(sender), bank)
    }

    private val markerPatterns: Map<String, List<Regex>> = all.associate { bank ->
        bank.id to bank.markers.map { Regex("(?<![$LETTER])${Regex.escape(it)}(?![$LETTER])") }
    }

    /**
     * Canonical sender key. Lettered headers compare whole (case/spacing-insensitive) and are never
     * reduced to digits; numeric senders fold the +98 / 0098 / 0 prefixes of a mobile line.
     */
    @JvmStatic
    public fun senderKey(sender: String): String {
        val trimmed = sender.trim()
        if (trimmed.any { it.isLetter() }) return trimmed.replace(WHITESPACE, " ").lowercase()
        val digits = normalize(trimmed).filter { it in '0'..'9' }
        return when {
            digits.length == 14 && digits.startsWith("0098") -> digits.substring(4)
            digits.length == 12 && digits.startsWith("98") -> digits.substring(2)
            digits.length == 11 && digits.startsWith("0") -> digits.substring(1)
            else -> digits
        }
    }

    @JvmStatic
    public fun byId(id: String): Bank? = all.firstOrNull { it.id == id }

    @JvmStatic
    public fun bySender(sender: String): Bank? {
        val key = senderKey(sender)
        return if (key.isEmpty()) null else bySender[key]
    }

    /** Guess the bank from an already-normalised body. Never treat this as proof. */
    @JvmStatic
    public fun byBody(text: String): Bank? {
        val lines = text.split('\n').map { it.trim() }
        for (bank in all) {
            if (lines.any { it in bank.lineMarkers }) return bank
            if (markerPatterns.getValue(bank.id).any { it.containsMatchIn(text) }) return bank
        }
        return null
    }
}
