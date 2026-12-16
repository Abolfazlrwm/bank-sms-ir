import { anonymize, bankBySender, banks, parse, type ParsedSms, VERSION } from "bank-sms-ir";
import { money, nextTab, type DisplayUnit } from "./presentation";

import "./style.css";

interface CorpusCase {
  id: string;
  sender: string;
  body: string[];
  expect: unknown;
}

const corpusFiles = import.meta.glob<{ cases: CorpusCase[] }>("../../spec/corpus/*.json", {
  eager: true,
  import: "default",
});
const corpus = Object.values(corpusFiles).flatMap((file) => file.cases);

const $ = <T extends HTMLElement>(selector: string): T => document.querySelector(selector) as T;
const smsInput = $<HTMLTextAreaElement>("#sms");
const senderInput = $<HTMLInputElement>("#sender");
const strictInput = $<HTMLInputElement>("#strict");
const summary = $<HTMLDivElement>("#summary");
const jsonOutput = $<HTMLPreElement>("#json");

const fa = new Intl.NumberFormat("fa-IR");
const PERSIAN_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
const CHANNEL_FA: Record<string, string> = {
  fee: "کارمزد",
  refund: "برگشت / ابطال",
  interest: "سود",
  atm: "خودپرداز",
  pos: "خرید با کارت",
  satna: "ساتنا",
  paya: "پایا",
  card_to_card: "کارت به کارت",
  transfer: "انتقال",
  unknown: "—",
};
const UNIT_FA: Record<string, string> = { rial: "ریال", toman: "تومان", none: "بدون واحد (ریال فرض شد)" };

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch);

const unitInput = $<HTMLSelectElement>("#unit");
const sampleSelect = $<HTMLSelectElement>("#sample-bank");
const copyJson = $<HTMLButtonElement>("#copy-json");

async function copyText(output: HTMLElement, feedback: HTMLElement): Promise<void> {
  const text = output.textContent;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    if (output.textContent === text) feedback.textContent = "کپی شد.";
  } catch {
    if (output.textContent === text) feedback.textContent = "کپی ممکن نشد؛ متن را انتخاب و دستی کپی کنید.";
  }
}

function dateText(result: ParsedSms): string {
  const d = result.date;
  if (!d) return "—";
  const parts: string[] = [];
  if (d.month !== null && d.day !== null) {
    parts.push(`${fa.format(d.day)} ${PERSIAN_MONTHS[d.month - 1] ?? ""}${d.year !== null ? ` ${fa.format(d.year).replace(/٬/g, "")}` : ""}`);
  }
  if (d.hour !== null && d.minute !== null) {
    parts.push(`ساعت ${fa.format(d.hour).padStart(2, "۰")}:${fa.format(d.minute).padStart(2, "۰")}`);
  }
  if (d.gregorian) parts.push(`<span dir="ltr" class="muted">${d.gregorian}</span>`);
  return parts.join(" · ");
}

function accountText(ref: ParsedSms["account"]): string {
  if (!ref) return "—";
  return `${ref.kind === "card" ? "کارت" : "حساب"} <span dir="ltr">…${escapeHtml(ref.last4)}</span>`;
}

function render(): void {
  const text = smsInput.value;
  const unit: DisplayUnit = unitInput.value === "rial" ? "rial" : "toman";
  $("#json-feedback").textContent = "";
  copyJson.disabled = !text.trim();
  if (!text.trim()) {
    summary.innerHTML = `<div class="empty">یک نمونه انتخاب کنید یا پیامک خودتان را بچسبانید.</div>`;
    jsonOutput.textContent = "";
    return;
  }
  const started = performance.now();
  const result = parse(text, { sender: senderInput.value || null, strict: strictInput.checked });
  const elapsed = performance.now() - started;
  jsonOutput.textContent = JSON.stringify(result, null, 2);
  if (!result) {
    summary.innerHTML = `
      <div class="rejected">
        <div class="big">پیام شناسایی نشد</div>
        <p>${strictInput.checked && senderInput.value.trim() && !bankBySender(senderInput.value)
          ? "این فرستنده در فهرست بانک‌ها نیست. مقدار فرستنده را با نمونهٔ بانک مقایسه کنید."
          : "تراکنش یا موجودی معتبری پیدا نشد. یکی از نمونه‌های بالا را امتحان کنید."}</p>
      </div>`;
    return;
  }
  const isIn = result.direction === "in";
  const headline =
    result.kind === "balance"
      ? `<div class="big neutral">موجودی: ${money(result.balance, unit)}</div>`
      : `<div class="big ${isIn ? "in" : "out"}">${isIn ? "＋" : "−"} ${money(result.amount, unit)}</div>`;
  const verified = result.senderVerified
    ? `<span class="badge ok">✔ فرستنده تأییدشده</span>`
    : `<span class="badge warn">فرستنده تأیید نشده</span>`;
  summary.innerHTML = `
    <div class="head">
      <span class="bank">${escapeHtml(result.bankName ?? "بانک نامشخص")}</span>
      ${verified}
      <span class="badge">${result.kind === "balance" ? "اعلام موجودی" : isIn ? "واریز" : "برداشت"}</span>
    </div>
    ${headline}
    <dl>
      <dt>مبلغ پایه</dt><dd>${money(result.amount, "rial")}</dd>
      <dt>مانده</dt><dd>${money(result.balance, unit)}</dd>
      <dt>کارمزد</dt><dd>${money(result.fee, unit)}</dd>
      <dt>نوع</dt><dd>${CHANNEL_FA[result.channel] ?? result.channel}</dd>
      <dt>حساب شما</dt><dd>${accountText(result.account)}</dd>
      <dt>طرف مقابل</dt><dd>${accountText(result.counterparty)}</dd>
      ${result.merchant ? `<dt>پذیرنده</dt><dd>${escapeHtml(result.merchant)}</dd>` : ""}
      ${result.terminalId ? `<dt>شمارهٔ پایانه</dt><dd dir="ltr">${escapeHtml(result.terminalId)}</dd>` : ""}
      <dt>زمان</dt><dd>${dateText(result)}</dd>
      <dt>واحد چاپ‌شده</dt><dd>${UNIT_FA[result.unit] ?? result.unit}</dd>
    </dl>
    <div class="timing" dir="ltr">parsed in ${elapsed.toFixed(2)} ms · in your browser</div>`;
}

function setupSamples(): void {
  const byId = new Map(corpus.map((item) => [item.id, item]));
  const featured: Record<string, string> = {
    "saman-deposit": "واریز",
    "blu-withdrawal": "برداشت",
    "pos-name-and-terminal": "خرید از فروشگاه",
    "shape-balance-only": "فقط موجودی",
    "rejected-dynamic-password-with-amount": "پیام ردشده",
  };
  const chips = new Map<string, HTMLButtonElement>();
  const highlight = (id: string) => {
    for (const [key, button] of chips) button.setAttribute("aria-pressed", String(key === id));
  };
  const load = (id: string): void => {
    const sample = byId.get(id);
    if (!sample) return;
    smsInput.value = sample.body.join("\n");
    senderInput.value = sample.sender;
    sampleSelect.value = Array.from(sampleSelect.options).some((option) => option.value === id) ? id : "";
    highlight(id);
    render();
  };
  for (const [id, label] of Object.entries(featured)) {
    if (!byId.has(id)) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.textContent = label;
    button.addEventListener("click", () => load(id));
    $("#samples").append(button);
    chips.set(id, button);
  }
  const datalist = $<HTMLDataListElement>("#senders");
  for (const bank of banks()) {
    const sample = corpus.find((item) => item.expect && bankBySender(item.sender)?.id === bank.id);
    if (sample) sampleSelect.add(new Option(bank.fa, sample.id));
    for (const sender of bank.senders) {
      const option = document.createElement("option");
      option.value = sender;
      option.label = bank.fa;
      datalist.append(option);
    }
  }
  sampleSelect.addEventListener("change", () => load(sampleSelect.value));
  const resetSample = (): void => {
    sampleSelect.value = "";
    highlight("");
  };
  for (const input of [smsInput, senderInput]) input.addEventListener("input", resetSample);
  $("#clear").addEventListener("click", () => {
    smsInput.value = "";
    senderInput.value = "";
    resetSample();
    render();
    smsInput.focus();
  });
  load("saman-deposit");
}

function setupTabs(): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>(".tab"));
  const activate = (next: HTMLButtonElement): void => {
    for (const tab of tabs) {
      const chosen = tab === next;
      tab.classList.toggle("active", chosen);
      tab.setAttribute("aria-selected", String(chosen));
      tab.tabIndex = chosen ? 0 : -1;
      $(`#tab-${tab.dataset.tab}`).hidden = !chosen;
    }
  };
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activate(tab));
    tab.addEventListener("keydown", (event) => {
      const to = nextTab(event.key, index, tabs.length, getComputedStyle(tab).direction === "rtl");
      if (to === null) return;
      event.preventDefault();
      activate(tabs[to]);
      tabs[to].focus();
    });
  });
}

function setupAnonymizer(): void {
  const input = $<HTMLTextAreaElement>("#anon-input");
  const sender = $<HTMLInputElement>("#anon-sender");
  const output = $<HTMLPreElement>("#anon-output");
  const issue = $<HTMLAnchorElement>("#anon-issue");
  const copy = $<HTMLButtonElement>("#anon-copy");
  const reviewed = $<HTMLInputElement>("#reviewed");
  const invalidate = (): void => {
    issue.removeAttribute("href");
    issue.setAttribute("aria-disabled", "true");
    issue.classList.add("disabled");
    reviewed.checked = false;
    reviewed.disabled = copy.disabled = !input.value.trim();
    $("#anon-feedback").textContent = "";
  };
  const update = (): void => {
    invalidate();
    const masked = anonymize(input.value);
    output.textContent = masked;
  };
  reviewed.addEventListener("change", () => {
    if (!reviewed.checked || !input.value.trim()) {
      invalidate();
      return;
    }
    const masked = output.textContent ?? "";
    const guess = parse(masked, { sender: sender.value || null, strict: false });
    const body = [
      "### Sender / فرستنده",
      "```",
      sender.value || "(unknown)",
      "```",
      "### Anonymized SMS / پیامک ناشناس‌شده",
      "```",
      masked,
      "```",
      "### Current parser output",
      "```json",
      JSON.stringify(guess, null, 2),
      "```",
      "### What is wrong? / چه چیزی اشتباه است؟",
      "",
    ].join("\n");
    const params = new URLSearchParams({
      title: `[sample] ${guess?.bankName ?? "new bank SMS"}`,
      labels: "bank-sample",
      body,
    });
    issue.href = `https://github.com/Abolfazlrwm/bank-sms-ir/issues/new?${params}`;
    issue.removeAttribute("aria-disabled");
    issue.classList.remove("disabled");
  });
  input.addEventListener("input", update);
  sender.addEventListener("input", invalidate);
  copy.addEventListener("click", () => void copyText(output, $("#anon-feedback")));
  update();
}

$("#bank-count").textContent = `🏦 ${fa.format(banks().length)} بانک و مؤسسه · ${fa.format(corpus.length)} نمونه‌ی تست`;
$("#version").textContent = `v${VERSION}`;
setupSamples();
setupTabs();
setupAnonymizer();
copyJson.addEventListener("click", () => void copyText(jsonOutput, $("#json-feedback")));
for (const element of [smsInput, senderInput, strictInput, unitInput]) element.addEventListener("input", render);
render();
