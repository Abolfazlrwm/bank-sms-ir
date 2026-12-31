package io.github.abolfazlrwm.banksms

import java.util.Locale

/** Whether money arrived or left. */
public enum class Direction(public val wire: String) { IN("in"), OUT("out") }

/** A completed movement, or a balance notice with no movement. */
public enum class Kind(public val wire: String) { TRANSACTION("transaction"), BALANCE("balance") }

/** The unit printed next to the amount. Amounts in [ParsedSms] are always Rial. */
public enum class PrintedUnit(public val wire: String) { RIAL("rial"), TOMAN("toman"), NONE("none") }

public enum class Channel(public val wire: String) {
    FEE("fee"),
    REFUND("refund"),
    INTEREST("interest"),
    ATM("atm"),
    POS("pos"),
    SATNA("satna"),
    PAYA("paya"),
    CARD_TO_CARD("card_to_card"),
    TRANSFER("transfer"),
    UNKNOWN("unknown"),
}

public enum class AccountKind(public val wire: String) { ACCOUNT("account"), CARD("card") }

/** An account or card reference as printed (possibly masked). */
public data class AccountRef(val kind: AccountKind, val number: String, val last4: String)

/** Date/time as printed. Jalali parts; [year] is null when the bank printed only month/day. */
public data class PrintedDate(
    val raw: String,
    val year: Int?,
    val month: Int?,
    val day: Int?,
    val hour: Int?,
    val minute: Int?,
    val second: Int?,
) {
    /** `YYYY-MM-DD` in ASCII digits, or `null` for an incomplete date. */
    val gregorian: String?
        get() {
            if (year == null || month == null || day == null) return null
            val (gy, gm, gd) = Jalali.toGregorian(year, month, day)
            return "%04d-%02d-%02d".format(Locale.ROOT, gy, gm, gd)
        }
}

/** Canonical result; mirrors `ParsedSms.to_dict()` in Python and `ParsedSms` in TypeScript. */
public data class ParsedSms(
    val kind: Kind,
    val bank: String?,
    val bankName: String?,
    /**
     * Whether the supplied sender ID matched the bank registry.
     * The match is not proof of message origin or payment.
     */
    val senderVerified: Boolean,
    val direction: Direction?,
    /** Rial. */
    val amount: Long?,
    /** Rial; null when absent, masked or a debt balance. */
    val balance: Long?,
    val fee: Long?,
    val unit: PrintedUnit,
    val channel: Channel,
    val account: AccountRef?,
    val counterparty: AccountRef?,
    val date: PrintedDate?,
    val merchant: String? = null,
    val terminalId: String? = null,
)
