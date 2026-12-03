import { describe, it, expect } from "vitest";
import { validateAndMigrateBackup } from "../src/utils/backup";
import { validCurrency } from "../src/hooks/useCurrency";

const INVALID = /невалидно или повредено/;
const EMPTY = /празно/;

// Най-малкото копие, което още минава проверката (старо копие без профили, с една транзакция)
const tx = (over = {}) => ({ id: "t1", type: "expense", category: "Храна", amount: 10, date: "05/03/2026", description: "", ...over });
const minimal = (over = {}) => ({
  transactions: [tx()],
  expenseCategories: ["Храна"],
  incomeCategories: ["Заплата"],
  ...over,
});
// Копие във формат 1.7 с два профила
const modern = (over = {}) => ({
  version: "1.7",
  date: "2026-12-03T10:00:00.000Z",
  profiles: [
    { id: "p1", name: "Лични", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "p2", name: "Фирма", createdAt: "2026-01-02T00:00:00.000Z" },
  ],
  activeProfileId: "p1",
  transactions: [tx({ id: "a", profileId: "p1" }), tx({ id: "b", profileId: "p2" })],
  expenseCategories: ["Храна"],
  incomeCategories: ["Заплата"],
  profileCategories: { p1: { expense: ["Храна"], income: ["Заплата"] }, p2: { expense: ["Наем"], income: [] } },
  savedFilters: [],
  currency: "EUR",
  rate: 1,
  budgets: { totalLimit: "", categoryLimits: {} },
  profileCurrencies: { p1: { currency: "EUR", rate: 1 }, p2: { currency: "BGN", rate: 1.95583 } },
  profileBudgets: { p1: { totalLimit: 500 } },
  recurringItems: [],
  monthlyChecks: [],
  ...over,
});

describe("validateAndMigrateBackup — копието не става", () => {
  it.each([
    ["null", null],
    ["текст", "копие"],
    ["число", 42],
    ["масив", []],
  ])("отхвърля %s", (_, raw) => {
    expect(() => validateAndMigrateBackup(raw)).toThrow(INVALID);
  });

  it("отхвърля копие без някой от трите задължителни списъка", () => {
    ["transactions", "expenseCategories", "incomeCategories"].forEach((key) => {
      const raw = minimal();
      delete raw[key];
      expect(() => validateAndMigrateBackup(raw)).toThrow(INVALID);
    });
  });

  it("отхвърля, ако задължителен списък не е масив", () => {
    expect(() => validateAndMigrateBackup(minimal({ transactions: {} }))).toThrow(INVALID);
    expect(() => validateAndMigrateBackup(minimal({ expenseCategories: "Храна" }))).toThrow(INVALID);
  });

  it("отхвърля, ако profiles, savedFilters, recurringItems или monthlyChecks са, но не са масиви", () => {
    expect(() => validateAndMigrateBackup(minimal({ profiles: "p1" }))).toThrow(INVALID);
    expect(() => validateAndMigrateBackup(minimal({ savedFilters: {} }))).toThrow(INVALID);
    expect(() => validateAndMigrateBackup(minimal({ recurringItems: "x" }))).toThrow(INVALID);
    expect(() => validateAndMigrateBackup(minimal({ monthlyChecks: 5 }))).toThrow(INVALID);
  });

  it("отхвърля профил без id (липсва, празен или не е текст)", () => {
    [undefined, "", 5].forEach((id) => {
      expect(() => validateAndMigrateBackup(modern({ profiles: [{ id, name: "X" }] }))).toThrow(INVALID);
    });
  });

  it("празно старо копие (без профили и без данни) се отхвърля със свое съобщение", () => {
    expect(() => validateAndMigrateBackup(minimal({ transactions: [] }))).toThrow(EMPTY);
    expect(() => validateAndMigrateBackup(minimal({ transactions: [], profiles: [] }))).toThrow(EMPTY);
  });
});

describe("validateAndMigrateBackup — повредени редове и липсващи полета", () => {
  it("редовете, които не са обекти, отпадат; останалите се запазват", () => {
    const result = validateAndMigrateBackup(modern({ transactions: [tx({ id: "a" }), null, "x", 7, [], tx({ id: "b" })] }));
    expect(result.transactions.map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("категориите, които не са текст, отпадат", () => {
    const result = validateAndMigrateBackup(modern({ expenseCategories: ["Храна", 5, null, "Наем"], incomeCategories: [{}, "Заплата"] }));
    expect(result.expenseCategories).toEqual(["Храна", "Наем"]);
    expect(result.incomeCategories).toEqual(["Заплата"]);
  });

  it("в списъка с профили редове, които не са обекти, отпадат", () => {
    const result = validateAndMigrateBackup(modern({ profiles: [null, { id: "p1", name: "Лични" }, "x"] }));
    expect(result.profiles).toEqual([{ id: "p1", name: "Лични" }]);
  });

  it("профил без име, с празно име или само интервали получава „Без име“; нормалното име се пази", () => {
    const result = validateAndMigrateBackup(modern({
      profiles: [{ id: "a" }, { id: "b", name: "" }, { id: "c", name: "   " }, { id: "d", name: 7 }, { id: "e", name: "Лични" }],
    }));
    expect(result.profiles.map((p) => p.name)).toEqual(["Без име", "Без име", "Без име", "Без име", "Лични"]);
  });

  it("незадължителните списъци, които ги няма, остават липсващи (възстановяването тогава не ги пипа)", () => {
    const raw = modern();
    delete raw.savedFilters;
    delete raw.recurringItems;
    delete raw.monthlyChecks;
    const result = validateAndMigrateBackup(raw);
    expect(result.savedFilters).toBeUndefined();
    expect(result.recurringItems).toBeUndefined();
    expect("monthlyChecks" in result).toBe(false);
  });

  it("повредените редове в savedFilters и recurringItems отпадат", () => {
    const result = validateAndMigrateBackup(modern({ savedFilters: [{ id: "f" }, null, 3], recurringItems: ["x", { id: "r" }] }));
    expect(result.savedFilters).toEqual([{ id: "f" }]);
    expect(result.recurringItems).toEqual([{ id: "r" }]);
  });

  it("не променя подаденото копие", () => {
    const raw = modern({ transactions: [tx(), null] });
    const before = JSON.parse(JSON.stringify(raw));
    validateAndMigrateBackup(raw);
    expect(JSON.parse(JSON.stringify(raw))).toEqual(before);
  });
});

describe("validateAndMigrateBackup — копие 1.7 минава както е", () => {
  it("профилите, транзакциите и активният профил се запазват", () => {
    const raw = modern();
    const result = validateAndMigrateBackup(raw);
    expect(result.profiles).toEqual(raw.profiles);
    expect(result.transactions).toEqual(raw.transactions);
    expect(result.activeProfileId).toBe("p1");
    expect(result.version).toBe("1.7");
  });

  it("валутите и бюджетите на профилите се запазват", () => {
    const result = validateAndMigrateBackup(modern());
    expect(result.profileCurrencies).toEqual({ p1: { currency: "EUR", rate: 1 }, p2: { currency: "BGN", rate: 1.95583 } });
    expect(result.profileBudgets).toEqual({ p1: { totalLimit: 500 } });
    expect(result.budgets).toEqual({ totalLimit: "", categoryLimits: {} });
  });
});

describe("validateAndMigrateBackup — категории по профил", () => {
  it("непълен запис (само expense) се допълва от общите категории", () => {
    const result = validateAndMigrateBackup(modern({ profileCategories: { p1: { expense: ["Наем"] }, p2: { income: ["Бонус"] } } }));
    expect(result.profileCategories.p1).toEqual({ expense: ["Наем"], income: ["Заплата"] });
    expect(result.profileCategories.p2).toEqual({ expense: ["Храна"], income: ["Бонус"] });
  });

  it("записи, които не са обекти, отпадат; елементите, които не са текст — също", () => {
    const result = validateAndMigrateBackup(modern({ profileCategories: { p1: null, p2: { expense: ["Наем", 3], income: [] } } }));
    expect(result.profileCategories).toEqual({ p2: { expense: ["Наем"], income: [] } });
  });

  it("липсващ или неправилен profileCategories се маха от резултата", () => {
    const raw = modern();
    delete raw.profileCategories;
    expect("profileCategories" in validateAndMigrateBackup(raw)).toBe(false);
    expect("profileCategories" in validateAndMigrateBackup(modern({ profileCategories: [] }))).toBe(false);
  });
});

describe("validateAndMigrateBackup — валути и бюджети", () => {
  it("повредена валута на профил става EUR с курс 1; записите, които не са обекти, отпадат", () => {
    const result = validateAndMigrateBackup(modern({
      profileCurrencies: { p1: { currency: "BGN", rate: 0 }, p2: { currency: "USD", rate: "1.1" }, p3: "EUR", p4: null },
    }));
    expect(result.profileCurrencies).toEqual({
      p1: { currency: "EUR", rate: 1 },
      p2: { currency: "USD", rate: 1.1 },
    });
  });

  it("валутата на активния профил се проверява; липсваща остава непипната", () => {
    const bad = validateAndMigrateBackup(modern({ currency: "BGN", rate: -5 }));
    expect(bad.currency).toBe("EUR");
    expect(bad.rate).toBe(1);
    const good = validateAndMigrateBackup(modern({ currency: "BGN", rate: 1.95583 }));
    expect(good.currency).toBe("BGN");
    expect(good.rate).toBe(1.95583);
    const raw = modern();
    delete raw.currency;
    delete raw.rate;
    expect(validateAndMigrateBackup(raw).currency).toBeUndefined();
  });

  it("profileBudgets: само обекти; budgets, който не е обект, се маха", () => {
    const result = validateAndMigrateBackup(modern({ profileBudgets: { p1: { totalLimit: 5 }, p2: "x", p3: [] }, budgets: "много" }));
    expect(result.profileBudgets).toEqual({ p1: { totalLimit: 5 } });
    expect("budgets" in result).toBe(false);
  });

  it("липсващ profileCurrencies/profileBudgets се маха от резултата (копие до 1.5)", () => {
    const raw = modern();
    delete raw.profileCurrencies;
    delete raw.profileBudgets;
    const result = validateAndMigrateBackup(raw);
    expect("profileCurrencies" in result).toBe(false);
    expect("profileBudgets" in result).toBe(false);
  });
});

describe("validateAndMigrateBackup — „Месечна проверка“ (1.7)", () => {
  const rule = (over = {}) => ({ id: "c1", profileId: "p1", type: "expense", category: "Наем", minCount: 1, ...over });

  it("правилата минават през normalizeCheck: неправилните отпадат, липсващите полета се допълват", () => {
    const result = validateAndMigrateBackup(modern({
      monthlyChecks: [rule(), { id: "c2", type: "друго", category: "X" }, { id: "c3", type: "income", category: "  " }, null, rule({ id: "c4", minCount: "x", category: " Ток " })],
    }));
    expect(result.monthlyChecks.map((r) => r.id)).toEqual(["c1", "c4"]);
    expect(result.monthlyChecks[1]).toMatchObject({ category: "Ток", minCount: 1, warnIfMore: true, active: true, skippedMonths: [], startMonth: null });
  });

  it("правило без id получава ново, различно за всяко", () => {
    const result = validateAndMigrateBackup(modern({ monthlyChecks: [rule({ id: undefined }), rule({ id: "" })] }));
    const ids = result.monthlyChecks.map((r) => r.id);
    expect(ids[0]).toMatch(/^check_restored_\d+_0$/);
    expect(ids[1]).toMatch(/^check_restored_\d+_1$/);
    expect(ids[0]).not.toBe(ids[1]);
  });
});

describe("validateAndMigrateBackup — старо копие без профили (до 1.1)", () => {
  it("всичко отива в профил „По подразбиране“", () => {
    const result = validateAndMigrateBackup(minimal({
      savedFilters: [{ id: "f1" }],
      recurringItems: [{ id: "r1" }],
    }));
    expect(result.profiles).toHaveLength(1);
    expect(result.profiles[0]).toMatchObject({ id: "profile_default_legacy", name: "По подразбиране" });
    expect(result.activeProfileId).toBe("profile_default_legacy");
    expect(result.transactions.every((t) => t.profileId === "profile_default_legacy")).toBe(true);
    expect(result.savedFilters).toEqual([{ id: "f1", profileId: "profile_default_legacy" }]);
    expect(result.recurringItems).toEqual([{ id: "r1", profileId: "profile_default_legacy" }]);
  });

  it("празен списък profiles се третира като липсващ", () => {
    const result = validateAndMigrateBackup(minimal({ profiles: [] }));
    expect(result.profiles[0].id).toBe("profile_default_legacy");
  });

  it("без транзакции, но с повтарящи се или филтри — не е празно", () => {
    expect(validateAndMigrateBackup(minimal({ transactions: [], recurringItems: [{ id: "r1" }] })).profiles).toHaveLength(1);
    expect(validateAndMigrateBackup(minimal({ transactions: [], savedFilters: [{ id: "f1" }] })).profiles).toHaveLength(1);
  });

  it("правилата на „Месечна проверка“ също отиват в профила „По подразбиране“", () => {
    const result = validateAndMigrateBackup(minimal({
      transactions: [],
      monthlyChecks: [{ id: "c1", type: "expense", category: "Наем" }],
    }));
    expect(result.monthlyChecks[0].profileId).toBe("profile_default_legacy");
  });

  it("липсващи списъци остават липсващи и при миграция", () => {
    const result = validateAndMigrateBackup(minimal());
    expect(result.savedFilters).toBeUndefined();
    expect(result.recurringItems).toBeUndefined();
    expect("monthlyChecks" in result).toBe(false);
  });
});

describe("validCurrency", () => {
  it("EUR винаги е с курс 1, каквото и да е записано", () => {
    expect(validCurrency("EUR", 1)).toEqual({ currency: "EUR", rate: 1 });
    expect(validCurrency("EUR", 1.95)).toEqual({ currency: "EUR", rate: 1 });
    expect(validCurrency("EUR", undefined)).toEqual({ currency: "EUR", rate: 1 });
  });

  it("BGN с валиден курс се запазва (число или число като текст)", () => {
    expect(validCurrency("BGN", 1.95583)).toEqual({ currency: "BGN", rate: 1.95583 });
    expect(validCurrency("BGN", "1.95583")).toEqual({ currency: "BGN", rate: 1.95583 });
  });

  it.each([
    ["липсващ курс", undefined],
    ["нула", 0],
    ["отрицателен", -1.95],
    ["NaN", NaN],
    ["безкраен", Infinity],
    ["текст", "много"],
    ["празен текст", ""],
    ["null", null],
  ])("BGN с неправилен курс (%s) → EUR с курс 1", (_, rate) => {
    expect(validCurrency("BGN", rate)).toEqual({ currency: "EUR", rate: 1 });
  });

  it("липсваща или не-текстова валута → EUR с курс 1", () => {
    expect(validCurrency(undefined, 2)).toEqual({ currency: "EUR", rate: 1 });
    expect(validCurrency("", 2)).toEqual({ currency: "EUR", rate: 1 });
    expect(validCurrency(5, 2)).toEqual({ currency: "EUR", rate: 1 });
  });
});
