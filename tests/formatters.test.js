import { describe, it, expect, afterEach, vi } from "vitest";
import {
  MAX_AMOUNT,
  formatAmount,
  formatDate,
  parseDate,
  autoFormatDate,
  isValidDate,
  getTodayString,
  getLocalDateKey,
  getFirstDayOfMonth,
  getLastDayOfMonth,
} from "../src/utils/formatters";

// Очакваните стойности са изведени на ръка (календар), не са копирани от резултата на функцията.

describe("formatDate — допълва нули до ДД/ММ/ГГГГ", () => {
  it("1/2/2024 става 01/02/2024", () => {
    expect(formatDate("1/2/2024")).toBe("01/02/2024");
  });
  it("празно остава празно; непълно (без година) се връща непроменено", () => {
    expect(formatDate("")).toBe("");
    expect(formatDate(undefined)).toBe("");
    expect(formatDate("5/5")).toBe("5/5");
  });
});

describe("parseDate — само пълна и реална дата", () => {
  it("29/02/2024 е валидна (високосна година)", () => {
    const d = parseDate("29/02/2024");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2024, 1, 29]);
  });
  it("29/02/2023 и 31/02/2024 не съществуват → null", () => {
    expect(parseDate("29/02/2023")).toBeNull();
    expect(parseDate("31/02/2024")).toBeNull();
    expect(parseDate("31/04/2024")).toBeNull();
  });
  it("ден и месец с една цифра се приемат", () => {
    const d = parseDate("1/3/2024");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2024, 2, 1]);
  });
  it("непълна година (31/12/20), текст и нетекст → null", () => {
    expect(parseDate("31/12/20")).toBeNull();
    expect(parseDate("abc")).toBeNull();
    expect(parseDate("")).toBeNull();
    expect(parseDate(null)).toBeNull();
    expect(parseDate(20240101)).toBeNull();
  });
  it("ден 0 и месец 13 → null", () => {
    expect(parseDate("00/01/2024")).toBeNull();
    expect(parseDate("10/13/2024")).toBeNull();
  });
});

describe("autoFormatDate — слага наклонените черти при писане", () => {
  it("до 2 цифри — без черта", () => {
    expect(autoFormatDate("1")).toBe("1");
    expect(autoFormatDate("15")).toBe("15");
  });
  it("3–4 цифри → ДД/ММ", () => {
    expect(autoFormatDate("150")).toBe("15/0");
    expect(autoFormatDate("1503")).toBe("15/03");
  });
  it("5–8 цифри → ДД/ММ/ГГГГ", () => {
    expect(autoFormatDate("15032")).toBe("15/03/2");
    expect(autoFormatDate("15032024")).toBe("15/03/2024");
  });
  it("повече от 8 цифри се режат; не-цифрите се махат", () => {
    expect(autoFormatDate("1503202499")).toBe("15/03/2024");
    expect(autoFormatDate("15/03/2024")).toBe("15/03/2024");
    expect(autoFormatDate("abc")).toBe("");
  });
});

describe("isValidDate — само ДД/ММ/ГГГГ с реална дата", () => {
  it("валидни", () => {
    expect(isValidDate("29/02/2024")).toBe(true);
    expect(isValidDate("31/12/2023")).toBe(true);
  });
  it("невалидни: несъществуваща, без нули, празно, ден 0", () => {
    expect(isValidDate("29/02/2023")).toBe(false);
    expect(isValidDate("1/1/2024")).toBe(false);
    expect(isValidDate("")).toBe(false);
    expect(isValidDate(null)).toBe(false);
    expect(isValidDate("00/01/2024")).toBe(false);
  });
});

describe("първи и последен ден на месец", () => {
  it("февруари 2024 (високосна) → 01/02/2024 и 29/02/2024", () => {
    expect(getFirstDayOfMonth(new Date(2024, 1, 15))).toBe("01/02/2024");
    expect(getLastDayOfMonth(new Date(2024, 1, 15))).toBe("29/02/2024");
  });
  it("февруари 2023 → последен ден 28", () => {
    expect(getLastDayOfMonth(new Date(2023, 1, 10))).toBe("28/02/2023");
  });
  it("декември → 31/12", () => {
    expect(getLastDayOfMonth(new Date(2024, 11, 5))).toBe("31/12/2024");
  });
  it("април (30 дни) → 30/04", () => {
    expect(getLastDayOfMonth(new Date(2024, 3, 1))).toBe("30/04/2024");
  });
});

describe("днешна дата по местно време", () => {
  afterEach(() => vi.useRealTimers());

  it("5 март 2024, 23:30 → 05/03/2024 и 2024-03-05", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 2, 5, 23, 30));
    expect(getTodayString()).toBe("05/03/2024");
    expect(getLocalDateKey()).toBe("2024-03-05");
  });
  it("1 януари 2025, 00:05 → 01/01/2025 и 2025-01-01", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 0, 1, 0, 5));
    expect(getTodayString()).toBe("01/01/2025");
    expect(getLocalDateKey()).toBe("2025-01-01");
  });
});

describe("сума", () => {
  it("горната граница е 1 000 000", () => {
    expect(MAX_AMOUNT).toBe(1000000);
  });
  it("винаги два знака след запетаята", () => {
    expect(formatAmount(1.5)).toBe("1,50");
    expect(formatAmount(0)).toBe("0,00");
    expect(formatAmount(12.345)).toMatch(/^12,3[45]$/);
  });
});
