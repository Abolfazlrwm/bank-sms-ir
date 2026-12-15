import assert from "node:assert/strict";
import { test } from "node:test";
import { money, nextTab } from "../src/presentation.ts";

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
