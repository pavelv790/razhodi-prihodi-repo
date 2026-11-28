// „Месечна проверка“ — правила „за месеца трябва да има поне N транзакции от този вид“ и
// изчислението им за даден месец. Чисти функции, без база и без React (данните са в useMonthlyChecks).
//
// Правило:
// {
//   id: "check_<Date.now()>", profileId,
//   type: "expense" | "income" | "any",   // "any" — без значение дали е приход или разход
//   category: "…",
//   description: "…",                      // "" — без значение; иначе частично, без главни/малки (както във филтъра)
//   minCount: 1…MAX_MIN_COUNT,             // поне толкова транзакции за месеца
//   warnIfMore: true,                      // повече от minCount → оранжево „повече от очакваното“
//   active: true,                          // изключено правило не се проверява
//   skippedMonths: ["YYYY-MM"],            // „Не очаквам за този месец“
//   startMonth: "YYYY-MM" | null,          // месецът на създаване — автоматичната проверка почва от него
// }

import { parseDate } from "./formatters";
import { sameCategory } from "./categoryMatch";

export const CHECK_TYPES = ["expense", "income", "any"];
export const MAX_MIN_COUNT = 999;

// Надписи и цветове за типа в прозорците
export const TYPE_LABELS = { expense: "Разход", income: "Приход", any: "Без значение" };
export const TYPE_BADGE = {
  expense: "bg-red-100 text-red-600",
  income: "bg-green-100 text-green-600",
  any: "bg-sky-100 text-sky-700",
};

// „Наем „Дианабад““ — категорията и (ако има) описанието на правилото
export const ruleTitle = (rule) =>
  `${rule.category}${rule.description ? ` „${rule.description}“` : ""}`;

const MONTH_NAMES = [
  "януари", "февруари", "март", "април", "май", "юни",
  "юли", "август", "септември", "октомври", "ноември", "декември",
];

const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// month е 0–11 (както Date.getMonth)
export const monthKey = (year, month) => `${year}-${String(month + 1).padStart(2, "0")}`;

export const isMonthKey = (value) => typeof value === "string" && MONTH_KEY_RE.test(value);

// „ноември 2026“
export const formatMonthLabel = (year, month) => `${MONTH_NAMES[month]} ${year}`;

// „Ноември 2026“ — за начало на изречение
export const capitalizeFirst = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

// Предходният календарен месец спрямо date (по подразбиране днес): { year, month }
export const getPreviousMonth = (date = new Date()) => {
  const prev = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  return { year: prev.getFullYear(), month: prev.getMonth() };
};

export const getCurrentMonthKey = (date = new Date()) => monthKey(date.getFullYear(), date.getMonth());

// Едно и също правило без значение на главни/малки букви и интервали около текста — за „Обедини“
// при възстановяване и за предупреждение при повторно добавяне
export const checkKey = (rule) =>
  `${rule.type}::${String(rule.category || "").trim().toLowerCase()}::${String(rule.description || "").trim().toLowerCase()}`;

// Уеднаквява правило от базата или от резервно копие; null — ако не става за правило (няма валиден
// тип или категория). Липсващите полета получават стойностите по подразбиране.
export const normalizeCheck = (raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!CHECK_TYPES.includes(raw.type)) return null;
  const category = typeof raw.category === "string" ? raw.category.trim() : "";
  if (!category) return null;
  const count = Math.floor(Number(raw.minCount));
  const skipped = Array.isArray(raw.skippedMonths) ? raw.skippedMonths.filter(isMonthKey) : [];
  return {
    ...raw,
    category,
    description: typeof raw.description === "string" ? raw.description.trim() : "",
    minCount: Number.isFinite(count) && count >= 1 ? Math.min(count, MAX_MIN_COUNT) : 1,
    warnIfMore: raw.warnIfMore !== false,
    active: raw.active !== false,
    skippedMonths: [...new Set(skipped)].sort(),
    startMonth: isMonthKey(raw.startMonth) ? raw.startMonth : null,
  };
};

// Дали транзакцията отговаря на правилото (без проверка на месеца)
export const matchesCheck = (rule, t) => {
  if (rule.type !== "any" && t.type !== rule.type) return false;
  if (!sameCategory(t.category, rule.category)) return false;
  const needle = (rule.description || "").trim().toLowerCase();
  if (needle && !(t.description || "").toLowerCase().includes(needle)) return false;
  return true;
};

// Транзакциите от даден месец (month 0–11); невалидна дата не влиза
export const transactionsInMonth = (transactions, year, month) =>
  transactions.filter((t) => {
    const d = parseDate(t.date);
    return d && d.getFullYear() === year && d.getMonth() === month;
  });

// Дали профилът има поне една транзакция с дата до края на месеца (month 0–11). Без такава
// автоматичната проверка мълчи: след „Изтрий всички данни“ или при нов профил историята започва по-късно,
// а празният месец не е забравен (решение 2026-11-28, вариант Г). „Провери сега“ не я ползва.
export const hasHistoryUntil = (transactions, year, month) => {
  const nextMonthStart = new Date(year, month + 1, 1);
  return transactions.some((t) => {
    const d = parseDate(t.date);
    return d && d < nextMonthStart;
  });
};

// id-тата на транзакциите, които имат „близнак“ с еднакви тип, дата и сума (разлика < 0.01) —
// същото правило за дубликат като при импорт и възстановяване (категорията вече съвпада по правилото)
const findDuplicateIds = (list) => {
  const ids = new Set();
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (a.type === b.type && a.date === b.date && Math.abs(Number(a.amount) - Number(b.amount)) < 0.01) {
        ids.add(a.id);
        ids.add(b.id);
      }
    }
  }
  return ids;
};

// Статуси на резултата: missing — по-малко от очакваното (червено); more — повече при включено
// warnIfMore (оранжево); skipped — по-малко, но месецът е отбелязан „Не очаквам“ (сиво); ok — наред
export const STATUS_ORDER = { missing: 0, more: 1, skipped: 2, ok: 3 };

// Резултатът на едно правило за месеца. monthTransactions — вече филтрираните за месеца.
export const evaluateCheck = (rule, monthTransactions, key) => {
  const matches = monthTransactions.filter((t) => matchesCheck(rule, t));
  const count = matches.length;
  let status = "ok";
  if (count < rule.minCount) status = rule.skippedMonths.includes(key) ? "skipped" : "missing";
  else if (rule.warnIfMore && count > rule.minCount) status = "more";
  return { rule, matches, count, status, duplicateIds: findDuplicateIds(matches) };
};

// Резултатите на активните правила за месеца (month 0–11), подредени: липсващи, повече, пропуснати, наред.
// automatic: true — без правилата, създадени след проверявания месец (автоматичната проверка при
// отваряне); ръчната „Провери сега“ проверява всички активни правила за всеки месец.
export const evaluateChecks = (rules, transactions, year, month, { automatic = false } = {}) => {
  const key = monthKey(year, month);
  const inMonth = transactionsInMonth(transactions, year, month);
  return rules
    .filter((r) => r.active && !(automatic && r.startMonth && r.startMonth > key))
    .map((r) => evaluateCheck(r, inMonth, key))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
};

export const hasMissing = (results) => results.some((r) => r.status === "missing");
