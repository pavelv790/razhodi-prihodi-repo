import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

const isHttpUrl = (value) => {
  try {
    return /^https?:$/.test(new URL(value.trim()).protocol);
  } catch {
    return false;
  }
};

// Настройките за връзка (`.env`) са налични и валидни. Без тях `createClient` хвърля още при зареждането
// и цялото приложение остава на бял екран, въпреки че записването на транзакциите няма нищо общо с облака
// (одит 2026-10, 7-11). Тогава Облакът и Google Drive (и двата минават през Supabase) не са включени.
export const cloudConfigured =
  typeof SUPABASE_URL === "string" && isHttpUrl(SUPABASE_URL) &&
  typeof SUPABASE_ANON_KEY === "string" && SUPABASE_ANON_KEY.trim() !== "";

const NOT_CONFIGURED_MESSAGE = "Облакът и Google Drive не са включени в тази версия на приложението.";

// „Празна връзка“: приложението тръгва, а всяко облачно действие връща грешка вместо да хвърля при зареждане.
// Без сесия и без качени копия — като при потребител, който не е свързан.
const createUnavailableClient = () => {
  const failure = () => ({ data: null, error: new Error(NOT_CONFIGURED_MESSAGE) });
  const rejects = async () => failure();
  return {
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      getSession: async () => ({ data: { session: null }, error: null }),
      getUser: rejects,
      signInWithOAuth: rejects,
      signInWithPassword: rejects,
      signUp: rejects,
      signOut: async () => ({ error: null }),
      resetPasswordForEmail: rejects,
      updateUser: rejects,
    },
    storage: {
      from: () => new Proxy({}, { get: () => rejects }),
    },
  };
};

export const supabase = cloudConfigured
  ? createClient(SUPABASE_URL.trim(), SUPABASE_ANON_KEY.trim())
  : createUnavailableClient();
