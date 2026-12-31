// Every pattern mirrors python/src/bank_sms_ir/engine.py one-to-one.

export const LETTER = "A-Za-z\u0621-\u064a\u0671-\u06d3\u06fa-\u06ff";

// «رمز» must be a whole word: it also hides inside «کارمزد» (fee).
export const REJECT = new RegExp(
  `(?<![${LETTER}])رمز(?![${LETTER}])|یکبار مصرف|یک بار مصرف|کد تایید|کد تأیید|در حال بررسی|در انتظار`,
);

export const URL = /https?:\/\/\S+/g;
const TIME_TAIL = String.raw`(?:[ ]*[-_]?[ ]*([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?(?![0-9:]))?`;
export const DATE_PATTERNS: ReadonlyArray<readonly ["ymd" | "mmdd" | "md", RegExp]> = [
  ["ymd", new RegExp(String.raw`(?<![0-9/])([0-9]{4}|[0-9]{2})/([0-9]{1,2})/([0-9]{1,2})(?![0-9/])` + TIME_TAIL, "g")],
  ["ymd", new RegExp(String.raw`(?<![0-9.])(?<![0-9.,],)(1[34][0-9]{2})\.([0-9]{1,2})\.([0-9]{1,2})(?![0-9.]|,[.,]*[0-9]|[ ]*(?:ریال|تومان))` + TIME_TAIL, "g")],
  ["ymd", /(?<![^\n])([0-9]{2})([0-9]{2})([0-9]{2})-([0-9]{2}):([0-9]{2})(?::([0-9]{2}))?(?=\r?\n|$)/g],
  ["mmdd", /(?<![0-9])([0-9]{2})([0-9]{2})[ ]*-[ ]*([0-9]{1,2}):([0-9]{2})(?![0-9:])/g],
  ["md", new RegExp(String.raw`(?<![0-9/])([0-9]{1,2})/([0-9]{1,2})(?![0-9/])` + TIME_TAIL, "g")],
];
export const TIME = /(?:(?<![0-9:])|(?<=ساعت:))([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?(?![0-9:])/g;

export const ACCOUNT_LABELED = new RegExp(
  `(?<![${LETTER}])(حساب|سپرده|کارت)[ ]*[:：]?[ ]*([0-9*]+(?:[-.][0-9*]+)*)(?![0-9*,]|[.][.,]*[0-9]|[., ]*(?:ریال|تومان))`,
  "dg",
);
export const ACCOUNT_HEADERS = new Map([
  ["PARSIAN", /^[ ]*([0-9]{14})[ ]*\n[ ]*مبلغ:[ ]*[0-9]+(?:,[0-9]{3})*[+-][ ]*\n[ ]*مانده:/d],
  ["MEHR_IRAN", new RegExp(
    String.raw`^[ ]*([0-9]{12})[ ]*\n[ ]*[0-9]{1,3}(?:,[0-9]{3})+[+-][ ]*\n` +
    String.raw`[ ]*[0-9]{4}/[0-9]{1,2}/[0-9]{1,2}-[0-9]{2}:[0-9]{2}[ ]*\n[ ]*مانده:`,
    "d",
  )],
]);
export const KESHAVARZI_CARD = /^[0-9]{4}\*$/;
export const ACCOUNT_REF = /(?<![0-9*,.\-])[0-9*]+(?:[-.][0-9*]+){2,}(?![0-9*,]|[.][.,]*[0-9])/g;
export const GROUPED_MONEY = /^[0-9]{1,3}([.,])[0-9]{3}(?:\1[0-9]{3})*$/;
export const SLASH_REF = /(?<![0-9*])[0-9*]+(?:\/[0-9*]+)+(?![0-9*])/g;
export const MASK_RUN = /\*{2,}/g;
export const LAST_WORD = new RegExp(`([${LETTER}\u200c]+)[^${LETTER}0-9]*$`);

export const MONEY =
  /(?<![0-9A-Za-z.,])([+-])?([.,]*[0-9]+(?:[ ]*[.,][., ]*[0-9]+)*(?:[ ]*[.,]+(?=[ ]*(?:ریال|تومان)|[+-]))?)([+-](?![0-9]))?/g;
export const UNIT_AFTER = /^[ ]*(ریال|تومان)/;
export const MONEY_LABEL = /(?:مبلغ|مانده|موجودی|برداشت|واریز|سود|پایا|ساتنا|انتقال|خرید|کارمزد)[ :]*$/;
export const EQUIVALENT = /(?:معادل|برابر)[^0-9\n]{0,6}$/;
export const BALANCE_LABEL = new RegExp(`(?:مانده|موجودی)(?![${LETTER}])([^0-9\n]{0,40})$`);
export const CURRENT_BALANCE_FIELD = new RegExp(
  String.raw`(?:^|[\n؛;،|,.]|[0-9+-][ ]|(?<![${LETTER}])(?:ریال|تومان)[ ])[ ]*` +
    String.raw`(?:مانده|موجودی)(?:[ ]*(حساب|سپرده|کارت))?(?:[ ]+شما)?[ :：]*(?:([0-9*][0-9*.-]*)[ :：]*)?$`,
);
export const BALANCE_OWNER_HEADING = new RegExp(String.raw`(?:^|\n)[ ]*(حساب|سپرده|کارت)(?![${LETTER}])[ :：]*([^\n]*)`, "g");
export const NOT_ACCOUNT_BALANCE = /کیف|بدهی|وام|تسهیلات|قسط|اعتبار/;
export const FEE_LABEL = /کارمزد[^0-9\n]{0,12}$/;

export const FEE_FIELD = new RegExp(
  String.raw`(?:^|[؛;،|,.(]|(?<![${LETTER}])(?:ریال|تومان|برداشت|پرداخت)[ ])[ ]*` +
    String.raw`(?:(معادل|برابر(?:[ ]+با)?|سقف|حداقل|حداکثر)[ ]+)?(?:(مبلغ|(?:جمع|مجموع)(?:[ ]+کل)?|کل)[ ]+)?کارمزد(?:[ ]?ها)?` +
    String.raw`(?:[ ]+([${LETTER}][${LETTER} ]*))?$`,
);

export const DIRECTION_WORDS =
  /بازپرداخت|واریز|نشست|دریافت|سود|عودت|برگشت|ابطال|برداشت|پرید|خرید|پرداخت|کارمزد|خودپرداز/g;
export const AMOUNT_FIELD = new RegExp(
  `(?:^|[؛;،|,.]|(?<![${LETTER}\u200c])(?:${DIRECTION_WORDS.source}|انتقال|به|ریال|تومان) )[ ]*مبلغ[ ]*[:：]?[ ]*$`,
);
export const INCOMING = new Set(["بازپرداخت", "واریز", "نشست", "دریافت", "سود", "عودت", "برگشت", "ابطال"]);
// Weaker evidence, used only when no direction word is present.
export const ROUTE_WORDS = /(از|به)[ ]+(?:حساب|کارت|سپرده)/;
export const TEJARAT_CARD_TRANSFER =
  /(?:^|\n)کارت:[ ]*[0-9*]{4,}[ ]*\nنوع تراکنش:[ ]*انتقال (از شتابی|به محلی)[ ]*\nمبلغ:[ ]*$/;

export const CHANNELS: ReadonlyArray<readonly [string, RegExp]> = [
  ["fee", /کارمزد/],
  ["refund", /ابطال|عودت|برگشت/],
  ["interest", new RegExp(`سود(?![${LETTER}])`)],
  ["atm", /خودپرداز/],
  ["pos", new RegExp(`پایانه فروش|خرید|کارتخوان|پوز(?![${LETTER}])`)],
  ["satna", /ساتنا/],
  ["paya", new RegExp(`پایا(?![${LETTER}])`)],
  ["card_to_card", /کارت به کارت/],
  ["transfer", /انتقال|حواله/],
];
