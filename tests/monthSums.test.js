import { describe, it, expect } from "vitest";
import { buildMonthSums, rollingAverage } from "../src/utils/monthSums";

// Датите са „ДД/ММ/ГГГГ“; месецът в заявките е 1–12 (не 0–11, както в monthlyCheck.js)
const tx = (type, category, date, amount) => ({ type, category, date, amount });

describe("buildMonthSums", () => {
  const sums = buildMonthSums([
    tx("expense", "Храна", "05/03/2026", 10),
    tx("expense", "Храна", "20/03/2026", "5.5"),
    tx("expense", "Наем", "01/03/2026", 400),
    tx("expense", "Храна", "31/03/2025", 7),
    tx("income", "Заплата", "10/03/2026", 3000),
    tx("expense", "Храна", "31/01/2026", 2),
  ]);

  it("сумата на категория за месец (сумите като текст се броят)", () => {
    expect(sums.category("expense", "Храна", 2026, 3)).toBe(15.5);
    expect(sums.category("expense", "Наем", 2026, 3)).toBe(400);
  });

  it("общата сума на тип за месец", () => {
    expect(sums.total("expense", 2026, 3)).toBe(415.5);
    expect(sums.total("income", 2026, 3)).toBe(3000);
  });

  it("годините и месеците не се смесват; 31-во число влиза в своя месец", () => {
    expect(sums.category("expense", "Храна", 2025, 3)).toBe(7);
    expect(sums.category("expense", "Храна", 2026, 1)).toBe(2);
    expect(sums.total("expense", 2026, 2)).toBe(0);
  });

  it("типовете не се смесват: „Заплата“ като разход е 0", () => {
    expect(sums.category("expense", "Заплата", 2026, 3)).toBe(0);
  });

  it("липсващ месец, категория или тип → 0", () => {
    expect(sums.category("expense", "Хоби", 2026, 3)).toBe(0);
    expect(sums.total("transfer", 2026, 3)).toBe(0);
  });

  it("без транзакции — всичко е 0", () => {
    const empty = buildMonthSums([]);
    expect(empty.total("expense", 2026, 1)).toBe(0);
    expect(empty.category("expense", "Храна", 2026, 1)).toBe(0);
  });

  it("категориите се различават по точно изписване (регистърът се пази)", () => {
    const s = buildMonthSums([tx("expense", "Храна", "01/01/2026", 1), tx("expense", "храна", "01/01/2026", 2)]);
    expect(s.category("expense", "Храна", 2026, 1)).toBe(1);
    expect(s.category("expense", "храна", 2026, 1)).toBe(2);
    expect(s.total("expense", 2026, 1)).toBe(3);
  });
});

describe("rollingAverage", () => {
  const sums = buildMonthSums([
    tx("expense", "Храна", "10/12/2025", 30),
    tx("expense", "Храна", "10/01/2026", 60),
    tx("expense", "Храна", "10/02/2026", 90),
    tx("expense", "Наем", "10/02/2026", 300),
  ]);

  it("средно за период до целевия месец включително, през смяна на годината", () => {
    expect(rollingAverage(sums, "expense", "Храна", 2026, 2, 3)).toBe(60);
  });

  it("без категория (null) — целият тип", () => {
    expect(rollingAverage(sums, "expense", null, 2026, 2, 3)).toBe((30 + 60 + 390) / 3);
  });

  it("период 1 е самият месец", () => {
    expect(rollingAverage(sums, "expense", "Храна", 2026, 2, 1)).toBe(90);
  });

  it("делителят е целият период, дори в началото няма данни", () => {
    expect(rollingAverage(sums, "expense", "Храна", 2025, 12, 12)).toBe(30 / 12);
  });

  it("период, по-дълъг от година, минава през няколко години", () => {
    expect(rollingAverage(sums, "expense", "Храна", 2026, 2, 26)).toBe(180 / 26);
  });

  it("няма данни → 0", () => {
    expect(rollingAverage(sums, "income", null, 2026, 2, 3)).toBe(0);
  });
});
