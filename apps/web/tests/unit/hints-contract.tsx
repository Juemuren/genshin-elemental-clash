import {
  CommandHints,
  KeyGroup,
  KeyHint,
} from "../../src/ui/components/KeyHint";

const keys = ["left", "right"] as const;
<KeyGroup keys={keys} />;
<KeyHint command="back" />;
<CommandHints items={[[keys, "移动"]]} footer />;
const keyStyle = { command: "back", style: { width: 12 } } as const;
// @ts-expect-error 不能让键帽接受外部样式。
<KeyHint {...keyStyle} />;
// @ts-expect-error 不能接管组合键的排版。
<KeyGroup keys={keys} className="wide" />;
const row = { items: [], gap: 20 };
// @ts-expect-error 提示行间距由组件管理。
<CommandHints {...row} />;
