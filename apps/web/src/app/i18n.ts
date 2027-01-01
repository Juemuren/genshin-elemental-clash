import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import menu from "../locales/zh-CN/menu.json";

export const i18n = createInstance();
void i18n.use(initReactI18next).init({
  lng: "zh-CN",
  fallbackLng: "zh-CN",
  resources: { "zh-CN": { translation: { menu } } },
  initAsync: false,
  interpolation: { escapeValue: false },
  returnNull: false,
});
