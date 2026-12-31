import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import { zhCN } from "../game/messages/locales/zh-CN";
import training from "../pages/Lobby/training.json";
import { ui } from "./resources";

const i18n = createInstance();
void i18n.use(initReactI18next).init({
  lng: "zh-CN",
  fallbackLng: "zh-CN",
  resources: { "zh-CN": { translation: { ...zhCN, ui }, training } },
  initAsync: false,
  interpolation: { escapeValue: false },
  returnNull: false,
});
