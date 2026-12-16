package io.github.abolfazlrwm.banksms

/** Jalali ⇄ Gregorian conversion (33-year arithmetic cycle, valid for 1300–1470 SH). */
public object Jalali {
    private fun isGregorianLeap(year: Int) = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0

    @JvmStatic
    public fun toGregorian(jYear: Int, jMonth: Int, jDay: Int): Triple<Int, Int, Int> {
        val jy = jYear + 1595
        var days = -355668 + 365 * jy + (jy / 33) * 8 + ((jy % 33) + 3) / 4 + jDay
        days += if (jMonth < 7) (jMonth - 1) * 31 else (jMonth - 7) * 30 + 186
        var gy = 400 * (days / 146097)
        days %= 146097
        if (days > 36524) {
            days -= 1
            gy += 100 * (days / 36524)
            days %= 36524
            if (days >= 365) days += 1
        }
        gy += 4 * (days / 1461)
        days %= 1461
        if (days > 365) {
            gy += (days - 1) / 365
            days = (days - 1) % 365
        }
        var gd = days + 1
        val monthLengths = intArrayOf(31, if (isGregorianLeap(gy)) 29 else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)
        var gm = 1
        for (length in monthLengths) {
            if (gd <= length) break
            gd -= length
            gm += 1
        }
        return Triple(gy, gm, gd)
    }

    /** Gregorian → Jalali `(year, month, day)`. */
    @JvmStatic
    public fun fromGregorian(gYear: Int, gMonth: Int, gDay: Int): Triple<Int, Int, Int> {
        val cumulative = intArrayOf(0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334)
        val gy2 = if (gMonth > 2) gYear + 1 else gYear
        var days = 355666 + 365 * gYear + (gy2 + 3) / 4 - (gy2 + 99) / 100 + (gy2 + 399) / 400 + gDay +
            cumulative[gMonth - 1]
        var jy = -1595 + 33 * (days / 12053)
        days %= 12053
        jy += 4 * (days / 1461)
        days %= 1461
        if (days > 365) {
            jy += (days - 1) / 365
            days = (days - 1) % 365
        }
        val jm: Int
        val jd: Int
        if (days < 186) {
            jm = 1 + days / 31
            jd = 1 + days % 31
        } else {
            jm = 7 + (days - 186) / 30
            jd = 1 + (days - 186) % 30
        }
        return Triple(jy, jm, jd)
    }
}
