package io.github.abolfazlrwm.banksms

import kotlin.math.max


private val posField = Regex("""(?<![^\n؛;|])[ ]*(نام پذیرنده|پذیرنده|نام فروشگاه|فروشگاه|شماره پایانه|شناسه پایانه|کد پایانه)[ ]*[:：][ ]*([^\n؛;|]*)""")
private val shopName = Regex("""[A-Za-zآأإؤئءابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهةیۀ][A-Za-zآأإؤئءابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهةیۀ0-9 ‌\-]{0,63}""")
private val embeddedField = Regex("""(?:^|[ ])(?:مانده|مبلغ|موجودی|پایانه|شناسه|شماره|تاریخ|ساعت|ریال|تومان)(?:[ 0-9]|$)|(?:^|[ ])(?:برداشت|واریز|خرید|کارمزد|حساب|کارت)[ ]*[0-9]""")
private val terminalDigits = Regex("[0-9]{4,12}")

private fun posFields(body: String): Triple<String, String?, String?> {
    val shops = mutableSetOf<String>()
    val terminals = mutableSetOf<String>()
    val financial = posField.replace(body) { match ->
        val (label, raw) = match.destructured
        val value = raw.trim(' ')
        when {
            label.endsWith("پایانه") -> {
                if (!terminalDigits.matches(value)) return@replace match.value
                terminals.add(value)
            }
            shopName.matches(value) && !embeddedField.containsMatchIn(value) -> shops.add(value)
            else -> return@replace match.value
        }
        " "
    }
    return Triple(financial, shops.singleOrNull(), terminals.singleOrNull())
}

private const val BLANK = '\u0000'
private const val MAX_RIAL = 9_007_199_254_740_991L

private const val FEE_TOTAL = "جمع کارمزد"
private val FEE_SPACING = Regex(" +")

private class Money(
    val start: Int,
    val value: Long,
    val sign: String?,
    val unit: PrintedUnit,
    val role: String,
    val isAmountField: Boolean,
    val feeLabel: String?,
)

private class DateParts(
    var raw: String,
    var year: Int?,
    var month: Int?,
    var day: Int?,
    var hour: Int?,
    var minute: Int?,
    var second: Int?,
)

/** Parses and anonymizes Iranian bank SMS messages offline. */
public object BankSms {
    /**
     * Parse one message.
     *
     * @param sender sender ID to look up. If null or blank, try to identify the bank from the text.
     * @param strict reject an unknown, nonblank [sender] by default. If false, try the text instead.
     * A bank identified from the text alone leaves [ParsedSms.senderVerified] false.
     * @return a transaction or balance notice, or `null` for a rejected message.
     * An amount, balance or fee outside the safe integer range in rials rejects the whole message.
     */
    @JvmStatic
    @JvmOverloads
    public fun parse(text: String, sender: String? = null, strict: Boolean = true): ParsedSms? {
        val body = normalize(text)
        var bank: Bank?
        var verified = false
        if (sender != null && sender.isNotBlank()) {
            bank = Banks.bySender(sender)
            verified = bank != null
            if (bank == null) {
                if (strict) return null
                bank = Banks.byBody(body)
            }
        } else {
            bank = Banks.byBody(body)
        }

        if (Patterns.REJECT.containsMatchIn(body)) return null
        val (normalized, merchant, terminalId) = posFields(body)

        val chars = normalized.toCharArray()
        for (match in Patterns.URL.findAll(normalized)) blank(chars, match.range.first, match.range.last + 1)
        val date = extractDate(normalized, chars)
        val accounts = extractAccounts(normalized, chars, bank)
        val money = extractMoney(String(chars)) ?: return null

        var fieldRials: Long? = null
        var fieldSign: String? = null
        for (m in money) {
            if (m.role == "balance") continue
            if (m.value > MAX_RIAL / rialFactor(m)) return null
            if (m.isAmountField) {
                val rials = rial(m)
                if (fieldRials != null && fieldRials != rials) return null
                if (m.sign != null && fieldSign != null && m.sign != fieldSign) return null
                fieldRials = rials
                fieldSign = m.sign ?: fieldSign
            }
        }

        val statedFees = money.filter { it.role == "fee" }
        val balances = money.filter { it.role == "balance" }
        val fees = distinctFees(statedFees) ?: return null
        var fee = fees.singleOrNull()
        var amount = money.firstOrNull { it.role == "amount" }
        if (amount == null && statedFees.isNotEmpty()) {
            val chosen = fee ?: return null
            if (balances.any { it.unit == PrintedUnit.NONE && it.value != 0L }) {
                val factor = rialFactor(chosen)
                if (statedFees.any { it.feeLabel == chosen.feeLabel && rialFactor(it) != factor }) return null
            }
            amount = chosen
            fee = null
        }
        var direction: Direction? = amount?.let { directionOf(normalized, it, bank) }
        val balanceMoney = balances.firstOrNull()

        val kind: Kind
        val unit: PrintedUnit
        if (amount != null && direction != null) {
            kind = Kind.TRANSACTION
            unit = amount.unit
        } else if (balanceMoney != null) {
            kind = Kind.BALANCE
            amount = null
            direction = null
            fee = null
            unit = balanceMoney.unit
        } else {
            return null
        }

        val balanceUnit = amount?.unit ?: PrintedUnit.NONE
        if (balances.any { it.value > MAX_RIAL / rialFactor(it, balanceUnit) }) return null

        var own: AccountRef? = null
        var counterparty: AccountRef? = null
        for ((ref, preposition) in accounts) {
            val isCounterparty = (preposition == "از" && direction == Direction.IN) ||
                (preposition == "به" && direction == Direction.OUT)
            if (isCounterparty && counterparty == null) {
                counterparty = ref
            } else if (!isCounterparty && own == null) {
                own = ref
            }
        }

        if (conflictingBalances(normalized, balances, accounts, balanceUnit, counterparty != null)) return null

        return ParsedSms(
            kind = kind,
            bank = bank?.id,
            bankName = bank?.fa,
            senderVerified = verified,
            direction = direction,
            amount = amount?.let { rial(it) },
            balance = balanceMoney?.let { rial(it, balanceUnit) },
            fee = fee?.let { rial(it) },
            unit = unit,
            channel = if (kind == Kind.TRANSACTION) channelOf(normalized) else Channel.UNKNOWN,
            account = own,
            counterparty = counterparty,
            date = date,
            merchant = merchant.takeIf { kind == Kind.TRANSACTION },
            terminalId = terminalId.takeIf { kind == Kind.TRANSACTION },
        )
    }

    /** Prepare a sample with [anonymizeSms]. Review it for identifying details before sharing. */
    @JvmStatic
    @JvmOverloads
    public fun anonymize(text: String, seed: Long? = null): String = anonymizeSms(text, seed)

    private fun blank(chars: CharArray, start: Int, end: Int) {
        for (i in start until end) if (chars[i] != '\n') chars[i] = BLANK
    }

    private fun clean(segment: String): String = segment.replace(BLANK.toString(), "")

    private fun validMonthDay(year: Int?, month: Int, day: Int): Boolean {
        if (month !in 1..12 || day !in 1..(if (month <= 6) 31 else 30)) return false
        // A yearless Esfand 30 may be valid. With a year, reject rollover into Nowruz.
        if (year != null && month == 12 && day == 30) {
            return Jalali.toGregorian(year, 12, 30) != Jalali.toGregorian(year + 1, 1, 1)
        }
        return true
    }

    private fun validTime(hour: Int, minute: Int, second: Int?) =
        hour in 0..23 && minute in 0..59 && (second == null || second in 0..59)

    private fun extractDate(text: String, chars: CharArray): PrintedDate? {
        var found: DateParts? = null
        for ((shape, pattern) in Patterns.DATE_PATTERNS) {
            for (match in pattern.findAll(String(chars))) {
                val g = match.groups
                var year: Int?
                val month: Int
                val day: Int
                var hour: String?
                var minute: String?
                var second: String?
                when (shape) {
                    "ymd" -> {
                        var fullYear = g[1]!!.value.toInt()
                        if (fullYear < 100) fullYear += if (fullYear <= 79) 1400 else 1300
                        year = fullYear
                        month = g[2]!!.value.toInt()
                        day = g[3]!!.value.toInt()
                        hour = g[4]?.value
                        minute = g[5]?.value
                        second = g[6]?.value
                    }
                    "mmdd" -> {
                        year = null
                        month = g[1]!!.value.toInt()
                        day = g[2]!!.value.toInt()
                        hour = g[3]?.value
                        minute = g[4]?.value
                        second = null
                    }
                    else -> {
                        year = null
                        month = g[1]!!.value.toInt()
                        day = g[2]!!.value.toInt()
                        hour = g[3]?.value
                        minute = g[4]?.value
                        second = g[5]?.value
                    }
                }
                if (!validMonthDay(year, month, day)) continue
                if (hour != null && !validTime(hour.toInt(), minute!!.toInt(), second?.toInt())) {
                    hour = null
                    minute = null
                    second = null
                }
                val start = match.range.first
                val end = match.range.last + 1
                blank(chars, start, end)
                if (found == null) {
                    found = DateParts(
                        raw = text.substring(start, end).trim(),
                        year = year,
                        month = month,
                        day = day,
                        hour = hour?.toInt(),
                        minute = minute?.toInt(),
                        second = second?.toInt(),
                    )
                }
            }
        }
        var timeMatch: MatchResult? = null
        for (match in Patterns.TIME.findAll(String(chars))) {
            val groups = match.groups
            if (validTime(groups[1]!!.value.toInt(), groups[2]!!.value.toInt(), groups[3]?.value?.toInt())) {
                blank(chars, match.range.first, match.range.last + 1)
                if (timeMatch == null) timeMatch = match
            }
        }
        if (found == null && timeMatch == null) return null
        val parts = found ?: DateParts("", null, null, null, null, null, null)
        if (parts.hour == null && timeMatch != null) {
            parts.hour = timeMatch.groupValues[1].toInt()
            parts.minute = timeMatch.groupValues[2].toInt()
            parts.second = timeMatch.groups[3]?.value?.toInt()
            parts.raw = (parts.raw + " " + timeMatch.value).trim()
        }
        return PrintedDate(parts.raw, parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second)
    }

    private fun preposition(before: String): String? {
        val match = Patterns.LAST_WORD.find(clean(before)) ?: return null
        val word = match.groupValues[1]
        return if (word == "از" || word == "به" || word == "با") word else null
    }

    private fun last4(number: String): String = number.filter { it in '0'..'9' || it == '*' }.takeLast(4)

    private fun extractAccounts(text: String, chars: CharArray, bank: Bank?): List<Pair<AccountRef, String?>> {
        val accounts = mutableListOf<Triple<Int, AccountRef, String?>>()
        var current = String(chars)
        val header = bank?.let { Patterns.ACCOUNT_HEADERS[it.id] }?.find(text)?.groups?.get(1)
        if (header != null) {
            val ref = AccountRef(AccountKind.ACCOUNT, header.value, last4(header.value))
            accounts += Triple(header.range.first, ref, null)
            blank(chars, header.range.first, header.range.last + 1)
        }
        for (match in Patterns.ACCOUNT_LABELED.findAll(current)) {
            val numberGroup = match.groups[2]!!
            val number = numberGroup.value
            if (number.count { it in '0'..'9' || it == '*' } < 4) continue
            val kind = if (match.groupValues[1] == "کارت") AccountKind.CARD else AccountKind.ACCOUNT
            val suffix = if (bank?.id == "KESHAVARZI" && kind == AccountKind.CARD && Patterns.KESHAVARZI_CARD.matches(number)) {
                number.take(4)
            } else {
                last4(number)
            }
            accounts += Triple(
                match.range.first,
                AccountRef(kind, number, suffix),
                preposition(current.substring(0, match.range.first)),
            )
            blank(chars, numberGroup.range.first, numberGroup.range.last + 1)
        }
        current = String(chars)
        for (match in Patterns.ACCOUNT_REF.findAll(current)) {
            val number = match.value
            if (Patterns.GROUPED_MONEY.matches(number) || number.count { it in '0'..'9' } < 6) continue
            if ('.' in number && '-' !in number && '*' !in number) {
                val before = current.substring(0, match.range.first)
                val after = current.substring(match.range.last + 1)
                val next = after.trimStart(' ').firstOrNull()
                val labeled = Patterns.MONEY_LABEL.containsMatchIn(before) || Patterns.BALANCE_LABEL.containsMatchIn(before) ||
                    Patterns.FEE_LABEL.containsMatchIn(before)
                val signed = before.endsWith('+') || after.startsWith('+') || after.startsWith('-')
                val hasUnit = Patterns.UNIT_AFTER.containsMatchIn(after.trimStart('.', ',', ' '))
                if (next != ':' && next != '：' && (labeled || signed || hasUnit)) continue
            }
            accounts += Triple(
                match.range.first,
                AccountRef(AccountKind.ACCOUNT, number, last4(number)),
                preposition(current.substring(0, match.range.first)),
            )
            blank(chars, match.range.first, match.range.last + 1)
        }
        current = String(chars)
        for (pattern in listOf(Patterns.SLASH_REF, Patterns.MASK_RUN)) {
            for (match in pattern.findAll(current)) blank(chars, match.range.first, match.range.last + 1)
            current = String(chars)
        }
        return accounts.sortedBy { it.first }.map { it.second to it.third }
    }

    private fun feeLabel(field: MatchResult): String {
        val service = field.groupValues[3].replace(FEE_SPACING, " ").trim(' ')
        val prefix = field.groupValues[2]
        val total = (prefix.isNotEmpty() && prefix != "مبلغ") || service == "کل"
        val label = if (total) FEE_TOTAL else "کارمزد"
        return if (service.isEmpty() || service == "مبلغ" || service == "کل") label else "$label $service"
    }

    private fun extractMoney(masked: String): List<Money>? {
        val found = mutableListOf<Money>()
        var previousEnd = 0
        for (match in Patterns.MONEY.findAll(masked)) {
            val start = match.range.first
            val end = match.range.last + 1
            val lineStart = masked.lastIndexOf('\n', start - 1) + 1
            val segment = masked.substring(max(lineStart, previousEnd), start)
            val before = clean(segment)
            val feeField = if ("کارمزد" in segment) {
                Patterns.FEE_FIELD.find(segment.replace('\u200c', ' ').trimEnd(' ', ':', '：'))
            } else null
            val sign = match.groups[1]?.value ?: match.groups[3]?.value
            val digits = match.groupValues[2]
            val unitMatch = Patterns.UNIT_AFTER.find(masked.substring(end))
            val unit = when (unitMatch?.groupValues?.get(1)) {
                "ریال" -> PrintedUnit.RIAL
                "تومان" -> PrintedUnit.TOMAN
                else -> PrintedUnit.NONE
            }
            val grouped = ',' in digits || '.' in digits
            val labeledFee = feeField != null && before.trimEnd(' ').lastOrNull().let { it == ':' || it == '：' }
            val marked = unitMatch != null || sign != null || Patterns.MONEY_LABEL.containsMatchIn(before) || labeledFee
            if (!(grouped || marked)) continue
            previousEnd = end
            if (Patterns.EQUIVALENT.containsMatchIn(before) || feeField?.groups?.get(1) != null) continue
            var role = "amount"
            val balanceLabel = Patterns.BALANCE_LABEL.find(before)
            if (balanceLabel != null) {
                if (Patterns.NOT_ACCOUNT_BALANCE.containsMatchIn(balanceLabel.groupValues[1])) continue
                role = "balance"
            } else if (feeField != null || Patterns.FEE_LABEL.containsMatchIn(before)) {
                role = "fee"
            }
            if (grouped && !Patterns.GROUPED_MONEY.matches(digits)) {
                if (marked || role != "amount" || before.all { it == ' ' }) return null
                continue
            }
            val value = digits.replace(",", "").replace(".", "").toLongOrNull() ?: return null
            val isAmountField = role == "amount" && Patterns.AMOUNT_FIELD.containsMatchIn(before)
            val label = if (role == "fee" && feeField != null) feeLabel(feeField) else null
            found += Money(start, value, sign, unit, role, isAmountField, label)
        }
        return found
    }

    private fun directionOf(text: String, amount: Money, bank: Bank?): Direction? {
        if (amount.sign == "+") return Direction.IN
        if (amount.sign == "-") return Direction.OUT
        val hits = Patterns.DIRECTION_WORDS.findAll(text).map {
            it.range.first to if (it.value in Patterns.INCOMING) Direction.IN else Direction.OUT
        }.toList()
        val kinds = hits.map { it.second }.toSet()
        if (kinds.size == 1) return kinds.first()
        if (hits.isEmpty()) {
            val route = Patterns.ROUTE_WORDS.find(text)
            if (route != null) return if (route.groupValues[1] == "از") Direction.OUT else Direction.IN
            if (bank?.id == "TEJARAT") {
                val transfer = Patterns.TEJARAT_CARD_TRANSFER.find(text.substring(0, amount.start)) ?: return null
                return if (transfer.groupValues[1] == "از شتابی") Direction.OUT else Direction.IN
            }
            return null
        }
        val before = hits.filter { it.first < amount.start }.map { it.second }
        return before.lastOrNull() ?: hits.first().second
    }

    private fun channelOf(text: String): Channel =
        Patterns.CHANNELS.firstOrNull { it.second.containsMatchIn(text) }?.first ?: Channel.UNKNOWN

    private fun distinctFees(fees: List<Money>): List<Money>? {
        if (fees.size < 2) return fees

        val byLabel = mutableMapOf<String, Money>()
        val unlabeled = mutableListOf<Money>()
        for (fee in fees) {
            val label = fee.feeLabel
            if (label == null) {
                unlabeled += fee
                continue
            }
            val previous = byLabel[label]
            if (previous != null) {
                if (rial(previous) != rial(fee) || (previous.sign != null && fee.sign != null && previous.sign != fee.sign)) return null
                if (previous.sign != null || fee.sign == null) continue
            }
            byLabel[label] = fee
        }
        val total = byLabel[FEE_TOTAL]
        return if (total != null) listOf(total) else byLabel.values + unlabeled
    }

    private fun conflictingBalances(
        text: String,
        balances: List<Money>,
        accounts: List<Pair<AccountRef, String?>>,
        balanceUnit: PrintedUnit,
        hasCounterparty: Boolean,
    ): Boolean {
        if (balances.size < 2) return false

        val references = accounts.map { (ref, _) -> ref.kind to ref.number }.toSet()
        val sole = references.singleOrNull()
        var canInferOwner = references.size <= 1 && !hasCounterparty
        if (canInferOwner) {
            val from = if (sole == null) balances.first().start else 0
            val prefix = text.substring(from, balances.last().start)
            for (heading in Patterns.BALANCE_OWNER_HEADING.findAll(prefix)) {
                val kind = if (heading.groupValues[1] == "کارت") AccountKind.CARD else AccountKind.ACCOUNT
                if ((kind to heading.groupValues[2].trim(' ')) !in references) {
                    canInferOwner = false
                    break
                }
            }
        }

        val seen = mutableMapOf<Pair<AccountKind, String>, Long>()
        var start = 0
        for (balance in balances) {
            val field = Patterns.CURRENT_BALANCE_FIELD.find(text.substring(start, balance.start))
            start = balance.start
            if (field == null) continue
            val label = field.groups[1]?.value
            val kind = if (label == "کارت") AccountKind.CARD else AccountKind.ACCOUNT
            val number = field.groups[2]?.value
            val key = when {
                number != null -> (kind to number).takeIf { it in references } ?: continue
                !canInferOwner -> continue
                sole == null -> kind to ""
                label == null || sole.first == kind -> sole
                else -> continue
            }
            val identifier = key.second
            if (identifier.isNotEmpty() && ('*' in identifier || identifier.count { it in '0'..'9' } <= 4)) continue
            val value = rial(balance, balanceUnit)
            val previous = seen.put(key, value)
            if (previous != null && previous != value) return true
        }
        return false
    }

    private fun rialFactor(money: Money, balanceUnit: PrintedUnit = PrintedUnit.NONE): Long {
        val unit = if (money.role == "balance" && money.unit == PrintedUnit.NONE) balanceUnit else money.unit
        return if (unit == PrintedUnit.TOMAN) 10L else 1L
    }

    private fun rial(money: Money, balanceUnit: PrintedUnit = PrintedUnit.NONE): Long {
        val value = money.value * rialFactor(money, balanceUnit)
        return if (money.role == "balance" && money.sign == "-") -value else value
    }
}
