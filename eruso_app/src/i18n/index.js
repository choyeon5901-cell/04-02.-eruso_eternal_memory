/**
 * i18n — ko / en / zh / ja / hi
 * Google Play 다국어 스토어·앱 UI 공통
 */
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import * as Localization from "expo-localization";
import AsyncStorage from "@react-native-async-storage/async-storage";

import ko from "./locales/ko.json";
import en from "./locales/en.json";
import zh from "./locales/zh.json";
import ja from "./locales/ja.json";
import hi from "./locales/hi.json";

export const LANGUAGE_STORAGE_KEY = "@eruso/app_language";

export const SUPPORTED_LANGUAGES = [
  { code: "ko", label: "한국어", native: "한국어" },
  { code: "en", label: "English", native: "English" },
  { code: "zh", label: "Chinese", native: "简体中文" },
  { code: "ja", label: "Japanese", native: "日本語" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
];

const resources = {
  ko: { translation: ko },
  en: { translation: en },
  zh: { translation: zh },
  ja: { translation: ja },
  hi: { translation: hi },
};

const SUPPORTED_CODES = SUPPORTED_LANGUAGES.map((l) => l.code);

function resolveDeviceLanguage() {
  const locales = Localization.getLocales?.() || [];
  for (const loc of locales) {
    const code = loc.languageCode;
    if (code && SUPPORTED_CODES.includes(code)) return code;
    if (code === "zh") return "zh";
  }
  return "ko";
}

let initPromise = null;

export function initI18n() {
  if (!initPromise) {
    initPromise = (async () => {
      const saved = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
      const lng = saved && SUPPORTED_CODES.includes(saved) ? saved : resolveDeviceLanguage();

      await i18n.use(initReactI18next).init({
        resources,
        lng,
        fallbackLng: "ko",
        supportedLngs: SUPPORTED_CODES,
        interpolation: { escapeValue: false },
        compatibilityJSON: "v4",
      });
    })();
  }
  return initPromise;
}

export async function setAppLanguage(code) {
  if (!SUPPORTED_CODES.includes(code)) return;
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, code);
  await i18n.changeLanguage(code);
}

export function getCurrentLanguage() {
  return i18n.language || "ko";
}

export function formatCurrency(amount, currency = "KRW") {
  const lang = getCurrentLanguage();
  const localeMap = { ko: "ko-KR", en: "en-US", zh: "zh-CN", ja: "ja-JP", hi: "hi-IN" };
  try {
    return new Intl.NumberFormat(localeMap[lang] || "ko-KR", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount}`;
  }
}

export default i18n;
