/**
 * The qualification flow: the questions in order, the contact field each answer goes to, and how an answer is
 * read. The texts are Mongolian (Cyrillic), the language of the example business; each has an English twin in
 * `english` for a business that writes in English. Quick reply titles stay within 20 characters (Messenger's and
 * Instagram's limit).
 */

/** Where a person is in the flow, kept in the contact field `lead_stage`. */
export const STAGES = ["name", "interest", "budget", "timeline", "done"] as const;
export type Stage = (typeof STAGES)[number];
export type AskedStage = Exclude<Stage, "done">;

export interface Option {
  /** The enum value stored in the field, and the quick reply's payload (`<field>:<value>`). */
  value: string;
  /** The quick reply's title as the person sees it. */
  title: string;
  /** Other words that mean this option, as people type them. */
  synonyms: string[];
}

export interface Question {
  stage: AskedStage;
  /** The contact field the answer goes to. */
  field: string;
  text: string;
  english: string;
  /** Options of an enum answer; none for a free text answer. */
  options: Option[];
  /** Sent once when the answer could not be read. */
  hint: string;
}

export const QUESTIONS: Record<AskedStage, Question> = {
  name: {
    stage: "name",
    field: "lead_name",
    text: "Сайн байна уу! Таны нэрийг хэн гэдэг вэ?",
    english: "Hello! What is your name?",
    options: [],
    hint: "Нэрээ бичээд илгээнэ үү.",
  },
  interest: {
    stage: "interest",
    field: "lead_interest",
    text: "Ямар үйлчилгээ сонирхож байна вэ?",
    english: "Which service are you interested in?",
    options: [
      { value: "web", title: "Вэб сайт", synonyms: ["веб", "web", "site", "сайт"] },
      { value: "chatbot", title: "Чатбот", synonyms: ["бот", "chatbot", "bot", "чат"] },
      { value: "marketing", title: "Маркетинг", synonyms: ["marketing", "сурталчилгаа", "зар"] },
    ],
    hint: "Доорх сонголтоос нэгийг сонгоно уу (1, 2 эсвэл 3).",
  },
  budget: {
    stage: "budget",
    field: "lead_budget",
    text: "Төсөв тань хэр зэрэг вэ?",
    english: "What is your budget?",
    options: [
      { value: "lt_1m", title: "1 саяас доош", synonyms: ["доош", "бага", "under", "less"] },
      { value: "1m_5m", title: "1-5 сая", synonyms: ["1 5", "дунд"] },
      { value: "gt_5m", title: "5 саяас дээш", synonyms: ["дээш", "их", "over", "more"] },
    ],
    hint: "Төсвөө доорх сонголтоос сонгоно уу (1, 2 эсвэл 3).",
  },
  timeline: {
    stage: "timeline",
    field: "lead_timeline",
    text: "Хэзээ эхлэхээр төлөвлөж байна вэ?",
    english: "When do you plan to start?",
    options: [
      { value: "this_month", title: "Энэ сард", synonyms: ["одоо", "яаралтай", "month", "now"] },
      { value: "this_quarter", title: "3 сарын дотор", synonyms: ["улирал", "quarter", "удахгүй"] },
      { value: "later", title: "Дараа", synonyms: ["мэдэхгүй", "сонирхож", "later"] },
    ],
    hint: "Доорх сонголтоос нэгийг сонгоно уу (1, 2 эсвэл 3).",
  },
};

export const CLOSING = "Баярлалаа! Манай менежер тантай удахгүй холбогдоно.";
export const CLOSING_ENGLISH = "Thank you! Our manager will contact you soon.";

/** The stage after `stage`. */
export function nextStage(stage: AskedStage): Stage {
  return STAGES[STAGES.indexOf(stage) + 1] ?? "done";
}

/**
 * Text as Opus compares keywords (`automation.Normalize`): marks dropped (NFKD), lower case, the Mongolian
 * letters ө and ү as о and у, anything but letters and digits as a space, spaces collapsed.
 */
export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase()
    .replace(/ө/g, "о")
    .replace(/ү/g, "у")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** True when `word` starts a word of `text`, both normalized (Opus's `contains`). */
function startsAWord(text: string, word: string): boolean {
  const keyword = normalize(word);
  return keyword !== "" && ` ${text} `.includes(` ${keyword}`);
}

/** What the person sent: the text, and the payload when they tapped a quick reply. */
export interface Answer {
  text: string;
  payload?: string | null;
}

/**
 * The value of an answer to `question`, or undefined when it cannot be read: a quick reply payload of this
 * question first, then the option's number (1, 2, 3: how an SMS answers), its title, then its synonyms.
 */
export function parseAnswer(question: Question, answer: Answer): string | undefined {
  if (!question.options.length) {
    const name = answer.text.trim().replace(/\s+/g, " ");
    return name ? name.slice(0, 100) : undefined;
  }
  const prefix = `${question.field}:`;
  if (answer.payload?.startsWith(prefix)) {
    const value = answer.payload.slice(prefix.length);
    if (question.options.some((option) => option.value === value)) return value;
  }
  const text = normalize(answer.text);
  if (!text) return undefined;
  const number = Number(text);
  if (Number.isInteger(number) && number >= 1 && number <= question.options.length) return question.options[number - 1]?.value;
  const byTitle = question.options.find((option) => normalize(option.title) === text);
  if (byTitle) return byTitle.value;
  return question.options.find((option) => option.synonyms.some((synonym) => startsAWord(text, synonym)))?.value;
}

/** The quick replies of a question, each with a `<field>:<value>` payload. */
export function quickReplies(question: Question): { title: string; payload: string }[] {
  return question.options.map((option) => ({ title: option.title, payload: `${question.field}:${option.value}` }));
}

export interface LeadAnswers {
  name?: string;
  interest?: string;
  budget?: string;
  timeline?: string;
}

/** Hot when the budget is at least a million and the start is within three months. */
export function isHot(answers: LeadAnswers): boolean {
  return answers.budget !== undefined && answers.budget !== "lt_1m" && (answers.timeline === "this_month" || answers.timeline === "this_quarter");
}

/** The tags of a finished lead. */
export function tagsOf(answers: LeadAnswers): string[] {
  return ["lead", isHot(answers) ? "hot_lead" : "nurture"];
}

/** The handoff reason a person reads when they take the conversation (500 characters at most). */
export function summary(answers: LeadAnswers): string {
  const parts = [
    `name ${answers.name ?? "?"}`,
    `interest ${answers.interest ?? "?"}`,
    `budget ${answers.budget ?? "?"}`,
    `timeline ${answers.timeline ?? "?"}`,
  ];
  return `Qualified lead (${isHot(answers) ? "hot" : "nurture"}): ${parts.join(", ")}`.slice(0, 500);
}
