export { default as messages } from "../game/messages/locales/zh-CN/messages.json" with {
  type: "json",
};

import appText from "../locales/zh-CN/app.json" with { type: "json" };
import cardText from "../locales/zh-CN/card.json" with { type: "json" };
import characterText from "../locales/zh-CN/character.json" with {
  type: "json",
};
import historyText from "../locales/zh-CN/history.json" with { type: "json" };
import matchText from "../locales/zh-CN/match.json" with { type: "json" };
import menuText from "../locales/zh-CN/menu.json" with { type: "json" };
import modeText from "../locales/zh-CN/mode.json" with { type: "json" };
import multiplayerText from "../locales/zh-CN/multiplayer.json" with {
  type: "json",
};
import navigationText from "../locales/zh-CN/navigation.json" with {
  type: "json",
};
import referenceText from "../locales/zh-CN/reference.json" with {
  type: "json",
};
import rulesText from "../locales/zh-CN/rules.json" with { type: "json" };
import setupText from "../locales/zh-CN/setup.json" with { type: "json" };
import sharedText from "../locales/zh-CN/shared.json" with { type: "json" };
export const fixed = {
  rules: rulesText,
  shared: sharedText,
  card: cardText,
  reference: referenceText,
  app: appText,
  character: characterText,
  history: historyText,
  match: matchText,
  menu: menuText,
  mode: modeText,
  multiplayer: multiplayerText,
  navigation: navigationText,
  setup: setupText,
};
export const pageMetadata = {
  title: fixed.menu.name,
  description: fixed.app.description,
};
