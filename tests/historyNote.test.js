import { describe, it, expect } from "vitest";
import { getFirstMonth, formatFirstMonth } from "../src/utils/historyNote";

describe("getFirstMonth — месецът на най-старата транзакция", () => {
  it("без транзакции → null", () => {
    expect(getFirstMonth([])).toBeNull();
  });
  it("най-ранната от няколко (в различен ред)", () => {
    const list = [{ date: "15/03/2024" }, { date: "01/01/2023" }, { date: "31/12/2023" }];
    expect(getFirstMonth(list)).toEqual({ year: 2023, month: 1 });
  });
  it("една транзакция през декември → декември, не януари на следващата година", () => {
    expect(getFirstMonth([{ date: "31/12/2023" }])).toEqual({ year: 2023, month: 12 });
  });
  it("смяна на година: декември 2022 е преди януари 2023", () => {
    const list = [{ date: "05/01/2023" }, { date: "20/12/2022" }];
    expect(getFirstMonth(list)).toEqual({ year: 2022, month: 12 });
  });
});

describe("formatFirstMonth", () => {
  it("ММ/ГГГГ с нула отпред", () => {
    expect(formatFirstMonth({ year: 2023, month: 1 })).toBe("01/2023");
    expect(formatFirstMonth({ year: 2022, month: 12 })).toBe("12/2022");
  });
});
