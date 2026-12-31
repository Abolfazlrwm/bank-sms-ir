import assert from "node:assert/strict";
import { test } from "node:test";
import { dateText, money, moneyParts, nextTab } from "../src/presentation.ts";

test("preserves the final rial in the Saman deposit fixture", () => {
  assert.equal(money(905330214, "toman"), "۹۰٬۵۳۳٬۰۲۱٫۴ تومان");
  assert.equal(money(905330214, "rial"), "۹۰۵٬۳۳۰٬۲۱۴ ریال");
});

test("preserves whole units, sub-toman amounts and negative fractions", () => {
  assert.equal(money(90000, "toman"), "۹٬۰۰۰ تومان");
  assert.equal(money(1, "toman"), "۰٫۱ تومان");
  assert.equal(money(-4, "toman"), "−۰٫۴ تومان");
  assert.equal(money(19, "toman"), "۱٫۹ تومان");
});

test("a missing balance is not a zero balance", () => {
  for (const unit of ["rial", "toman"]) assert.equal(money(null, unit), "—");
  assert.equal(money(0, "toman"), "۰ تومان");
});

test("no additional floating-point rounding or false precision", () => {
  assert.equal(money(Number.MAX_SAFE_INTEGER, "toman"), "۹۰۰٬۷۱۹٬۹۲۵٬۴۷۴٬۰۹۹٫۱ تومان");
  assert.match(money(Number.MAX_SAFE_INTEGER + 1, "rial"), /خارج از محدوده/);
});

test("tab movement follows visual direction and wraps", () => {
  assert.equal(nextTab("ArrowLeft", 0, 3, true), 1);
  assert.equal(nextTab("ArrowRight", 0, 3, true), 2);
  assert.equal(nextTab("ArrowRight", 0, 3, false), 1);
  assert.equal(nextTab("End", 0, 3, true), 2);
  assert.equal(nextTab("Home", 2, 3, true), 0);
  assert.equal(nextTab("Tab", 1, 3, true), null);
});

const date = {
  raw: "1405/6/9-00:03:00", year: 1405, month: 6, day: 9,
  hour: 0, minute: 3, second: 0, gregorian: "2026-08-31",
};

test("the date label does not invent a year, a time or seconds", () => {
  assert.equal(dateText(date), "۹ شهریور ۱۴۰۵، ۰۰:۰۳:۰۰");
  assert.equal(dateText({ ...date, year: null, gregorian: null, second: null }), "۹ شهریور، ۰۰:۰۳");
  assert.equal(dateText({ ...date, hour: null, minute: null, second: null }), "۹ شهریور ۱۴۰۵");
  assert.equal(dateText({ ...date, year: null, month: null, day: null, gregorian: null }), "۰۰:۰۳:۰۰");
});

test("the sign stays with the amount when the unit is rendered separately in RTL", () => {
  assert.deepEqual(moneyParts(-1750001, "toman"), ["−۱۷۵٬۰۰۰٫۱", "تومان"]);
  assert.deepEqual(moneyParts(0, "rial"), ["۰", "ریال"]);
  assert.deepEqual(moneyParts(null, "toman"), ["—", ""]);
});
