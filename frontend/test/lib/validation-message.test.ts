import { describe, expect, it } from "vitest";
import { getDictionary } from "@/i18n/dictionaries";
import { validationMessage } from "@/i18n/useLocalizedValidation";

const t = getDictionary("en-US").validation;

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

// jsdom doesn't compute every validity state (badInput, tooShort, ...), so stub the one under test.
function withValidity<T extends Control>(el: T, state: Partial<ValidityState>): T {
  Object.defineProperty(el, "validity", { value: { valid: false, ...state } });
  return el;
}

function input(attrs: Record<string, string> = {}): HTMLInputElement {
  const el = document.createElement("input");
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

describe("validationMessage", () => {
  it("picks the missing-value message for the control type", () => {
    expect(validationMessage(withValidity(input({ type: "checkbox" }), { valueMissing: true }), t, "en-US")).toBe(
      t.checkboxMissing,
    );
    expect(validationMessage(withValidity(input({ type: "radio" }), { valueMissing: true }), t, "en-US")).toBe(
      t.selectMissing,
    );
    const select = withValidity(document.createElement("select"), { valueMissing: true });
    expect(validationMessage(select, t, "en-US")).toBe(t.selectMissing);
    expect(validationMessage(withValidity(input({ type: "file" }), { valueMissing: true }), t, "en-US")).toBe(
      t.fileMissing,
    );
    const textarea = withValidity(document.createElement("textarea"), { valueMissing: true });
    expect(validationMessage(textarea, t, "en-US")).toBe(t.valueMissing);
  });

  it("picks the type-mismatch message for the input type", () => {
    expect(validationMessage(withValidity(input({ type: "url" }), { typeMismatch: true }), t, "en-US")).toBe(
      t.urlMismatch,
    );
    expect(validationMessage(withValidity(input({ type: "text" }), { typeMismatch: true }), t, "en-US")).toBe(
      t.invalidValue,
    );
  });

  it("handles unparseable input", () => {
    expect(validationMessage(withValidity(input({ type: "number" }), { badInput: true }), t, "en-US")).toBe(
      t.numberBadInput,
    );
    expect(validationMessage(withValidity(input({ type: "date" }), { badInput: true }), t, "en-US")).toBe(
      t.invalidValue,
    );
  });

  it("reports length limits", () => {
    const short = input({ minlength: "5" });
    short.value = "abc";
    expect(validationMessage(withValidity(short, { tooShort: true }), t, "en-US")).toBe(t.tooShort(5, 3));
    const long = input({ maxlength: "2" });
    expect(validationMessage(withValidity(long, { tooLong: true }), t, "en-US")).toBe(t.tooLong(2));
  });

  it("formats number bounds in the locale", () => {
    const low = withValidity(input({ type: "number", min: "1000" }), { rangeUnderflow: true });
    expect(validationMessage(low, t, "pt-BR")).toBe(t.numberTooLow("1.000"));
    const high = withValidity(input({ type: "number", max: "10" }), { rangeOverflow: true });
    expect(validationMessage(high, t, "en-US")).toBe(t.numberTooHigh("10"));
  });

  it("keeps non-numeric bounds as written", () => {
    const el = withValidity(input({ type: "range", min: "abc" }), { rangeUnderflow: true });
    expect(validationMessage(el, t, "en-US")).toBe(t.numberTooLow("abc"));
  });

  it("formats date bounds in the locale", () => {
    const date = withValidity(input({ type: "date", min: "2026-03-04" }), { rangeUnderflow: true });
    expect(validationMessage(date, t, "pt-BR")).toBe(t.dateTooEarly("04/03/2026"));
    const dt = withValidity(input({ type: "datetime-local", max: "2026-03-04T15:30" }), { rangeOverflow: true });
    const expected = new Intl.DateTimeFormat("en-US", { dateStyle: "short", timeStyle: "short" }).format(
      new Date("2026-03-04T15:30"),
    );
    expect(validationMessage(dt, t, "en-US")).toBe(t.dateTooLate(expected));
  });

  it("keeps unparseable or time-only date bounds as written", () => {
    const bad = withValidity(input({ type: "date" }), { rangeUnderflow: true });
    Object.defineProperty(bad, "min", { value: "not-a-date" });
    expect(validationMessage(bad, t, "en-US")).toBe(t.dateTooEarly("not-a-date"));
    const time = withValidity(input({ type: "time", max: "18:00" }), { rangeOverflow: true });
    expect(validationMessage(time, t, "en-US")).toBe(t.dateTooLate("18:00"));
  });

  it("covers pattern and step mismatches, and valid controls", () => {
    expect(validationMessage(withValidity(input(), { patternMismatch: true }), t, "en-US")).toBe(t.patternMismatch);
    expect(validationMessage(withValidity(input({ type: "number" }), { stepMismatch: true }), t, "en-US")).toBe(
      t.invalidValue,
    );
    expect(validationMessage(withValidity(input(), { valid: true }), t, "en-US")).toBe("");
  });
});
