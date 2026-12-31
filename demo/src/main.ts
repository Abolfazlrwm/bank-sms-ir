import { anonymize, bankBySender, banks, parse, type ParsedSms, VERSION } from "bank-sms-ir";
import { dateText, money, moneyParts, nextTab, type DisplayUnit } from "./presentation";
import "./style.css";

interface Sample {
  id: string;
  sender: string;
  body: string[];
  source: "observed-shape" | "variation";
  expect: Pick<ParsedSms, "bank" | "senderVerified"> | null;
}

const files = import.meta.glob<{ cases: Sample[] }>("../../spec/corpus/*.json", {
  eager: true,
  import: "default",
});
const samples = Object.values(files).flatMap((file) => file.cases);
const fa = new Intl.NumberFormat("fa-IR");
const channels: Record<ParsedSms["channel"], string> = {
  fee: "کارمزد",
  refund: "برگشت یا ابطال",
  interest: "سود",
  atm: "خودپرداز",
  pos: "خرید با کارت",
  satna: "ساتنا",
  paya: "پایا",
  card_to_card: "کارت به کارت",
  transfer: "انتقال",
  unknown: "",
};
const units = { rial: "ریال", toman: "تومان", none: "ذکر نشده؛ ریال فرض شد" };

const get = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const sms = get<HTMLTextAreaElement>("sms");
const sender = get<HTMLInputElement>("sender");
const strict = get<HTMLInputElement>("strict");
const examples = get<HTMLSelectElement>("sample-bank");
const unitControl = get<HTMLFieldSetElement>("unit");
const raw = get<HTMLDetailsElement>("raw");
const json = get("json");
const copyJson = get<HTMLButtonElement>("copy-json");

async function copyText(output: HTMLElement, feedback: HTMLElement): Promise<void> {
  const value = output.textContent;
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    if (output.textContent === value) feedback.textContent = "کپی شد.";
  } catch {
    if (output.textContent !== value) return;
    output.focus();
    window.getSelection()?.selectAllChildren(output);
    feedback.textContent = "کپی خودکار ممکن نشد. متن را دستی کپی کنید.";
  }
}

function ltr(text: string): HTMLElement {
  const part = document.createElement("bdi");
  part.dir = "ltr";
  part.textContent = text;
  return part;
}

function price(value: number | null, unit: DisplayUnit): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const [digits, label] = moneyParts(value, unit);
  if (label) fragment.append(ltr(digits), ` ${label}`);
  else fragment.append(digits);
  return fragment;
}

function account(ref: NonNullable<ParsedSms["account"]>): string {
  const kind = ref.kind === "card" ? "کارت" : "حساب";
  if (/^\*+$/.test(ref.last4)) return `${kind} با شمارهٔ پوشیده`;
  return `${kind} منتهی به ${ref.last4}`;
}

let announceTimer: number;
function announce(text: string): void {
  window.clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => {
    get("announcement").textContent = text;
  }, 350);
}

function showSummary(tx: ParsedSms): void {
  const unit: DisplayUnit = unitControl.querySelector('[value="rial"]:checked') ? "rial" : "toman";
  const balanceOnly = tx.kind === "balance";
  const label = balanceOnly ? "اعلام موجودی" : tx.direction === "in" ? "واریز" : "برداشت";
  const value = balanceOnly ? tx.balance : tx.amount;
  get("kind").textContent = label;
  get("bank").textContent = tx.bankName ?? "بانک نامشخص";
  get("amount").replaceChildren(price(value, unit));
  get("summary").dataset.direction = tx.direction ?? "balance";

  const details = get("facts");
  details.replaceChildren();
  const field = (title: string, ...parts: (string | Node)[]) => {
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = title;
    description.append(...parts);
    details.append(term, description);
  };
  if (!balanceOnly) field("مانده", tx.balance === null ? "نامشخص" : price(tx.balance, unit));
  if (tx.fee !== null) field("کارمزد", price(tx.fee, unit));
  if (channels[tx.channel]) field("نوع تراکنش", channels[tx.channel]);
  if (tx.account) field("حساب شما", account(tx.account));
  if (tx.counterparty) field("طرف مقابل", account(tx.counterparty));
  if (tx.merchant) field("پذیرنده", tx.merchant);
  if (tx.terminalId) field("شمارهٔ پایانه", ltr(tx.terminalId));
  if (tx.date) {
    const date = dateText(tx.date);
    if (tx.date.gregorian) {
      const iso = ltr(tx.date.gregorian);
      iso.className = "gregorian";
      field("زمان", date, " ", iso);
    } else {
      field("زمان", date);
    }
  }
  field("واحد پیامک", units[tx.unit]);
  field("فرستنده", tx.senderVerified ? "مطابق فهرست کتابخانه" : sender.value.trim() ? "ناشناس" : "وارد نشده");
  get("trust").textContent = tx.senderVerified
    ? "تطابق شناسهٔ فرستنده، پرداخت را ثابت نمی‌کند."
    : "تحلیل فقط بر اساس متن است. این پیام مدرک پرداخت نیست.";
  announce(`${label}، ${tx.bankName ?? "بانک نامشخص"}، ${money(value, unit)}`);
}

let current: ParsedSms | null = null;

function showJson(): void {
  json.replaceChildren();
  if (!current || !raw.open) return;
  const parts = JSON.stringify(current, null, 2).split(/^( +"\w+":)/m);
  parts.forEach((part, index) => {
    if (index % 2 === 0) {
      json.append(part);
    } else {
      const key = document.createElement("span");
      key.textContent = part;
      json.append(key);
    }
  });
}

function analyze(): void {
  const hasText = Boolean(sms.value.trim());
  const id = sender.value.trim();
  const invalidSender = Boolean(strict.checked && id && !bankBySender(id));
  sender.setAttribute("aria-invalid", String(invalidSender));
  get("sender-hint").hidden = !invalidSender;
  get("sender-hint").textContent = invalidSender ? "این شناسه در فهرست فرستندگان بانک‌ها نیست." : "";
  current = hasText ? parse(sms.value, { sender: id || null, strict: strict.checked }) : null;
  get("summary").hidden = !current;
  get("notice").hidden = Boolean(current);
  unitControl.hidden = !current;
  raw.hidden = !current;
  get("null-result").hidden = !hasText || Boolean(current);
  copyJson.disabled = !current;
  get("json-feedback").textContent = "";
  showJson();
  if (current) {
    showSummary(current);
    return;
  }

  for (const id of ["kind", "bank", "amount", "facts", "trust", "announcement"]) get(id).replaceChildren();
  delete get("summary").dataset.direction;
  let title = "منتظر متن پیامک";
  let hint = "یک پیامک وارد کنید یا از فهرست نمونه‌ها انتخاب کنید.";
  if (hasText && invalidSender) {
    title = "فرستنده شناخته نشد";
    hint = "شناسه را اصلاح کنید یا برای تحلیل از روی متن، کادر فرستنده را خالی بگذارید.";
  } else if (hasText) {
    title = "تراکنش یا مانده‌ای پیدا نشد";
    hint = "متن کامل را بررسی کنید. پیام رمز یک‌بارمصرف و انتقال در انتظار، تراکنش انجام‌شده نیستند.";
  }
  get("notice-title").textContent = title;
  get("notice-body").textContent = hint;
  announce(`${title}. ${hint}`);
}

function setupExamples(): void {
  const byId = new Map(samples.map((sample) => [sample.id, sample]));
  const featured = {
    "blu-deposit": "واریز · بلو بانک",
    "blu-withdrawal": "برداشت · بلو بانک",
    "pos-name-and-terminal": "خرید از فروشگاه",
    "shape-balance-only": "اعلام موجودی",
    "rejected-dynamic-password-with-amount": "پیام ردشده",
  };
  for (const [id, label] of Object.entries(featured)) {
    if (byId.has(id)) get("featured").append(new Option(label, id));
  }
  const senders = get("senders");
  for (const bank of [...banks()].sort((a, b) => a.fa.localeCompare(b.fa, "fa"))) {
    const candidates = samples.filter((s) => s.expect?.senderVerified && s.expect.bank === bank.id);
    const sample = candidates.find((s) => s.source === "observed-shape") ?? candidates[0];
    if (sample) {
      const label = sample.source === "variation" ? `${bank.fa} (آزمایشی)` : bank.fa;
      get("by-bank").append(new Option(label, sample.id));
    }
    for (const id of bank.senders) {
      const option = new Option(bank.fa, id);
      option.label = bank.fa;
      senders.append(option);
    }
  }

  const smsHint = get("sms-hint");
  const defaultHint = smsHint.textContent;
  let sampleText = false;
  let sampleSender = false;
  const load = () => {
    const sample = byId.get(examples.value);
    sampleText = Boolean(sample);
    sampleSender = Boolean(sample);
    sms.value = sample?.body.join("\n") ?? "";
    sender.value = sample?.sender ?? "";
    smsHint.textContent = sample ? "با ویرایش، فرستندهٔ نمونه پاک می‌شود." : defaultHint;
    analyze();
  };
  const detach = () => {
    examples.value = "";
    sampleSender = false;
    smsHint.textContent = defaultHint;
    analyze();
  };
  sms.addEventListener("paste", () => {
    if (sampleText && sms.selectionStart === sms.selectionEnd) sms.select();
  });
  sms.addEventListener("input", () => {
    if (sampleSender) sender.value = "";
    sampleText = false;
    detach();
  });
  sender.addEventListener("input", detach);
  examples.addEventListener("change", load);
  get("clear").addEventListener("click", () => {
    examples.value = "";
    load();
    sms.focus();
  });
  examples.value = "blu-deposit";
  load();
}

function setupTabs(list: HTMLElement): void {
  const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const activate = (next: HTMLButtonElement) => {
    for (const tab of tabs) {
      const chosen = tab === next;
      tab.setAttribute("aria-selected", String(chosen));
      tab.tabIndex = chosen ? 0 : -1;
      get(tab.getAttribute("aria-controls")!).hidden = !chosen;
    }
  };
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activate(tab));
    tab.addEventListener("keydown", (event) => {
      const to = nextTab(event.key, index, tabs.length, getComputedStyle(list).direction === "rtl");
      if (to === null) return;
      event.preventDefault();
      activate(tabs[to]);
      tabs[to].focus();
    });
  });
}

function setupAnonymizer(): void {
  const input = get<HTMLTextAreaElement>("anon-input");
  const publicSender = get<HTMLInputElement>("anon-sender");
  const output = get("anon-output");
  const issue = get<HTMLAnchorElement>("anon-issue");
  const copy = get<HTMLButtonElement>("anon-copy");
  const reviewed = get<HTMLInputElement>("reviewed");
  const invalidate = () => {
    issue.removeAttribute("href");
    issue.setAttribute("aria-disabled", "true");
    reviewed.checked = false;
    reviewed.disabled = !input.value.trim();
    copy.disabled = reviewed.disabled;
    get("anon-feedback").textContent = "";
  };
  const update = () => {
    invalidate();
    output.textContent = input.value.trim() ? anonymize(input.value) : "متن جایگزین‌شده اینجا نمایش داده می‌شود.";
    const status = get("anon-status");
    const prompt = input.value.trim() ? "نسخهٔ تازه را بازبینی کنید." : "";
    if (status.textContent !== prompt) status.textContent = prompt;
  };
  reviewed.addEventListener("change", () => {
    if (!reviewed.checked || !input.value.trim()) {
      invalidate();
      return;
    }
    const masked = output.textContent ?? "";
    const id = publicSender.value.trim();
    const guess = parse(masked, { sender: id || null, strict: false });
    const body = [
      "### Sender", "```", id || "(unknown)", "```",
      "### Anonymized SMS", "```", masked, "```",
      "### Parser output (strict: false)", "```json", JSON.stringify(guess, null, 2), "```",
      "### Expected result", "",
    ].join("\n");
    const params = new URLSearchParams({
      title: `[sample] ${guess?.bankName ?? "new bank SMS"}`,
      labels: "bank-sample",
      body,
    });
    issue.href = `https://github.com/Abolfazlrwm/bank-sms-ir/issues/new?${params}`;
    issue.removeAttribute("aria-disabled");
  });
  get("anon-clear").addEventListener("click", () => {
    input.value = "";
    publicSender.value = "";
    update();
    input.focus();
  });
  input.addEventListener("input", update);
  publicSender.addEventListener("input", invalidate);
  copy.addEventListener("click", () => void copyText(output, get("anon-feedback")));
  update();
}

get("bank-count").textContent = `${fa.format(banks().length)} بانک و مؤسسه در فهرست · ${fa.format(samples.length)} مورد آزمون`;
get("version").textContent = `bank-sms-ir v${VERSION}`;
document.querySelectorAll<HTMLElement>('[role="tablist"]').forEach(setupTabs);
setupExamples();
setupAnonymizer();
strict.addEventListener("change", analyze);
unitControl.addEventListener("change", () => {
  if (current) showSummary(current);
});
raw.addEventListener("toggle", showJson);
copyJson.addEventListener("click", () => void copyText(json, get("json-feedback")));
