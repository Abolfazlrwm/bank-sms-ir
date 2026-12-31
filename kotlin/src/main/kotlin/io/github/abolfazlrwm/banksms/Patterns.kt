package io.github.abolfazlrwm.banksms

// Every pattern mirrors python/src/bank_sms_ir/engine.py one-to-one.

internal const val LETTER: String = "A-Za-z\u0621-\u064a\u0671-\u06d3\u06fa-\u06ff"

internal object Patterns {
    // «رمز» must be a whole word: it also hides inside «کارمزد» (fee).
    val REJECT = Regex(
        "(?<![$LETTER])رمز(?![$LETTER])|یکبار مصرف|یک بار مصرف|کد تایید|کد تأیید|در حال بررسی|در انتظار",
    )
    val URL = Regex("https?://\\S+")
    private const val TIME_TAIL = "(?:[ ]*[-_]?[ ]*([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?(?![0-9:]))?"
    val DATE_PATTERNS: List<Pair<String, Regex>> = listOf(
        "ymd" to Regex("(?<![0-9/])([0-9]{4}|[0-9]{2})/([0-9]{1,2})/([0-9]{1,2})(?![0-9/])" + TIME_TAIL),
        "ymd" to Regex("(?<![0-9.])(?<![0-9.,],)(1[34][0-9]{2})\\.([0-9]{1,2})\\.([0-9]{1,2})(?![0-9.]|,[.,]*[0-9]|[ ]*(?:ریال|تومان))" + TIME_TAIL),
        "ymd" to Regex("""(?<![^\n])([0-9]{2})([0-9]{2})([0-9]{2})-([0-9]{2}):([0-9]{2})(?::([0-9]{2}))?(?=\r?\n|$)"""),
        "mmdd" to Regex("(?<![0-9])([0-9]{2})([0-9]{2})[ ]*-[ ]*([0-9]{1,2}):([0-9]{2})(?![0-9:])"),
        "md" to Regex("(?<![0-9/])([0-9]{1,2})/([0-9]{1,2})(?![0-9/])" + TIME_TAIL),
    )
    val TIME = Regex("(?:(?<![0-9:])|(?<=ساعت:))([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?(?![0-9:])")

    val ACCOUNT_LABELED = Regex(
        "(?<![$LETTER])(حساب|سپرده|کارت)[ ]*[:：]?[ ]*([0-9*]+(?:[-.][0-9*]+)*)(?![0-9*,]|[.][.,]*[0-9]|[., ]*(?:ریال|تومان))",
    )
    val ACCOUNT_HEADERS = mapOf(
        "PARSIAN" to Regex("""^[ ]*([0-9]{14})[ ]*\n[ ]*مبلغ:[ ]*[0-9]+(?:,[0-9]{3})*[+-][ ]*\n[ ]*مانده:"""),
        "MEHR_IRAN" to Regex(
            """^[ ]*([0-9]{12})[ ]*\n[ ]*[0-9]{1,3}(?:,[0-9]{3})+[+-][ ]*\n""" +
                """[ ]*[0-9]{4}/[0-9]{1,2}/[0-9]{1,2}-[0-9]{2}:[0-9]{2}[ ]*\n[ ]*مانده:""",
        ),
    )
    val KESHAVARZI_CARD = Regex("""[0-9]{4}\*""")
    val ACCOUNT_REF = Regex("(?<![0-9*,.\\-])[0-9*]+(?:[-.][0-9*]+){2,}(?![0-9*,]|[.][.,]*[0-9])")
    val GROUPED_MONEY = Regex("[0-9]{1,3}([.,])[0-9]{3}(?:\\1[0-9]{3})*+")
    val SLASH_REF = Regex("(?<![0-9*])[0-9*]+(?:/[0-9*]+)+(?![0-9*])")
    val MASK_RUN = Regex("\\*{2,}")
    val LAST_WORD = Regex("([$LETTER\u200c]+)[^${LETTER}0-9]*$")

    val MONEY = Regex(
        "(?<![0-9A-Za-z.,])([+-])?([.,]*[0-9]+(?:[ ]*[.,][., ]*[0-9]+)*+" +
            "(?:[ ]*[.,]+(?=[ ]*(?:ریال|تومان)|[+-]))?)([+-](?![0-9]))?",
    )
    val UNIT_AFTER = Regex("^[ ]*(ریال|تومان)")
    val MONEY_LABEL = Regex("(?:مبلغ|مانده|موجودی|برداشت|واریز|سود|پایا|ساتنا|انتقال|خرید|کارمزد)[ :]*$")
    val EQUIVALENT = Regex("(?:معادل|برابر)[^0-9\n]{0,6}$")
    val BALANCE_LABEL = Regex("(?:مانده|موجودی)(?![$LETTER])([^0-9\n]{0,40})$")
    val CURRENT_BALANCE_FIELD = Regex(
        """(?:^|[\n؛;،|,.]|[0-9+-][ ]|(?<![${LETTER}])(?:ریال|تومان)[ ])[ ]*""" +
            """(?:مانده|موجودی)(?:[ ]*(حساب|سپرده|کارت))?(?:[ ]+شما)?[ :：]*(?:([0-9*][0-9*.-]*)[ :：]*)?\z""",
    )
    val BALANCE_OWNER_HEADING = Regex("""(?:^|\n)[ ]*(حساب|سپرده|کارت)(?![${LETTER}])[ :：]*([^\n]*)""")
    val NOT_ACCOUNT_BALANCE = Regex("کیف|بدهی|وام|تسهیلات|قسط|اعتبار")
    val FEE_LABEL = Regex("کارمزد[^0-9\n]{0,12}$")

    val FEE_FIELD = Regex(
        """(?:^|[؛;،|,.(]|(?<![${LETTER}])(?:ریال|تومان|برداشت|پرداخت)[ ])[ ]*""" +
            """(?:(معادل|برابر(?:[ ]+با)?|سقف|حداقل|حداکثر)[ ]+)?(?:(مبلغ|(?:جمع|مجموع)(?:[ ]+کل)?|کل)[ ]+)?کارمزد(?:[ ]?ها)?""" +
            """(?:[ ]+([${LETTER}][${LETTER} ]*))?\z""",
    )

    val DIRECTION_WORDS =
        Regex("بازپرداخت|واریز|نشست|دریافت|سود|عودت|برگشت|ابطال|برداشت|پرید|خرید|پرداخت|کارمزد|خودپرداز")
    val AMOUNT_FIELD = Regex(
        "(?:^|[؛;،|,.]|(?<![${LETTER}\u200c])(?:${DIRECTION_WORDS.pattern}|انتقال|به|ریال|تومان) )[ ]*مبلغ[ ]*[:：]?[ ]*$",
    )
    val INCOMING = setOf("بازپرداخت", "واریز", "نشست", "دریافت", "سود", "عودت", "برگشت", "ابطال")
    // Weaker evidence, used only when no direction word is present.
    val ROUTE_WORDS = Regex("(از|به)[ ]+(?:حساب|کارت|سپرده)")
    val TEJARAT_CARD_TRANSFER = Regex(
        """(?:^|\n)کارت:[ ]*[0-9*]{4,}[ ]*\nنوع تراکنش:[ ]*انتقال (از شتابی|به محلی)[ ]*\nمبلغ:[ ]*\z""",
    )

    val CHANNELS: List<Pair<Channel, Regex>> = listOf(
        Channel.FEE to Regex("کارمزد"),
        Channel.REFUND to Regex("ابطال|عودت|برگشت"),
        Channel.INTEREST to Regex("سود(?![$LETTER])"),
        Channel.ATM to Regex("خودپرداز"),
        Channel.POS to Regex("پایانه فروش|خرید|کارتخوان|پوز(?![$LETTER])"),
        Channel.SATNA to Regex("ساتنا"),
        Channel.PAYA to Regex("پایا(?![$LETTER])"),
        Channel.CARD_TO_CARD to Regex("کارت به کارت"),
        Channel.TRANSFER to Regex("انتقال|حواله"),
    )
}
