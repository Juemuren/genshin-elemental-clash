import { CharacterPicker } from "../../src/ui/components/CharacterPicker";
import { ChoiceContent } from "../../src/ui/components/Choice";
import { ElementIcon } from "../../src/ui/components/ElementIcon";
import { FourPointStar } from "../../src/ui/components/FourPointStar";
import { SkillList } from "../../src/ui/components/SkillList";

const picker = { candidates: ["角色"], confirm: () => {} };
<CharacterPicker {...picker} paired />;
<ElementIcon element="火" usage="card" />;
<FourPointStar outline />;
<SkillList character="角色" />;
const override = { style: { width: 60 } };
// @ts-expect-error 角色卡片的布局由选角器管理。
<CharacterPicker {...picker} {...override} />;
// @ts-expect-error 不允许指定像素尺寸。
<ElementIcon element="火" usage={18} />;
// @ts-expect-error 图标不透传外部样式。
<FourPointStar {...override} />;
// @ts-expect-error 技能列表从角色定义读取，调用方不能替换。
<SkillList character="角色" skills={[]} />;
// @ts-expect-error 选中标记保留固定占位。
<ChoiceContent text="名称" selected {...override} />;
