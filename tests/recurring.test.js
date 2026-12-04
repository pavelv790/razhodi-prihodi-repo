import { describe, it, expect } from "vitest";
import { getPendingDates, getCustomDays } from "../src/hooks/useRecurring";

// Графикът на повтарящите се транзакции. „Днес“ се подава изрично, затова тестът не зависи от часовника.
// Очакваните дати са изведени на ръка по календара.
const today = (y, m, d) => new Date(y, m - 1, d);
const item = (extra) => ({ period: "monthly", startDate: "01/01/2024", ...extra });

describe("месечно повторение", () => {
  it("31-во число: късите месеци получават последния си ден (2024 е високосна)", () => {
    const dates = getPendingDates(item({ startDate: "31/01/2024" }), today(2024, 5, 1));
    expect(dates).toEqual(["31/01/2024", "29/02/2024", "31/03/2024", "30/04/2024"]);
  });
  it("31-во число в невисокосна година: февруари → 28", () => {
    const dates = getPendingDates(item({ startDate: "31/01/2023" }), today(2023, 3, 31));
    expect(dates).toEqual(["31/01/2023", "28/02/2023", "31/03/2023"]);
  });
  it("не предлага дата след днес; днешната дата влиза", () => {
    expect(getPendingDates(item({ startDate: "15/01/2024" }), today(2024, 2, 14))).toEqual(["15/01/2024"]);
    expect(getPendingDates(item({ startDate: "15/01/2024" }), today(2024, 2, 15))).toEqual([
      "15/01/2024",
      "15/02/2024",
    ]);
  });
  it("смяна на година: декември → януари", () => {
    const dates = getPendingDates(item({ startDate: "10/11/2023" }), today(2024, 1, 10));
    expect(dates).toEqual(["10/11/2023", "10/12/2023", "10/01/2024"]);
  });
  it("вече добавените (до lastAdded) не се предлагат пак", () => {
    const dates = getPendingDates(
      item({ startDate: "15/01/2024", lastAdded: "15/02/2024" }),
      today(2024, 4, 20)
    );
    expect(dates).toEqual(["15/03/2024", "15/04/2024"]);
  });
  it("крайна дата: не се предлага нищо след нея", () => {
    const dates = getPendingDates(
      item({ startDate: "15/01/2024", endDate: "15/03/2024" }),
      today(2024, 6, 1)
    );
    expect(dates).toEqual(["15/01/2024", "15/02/2024", "15/03/2024"]);
  });
});

describe("годишно повторение", () => {
  it("29.02: в невисокосна година → 28.02, пак 29.02 във високосна", () => {
    const dates = getPendingDates(
      { period: "yearly", startDate: "29/02/2024" },
      today(2028, 3, 1)
    );
    expect(dates).toEqual(["29/02/2024", "28/02/2025", "28/02/2026", "28/02/2027", "29/02/2028"]);
  });
});

describe("седмично, дневно и през N дни", () => {
  it("седмично: на всеки 7 дни, включително днес", () => {
    const dates = getPendingDates({ period: "weekly", startDate: "01/01/2024" }, today(2024, 1, 22));
    expect(dates).toEqual(["01/01/2024", "08/01/2024", "15/01/2024", "22/01/2024"]);
  });
  it("дневно: през края на годината", () => {
    const dates = getPendingDates({ period: "daily", startDate: "30/12/2023" }, today(2024, 1, 2));
    expect(dates).toEqual(["30/12/2023", "31/12/2023", "01/01/2024", "02/01/2024"]);
  });
  it("през 10 дни", () => {
    const dates = getPendingDates(
      { period: "custom", customDays: 10, startDate: "01/01/2024" },
      today(2024, 1, 25)
    );
    expect(dates).toEqual(["01/01/2024", "11/01/2024", "21/01/2024"]);
  });
  it("през 10 дни с lastAdded 11/01 → само 21/01", () => {
    const dates = getPendingDates(
      { period: "custom", customDays: 10, startDate: "01/01/2024", lastAdded: "11/01/2024" },
      today(2024, 1, 25)
    );
    expect(dates).toEqual(["21/01/2024"]);
  });
});

describe("защити", () => {
  it("начало в бъдещето → няма предложени дати", () => {
    expect(getPendingDates(item({ startDate: "01/06/2030" }), today(2024, 1, 1))).toEqual([]);
  });
  it("повредена начална дата → няма дати", () => {
    expect(getPendingDates(item({ startDate: "31/02/2024" }), today(2024, 6, 1))).toEqual([]);
    expect(getPendingDates(item({ startDate: "" }), today(2024, 6, 1))).toEqual([]);
  });
  it("повредена крайна дата или lastAdded → няма дати (не се приема за „няма“)", () => {
    expect(getPendingDates(item({ endDate: "боклук" }), today(2024, 6, 1))).toEqual([]);
    expect(getPendingDates(item({ lastAdded: "боклук" }), today(2024, 6, 1))).toEqual([]);
  });
  it("най-много 366 дати наведнъж (дневно, две години назад)", () => {
    const dates = getPendingDates({ period: "daily", startDate: "01/01/2020" }, today(2022, 1, 1));
    expect(dates.length).toBe(366);
    expect(dates[0]).toBe("01/01/2020");
    expect(dates[365]).toBe("31/12/2020");
  });
});

describe("getCustomDays — брой дни", () => {
  it("цяло число ≥ 1 се приема; дробното се реже; лошото става 1", () => {
    expect(getCustomDays({ customDays: 10 })).toBe(10);
    expect(getCustomDays({ customDays: 2.9 })).toBe(2);
    expect(getCustomDays({ customDays: 0 })).toBe(1);
    expect(getCustomDays({ customDays: -5 })).toBe(1);
    expect(getCustomDays({ customDays: "abc" })).toBe(1);
    expect(getCustomDays({})).toBe(1);
  });
});
