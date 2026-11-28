import { useState, useEffect } from "react";
import { runTx, replaceByProfile, reportDBError } from "../utils/db";
import { normalizeCheck, getCurrentMonthKey } from "../utils/monthlyCheck";
import { sameCategory } from "../utils/categoryMatch";

// Правилата на „Месечна проверка“ по профил (модел — в utils/monthlyCheck.js). Устроен като useRecurring:
// един store за всички профили, всяко правило се записва поотделно, списъкът в state се сменя
// само при успешен запис в базата.
const STORE = "monthly_checks";

// При грешка отхвърля: провалено четене не е „няма правила“
const loadByProfile = async (profileId) => {
  const all = (await runTx(STORE, "readonly", (store) => store.getAll())) || [];
  return all
    .filter((r) => r.profileId === profileId)
    .map(normalizeCheck)
    .filter(Boolean);
};

const saveOne = async (item) => {
  try {
    await runTx(STORE, "readwrite", (store) => store.put(item));
    return true;
  } catch (err) {
    reportDBError();
    console.error("Грешка при запис на правило за месечна проверка", err);
    return false;
  }
};

const deleteOne = async (id) => {
  try {
    await runTx(STORE, "readwrite", (store) => store.delete(id));
    return true;
  } catch (err) {
    reportDBError();
    console.error("Грешка при изтриване на правило за месечна проверка", err);
    return false;
  }
};

const EMPTY = [];

export const useMonthlyChecks = (profileId) => {
  // Списъкът се пази заедно с профила, за който е зареден. Веднага след смяна на профил isLoaded е
  // false и checks е празен, без да се нулира state в ефекта (както целта в useRecurring, 1А-02)
  const [loaded, setLoaded] = useState({ profileId: null, checks: EMPTY });
  const isLoaded = !!profileId && loaded.profileId === profileId;
  const checks = isLoaded ? loaded.checks : EMPTY;
  // Сменя списъка само ако в state още е профилът, за който е бил записът (иначе — смяна на профил
  // по време на записа — новият профил не получава чуждо правило)
  const setChecksFor = (targetProfileId, update) =>
    setLoaded((prev) => (prev.profileId === targetProfileId ? { ...prev, checks: update(prev.checks) } : prev));

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    loadByProfile(profileId).then((data) => {
      if (cancelled) return;
      setLoaded({ profileId, checks: data });
    }).catch((err) => {
      if (cancelled) return;
      // isLoaded остава false
      reportDBError();
      console.error("Грешка при зареждане на правилата за месечна проверка от IndexedDB", err);
    });
    return () => { cancelled = true; };
  }, [profileId]);

  // Новото правило важи от текущия месец: автоматичната проверка не го прилага за по-стари месеци
  const addCheck = async (fields) => {
    const item = normalizeCheck({
      ...fields,
      id: `check_${Date.now()}`,
      profileId,
      skippedMonths: [],
      startMonth: getCurrentMonthKey(),
    });
    if (!item || !(await saveOne(item))) return false;
    setChecksFor(item.profileId, (prev) => [...prev, item]);
    return true;
  };

  const editCheck = async (id, updates) => {
    const current = checks.find((r) => r.id === id);
    if (!current) return false;
    const item = normalizeCheck({ ...current, ...updates, id, profileId: current.profileId });
    if (!item || !(await saveOne(item))) return false;
    setChecksFor(item.profileId, (prev) => prev.map((r) => (r.id === id ? item : r)));
    return true;
  };

  const deleteCheck = async (id) => {
    if (!(await deleteOne(id))) return false;
    setChecksFor(profileId, (prev) => prev.filter((r) => r.id !== id));
    return true;
  };

  // „Не очаквам за този месец“ (skipped: true) или връщане обратно (false); key — "YYYY-MM"
  const setMonthSkipped = (id, key, skipped) => {
    const current = checks.find((r) => r.id === id);
    if (!current) return Promise.resolve(false);
    const rest = current.skippedMonths.filter((m) => m !== key);
    return editCheck(id, { skippedMonths: skipped ? [...rest, key] : rest });
  };

  // Преименуване на категория от даден тип: правилата от този тип — винаги; правилата „Без значение“
  // — само при includeAny (когато другият тип няма категория със същото име; иначе правилото остава
  // към нея). Всички в ЕДНА транзакция; връща true/false както renameCategory в useRecurring.
  const renameCategory = async (type, oldName, newName, { includeAny = false } = {}) => {
    const changed = checks
      .filter((r) => (r.type === type || (includeAny && r.type === "any")) && sameCategory(r.category, oldName))
      .map((r) => ({ ...r, category: newName }));
    if (changed.length === 0) return true;
    try {
      await runTx(STORE, "readwrite", (store) => changed.forEach((r) => store.put(r)));
    } catch (err) {
      reportDBError();
      console.error("Грешка при преименуване на категория в правилата за месечна проверка", err);
      return false;
    }
    const byId = Object.fromEntries(changed.map((r) => [r.id, r]));
    setChecksFor(profileId, (prev) => prev.map((r) => byId[r.id] || r));
    return true;
  };

  // При грешка отхвърля, за да спре изтриването на профила
  const deleteAllByProfile = async (targetProfileId) => {
    try {
      await replaceByProfile(STORE, targetProfileId);
    } catch (err) {
      reportDBError();
      console.error("Грешка при изтриване на правилата за месечна проверка по профил", err);
      throw err;
    }
    setChecksFor(targetProfileId, () => EMPTY);
  };

  // Заменя правилата на профила (възстановяване). Връща true/false — възстановяването спира при провал
  const restoreChecks = async (items, targetProfileId) => {
    try {
      const target = targetProfileId || profileId;
      const withProfile = items
        .map((r) => normalizeCheck({ ...r, profileId: target }))
        .filter(Boolean);
      await replaceByProfile(STORE, target, withProfile);
      if (target === profileId) setLoaded({ profileId: target, checks: withProfile });
      return true;
    } catch (err) {
      reportDBError();
      console.error("Грешка при възстановяване на правилата за месечна проверка", err);
      return false;
    }
  };

  return {
    checks,
    isLoaded,
    addCheck,
    editCheck,
    deleteCheck,
    setMonthSkipped,
    renameCategory,
    deleteAllByProfile,
    restoreChecks,
  };
};
