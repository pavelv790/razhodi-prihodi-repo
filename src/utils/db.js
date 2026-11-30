const DB_NAME = "finance_db";
// 10 — добавен store „monthly_checks“ (правилата на „Месечна проверка“); старите store-ове не се пипат
const DB_VERSION = 10;

let dbPromise = null;
let currentDB = null;

// Забравя затворена връзка, за да отвори следващото openDB() нова (одит 2026-10, 1А-06)
const forgetDB = (db) => {
  if (currentDB !== db) return;
  currentDB = null;
  dbPromise = null;
};

export const openDB = () => {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      try {
      if (!db.objectStoreNames.contains("transactions"))
        db.createObjectStore("transactions", { keyPath: "id" });
      if (!db.objectStoreNames.contains("categories"))
        db.createObjectStore("categories", { keyPath: "type" });
      if (!db.objectStoreNames.contains("saved_filters"))
        db.createObjectStore("saved_filters", { keyPath: "id" });
      if (!db.objectStoreNames.contains("currency"))
        db.createObjectStore("currency", { keyPath: "id" });
      if (!db.objectStoreNames.contains("budgets"))
        db.createObjectStore("budgets", { keyPath: "id" });
      if (!db.objectStoreNames.contains("profiles"))
        db.createObjectStore("profiles", { keyPath: "id" });
      if (!db.objectStoreNames.contains("recurring"))
         db.createObjectStore("recurring", { keyPath: "id" });
      if (!db.objectStoreNames.contains("last_filter"))
         db.createObjectStore("last_filter", { keyPath: "id" });
      if (!db.objectStoreNames.contains("monthly_checks"))
         db.createObjectStore("monthly_checks", { keyPath: "id" });
    } catch (err) {
      dbPromise = null;
      reject(err);
    }
  };
    req.onblocked = () => {
      alert("Приложението е отворено в друг раздел или прозорец със стара версия. Затворете всички други раздели с приложението и презаредете тази страница.");
    };
    req.onsuccess = (e) => {
      const db = e.target.result;
      currentDB = db;
      // Браузърът може да затвори връзката (напр. iOS Safari след връщане от фон), а по-нова версия
      // в друг раздел иска да я освободим — и в двата случая следващото openDB() отваря нова
      db.onclose = () => forgetDB(db);
      db.onversionchange = () => {
        db.close();
        forgetDB(db);
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null; // позволява retry при грешка
      reject(req.error);
    };
  });
  return dbPromise;
};

// Отваря транзакция; ако кешираната връзка вече е затворена (InvalidStateError), отваря нова
// и опитва още веднъж (одит 2026-10, 1А-06)
const openTransaction = async (storeName, mode) => {
  const db = await openDB();
  try {
    return db.transaction(storeName, mode);
  } catch (err) {
    if (err?.name !== "InvalidStateError") throw err;
    forgetDB(db);
    return (await openDB()).transaction(storeName, mode);
  }
};

// Изпълнява fn(store, tx) в една транзакция и чака тя да завърши. Връща това, което fn върне —
// ако е заявка (IDBRequest), нейния result. При грешка, отказ (abort) или изключение във fn
// транзакцията се отменя изцяло и промисът се отхвърля (одит 2026-10, 1А-04, 1А-05, 1А-09).
// Съобщението към потребителя (reportDBError) е работа на извикващия.
const runInTx = async (storeNames, mode, fn) => {
  const tx = await openTransaction(storeNames, mode);
  return new Promise((resolve, reject) => {
    let out;
    const fail = () => {
      noteQuotaError(tx.error);
      reject(tx.error || new Error("Операцията с базата беше прекъсната."));
    };
    tx.oncomplete = () => resolve(out instanceof IDBRequest ? out.result : out);
    tx.onerror = fail;
    tx.onabort = fail;
    try {
      out = fn(tx);
    } catch (err) {
      noteQuotaError(err);
      try { tx.abort(); } catch { /* транзакцията вече е приключила */ }
      reject(err);
    }
  });
};

export const runTx = (storeName, mode, fn) =>
  runInTx(storeName, mode, (tx) => fn(tx.objectStore(storeName), tx));

// Същото върху няколко store-а в ЕДНА транзакция: или всичко, или нищо (одит 2026-10, 1А-12).
// fn получава транзакцията (tx.objectStore(име) за всеки от списъка).
export const runMultiTx = (storeNames, mode, fn) => runInTx(storeNames, mode, fn);

// Изтрива всичко за един профил — във всички store-ове, в една транзакция: при грешка не е изтрито
// нищо (профилът остава цял), при успех не остава нищо (одит 2026-10, 1А-12). Хранилищата с ключ
// профила (категории, валута, бюджети, последен филтър, самият профил) се трият по ключ, останалите —
// по полето profileId.
const KEYED_BY_PROFILE_STORES = ["categories", "currency", "budgets", "last_filter", "profiles"];
const FILTERED_BY_PROFILE_STORES = ["transactions", "recurring", "monthly_checks", "saved_filters"];
export const deleteProfileData = (profileId) =>
  runMultiTx([...FILTERED_BY_PROFILE_STORES, ...KEYED_BY_PROFILE_STORES], "readwrite", (tx) => {
    KEYED_BY_PROFILE_STORES.forEach((name) => tx.objectStore(name).delete(profileId));
    FILTERED_BY_PROFILE_STORES.forEach((name) => {
      const store = tx.objectStore(name);
      const req = store.getAll();
      req.onsuccess = () => {
        (req.result || []).forEach((r) => {
          if (r.profileId === profileId) store.delete(r.id);
        });
      };
    });
  });

// Липса на място на устройството (Б2а): runTx си отбелязва QuotaExceededError, а reportDBError —
// викана от извикващия веднага след отхвърления промис — го предава на лентата, без да се променят
// десетките места, които я викат. Отбелязаното важи само за кратко (стара грешка не се лепи на нова).
const QUOTA_REPORT_WINDOW_MS = 3000;
let lastQuotaErrorAt = 0;
function noteQuotaError(err) {
  if (err?.name === "QuotaExceededError") lastQuotaErrorAt = Date.now();
}

// Заменя записите на един профил в store с records (празен списък — само ги изтрива). Четенето и
// записът са в ЕДНА транзакция: паралелен запис за друг профил не може да се вклини между тях и да
// върне старото му състояние, както при отделни readonly + readwrite (одит 2026-10, 1А-10).
// Записите на другите профили не се пипат. Грешка → отхвърля (както runTx).
export const replaceByProfile = (storeName, profileId, records = []) =>
  runTx(storeName, "readwrite", (store) => {
    const req = store.getAll();
    req.onsuccess = () => {
      (req.result || []).forEach((r) => {
        if (r.profileId === profileId) store.delete(r.id);
      });
      records.forEach((r) => store.put(r));
    };
  });

// Уведомяване на UI при провален запис в базата (иначе провалите са тихи)
let dbErrorCallback = null;
export function onDBWriteError(callback) {
  dbErrorCallback = callback;
}
// Обратната връзка получава { quota: true }, когато последната грешка е липса на място.
export function reportDBError() {
  const quota = Date.now() - lastQuotaErrorAt < QUOTA_REPORT_WINDOW_MS;
  try { if (dbErrorCallback) dbErrorCallback({ quota }); } catch { /* никога не хвърля */ }
}