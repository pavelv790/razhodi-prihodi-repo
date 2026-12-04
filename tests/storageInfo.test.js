import { describe, it, expect, afterEach, vi } from "vitest";
import {
  STORAGE_WARN_RATIO,
  formatBytes,
  requestPersistentStorage,
  getStorageUsage,
} from "../src/utils/storageInfo";

afterEach(() => vi.unstubAllGlobals());

describe("formatBytes", () => {
  it("малки стойности — в байтове", () => {
    expect(formatBytes(0)).toBe("0 Б");
    expect(formatBytes(500)).toBe("500 Б");
  });
  it("1024 → 1 KB; 1536 → 1,5 KB (запетая като в български)", () => {
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("1,5 KB");
  });
  it("мегабайти и гигабайти; над 100 — без десетични", () => {
    expect(formatBytes(1024 * 1024)).toBe("1 MB");
    expect(formatBytes(150 * 1024 * 1024)).toBe("150 MB");
    expect(formatBytes(2.5 * 1024 * 1024 * 1024)).toBe("2,5 GB");
  });
});

describe("предупреждение за място", () => {
  it("прагът е 80 %", () => {
    expect(STORAGE_WARN_RATIO).toBe(0.8);
  });
});

describe("getStorageUsage", () => {
  it("браузър без оценка → null", async () => {
    vi.stubGlobal("navigator", {});
    expect(await getStorageUsage()).toBeNull();
  });
  it("50 от 200 → дял 0,25", async () => {
    vi.stubGlobal("navigator", { storage: { estimate: async () => ({ usage: 50, quota: 200 }) } });
    expect(await getStorageUsage()).toEqual({ usage: 50, quota: 200, ratio: 0.25 });
  });
  it("нулева или липсваща квота → null (не делим на нула)", async () => {
    vi.stubGlobal("navigator", { storage: { estimate: async () => ({ usage: 50, quota: 0 }) } });
    expect(await getStorageUsage()).toBeNull();
    vi.stubGlobal("navigator", { storage: { estimate: async () => ({ usage: 50 }) } });
    expect(await getStorageUsage()).toBeNull();
  });
  it("грешка на браузъра → null, не се хвърля", async () => {
    vi.stubGlobal("navigator", {
      storage: { estimate: async () => { throw new Error("x"); } },
    });
    expect(await getStorageUsage()).toBeNull();
  });
});

describe("requestPersistentStorage", () => {
  it("браузър без persist → false", async () => {
    vi.stubGlobal("navigator", {});
    expect(await requestPersistentStorage()).toBe(false);
  });
  it("вече постоянно → true, без ново питане", async () => {
    const persist = vi.fn();
    vi.stubGlobal("navigator", { storage: { persisted: async () => true, persist } });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });
  it("не е постоянно → пита и връща отговора на браузъра", async () => {
    vi.stubGlobal("navigator", { storage: { persisted: async () => false, persist: async () => true } });
    expect(await requestPersistentStorage()).toBe(true);
    vi.stubGlobal("navigator", { storage: { persisted: async () => false, persist: async () => false } });
    expect(await requestPersistentStorage()).toBe(false);
  });
  it("грешка → false, не се хвърля", async () => {
    vi.stubGlobal("navigator", { storage: { persist: async () => { throw new Error("x"); } } });
    expect(await requestPersistentStorage()).toBe(false);
  });
});
