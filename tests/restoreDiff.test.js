import { describe, it, expect } from "vitest";
import {
  diffTransactions, diffRecords, diffCategories, diffBudgets, diffCurrency, hasRestoreLoss,
} from "../src/utils/restoreDiff";

const tx = (id, over = {}) => ({ id, type: "expense", category: "Храна", date: "05/03/2026", amount: 10, description: "", ...over });
const ids = (list) => list.map((t) => t.id);

describe("diffTransactions", () => {
  it("еднакви списъци — няма разлики", () => {
    const list = [tx("a"), tx("b", { amount: 20 })];
    expect(diffTransactions(list, list.map((t) => ({ ...t })))).toEqual({ lost: [], appearing: [], changed: [] });
  });

  it("същото id със същото съдържание — една и съща; сумата 10 и „10.00“ са еднакви, интервалите в описанието не се броят", () => {
    const local = [tx("a", { amount: 10, description: " кафе " })];
    const backup = [tx("a", { amount: "10.00", description: "кафе" })];
    expect(diffTransactions(local, backup).changed).toEqual([]);
  });

  it("същото id, различна сума → „Променена“ (не „вероятно“)", () => {
    const result = diffTransactions([tx("a", { amount: 10 })], [tx("a", { amount: 12 })]);
    expect(result.changed).toHaveLength(1);
    expect(result.changed[0]).toMatchObject({ likely: false });
    expect(result.changed[0].from.amount).toBe(10);
    expect(result.changed[0].to.amount).toBe(12);
    expect(result.lost).toEqual([]);
    expect(result.appearing).toEqual([]);
  });

  it("различни id-та, но същото съдържание → една и съща (id-тата се сменят при възстановяване)", () => {
    expect(diffTransactions([tx("a")], [tx("z")])).toEqual({ lost: [], appearing: [], changed: [] });
  });

  it("само на устройството → „Ще изчезне“; само в копието → „Ще се появи“", () => {
    const result = diffTransactions([tx("a"), tx("b", { category: "Наем" })], [tx("a"), tx("c", { category: "Ток" })]);
    expect(ids(result.lost)).toEqual(["b"]);
    expect(ids(result.appearing)).toEqual(["c"]);
    expect(result.changed).toEqual([]);
  });

  it("един ден, тип и категория по една транзакция от двете страни → „Вероятно променена“", () => {
    const result = diffTransactions([tx("a", { amount: 10 })], [tx("z", { amount: 15 })]);
    expect(result.changed).toHaveLength(1);
    expect(result.changed[0]).toMatchObject({ likely: true });
    expect(result.lost).toEqual([]);
    expect(result.appearing).toEqual([]);
  });

  it("не е „вероятно“, ако в групата има повече от една транзакция — отива в изчезва/появява се", () => {
    const local = [tx("a", { amount: 1 }), tx("b", { amount: 2 })];
    const backup = [tx("y", { amount: 3 })];
    const result = diffTransactions(local, backup);
    expect(result.changed).toEqual([]);
    expect(ids(result.lost).sort()).toEqual(["a", "b"]);
    expect(ids(result.appearing)).toEqual(["y"]);
  });

  it("две еднакви на устройството срещу една в копието → една изчезва", () => {
    const result = diffTransactions([tx("a"), tx("b")], [tx("z")]);
    expect(result.lost).toHaveLength(1);
    expect(result.appearing).toEqual([]);
    expect(result.changed).toEqual([]);
  });

  it("транзакция без id се сравнява по съдържание", () => {
    const result = diffTransactions([{ ...tx("a"), id: undefined }], [tx("z")]);
    expect(result).toEqual({ lost: [], appearing: [], changed: [] });
  });

  it("смяна на категорията при същото id е „Променена“; в различен ден — изчезва и се появява", () => {
    expect(diffTransactions([tx("a")], [tx("a", { category: "Наем" })]).changed).toHaveLength(1);
    const moved = diffTransactions([tx("a")], [tx("z", { date: "06/03/2026" })]);
    expect(ids(moved.lost)).toEqual(["a"]);
    expect(ids(moved.appearing)).toEqual(["z"]);
  });

  it("подреждане: най-новите първи (по година, после месец, после ден)", () => {
    const local = [
      tx("old", { date: "31/12/2025", amount: 1 }),
      tx("new", { date: "01/02/2026", amount: 2 }),
      tx("mid", { date: "15/01/2026", amount: 3 }),
    ];
    expect(ids(diffTransactions(local, []).lost)).toEqual(["new", "mid", "old"]);
  });

  it("празни списъци", () => {
    expect(diffTransactions([], [])).toEqual({ lost: [], appearing: [], changed: [] });
    expect(ids(diffTransactions([], [tx("a")]).appearing)).toEqual(["a"]);
  });
});

describe("diffRecords (повтарящи се, филтри, правила)", () => {
  const rec = (id, name, amount) => ({ id, name, amount });
  const key = (r) => r.name.toLowerCase();
  const fields = ["amount"];

  it("същото id и същите полета — няма разлики", () => {
    expect(diffRecords([rec("1", "Наем", 400)], [rec("1", "Наем", 400)], key, fields)).toEqual({ lost: [], appearing: [], changed: [] });
  });

  it("същото id, различно поле → „changed“ с името на полето", () => {
    const result = diffRecords([rec("1", "Наем", 400)], [rec("1", "Наем", 450)], key, fields);
    expect(result.changed).toHaveLength(1);
    expect(result.changed[0].fields).toEqual(["amount"]);
  });

  it("различно id, но същият ключ (без значение на регистъра) → същото; различно поле → „changed“", () => {
    expect(diffRecords([rec("1", "Наем", 400)], [rec("9", "НАЕМ", 400)], key, fields).changed).toEqual([]);
    const result = diffRecords([rec("1", "Наем", 400)], [rec("9", "НАЕМ", 500)], key, fields);
    expect(result.changed).toHaveLength(1);
    expect(result.lost).toEqual([]);
    expect(result.appearing).toEqual([]);
  });

  it("само на устройството → lost; само в копието → appearing", () => {
    const result = diffRecords([rec("1", "Наем", 400)], [rec("2", "Ток", 50)], key, fields);
    expect(result.lost.map((r) => r.id)).toEqual(["1"]);
    expect(result.appearing.map((r) => r.id)).toEqual(["2"]);
  });

  it("липсващо поле и null се смятат за едно и също", () => {
    const result = diffRecords([{ id: "1", name: "Наем" }], [{ id: "1", name: "Наем", amount: null }], key, fields);
    expect(result.changed).toEqual([]);
  });

  it("сравнява и вложени стойности (списък на дати)", () => {
    const a = [{ id: "1", name: "Х", days: [1, 2] }];
    const b = [{ id: "1", name: "Х", days: [1, 3] }];
    expect(diffRecords(a, b, key, ["days"]).changed[0].fields).toEqual(["days"]);
  });
});

describe("diffCategories", () => {
  it("липсващи и добавени — без значение на регистъра (кирилица), по тип", () => {
    const result = diffCategories(
      { expense: ["Наем", "Хоби"], income: ["Заплата"] },
      { expense: ["НАЕМ", "Храна"], income: ["заплата", "Бонус"] }
    );
    expect(result.lost).toEqual([{ type: "expense", name: "Хоби" }]);
    expect(result.added).toEqual([{ type: "expense", name: "Храна" }, { type: "income", name: "Бонус" }]);
  });

  it("липсващ тип е като празен списък", () => {
    expect(diffCategories({ expense: ["Храна"] }, {})).toEqual({ lost: [{ type: "expense", name: "Храна" }], added: [] });
    expect(diffCategories({}, { income: ["Бонус"] })).toEqual({ lost: [], added: [{ type: "income", name: "Бонус" }] });
  });

  it("една и съща категория в различен тип не се смесва", () => {
    const result = diffCategories({ expense: ["Заплата"], income: [] }, { expense: [], income: ["Заплата"] });
    expect(result.lost).toEqual([{ type: "expense", name: "Заплата" }]);
    expect(result.added).toEqual([{ type: "income", name: "Заплата" }]);
  });
});

describe("diffBudgets — периодът не се сравнява", () => {
  it("еднакви лимити — няма разлики, дори периодът да е различен", () => {
    const local = { totalLimit: 500, categoryLimits: { Храна: 200 }, fromDate: "01/03/2026", toDate: "31/03/2026" };
    const restored = { totalLimit: "500", categoryLimits: { Храна: "200" }, fromDate: "01/11/2026", toDate: "30/11/2026" };
    expect(diffBudgets(local, restored)).toEqual([]);
  });

  it("променен общ лимит", () => {
    expect(diffBudgets({ totalLimit: 500 }, { totalLimit: 600 })).toEqual([{ label: "Общ лимит", from: 500, to: 600 }]);
  });

  it("празен лимит, null и липсващ са без лимит (няма разлика помежду им)", () => {
    expect(diffBudgets({ totalLimit: "" }, { totalLimit: null })).toEqual([]);
    expect(diffBudgets(undefined, {})).toEqual([]);
    expect(diffBudgets({ totalLimit: "abc" }, undefined)).toEqual([]);
  });

  it("добавен и махнат лимит по категория", () => {
    const result = diffBudgets({ categoryLimits: { Храна: 200 } }, { categoryLimits: { Наем: 400 } });
    expect(result).toEqual([
      { label: "Храна", from: 200, to: null },
      { label: "Наем", from: null, to: 400 },
    ]);
  });

  it("лимит 0 е лимит, различен от липсващ", () => {
    expect(diffBudgets({ totalLimit: 0 }, { totalLimit: "" })).toEqual([{ label: "Общ лимит", from: 0, to: null }]);
  });
});

describe("diffCurrency", () => {
  it("няма данни от едната страна → null", () => {
    expect(diffCurrency(null, { currency: "EUR", rate: 1 })).toBeNull();
    expect(diffCurrency({ currency: "EUR", rate: 1 }, undefined)).toBeNull();
  });

  it("същата валута и курс → null; курс като текст и мъничка разлика не се броят", () => {
    expect(diffCurrency({ currency: "BGN", rate: 1.95583 }, { currency: "BGN", rate: "1.95583" })).toBeNull();
    expect(diffCurrency({ currency: "BGN", rate: 1.95583 }, { currency: "BGN", rate: 1.95583 + 1e-12 })).toBeNull();
  });

  it("друга валута или друг курс → { from, to }", () => {
    const eur = { currency: "EUR", rate: 1 };
    const bgn = { currency: "BGN", rate: 1.95583 };
    expect(diffCurrency(eur, bgn)).toEqual({ from: eur, to: bgn });
    expect(diffCurrency(bgn, { currency: "BGN", rate: 2 })).not.toBeNull();
  });
});

describe("hasRestoreLoss — дали да се покаже прозорецът „Ще бъдат изтрити или променени данни“", () => {
  const none = () => ({
    transactions: { lost: [], changed: [], appearing: [] },
    categories: { lost: [], added: [] },
    budgets: [],
    currency: null,
    recurring: { lost: [], changed: [], appearing: [] },
    filters: { lost: [], changed: [], appearing: [] },
    checks: { lost: [], changed: [], appearing: [] },
  });

  it("без разлики → false", () => {
    expect(hasRestoreLoss(none())).toBe(false);
  });

  it("само нови неща (ще се появи, добавени категории) не са загуба → false", () => {
    const r = none();
    r.transactions.appearing = [tx("a")];
    r.categories.added = [{ type: "expense", name: "Хоби" }];
    r.recurring.appearing = [{}];
    r.filters.appearing = [{}];
    r.checks.appearing = [{}];
    expect(hasRestoreLoss(r)).toBe(false);
  });

  it.each([
    ["изчезващи транзакции", (r) => { r.transactions.lost = [tx("a")]; }],
    ["променени транзакции", (r) => { r.transactions.changed = [{}]; }],
    ["изчезваща категория", (r) => { r.categories.lost = [{}]; }],
    ["променен бюджет", (r) => { r.budgets = [{}]; }],
    ["друга валута", (r) => { r.currency = { from: {}, to: {} }; }],
    ["изчезващи повтарящи се", (r) => { r.recurring.lost = [{}]; }],
    ["променени повтарящи се", (r) => { r.recurring.changed = [{}]; }],
    ["изчезващи филтри", (r) => { r.filters.lost = [{}]; }],
    ["променени филтри", (r) => { r.filters.changed = [{}]; }],
    ["изчезващи правила", (r) => { r.checks.lost = [{}]; }],
    ["променени правила", (r) => { r.checks.changed = [{}]; }],
  ])("%s → true", (_, apply) => {
    const r = none();
    apply(r);
    expect(hasRestoreLoss(r)).toBe(true);
  });
});
