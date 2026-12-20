# 消息

## 生成

- 引擎和游戏内容通过 `@gec/engine/types` 导出的 [`GameMessage`](../types/game-message.ts) 提供对局事件、操作提示和界面文本
- `GameMessage` 以 `kind` 区分消息语义，用结构化字段传递格式化所需的上下文

## 展示

[Web 界面](../../../apps/web/docs/ui.md#消息展示) 负责选择翻译键、解析实体 ID 和插值。引擎只保存生成消息所需的结构化数据。

## 新增消息类型

1. 在 [`@gec/dsl/runtime/game-message`](../../dsl/README.md#实例与对局类型) 的 `GameMessage` 中新增 `kind` 和所需的上下文字段
2. 在 `messageKeys` 中声明该 `kind` 对应的翻译键
3. 在各语言的 `messages.json` 中添加模板，使用命名插值引用上下文
