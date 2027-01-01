import { X } from "lucide-react";
import {
  Button,
  ButtonIcon,
  CloseButton,
  IconButton,
} from "../../src/shared/ui/Button";

const close = { label: "关闭", onClick: () => {} };
<IconButton {...close} icon={X} hint="back" />;
// @ts-expect-error 不允许用字符串注入未注册的按键。
<IconButton {...close} icon={X} hint="unknown" />;
const styled = { ...close, style: { padding: 30 } };
<CloseButton {...close} />;
// @ts-expect-error 展开属性不能覆盖关闭按钮布局。
<CloseButton {...styled} />;
// @ts-expect-error 图标按钮由组件设置标题。
<IconButton {...close} icon={X} title="替换" />;
// @ts-expect-error 不接受外部布局样式。
<IconButton {...styled} icon={X} />;
const decorated = { icon: X, className: "large" };
// @ts-expect-error 图标尺寸由预设控制。
<ButtonIcon {...decorated} />;
const custom = { type: "button", className: "custom" } as const;
// @ts-expect-error 按钮不接受任意类名。
<Button {...custom}>操作</Button>;

<Button type="button">操作</Button>;
const marked = { ...close, "data-text-button": "" };
// @ts-expect-error 图标按钮不能通过展开属性冒充文字按钮。
<IconButton {...marked} icon={X} />;
// @ts-expect-error 文字按钮的布局标记由组件提供。
<Button type="button" data-text-button="">
  操作
</Button>;
