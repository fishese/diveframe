"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { type AppLanguage, type AppTranslate, translateApp } from "@/lib/app-i18n";
import { getLocalAppPreferences, saveLocalAppPreferences } from "@/lib/indexed-db";

const UI_LANGUAGE_STORAGE_KEY = "diveframe-ui-language";

let currentLanguage: AppLanguage | null = null;
const languageListeners = new Set<() => void>();

function isAppLanguage(value: unknown): value is AppLanguage {
  return value === "en" || value === "zh-Hant" || value === "ja";
}

function readStoredUiLanguage(): AppLanguage | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(UI_LANGUAGE_STORAGE_KEY);
    return isAppLanguage(raw) ? raw : null;
  } catch {
    return null;
  }
}

function writeStoredUiLanguage(language: AppLanguage) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore storage quota or private-mode restrictions; IndexedDB remains authoritative.
  }
}

function subscribeUiLanguage(listener: () => void) {
  languageListeners.add(listener);
  return () => {
    languageListeners.delete(listener);
  };
}

function getClientUiLanguage(): AppLanguage {
  return currentLanguage ?? readStoredUiLanguage() ?? "en";
}

function getServerUiLanguage(): AppLanguage {
  return "en";
}

function setStoredUiLanguage(next: AppLanguage) {
  currentLanguage = next;
  writeStoredUiLanguage(next);
  for (const listener of languageListeners) {
    listener();
  }
}

type AppI18nValue = {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => Promise<void>;
  t: AppTranslate;
};

const AppI18nContext = createContext<AppI18nValue | null>(null);

export function AppI18nProvider({ children }: { children: ReactNode }) {
  const language = useSyncExternalStore(
    subscribeUiLanguage,
    getClientUiLanguage,
    getServerUiLanguage,
  );

  useEffect(() => {
    let active = true;
    getLocalAppPreferences()
      .then((preferences) => {
        if (!active) return;
        setStoredUiLanguage(preferences?.uiLanguage ?? "en");
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang =
      language === "zh-Hant" ? "zh-HK" : language === "ja" ? "ja" : "en";
  }, [language]);

  const setLanguage = useCallback(async (next: AppLanguage) => {
    const previous = getClientUiLanguage();
    setStoredUiLanguage(next);
    try {
      await saveLocalAppPreferences({ uiLanguage: next });
    } catch (error) {
      // Do not leave the controlled selector showing a value that failed to
      // persist. A newer selection wins if the user changed it again meanwhile.
      if (getClientUiLanguage() === next) {
        setStoredUiLanguage(previous);
      }
      throw error;
    }
  }, []);

  const t = useCallback<AppTranslate>(
    (key, values) => translateApp(language, key, values),
    [language],
  );
  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);

  return <AppI18nContext.Provider value={value}>{children}</AppI18nContext.Provider>;
}

export function useAppI18n() {
  const context = useContext(AppI18nContext);
  if (!context) throw new Error("AppI18nProvider is missing.");
  return context;
}
