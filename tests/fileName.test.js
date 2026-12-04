import { describe, it, expect } from "vitest";
import { sanitizeFileName, profileFileSuffix } from "../src/utils/fileName";

describe("sanitizeFileName — име на профил за име на файл", () => {
  it("обикновено име не се променя (и кирилицата остава)", () => {
    expect(sanitizeFileName("Лични")).toBe("Лични");
    expect(sanitizeFileName("Работа 2024")).toBe("Работа 2024");
  });
  it("забранените знаци / \\ : * ? \" < > | стават „-“", () => {
    expect(sanitizeFileName('a/b\\c:d*e?f"g<h>i|j')).toBe("a-b-c-d-e-f-g-h-i-j");
  });
  it("контролен знак става интервал; повторените интервали се събират", () => {
    expect(sanitizeFileName("a\u0000b")).toBe("a b");
    expect(sanitizeFileName("a    b")).toBe("a b");
  });
  it("интервалите и точките в двата края се махат", () => {
    expect(sanitizeFileName("  .име.  ")).toBe("име");
    expect(sanitizeFileName("...")).toBe("");
  });
  it("празно, null и undefined → празен низ", () => {
    expect(sanitizeFileName("")).toBe("");
    expect(sanitizeFileName(null)).toBe("");
    expect(sanitizeFileName(undefined)).toBe("");
  });
  it("дължината е най-много 60 знака", () => {
    expect(Array.from(sanitizeFileName("а".repeat(100))).length).toBe(60);
  });
  it("емоджитата не се късат наполовина", () => {
    const result = sanitizeFileName("😀".repeat(100));
    expect(Array.from(result).length).toBe(60);
    expect(result).toBe("😀".repeat(60));
  });
  it("точка в края след рязането се маха", () => {
    expect(sanitizeFileName("abcd.efgh", 5)).toBe("abcd");
  });
});

describe("profileFileSuffix", () => {
  it("името става „_име“", () => {
    expect(profileFileSuffix("Лични")).toBe("_Лични");
  });
  it("без име или от него не остава нищо → празен низ", () => {
    expect(profileFileSuffix("")).toBe("");
    expect(profileFileSuffix("...")).toBe("");
    expect(profileFileSuffix(null)).toBe("");
  });
});
