import { describe, it, expect } from "vitest";
import { splitDuplicates } from "../src/utils/duplicates";

const tx = (over = {}) => ({ id: "x", date: "05/03/2026", type: "expense", category: "Храна", amount: 10, ...over });

describe("splitDuplicates — дубликат е: същата дата, тип и категория и сума с разлика под 0,01", () => {
  it("точно съвпадение е дубликат", () => {
    const incoming = tx({ id: "n1" });
    const { duplicates, unique } = splitDuplicates([tx()], [incoming]);
    expect(duplicates).toEqual([incoming]);
    expect(unique).toEqual([]);
  });

  it("ключът има тип: същото, но приход вместо разход, не е дубликат", () => {
    const { duplicates, unique } = splitDuplicates([tx()], [tx({ id: "n1", type: "income" })]);
    expect(duplicates).toEqual([]);
    expect(unique).toHaveLength(1);
  });

  it("друга дата или друга категория не е дубликат", () => {
    const { unique } = splitDuplicates([tx()], [tx({ date: "06/03/2026" }), tx({ category: "Наем" })]);
    expect(unique).toHaveLength(2);
  });

  it("категорията се сравнява без значение на главни/малки букви (кирилица)", () => {
    const { duplicates } = splitDuplicates([tx({ category: "Наем" })], [tx({ category: "НАЕМ" })]);
    expect(duplicates).toHaveLength(1);
  });

  it("сума с разлика под 0,01 е дубликат, с разлика 0,02 — не", () => {
    expect(splitDuplicates([tx({ amount: 10 })], [tx({ amount: 10.005 })]).duplicates).toHaveLength(1);
    expect(splitDuplicates([tx({ amount: 10 })], [tx({ amount: 10.02 })]).duplicates).toHaveLength(0);
  });

  it("сумите като текст се сравняват като числа", () => {
    expect(splitDuplicates([tx({ amount: "10.00" })], [tx({ amount: 10 })]).duplicates).toHaveLength(1);
  });

  it("при няколко съществуващи в един ден се търси съвпадение във всяка", () => {
    const existing = [tx({ amount: 3 }), tx({ amount: 10 }), tx({ amount: 50 })];
    expect(splitDuplicates(existing, [tx({ amount: 50 })]).duplicates).toHaveLength(1);
    expect(splitDuplicates(existing, [tx({ amount: 11 })]).unique).toHaveLength(1);
  });

  it("две еднакви входящи срещу една съществуваща — и двете са дубликати", () => {
    const { duplicates } = splitDuplicates([tx()], [tx({ id: "n1" }), tx({ id: "n2" })]);
    expect(duplicates.map((t) => t.id)).toEqual(["n1", "n2"]);
  });

  it("редът на входящите се пази и в двата списъка", () => {
    const incoming = [tx({ id: "a", amount: 1 }), tx({ id: "b" }), tx({ id: "c", amount: 2 }), tx({ id: "d" })];
    const { duplicates, unique } = splitDuplicates([tx()], incoming);
    expect(duplicates.map((t) => t.id)).toEqual(["b", "d"]);
    expect(unique.map((t) => t.id)).toEqual(["a", "c"]);
  });

  it("без съществуващи всички входящи са уникални; без входящи — празни списъци", () => {
    expect(splitDuplicates([], [tx(), tx()]).unique).toHaveLength(2);
    expect(splitDuplicates([tx()], [])).toEqual({ duplicates: [], unique: [] });
  });
});
