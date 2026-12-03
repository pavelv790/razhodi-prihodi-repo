import { supabase } from "./supabase";

export async function signUpWithEmail(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw new Error(error.message);
  return data;
}

export async function signInWithEmail(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return data;
}

// Изход само от това устройство: по подразбиране auth-js излиза от всички устройства на акаунта
// (одит 2026-10, 3-11). При грешка (напр. няма връзка) auth-js не изтрива сесията — затова
// хвърля: потребителят остава вписан и трябва да опита отново.
export async function signOutFromSupabase() {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    console.error(error);
    throw new Error(/failed to fetch|networkerror|load failed/i.test(error.message || "")
      ? "няма връзка с интернет."
      : "сървърът не отговори както трябва.");
  }
}

export async function getCurrentSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}
export async function resetPassword(email) {
  if (!email || !email.includes("@")) throw new Error("missing email or phone");
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });
  if (error) throw new Error(error.message);
}
// Грешка в адреса от линк от имейл на Облака (одит 2026-10, 3-14б): развален, изтекъл или използван линк
// за смяна на парола (или за потвърждение на регистрация) връща потребителя с
// `error=access_denied&error_code=otp_expired&…` в адреса (в query или в hash). auth-js не чисти адреса
// и нищо не съобщава. Връща текста за потребителя или null (няма грешка в адреса); грешката се маха от
// адреса (другите параметри остават), за да не излиза пак при презареждане.
const URL_ERROR_PARAMS = ["error", "error_code", "error_description"];

export function takeCloudLinkError() {
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.startsWith("#") ? url.hash.slice(1) : "");
  if (!URL_ERROR_PARAMS.some((k) => url.searchParams.has(k) || hash.has(k))) return null;

  const code = hash.get("error_code") || url.searchParams.get("error_code") || "";
  URL_ERROR_PARAMS.forEach((k) => {
    url.searchParams.delete(k);
    hash.delete(k);
  });
  const rest = hash.toString();
  try {
    window.history.replaceState(window.history.state, "", url.pathname + url.search + (rest ? `#${rest}` : ""));
  } catch {
    // адресът остава — съобщението пак се показва веднъж
  }
  // Един и същ адрес идва от линк за смяна на парола и от линк за потвърждение на регистрация —
  // не може да се различат, затова текстът обяснява и двата случая
  return code === "otp_expired" || !code
    ? "❌ Линкът от имейла е изтекъл или вече е използван (всеки линк важи кратко и само веднъж). Ако е бил за смяна на парола — натиснете „Забравена парола?“ и поискайте нов. Ако е бил за потвърждение на регистрация — опитайте да влезете с имейла и паролата си; ако не стане, регистрирайте се отново."
    : `❌ Линкът от имейла не може да се използва (грешка: ${code}). Ако сте искали да смените паролата — натиснете „Забравена парола?“ и поискайте нов линк.`;
}
