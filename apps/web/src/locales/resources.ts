export { default as messages } from "../game/messages/locales/zh-CN/messages.json" with {
  type: "json",
};

import aiText from "./zh-CN/ai.json" with { type: "json" };
import appText from "./zh-CN/app.json" with { type: "json" };
import cardText from "./zh-CN/card.json" with { type: "json" };
import characterText from "./zh-CN/character.json" with { type: "json" };
import historyText from "./zh-CN/history.json" with { type: "json" };
import matchText from "./zh-CN/match.json" with { type: "json" };
import menuText from "./zh-CN/menu.json" with { type: "json" };
import modeText from "./zh-CN/mode.json" with { type: "json" };
import multiplayerText from "./zh-CN/multiplayer.json" with { type: "json" };
import navigationText from "./zh-CN/navigation.json" with { type: "json" };
import referenceText from "./zh-CN/reference.json" with { type: "json" };
import rulesText from "./zh-CN/rules.json" with { type: "json" };
import setupText from "./zh-CN/setup.json" with { type: "json" };
import sharedText from "./zh-CN/shared.json" with { type: "json" };
export const fixed = {
  ai: aiText,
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
