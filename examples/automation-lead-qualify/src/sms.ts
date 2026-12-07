import type { Question } from "./questions.js";

/**
 * SMS segments, counted the way operators bill them. Text that fits the GSM 03.38 alphabet goes as GSM-7: 160
 * characters in one segment, 153 per segment once it takes several, a character of the extension table (such as
 * `{ } [ ] ~ \ | ^` and the euro sign) counting two. Anything else (Cyrillic, so all Mongolian text) goes as UCS-2:
 * 70 UTF-16 code units in one segment, 67 per segment once it takes several. The API counts the same server side
 * with `POST /v1/sms/estimate` (the `estimate_sms` tool); this copy lets the starter check its texts offline.
 */
const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXTENDED = "^{}\\[~]|€\f";

export interface SmsCount {
  encoding: "gsm7" | "ucs2";
  /** Characters as billed: GSM-7 septets (an extension character counts two) or UTF-16 code units. */
  units: number;
  segments: number;
  /** Units one segment holds at this length: 160 or 153 for GSM-7, 70 or 67 for UCS-2. */
  perSegment: number;
}

export function smsSegments(text: string): SmsCount {
  let septets = 0;
  for (const char of text) {
    if (GSM_EXTENDED.includes(char)) septets += 2;
    else if (GSM_BASIC.includes(char)) septets += 1;
    else {
      const units = text.length;
      const perSegment = units <= 70 ? 70 : 67;
      return { encoding: "ucs2", units, segments: units === 0 ? 0 : Math.ceil(units / perSegment), perSegment };
    }
  }
  const perSegment = septets <= 160 ? 160 : 153;
  return { encoding: "gsm7", units: septets, segments: septets === 0 ? 0 : Math.ceil(septets / perSegment), perSegment };
}

/**
 * A question as one SMS: SMS has no quick replies, so the options become numbered lines the person answers with
 * a digit (`parseAnswer` reads 1, 2, 3).
 */
export function renderForSms(question: Question): string {
  if (!question.options.length) return question.text;
  return [question.text, ...question.options.map((option, i) => `${i + 1}-${option.title}`)].join("\n");
}
