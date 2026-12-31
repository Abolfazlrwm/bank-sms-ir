import assert from "node:assert/strict";
import { test } from "node:test";
import { setupSampleReview } from "../src/sample-review.ts";

class Control extends EventTarget {
  value = "";
  textContent = "";
  checked = false;
  attributes = new Map();

  set href(value) { this.setAttribute("href", value); }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
}

function edit(control, value) {
  control.value = value;
  control.dispatchEvent(new Event("input"));
}

function assertUnreviewed({ review, link }) {
  assert.equal(review.checked, false);
  assert.equal(link.getAttribute("href"), null);
  assert.equal(link.getAttribute("aria-disabled"), "true");
}

function approve({ input, sender, preview, review, link }) {
  assert.equal(review.disabled, false);
  review.checked = true;
  review.dispatchEvent(new Event("change"));
  assert.equal(review.checked, true);
  assert.equal(link.getAttribute("aria-disabled"), null);
  const href = link.getAttribute("href");
  assert.ok(href, "review should enable the draft link");
  const body = new URL(href).searchParams.get("body");
  assert.ok(body, "draft is missing its issue body");
  assert.ok(body.includes(`\n${preview.textContent}\n`));
  assert.ok(body.includes(`\n${sender.value}\n`));
  assert.ok(!body.includes(input.value));
  return body;
}

function reviewedForm() {
  const ids = [
    "anon-input", "anon-sender", "anon-output", "reviewed", "anon-issue",
    "anon-copy", "anon-clear", "anon-feedback", "anon-status",
  ];
  const controls = new Map(ids.map((id) => [id, new Control()]));
  const get = (id) => {
    assert.ok(controls.has(id), id);
    return controls.get(id);
  };
  let generation = 0;
  setupSampleReview(
    get,
    (text) => `${text.replace("source", "preview")} #${++generation}`,
    (text, { sender }) => {
      assert.equal(text, get("anon-output").textContent);
      assert.equal(sender, get("anon-sender").value);
      return null;
    },
    async () => {},
  );
  const form = {
    input: get("anon-input"), sender: get("anon-sender"), preview: get("anon-output"),
    review: get("reviewed"), link: get("anon-issue"),
  };
  edit(form.input, "source A");
  edit(form.sender, "SAMPLE-A");
  assert.match(form.preview.textContent, /^preview A #/);
  assertUnreviewed(form);
  approve(form);
  return form;
}

test("editing the SMS revokes the draft until the new preview is reviewed", () => {
  const form = reviewedForm();
  const oldPreview = form.preview.textContent;
  edit(form.input, "source B");
  assertUnreviewed(form);
  assert.match(form.preview.textContent, /^preview B #/);
  const body = approve(form);
  assert.ok(!body.includes(oldPreview));
});

test("editing the sender revokes the draft without regenerating the preview", () => {
  const form = reviewedForm();
  const oldSender = form.sender.value;
  const oldPreview = form.preview.textContent;
  edit(form.sender, "SAMPLE-B");
  assertUnreviewed(form);
  assert.equal(form.preview.textContent, oldPreview);
  const body = approve(form);
  assert.ok(!body.includes(oldSender));
});
