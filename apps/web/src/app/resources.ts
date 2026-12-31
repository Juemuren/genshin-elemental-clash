import about from "../features/about/locales/zh-CN.json" with { type: "json" };
import lobby from "../features/room/locales/zh-CN.json" with { type: "json" };
import save from "../features/saves/locales/zh-CN.json" with { type: "json" };
import playback from "../features/session/replay/locales/zh-CN.json" with {
  type: "json",
};
import settings from "../features/settings/locales/zh-CN.json" with {
  type: "json",
};
import card from "../game/cards/locales/zh-CN.json" with { type: "json" };
import lan from "../pages/Lan/locales/zh-CN.json" with { type: "json" };
import menu from "../pages/MainMenu/locales/zh-CN.json" with { type: "json" };
import match from "../pages/Match/locales/zh-CN.json" with { type: "json" };
import records from "../pages/Records/locales/zh-CN.json" with { type: "json" };
import control from "../shared/input/locales/zh-CN.json" with { type: "json" };
import common from "../shared/ui/locales/zh-CN.json" with { type: "json" };
export const ui = {
  about,
  control,
  common,
  menu,
  settings,
  lobby,
  lan,
  match,
  card,
  records,
  save,
  playback,
};
type Resources = typeof ui;
declare module "../shared/i18n/copy" {
  interface UiResources extends Resources {}
}
