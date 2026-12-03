import { describe, it, expect } from "vitest";
import {
  linkCategories,
  mergeCategoryLists,
  applyCategorySpelling,
  sameCategory,
  categoryKey,
} from "../src/utils/categoryMatch";

describe("sameCategory / categoryKey — без значение на главни и малки букви", () => {
  it("кирилица: „Наем“, „наем“ и „НАЕМ“ са една категория", () => {
    expect(sameCategory("Наем", "наем")).toBe(true);
    expect(sameCategory("Наем", "НАЕМ")).toBe(true);
    expect(categoryKey("Наем")).toBe(categoryKey("НАЕМ"));
  });

  it("интервалите около името се пренебрегват", () => {
    expect(sameCategory("  Храна ", "храна")).toBe(true);
  });

  it("различни имена не съвпадат", () => {
    expect(sameCategory("Храна", "Наем")).toBe(false);
    expect(sameCategory("Храна", "Храни")).toBe(false);
  });

  it("не-текст: еднакви стойности съвпадат, текст срещу не-текст — не", () => {
    expect(sameCategory(undefined, undefined)).toBe(true);
    expect(sameCategory(undefined, "Храна")).toBe(false);
    expect(sameCategory(null, undefined)).toBe(false);
  });

  it("ключът на не-текст не се смесва с ключа на текст „undefined“", () => {
    expect(categoryKey(undefined)).not.toBe(categoryKey("undefined"));
  });
});

describe("linkCategories", () => {
  it("съществуващото изписване печели и не се сменя; ново не се добавя", () => {
    const { added, resolve } = linkCategories(["Наем"], ["наем"]);
    expect(added).toEqual([]);
    expect(resolve("наем")).toBe("Наем");
  });

  it("добавя само липсващите, подрязани; между входящите първата срещната печели", () => {
    const { added, resolve } = linkCategories(["Храна"], ["  Хоби ", "хоби", "ХОБИ", "Храна"]);
    expect(added).toEqual(["Хоби"]);
    expect(resolve("ХОБИ")).toBe("Хоби");
  });

  it("пропуска празни и не-текстови елементи", () => {
    const { added } = linkCategories(["Храна", 5], ["", "   ", null, 7, "Транспорт"]);
    expect(added).toEqual(["Транспорт"]);
  });

  it("име извън списъка и извън входящите си остава същото; не-текст минава непроменен", () => {
    const { resolve } = linkCategories(["Храна"], []);
    expect(resolve("Непозната")).toBe("Непозната");
    expect(resolve(undefined)).toBeUndefined();
  });

  it("не променя подадените списъци", () => {
    const existing = ["Храна"];
    const incoming = ["Хоби"];
    linkCategories(existing, incoming);
    expect(existing).toEqual(["Храна"]);
    expect(incoming).toEqual(["Хоби"]);
  });
});

describe("mergeCategoryLists", () => {
  it("съществуващите първи, после новите; без дубликати по регистър", () => {
    expect(mergeCategoryLists(["Храна", "Наем"], ["наем", "Хоби"])).toEqual(["Храна", "Наем", "Хоби"]);
  });
});

describe("applyCategorySpelling", () => {
  const resolvers = {
    expense: linkCategories(["Наем"], []).resolve,
    income: linkCategories(["Заплата"], []).resolve,
  };

  it("записва изписването от списъка на съответния тип", () => {
    const result = applyCategorySpelling(
      [
        { type: "expense", category: "наем", amount: 400 },
        { type: "income", category: "ЗАПЛАТА", amount: 3000 },
      ],
      resolvers
    );
    expect(result.map((t) => t.category)).toEqual(["Наем", "Заплата"]);
  });

  it("транзакция, която вече е със същото изписване, остава същият обект", () => {
    const t = { type: "expense", category: "Наем", amount: 400 };
    expect(applyCategorySpelling([t], resolvers)[0]).toBe(t);
  });

  it("категориите се търсят по тип: „Заплата“ като разход остава непроменена", () => {
    const t = { type: "expense", category: "заплата", amount: 1 };
    expect(applyCategorySpelling([t], resolvers)[0].category).toBe("заплата");
  });

  it("тип без resolver не се пипа", () => {
    const t = { type: "other", category: "наем" };
    expect(applyCategorySpelling([t], resolvers)[0]).toBe(t);
  });
});
