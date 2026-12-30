package io.github.abolfazlrwm.banksms

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class NormalizeTest {
    @Test
    fun arabicLettersAndDigits() = assertEquals("بانک ملی 1,200", normalize("بانك ملي ۱٬۲۰۰"))

    @Test
    fun invisibleMarksAndSpaces() = assertEquals("ab c\nd", normalize("a\u200fb\u00a0c\r\nd"))

    @Test
    fun zwnjIsKept() = assertEquals("همراه\u200cبانک", normalize("همراه\u200cبانک"))
}

class SenderTest {
    @Test
    fun mobileFormsFold() {
        for (sender in listOf("+989999987641", "989999987641", "09999987641", "0999 998 7641", "00989999987641")) {
            assertEquals("9999987641", Banks.senderKey(sender), sender)
        }
    }

    @Test
    fun letteredHeaderIsNeverReducedToDigits() {
        assertNotEquals(Banks.senderKey("Tel100031"), Banks.senderKey("100031"))
        assertNull(Banks.bySender("Tel100031"))
    }

    @Test
    fun persianDigitsInSender() = assertEquals("MELLAT", Banks.bySender("۶۱۰۴")?.id)
}

class JalaliTest {
    @Test
    fun knownDates() {
        val known = mapOf(
            Triple(1399, 1, 1) to Triple(2020, 3, 20),
            Triple(1399, 12, 30) to Triple(2021, 3, 20),
            Triple(1403, 1, 1) to Triple(2024, 3, 20),
            Triple(1404, 1, 1) to Triple(2025, 3, 21),
            Triple(1405, 1, 1) to Triple(2026, 3, 21),
            Triple(1405, 9, 17) to Triple(2026, 12, 8),
        )
        for ((jalali, gregorian) in known) {
            assertEquals(gregorian, Jalali.toGregorian(jalali.first, jalali.second, jalali.third))
            assertEquals(jalali, Jalali.fromGregorian(gregorian.first, gregorian.second, gregorian.third))
        }
    }

    @Test
    fun roundTripEveryDayOf1400To1410() {
        for (year in 1400..1410) for (month in 1..12) for (day in 1..(if (month <= 6) 31 else 30)) {
            val (gy, gm, gd) = Jalali.toGregorian(year, month, day)
            val back = Jalali.fromGregorian(gy, gm, gd)
            if (month == 12 && day == 30 && back != Triple(year, month, day)) continue // non-leap Esfand 30
            assertEquals(Triple(year, month, day), back)
        }
    }
}

class ParseTest {
    @Test
    fun nonLeapEsfandDoesNotRollIntoNextYear() {
        for (stamp in listOf("1404/12/30", "04/12/30", "1404.12.30")) {
            val result = assertNotNull(BankSms.parse("واریز مبلغ 1,000 ریال\n$stamp"))
            assertEquals(1000L, result.amount)
            assertNull(result.date)
        }
    }

    @Test
    fun keepLeapAndYearlessEsfand30() {
        val leap = assertNotNull(BankSms.parse("واریز مبلغ 1,000 ریال\n۱۴۰۳/۱۲/۳۰ 23:59:59")?.date)
        assertEquals("2025-03-20", leap.gregorian)
        assertEquals(59, leap.second)
        val partial = assertNotNull(BankSms.parse("واریز مبلغ 1,000 ریال\n12/30")?.date)
        assertNull(partial.year)
        assertEquals(12, partial.month)
        assertEquals(30, partial.day)
    }

    @Test
    fun invalidSecondsDoNotDiscardAValidDate() {
        val date = assertNotNull(BankSms.parse("واریز مبلغ 1,000 ریال\n1404/12/29 18:01:60")?.date)
        assertEquals(29, date.day)
        assertNull(date.hour)
        assertNull(date.minute)
        assertNull(date.second)
        val standalone = assertNotNull(BankSms.parse("واریز مبلغ 1,000 ریال\n18:59:99"))
        assertNull(standalone.date)
    }

    @Test
    fun bankGuessedFromBodyIsNotVerified() {
        val result = BankSms.parse("بانک رفاه\nواریز مبلغ 8,000,000 ریال\nمانده 64,000,000 ریال")
        assertEquals("REFAH", result?.bank)
        assertEquals(false, result?.senderVerified)
    }

    @Test
    fun strictModeRejectsUnknownSenders() =
        assertNull(BankSms.parse("بانک رفاه\nواریز مبلغ 8,000,000 ریال", "+989121234567"))

    @Test
    fun looseModeAcceptsUnknownSenders() {
        val result = BankSms.parse("بانک رفاه\nواریز مبلغ 8,000,000 ریال", "+989121234567", strict = false)
        assertEquals("REFAH", result?.bank)
        assertFalse(result!!.senderVerified)
    }

    @Test
    fun textWithoutMoney() = assertNull(BankSms.parse("جلسه فردا ساعت 10:30"))

    @Test
    fun gregorianDate() {
        val result = BankSms.parse("بانك سامان\nواريز مبلغ 1,000 ريال\n1405/6/9\n10:03", "0999 992 0000")
        assertEquals("2026-08-31", result?.date?.gregorian)
    }
}

class AnonymizeTest {
    private val body =
        "بلو\nمریم عزیز، 750,000,000 ریال به حساب ۱۲۳-۴۵۶ نشست.\nموجودی: 1,204,880,600 ریال\n۱۸:۳۲\n۱۴۰۵.۰۶.۱۱\nhttps://app.blubank.com/x?id=123"

    @Test
    fun digitsChangeShapeStays() {
        val out = BankSms.anonymize(body, 7)
        assertFalse("750,000,000" in out)
        assertEquals(body.lines().size, out.lines().size)
        assertEquals(body.count { it == ',' }, out.count { it == ',' })
    }

    @Test
    fun namesLinksDates() {
        val out = BankSms.anonymize(body, 7)
        assertTrue("مریم" !in out && "کاربر عزیز" in out)
        assertTrue("https://app.blubank.com/…" in out && "id=123" !in out)
        assertTrue("۱۸:۳۲" in out && "۱۴۰۵.۰۶.۱۱" in out)
        assertEquals("ساعت:۱۸:۳۲", BankSms.anonymize("ساعت:۱۸:۳۲", 7))
    }

    @Test
    fun anonymizedMessageParsesTheSameWay() {
        val original = assertNotNull(BankSms.parse(body, "0999 998 7641"))
        val masked = assertNotNull(BankSms.parse(BankSms.anonymize(body, 1), "0999 998 7641"))
        assertEquals(
            listOf(original.kind, original.direction, original.channel, original.date),
            listOf(masked.kind, masked.direction, masked.channel, masked.date),
        )
    }

    @Test
    fun seededOutputIsReproducible() = assertEquals(BankSms.anonymize(body, 3), BankSms.anonymize(body, 3))
}
