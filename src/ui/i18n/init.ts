import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import { zhCN } from "./locales/zh-CN";

export const i18n = createInstance();
void i18n.use(initReactI18next).init({
  lng: "zh-CN",
  fallbackLng: "zh-CN",
  resources: { "zh-CN": { translation: zhCN } },
  initAsync: false,
  interpolation: { escapeValue: false },
  returnNull: false,
});
