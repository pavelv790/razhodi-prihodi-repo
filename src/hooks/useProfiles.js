import { useState, useEffect, useRef } from "react";
import { runTx, reportDBError } from "../utils/db";

const STORE = "profiles";

// Профил без име (повреден запис) чупеше създаването и преименуването — p.name.toLowerCase() (одит 2026-10, 1А-11)
const UNNAMED_PROFILE = "Без име";
const withValidName = (p) => (typeof p.name === "string" && p.name.trim() ? p : { ...p, name: UNNAMED_PROFILE });

// При грешка отхвърля: провалено четене не е „няма профили“ (иначе приложението иска нов профил)
const loadAll = async () =>
  ((await runTx(STORE, "readonly", (store) => store.getAll())) || []).map(withValidName);

// Връща true/false — възстановяването спира при провал (одит 2026-10, 2А-01)
const saveOne = async (profile) => {
  try {
    await runTx(STORE, "readwrite", (store) => store.put(profile));
    return true;
  } catch (err) { reportDBError(); console.error("Грешка при запис на профил", err); return false; }
};

// При грешка отхвърля: профилът остава в списъка, щом не е изтрит от базата
const deleteOne = async (id) => {
  try {
    await runTx(STORE, "readwrite", (store) => store.delete(id));
  } catch (err) {
    reportDBError();
    console.error("Грешка при изтриване на профил", err);
    throw err;
  }
};

const ACTIVE_PROFILE_KEY = "active_profile_id";

export const useProfiles = () => {
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    loadAll().then((data) => {
      setProfiles(data);
      const saved = localStorage.getItem(ACTIVE_PROFILE_KEY);
      if (saved && data.some((p) => p.id === saved)) {
        setActiveProfileId(saved);
      } else if (data.length > 0) {
        setActiveProfileId(data[0].id);
        localStorage.setItem(ACTIVE_PROFILE_KEY, data[0].id);
      }
      setIsLoaded(true);
    }).catch((err) => {
      // isLoaded остава false: приложението не предлага нов профил и нищо не се записва (одит 2026-10, 1А-04)
      reportDBError();
      console.error("Грешка при зареждане на профилите от IndexedDB", err);
    });
  }, []);

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || null;

  // Създаване и преименуване не се застъпват: второ извикване, докато първото още записва (двойно
  // натискане на „Създай“), се отхвърля с reason "busy" — иначе и двете минаваха проверката за име срещу
  // стария списък и се създаваха два профила с едно име, а при същата милисекунда и с едно id —
  // два елемента в списъка, един в базата (одит 2026-10, 1А-13).
  const busyRef = useRef(false);

  // Връща { ok: true, profile } или { ok: false, reason } — "empty" | "exists" | "busy" | "save".
  // Профил, който не е записан в базата, не се добавя и не става активен: иначе след презареждане го няма,
  // а транзакциите, добавени към него, остават без профил (одит 2026-10, 1А-13б).
  const createProfile = async (name) => {
    const trimmed = name.trim();
    if (!trimmed) return { ok: false, reason: "empty" };
    if (busyRef.current) return { ok: false, reason: "busy" };
    if (profiles.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) return { ok: false, reason: "exists" };
    busyRef.current = true;
    try {
      const newProfile = {
        id: `profile_${Date.now()}`,
        name: trimmed,
        createdAt: new Date().toISOString(),
      };
      if (!(await saveOne(newProfile))) return { ok: false, reason: "save" };
      setProfiles((prev) => [...prev, newProfile]);
      setActiveProfileId(newProfile.id);
      localStorage.setItem(ACTIVE_PROFILE_KEY, newProfile.id);
      return { ok: true, profile: newProfile };
    } finally {
      busyRef.current = false;
    }
  };

  const switchProfile = (id) => {
    if (!profiles.some((p) => p.id === id)) return false;
    setActiveProfileId(id);
    localStorage.setItem(ACTIVE_PROFILE_KEY, id);
    return true;
  };

  const deleteProfile = async (id) => {
    await deleteOne(id);
    const remaining = profiles.filter((p) => p.id !== id);
    setProfiles(remaining);
    if (activeProfileId === id) {
      if (remaining.length > 0) {
        setActiveProfileId(remaining[0].id);
        localStorage.setItem(ACTIVE_PROFILE_KEY, remaining[0].id);
      } else {
        setActiveProfileId(null);
        localStorage.removeItem(ACTIVE_PROFILE_KEY);
      }
    }
  };

  // Връща { ok: true } или { ok: false, reason } — както createProfile; при провален запис името не се сменя
  const renameProfile = async (id, newName) => {
    const trimmed = newName.trim();
    if (!trimmed) return { ok: false, reason: "empty" };
    if (busyRef.current) return { ok: false, reason: "busy" };
    if (profiles.some((p) => p.name.toLowerCase() === trimmed.toLowerCase() && p.id !== id)) return { ok: false, reason: "exists" };
    const updated = profiles.map((p) => p.id === id ? { ...p, name: trimmed } : p);
    const profile = updated.find((p) => p.id === id);
    if (!profile) return { ok: false, reason: "missing" };
    busyRef.current = true;
    try {
      if (!(await saveOne(profile))) return { ok: false, reason: "save" };
      setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, name: trimmed } : p)));
      return { ok: true };
    } finally {
      busyRef.current = false;
    }
  };
  const addOrUpdateProfile = async (profile) => {
    const ok = await saveOne(profile);
    setProfiles((prev) => {
      const exists = prev.some((p) => p.id === profile.id);
      if (exists) return prev.map((p) => p.id === profile.id ? profile : p);
      return [...prev, profile];
    });
    return ok;
  };

  
  return {
    profiles,
    activeProfileId,
    activeProfile,
    isLoaded,
    createProfile,
    switchProfile,
    deleteProfile,
    renameProfile,
    addOrUpdateProfile,
  };
};