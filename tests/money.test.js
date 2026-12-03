import { describe, it, expect } from "vitest";
import { roundCents } from "../src/utils/money";

describe("roundCents — закръгляване до цента", () => {
  it("маха двоичния шум: 0,1 + 0,2 е точно 0,3", () => {
    expect(roundCents(0.1 + 0.2)).toBe(0.3);
  });

  it("половинките нагоре: 1,005 → 1,01 и 2,675 → 2,68", () => {
    expect(roundCents(1.005)).toBe(1.01);
    expect(roundCents(2.675)).toBe(2.68);
  });

  it("отрицателните — по абсолютна стойност: −2,675 → −2,68", () => {
    expect(roundCents(-2.675)).toBe(-2.68);
    expect(roundCents(-1.005)).toBe(-1.01);
  });

  it("резултатът никога не е −0", () => {
    expect(Object.is(roundCents(-0.001), 0)).toBe(true);
    expect(Object.is(roundCents(-0), 0)).toBe(true);
  });

  it("цели числа и вече закръглени суми не се променят", () => {
    expect(roundCents(0)).toBe(0);
    expect(roundCents(10)).toBe(10);
    expect(roundCents(1234567.89)).toBe(1234567.89);
  });

  it("повече от два знака след запетаята се закръгляват", () => {
    expect(roundCents(1234567.891)).toBe(1234567.89);
    expect(roundCents(0.004)).toBe(0);
    expect(roundCents(0.005)).toBe(0.01);
  });

  it("сума като текст с точка се приема, с запетая не (става NaN)", () => {
    expect(roundCents("12.5")).toBe(12.5);
    expect(roundCents("12,5")).toBeNaN();
  });

  it("NaN и безкрайност минават непроменени (не се прикриват като 0)", () => {
    expect(roundCents(NaN)).toBeNaN();
    expect(roundCents(Infinity)).toBe(Infinity);
    expect(roundCents(-Infinity)).toBe(-Infinity);
  });
});
