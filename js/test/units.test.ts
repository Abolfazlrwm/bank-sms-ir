import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { anonymize, bankBySender, getBank, jalaliToGregorian, normalize, parse, senderKey } from "../src/index.js";

describe("normalize", () => {
  test("arabic letters and digits", () => assert.equal(normalize("بانك ملي ۱٬۲۰۰"), "بانک ملی 1,200"));
  test("invisible marks and spaces", () => assert.equal(normalize("a\u200fb\u00a0c\r\nd"), "ab c\nd"));
  test("zwnj kept", () => assert.equal(normalize("همراه\u200cبانک"), "همراه\u200cبانک"));
});

describe("senderKey", () => {
  for (const sender of ["+989999987641", "989999987641", "09999987641", "0999 998 7641", "00989999987641"]) {
    test(`folds ${sender}`, () => assert.equal(senderKey(sender), "9999987641"));
  }
  test("lettered header never reduced to digits", () => {
    assert.notEqual(senderKey("Tel100031"), senderKey("100031"));
    assert.equal(bankBySender("Tel100031"), null);
  });
  test("persian digits", () => assert.equal(bankBySender("۶۱۰۴"), getBank("MELLAT")));
});

describe("jalaliToGregorian", () => {
  const known: Array<[[number, number, number], [number, number, number]]> = [
    [[1399, 1, 1], [2020, 3, 20]],
    [[1399, 12, 30], [2021, 3, 20]],
    [[1403, 1, 1], [2024, 3, 20]],
    [[1404, 1, 1], [2025, 3, 21]],
    [[1405, 1, 1], [2026, 3, 21]],
    [[1405, 9, 17], [2026, 12, 8]],
  ];
  for (const [jalali, gregorian] of known) {
    test(jalali.join("/"), () => assert.deepEqual(jalaliToGregorian(...jalali), gregorian));
  }
});

describe("parse", () => {
  for (const stamp of ["1404/12/30", "04/12/30", "1404.12.30"]) {
    test(`non-leap Esfand does not roll into next year: ${stamp}`, () => {
      const result = parse(`واریز مبلغ 1,000 ریال\n${stamp}`);
      assert.equal(result?.amount, 1000);
      assert.equal(result?.date, null);
    });
  }
  test("keep leap and yearless Esfand 30", () => {
    const leap = parse("واریز مبلغ 1,000 ریال\n۱۴۰۳/۱۲/۳۰ 23:59:59");
    assert.equal(leap?.date?.gregorian, "2025-03-20");
    assert.equal(leap?.date?.second, 59);
    const partial = parse("واریز مبلغ 1,000 ریال\n12/30")?.date;
    assert.deepEqual([partial?.year, partial?.month, partial?.day], [null, 12, 30]);
  });
  test("invalid seconds do not discard a valid date", () => {
    const date = parse("واریز مبلغ 1,000 ریال\n1404/12/29 18:01:60")?.date;
    assert.equal(date?.day, 29);
    assert.deepEqual([date?.hour, date?.minute, date?.second], [null, null, null]);
    assert.equal(parse("واریز مبلغ 1,000 ریال\n18:59:99")?.date, null);
  });
  test("bank guessed from body is not verified", () => {
    const result = parse("بانک رفاه\nواریز مبلغ 8,000,000 ریال\nمانده 64,000,000 ریال");
    assert.equal(result?.bank, "REFAH");
    assert.equal(result?.senderVerified, false);
  });
  test("strict mode rejects unknown senders", () => {
    assert.equal(parse("بانک رفاه\nواریز مبلغ 8,000,000 ریال", { sender: "+989121234567" }), null);
  });
  test("loose mode accepts unknown senders", () => {
    const result = parse("بانک رفاه\nواریز مبلغ 8,000,000 ریال", { sender: "+989121234567", strict: false });
    assert.equal(result?.bank, "REFAH");
    assert.equal(result?.senderVerified, false);
  });
  test("text without money", () => assert.equal(parse("جلسه فردا ساعت 10:30"), null));
  test("emoji does not break indices", () => {
    const result = parse("🎉 واریز مبلغ 1,000 ریال 🎉\nمانده 5,000 ریال");
    assert.equal(result?.amount, 1000);
    assert.equal(result?.balance, 5000);
  });
});

describe("anonymize", () => {
  const body =
    "بلو\nمریم عزیز، 750,000,000 ریال به حساب ۱۲۳-۴۵۶ نشست.\nموجودی: 1,204,880,600 ریال\n۱۸:۳۲\n۱۴۰۵.۰۶.۱۱\nhttps://app.blubank.com/x?id=123";
  test("digits change, shape stays", () => {
    const out = anonymize(body, 7);
    assert.ok(!out.includes("750,000,000"));
    assert.equal(out.split("\n").length, body.split("\n").length);
    assert.equal(out.split(",").length, body.split(",").length);
  });
  test("names, links, dates", () => {
    const out = anonymize(body, 7);
    assert.ok(!out.includes("مریم") && out.includes("کاربر عزیز"));
    assert.ok(out.includes("https://app.blubank.com/…") && !out.includes("id=123"));
    assert.ok(out.includes("۱۸:۳۲") && out.includes("۱۴۰۵.۰۶.۱۱"));
    assert.equal(anonymize("ساعت:۱۸:۳۲", 7), "ساعت:۱۸:۳۲");
  });
  test("anonymized message parses the same way", () => {
    const original = parse(body, { sender: "0999 998 7641" });
    const masked = parse(anonymize(body, 1), { sender: "0999 998 7641" });
    assert.deepEqual(
      [masked?.kind, masked?.direction, masked?.channel, masked?.date],
      [original?.kind, original?.direction, original?.channel, original?.date],
    );
  });
  test("seeded output is reproducible", () => assert.equal(anonymize(body, 3), anonymize(body, 3)));
});
