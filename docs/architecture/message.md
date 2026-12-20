# 消息

## 生成

- 引擎和游戏内容通过 [`GameMessage`](../../packages/engine/types/game-message.ts) 提供对局事件、操作提示和界面文本
- `GameMessage` 以 `kind` 区分消息语义，用结构化字段传递格式化所需的上下文

## 展示

- 界面通过 [`formatMessage`](../../apps/web/ui/i18n/format-message.ts) 展示消息
- `formatMessage` 根据 `kind` 从 [`messageKeys`](../../apps/web/ui/i18n/message-keys.ts) 里查找翻译键，把实体 ID 解析为译文，再将上下文填入对应的 `messages.json` 模板

## 新增消息类型

1. 在 `GameMessage` 中新增 `kind` 和所需的上下文字段
2. 在 `messageKeys` 中声明该 `kind` 对应的翻译键
3. 在各语言的 `messages.json` 中添加模板，使用命名插值引用上下文
