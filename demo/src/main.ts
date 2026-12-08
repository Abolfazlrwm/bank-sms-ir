import { anonymize, banks, parse, type ParsedSms, VERSION } from "bank-sms-ir";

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

function toman(rial: number | null): string {
  return rial === null ? "—" : `${fa.format(Math.round(rial / 10))} تومان`;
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
        <div class="big">⛔ تراکنش نیست</div>
        <p>این پیام رد شد: یا رمز یکبار مصرف / تبلیغ / انتقالِ در حال بررسی است، یا فرستنده در حالت سخت‌گیرانه ناشناس است.</p>
      </div>`;
    return;
  }
  const isIn = result.direction === "in";
  const headline =
    result.kind === "balance"
      ? `<div class="big neutral">موجودی: ${toman(result.balance)}</div>`
      : `<div class="big ${isIn ? "in" : "out"}">${isIn ? "＋" : "−"} ${toman(result.amount)}</div>`;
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
      <dt>مبلغ (ریال)</dt><dd>${result.amount === null ? "—" : fa.format(result.amount)}</dd>
      <dt>مانده</dt><dd>${toman(result.balance)}</dd>
      <dt>کارمزد</dt><dd>${toman(result.fee)}</dd>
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
  const container = $<HTMLDivElement>("#samples");
  const seen = new Set<string>();
  const picks = corpus.filter((item) => {
    const key = item.id.split("-")[0] ?? item.id;
    if (item.id.startsWith("shape") || item.id.startsWith("rejected") || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const rejected = corpus.find((item) => item.id === "rejected-dynamic-password-with-amount");
  for (const item of [...picks, ...(rejected ? [rejected] : [])]) {
    const button = document.createElement("button");
    button.className = "chip";
    const bank = banks().find((b) => b.senders.includes(item.sender));
    button.textContent = item.id.startsWith("pos-")
      ? "خرید با نام فروشگاه"
      : item.id.startsWith("rejected") ? "رمز پویا (رد می‌شود)" : (bank?.fa ?? item.id);
    button.addEventListener("click", () => {
      smsInput.value = item.body.join("\n");
      senderInput.value = item.sender;
      render();
    });
    container.append(button);
  }
  const datalist = $<HTMLDataListElement>("#senders");
  for (const bank of banks()) {
    for (const sender of bank.senders) {
      const option = document.createElement("option");
      option.value = sender;
      option.label = bank.fa;
      datalist.append(option);
    }
  }
  const first = picks[0];
  if (first) {
    smsInput.value = first.body.join("\n");
    senderInput.value = first.sender;
  }
}

function setupTabs(): void {
  for (const tab of document.querySelectorAll<HTMLButtonElement>(".tab")) {
    tab.addEventListener("click", () => {
      for (const other of document.querySelectorAll(".tab")) other.classList.toggle("active", other === tab);
      $("#tab-parse").classList.toggle("hidden", tab.dataset.tab !== "parse");
      $("#tab-anon").classList.toggle("hidden", tab.dataset.tab !== "anon");
    });
  }
}

function setupAnonymizer(): void {
  const input = $<HTMLTextAreaElement>("#anon-input");
  const sender = $<HTMLInputElement>("#anon-sender");
  const output = $<HTMLPreElement>("#anon-output");
  const issue = $<HTMLAnchorElement>("#anon-issue");
  const update = (): void => {
    const masked = anonymize(input.value);
    output.textContent = masked;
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
    issue.classList.toggle("disabled", !input.value.trim());
  };
  input.addEventListener("input", update);
  sender.addEventListener("input", update);
  $<HTMLButtonElement>("#anon-copy").addEventListener("click", () => {
    void navigator.clipboard.writeText(output.textContent ?? "");
  });
  update();
}

$("#bank-count").textContent = `🏦 ${fa.format(banks().length)} بانک و مؤسسه · ${fa.format(corpus.length)} نمونه‌ی تست`;
$("#version").textContent = `v${VERSION}`;
setupSamples();
setupTabs();
setupAnonymizer();
for (const element of [smsInput, senderInput, strictInput]) element.addEventListener("input", render);
render();
