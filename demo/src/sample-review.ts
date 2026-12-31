import type { parse as parseSms } from "bank-sms-ir";

export function setupSampleReview(
  get: <T extends HTMLElement = HTMLElement>(id: string) => T,
  anonymize: (text: string) => string,
  parse: typeof parseSms,
  copyText: (output: HTMLElement, feedback: HTMLElement) => Promise<void>,
): void {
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
