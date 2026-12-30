import type { ComponentProps } from "react";
import { About } from "../../src/ui/components/About";
import { AppHeader } from "../../src/ui/components/AppHeader";
import { GeneralHelp } from "../../src/ui/components/CharacterPicker";
import { ErrorNotice } from "../../src/ui/components/ErrorNotice";
import { NavigationHints } from "../../src/ui/components/NavigationHints";
import ReferenceDialog from "../../src/ui/components/ReferenceDialog";
import { ReferenceDialog as LazyDialog } from "../../src/ui/components/ReferenceDialog/lazy";
import { SaveProtection } from "../../src/ui/components/SaveProtection";
import { ScreenKeyboard } from "../../src/ui/components/ScreenKeyboard";
import { Settings } from "../../src/ui/components/Settings";
import { LlmSettings } from "../../src/ui/components/Settings/LlmSettings";
import {
  BattleStyle,
  ChatStyle,
} from "../../src/ui/components/Settings/ModelStyle";
import { Probe } from "../../src/ui/components/Settings/Probe";
import { SamplingEditor } from "../../src/ui/components/Settings/SamplingEditor";

import { SettingToggle } from "../../src/ui/components/Settings/SettingToggle";

const override = { className: "override" };
const close = () => {};
// @ts-expect-error 懒加载入口同样拒绝样式透传。
<LazyDialog reference="rules" onClose={close} {...override} />;
<About />;
<GeneralHelp />;
<ErrorNotice openUnreadable={undefined} />;
<ReferenceDialog reference="rules" onClose={close} />;
<SaveProtection confirm={close} cancel={close} />;
// @ts-expect-error 无参数入口也拒绝变量展开。
<About {...override} />;
// @ts-expect-error 不允许替换帮助按钮样式。
<GeneralHelp {...override} />;
// @ts-expect-error 错误提示管理自身布局。
<ErrorNotice openUnreadable={undefined} {...override} />;
// @ts-expect-error 文档弹窗管理自身布局。
<ReferenceDialog reference="rules" onClose={close} {...override} />;
// @ts-expect-error 存档确认组件管理自身布局。
<SaveProtection confirm={close} cancel={close} {...override} />;
declare const appHeader: ComponentProps<typeof AppHeader>;
<AppHeader {...appHeader} />;
// @ts-expect-error 拒绝额外的外部样式。
<AppHeader {...appHeader} {...override} />;
declare const screenKeyboard: ComponentProps<typeof ScreenKeyboard>;
<ScreenKeyboard {...screenKeyboard} />;
// @ts-expect-error 拒绝额外的外部样式。
<ScreenKeyboard {...screenKeyboard} {...override} />;
declare const settings: ComponentProps<typeof Settings>;
<Settings {...settings} />;
// @ts-expect-error 拒绝额外的外部样式。
<Settings {...settings} {...override} />;
const toggle = { enabled: true, onChange: close };
<SettingToggle {...toggle} setting="autoSelectTarget" />;
// @ts-expect-error 自动选择目标没有配置入口。
<SettingToggle {...toggle} setting="autoSelectTarget" configure={close} />;
// @ts-expect-error 可配置的开关必须提供配置操作。
<SettingToggle {...toggle} setting="boss" />;
// @ts-expect-error 不能通过展开属性改写开关行的布局。
<SettingToggle {...toggle} setting="llm" configure={close} {...override} />;
declare const llmSettings: ComponentProps<typeof LlmSettings>;
<LlmSettings {...llmSettings} />;
// @ts-expect-error 拒绝额外的外部样式。
<LlmSettings {...llmSettings} {...override} />;
declare const battleStyle: ComponentProps<typeof BattleStyle>;
<BattleStyle {...battleStyle} />;
// @ts-expect-error 拒绝额外的外部样式。
<BattleStyle {...battleStyle} {...override} />;
declare const chatStyle: ComponentProps<typeof ChatStyle>;
<ChatStyle {...chatStyle} />;
// @ts-expect-error 拒绝额外的外部样式。
<ChatStyle {...chatStyle} {...override} />;
declare const probe: ComponentProps<typeof Probe>;
<Probe {...probe} />;
// @ts-expect-error 拒绝额外的外部样式。
<Probe {...probe} {...override} />;
declare const samplingEditor: ComponentProps<typeof SamplingEditor>;
<SamplingEditor {...samplingEditor} />;
// @ts-expect-error 拒绝额外的外部样式。
<SamplingEditor {...samplingEditor} {...override} />;
declare const navigationHints: ComponentProps<typeof NavigationHints>;
<NavigationHints {...navigationHints} />;
// @ts-expect-error 拒绝额外的外部样式。
<NavigationHints {...navigationHints} {...override} />;
