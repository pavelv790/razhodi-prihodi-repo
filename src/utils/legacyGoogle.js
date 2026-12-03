// Google Drive е премахнат от приложението (2026-12-03): ключът за Drive важеше ~1 час и не можеше да се
// подновява без сървър. Тук са само остатъците, нужни при прехода: устройство, на което Drive е бил
// свързан, може още да пази Supabase сесия от вход през Google и записи на Drive в localStorage.

// Записите на премахнатия Google Drive (ключовете на Облака — `supabase_*` — не се пипат)
const LEGACY_LOCAL_KEYS = [
  "google_drive_token",
  "google_drive_settings",
  "drive_daily_backup_last",
  "last_drive_upload_date",
  "drive_last_upload_counts",
  "drive_deleted_all_profiles",
  "drive_existing_copy_answered",
  "drive_unsynced_change_at",
  "cross_service_switch_expected_until",
];
const LEGACY_SESSION_KEYS = ["pending_auto_upload_notice_drive", "google_oauth_pending"];

export function clearLegacyDriveKeys() {
  try {
    LEGACY_LOCAL_KEYS.forEach((k) => localStorage.removeItem(k));
    LEGACY_SESSION_KEYS.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // без достъп до хранилището — няма какво да се чисти
  }
}

// Методите за вход от `amr` в access token-а (["oauth"], ["password"] …) или null, ако не може да се прочете
function sessionAuthMethods(session) {
  try {
    const part = session.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), "=")));
    return (payload.amr || []).map((a) => (typeof a === "string" ? a : a.method));
  } catch {
    return null;
  }
}

// Сесията е от вход през Google (останала от Drive), а не с имейл и парола. Такава сесия никога не се брои
// за вход в Облака — иначе копията биха отивали в папката на Google потребителя (одит 2026-10, 3-02).
// Гледа се `amr` (пази се при опресняване); `provider_token` изчезва при първото опресняване.
export function isGoogleSession(session) {
  if (!session?.user) return false;
  if (session.provider_token) return true;
  const methods = sessionAuthMethods(session);
  if (methods) return methods.includes("oauth");
  return session.user.app_metadata?.provider === "google";
}
