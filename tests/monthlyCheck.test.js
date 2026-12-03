import { describe, it, expect } from "vitest";
import {
  monthKey, isMonthKey, formatMonthLabel, capitalizeFirst, getPreviousMonth, getCurrentMonthKey,
  checkKey, ruleTitle, normalizeCheck, matchesCheck, transactionsInMonth, hasHistoryUntil,
  evaluateCheck, evaluateChecks, hasMissing, MAX_MIN_COUNT,
} from "../src/utils/monthlyCheck";

// month е 0–11 (както Date.getMonth), ключът на месеца — „ГГГГ-ММ“
const tx = (over = {}) => ({ id: "t1", type: "expense", category: "Наем", date: "05/11/2026", amount: 400, description: "", ...over });
const rule = (over = {}) => normalizeCheck({ id: "c1", type: "expense", category: "Наем", minCount: 1, ...over });

describe("месеци: ключове, надписи, предходен месец", () => {
  it("monthKey допълва нулата; месецът е 0–11", () => {
    expect(monthKey(2026, 0)).toBe("2026-01");
    expect(monthKey(2026, 11)).toBe("2026-12");
  });

  it("isMonthKey приема само ГГГГ-ММ с месец 01–12", () => {
    expect(isMonthKey("2026-01")).toBe(true);
    expect(isMonthKey("2026-12")).toBe(true);
    ["2026-00", "2026-13", "2026-1", "26-01", "2026-01-05", "", null, 202601].forEach((v) => {
      expect(isMonthKey(v)).toBe(false);
    });
  });

  it("надписи: „ноември 2026“ и „Ноември 2026“; празен текст остава празен", () => {
    expect(formatMonthLabel(2026, 10)).toBe("ноември 2026");
    expect(capitalizeFirst(formatMonthLabel(2026, 10))).toBe("Ноември 2026");
    expect(capitalizeFirst("")).toBe("");
  });

  it("getPreviousMonth: януари → декември на предходната година", () => {
    expect(getPreviousMonth(new Date(2026, 0, 15))).toEqual({ year: 2025, month: 11 });
  });

  it("getPreviousMonth на 31-во число не прескача месец (31 март → февруари, 31 май → април)", () => {
    expect(getPreviousMonth(new Date(2026, 2, 31))).toEqual({ year: 2026, month: 1 });
    expect(getPreviousMonth(new Date(2024, 2, 31))).toEqual({ year: 2024, month: 1 });
    expect(getPreviousMonth(new Date(2026, 4, 31))).toEqual({ year: 2026, month: 3 });
    expect(getPreviousMonth(new Date(2026, 11, 31))).toEqual({ year: 2026, month: 10 });
  });

  it("getCurrentMonthKey: последен ден на годината остава в декември", () => {
    expect(getCurrentMonthKey(new Date(2026, 11, 31, 23, 59))).toBe("2026-12");
    expect(getCurrentMonthKey(new Date(2027, 0, 1))).toBe("2027-01");
  });
});

describe("checkKey и ruleTitle", () => {
  it("същото правило без значение на регистър и интервали; типът има значение", () => {
    expect(checkKey({ type: "expense", category: " Наем ", description: "ДИАНАБАД" }))
      .toBe(checkKey({ type: "expense", category: "наем", description: "дианабад " }));
    expect(checkKey({ type: "expense", category: "Наем" })).not.toBe(checkKey({ type: "income", category: "Наем" }));
  });

  it("ruleTitle показва описанието само ако го има", () => {
    expect(ruleTitle({ category: "Наем", description: "" })).toBe("Наем");
    expect(ruleTitle({ category: "Наем", description: "Дианабад" })).toBe("Наем „Дианабад“");
  });
});

describe("normalizeCheck", () => {
  it("не е правило: не-обект, масив, невалиден тип, празна категория → null", () => {
    [null, undefined, "x", 5, []].forEach((v) => expect(normalizeCheck(v)).toBeNull());
    expect(normalizeCheck({ type: "друго", category: "Наем" })).toBeNull();
    expect(normalizeCheck({ type: "expense", category: "   " })).toBeNull();
    expect(normalizeCheck({ type: "expense", category: 5 })).toBeNull();
    expect(normalizeCheck({ type: "expense" })).toBeNull();
  });

  it("липсващите полета получават стойности по подразбиране; допълнителните се запазват", () => {
    expect(normalizeCheck({ id: "c1", profileId: "p1", type: "any", category: " Ток " })).toEqual({
      id: "c1", profileId: "p1", type: "any", category: "Ток", description: "", minCount: 1,
      warnIfMore: true, active: true, skippedMonths: [], startMonth: null,
    });
  });

  it("minCount: цяло число от 1 до 999; дробно се реже, неправилно → 1", () => {
    expect(rule({ minCount: 2.9 }).minCount).toBe(2);
    expect(rule({ minCount: "3" }).minCount).toBe(3);
    expect(rule({ minCount: 0 }).minCount).toBe(1);
    expect(rule({ minCount: -4 }).minCount).toBe(1);
    expect(rule({ minCount: "много" }).minCount).toBe(1);
    expect(rule({ minCount: 5000 }).minCount).toBe(MAX_MIN_COUNT);
  });

  it("skippedMonths: само валидни ключове, без повторения, подредени", () => {
    expect(rule({ skippedMonths: ["2026-05", "2026-13", "2026-01", "2026-05", 7] }).skippedMonths).toEqual(["2026-01", "2026-05"]);
    expect(rule({ skippedMonths: "2026-01" }).skippedMonths).toEqual([]);
  });

  it("startMonth: валиден се пази, неправилен → null; изключено правило и warnIfMore: false се пазят", () => {
    expect(rule({ startMonth: "2026-11" }).startMonth).toBe("2026-11");
    expect(rule({ startMonth: "ноември" }).startMonth).toBeNull();
    expect(rule({ active: false, warnIfMore: false })).toMatchObject({ active: false, warnIfMore: false });
  });
});

describe("matchesCheck", () => {
  it("типът „any“ съвпада и с приход, и с разход; другият тип — само своя", () => {
    expect(matchesCheck(rule({ type: "any" }), tx({ type: "income" }))).toBe(true);
    expect(matchesCheck(rule({ type: "any" }), tx({ type: "expense" }))).toBe(true);
    expect(matchesCheck(rule({ type: "expense" }), tx({ type: "income" }))).toBe(false);
  });

  it("категорията — без значение на регистъра (кирилица)", () => {
    expect(matchesCheck(rule({ category: "Наем" }), tx({ category: "НАЕМ" }))).toBe(true);
    expect(matchesCheck(rule({ category: "Наем" }), tx({ category: "Ток" }))).toBe(false);
  });

  it("описанието: частично и без значение на регистъра; празно описание на правилото — всичко", () => {
    const r = rule({ description: "Дианабад" });
    expect(matchesCheck(r, tx({ description: "наем ДИАНАБАД, ноември" }))).toBe(true);
    expect(matchesCheck(r, tx({ description: "Младост" }))).toBe(false);
    expect(matchesCheck(r, tx({ description: undefined }))).toBe(false);
    expect(matchesCheck(rule(), tx({ description: undefined }))).toBe(true);
  });
});

describe("transactionsInMonth и hasHistoryUntil", () => {
  const list = [
    tx({ id: "a", date: "31/01/2026" }),
    tx({ id: "b", date: "01/02/2026" }),
    tx({ id: "c", date: "28/02/2026" }),
    tx({ id: "d", date: "31/02/2026" }), // несъществуваща дата
    tx({ id: "e", date: "" }),
    tx({ id: "f", date: "15/02/2025" }), // друга година
  ];

  it("границите на месеца са точни; невалидна дата и друга година не влизат", () => {
    expect(transactionsInMonth(list, 2026, 0).map((t) => t.id)).toEqual(["a"]);
    expect(transactionsInMonth(list, 2026, 1).map((t) => t.id)).toEqual(["b", "c"]);
  });

  it("hasHistoryUntil: има транзакция до края на месеца (включително последния ден)", () => {
    expect(hasHistoryUntil([tx({ date: "30/11/2026" })], 2026, 10)).toBe(true);
    expect(hasHistoryUntil([tx({ date: "01/12/2026" })], 2026, 10)).toBe(false);
  });

  it("hasHistoryUntil за декември минава през смяната на годината; невалидните дати не се броят", () => {
    expect(hasHistoryUntil([tx({ date: "31/12/2026" })], 2026, 11)).toBe(true);
    expect(hasHistoryUntil([tx({ date: "01/01/2027" })], 2026, 11)).toBe(false);
    expect(hasHistoryUntil([tx({ date: "31/02/2026" }), tx({ date: "" })], 2026, 11)).toBe(false);
    expect(hasHistoryUntil([], 2026, 11)).toBe(false);
  });
});

describe("evaluateCheck — статуси", () => {
  const key = "2026-11";
  const one = [tx({ id: "a" })];
  const two = [tx({ id: "a", date: "05/11/2026" }), tx({ id: "b", date: "20/11/2026", amount: 50 })];

  it("липсва: по-малко от очакваното", () => {
    expect(evaluateCheck(rule({ minCount: 1 }), [], key)).toMatchObject({ status: "missing", count: 0 });
  });

  it("пропуснат: по-малко, но месецът е „Не очаквам“ — само за този месец", () => {
    const r = rule({ skippedMonths: [key] });
    expect(evaluateCheck(r, [], key).status).toBe("skipped");
    expect(evaluateCheck(r, [], "2026-12").status).toBe("missing");
  });

  it("наред: точно толкова, колкото се очаква", () => {
    expect(evaluateCheck(rule({ minCount: 1 }), one, key).status).toBe("ok");
    expect(evaluateCheck(rule({ minCount: 2 }), two, key).status).toBe("ok");
  });

  it("повече от очакваното: „more“ при warnIfMore, иначе „ok“", () => {
    expect(evaluateCheck(rule({ minCount: 1 }), two, key).status).toBe("more");
    expect(evaluateCheck(rule({ minCount: 1, warnIfMore: false }), two, key).status).toBe("ok");
  });

  it("пропуснатият месец не скрива „повече“ или „наред“", () => {
    expect(evaluateCheck(rule({ skippedMonths: [key] }), one, key).status).toBe("ok");
  });

  it("броят само съвпадащите транзакции", () => {
    const mixed = [tx({ id: "a" }), tx({ id: "b", category: "Ток" }), tx({ id: "c", type: "income" })];
    const result = evaluateCheck(rule(), mixed, key);
    expect(result.matches.map((t) => t.id)).toEqual(["a"]);
  });

  it("duplicateIds: еднакви тип, дата и сума; разлика под 0,01 е дубликат, над — не", () => {
    const dup = [tx({ id: "a", amount: 400 }), tx({ id: "b", amount: 400.005 }), tx({ id: "c", amount: 400.5 })];
    expect([...evaluateCheck(rule(), dup, key).duplicateIds].sort()).toEqual(["a", "b"]);
    const none = [tx({ id: "a", date: "05/11/2026" }), tx({ id: "b", date: "06/11/2026" })];
    expect(evaluateCheck(rule(), none, key).duplicateIds.size).toBe(0);
  });
});

describe("evaluateChecks", () => {
  const transactions = [tx({ id: "a", date: "05/11/2026" })];
  const missing = rule({ id: "m", category: "Ток" });
  const ok = rule({ id: "o" });
  const more = rule({ id: "mo", category: "Наем", minCount: 1 });
  const skipped = rule({ id: "s", category: "Вода", skippedMonths: ["2026-11"] });

  it("подрежда: липсващи, повече, пропуснати, наред", () => {
    const okRule = rule({ id: "ok", category: "Наем", minCount: 2 });
    const moreTx = [...transactions, tx({ id: "b", date: "20/11/2026", amount: 5 })];
    const results = evaluateChecks([okRule, skipped, more, missing], moreTx, 2026, 10);
    expect(results.map((r) => [r.rule.id, r.status])).toEqual([
      ["m", "missing"],
      ["mo", "more"],
      ["s", "skipped"],
      ["ok", "ok"],
    ]);
  });

  it("изключените правила не се проверяват", () => {
    expect(evaluateChecks([rule({ active: false })], transactions, 2026, 10)).toEqual([]);
  });

  it("автоматичната проверка прескача правила, създадени след проверявания месец; ръчната — не", () => {
    const later = rule({ id: "l", startMonth: "2026-12", category: "Ток" });
    const same = rule({ id: "n", startMonth: "2026-11", category: "Ток" });
    const noStart = rule({ id: "z", category: "Вода" });
    expect(evaluateChecks([later, same, noStart], transactions, 2026, 10, { automatic: true }).map((r) => r.rule.id).sort()).toEqual(["n", "z"]);
    expect(evaluateChecks([later, same, noStart], transactions, 2026, 10).map((r) => r.rule.id).sort()).toEqual(["l", "n", "z"]);
  });

  it("транзакции от други месеци не се броят (граница 31/10 — 01/11)", () => {
    const edge = [tx({ id: "a", date: "31/10/2026" }), tx({ id: "b", date: "01/12/2026" })];
    expect(evaluateChecks([ok], edge, 2026, 10)[0].status).toBe("missing");
  });

  it("hasMissing", () => {
    expect(hasMissing(evaluateChecks([missing], transactions, 2026, 10))).toBe(true);
    expect(hasMissing(evaluateChecks([ok], transactions, 2026, 10))).toBe(false);
    expect(hasMissing([])).toBe(false);
  });
});
