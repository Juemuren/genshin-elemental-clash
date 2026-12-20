# 待办清单

本文档用于记录临时想法，比如游玩过程中发现的问题、可以改进的界面或交互、突然产生的灵感等。

较为复杂的功能或重构要求，适合作为正式提案写到 [docs/proposals](docs/proposals/) 下。

## fix

- 用手柄操控时，使用顺手牵羊后直接白屏。目前不清楚错误是否和手柄有关，也可能是核心逻辑有问题。控制台出现 `Uncaught TypeError: Cannot read properties of undefined (reading 'template')` 错误。此外还有 `An error occurred in the <MatchScreen> component.` 警告以及 `The pseudo class ":nth-child" is potentially unsafe when doing server-side rendering. Try changing it to ":nth-of-type".` / `The pseudo class ":first-child" is potentially unsafe when doing server-side rendering. Try changing it to ":first-of-type".` 错误。

## feat

- [纯键盘和纯手柄的操作支持（需要改成提案）](#纯键盘和纯手柄的操作支持)

### 纯键盘和纯手柄的操作支持

键盘和手柄目前只能控制 操作提示/手牌区/技能区 这几个区域。提案的目标是实现从主菜单到完成游戏的纯键盘或纯手柄支持，并且支持鼠标能完成的所有操作。

- 先设计一套导航系统，可以在所有的可操作区域间切换，手柄和键盘都可以复用。
- 然后在各个可操作区域里设计交互方式，并且要保留切换到其余区域的能力。

可能需要适当重构，设计一个统一的交互抽象层。输入适配器获取各设备的物理输入，并将其转换为统一的语义操作，比如 `Navigate` / `Select` / `Inspect` / `Confirm` / `Cancel` 等，然后交互抽象层再让游戏引擎执行这些操作，实现解耦。

```mermaid
flowchart TD
  A[Input Adapter]
  Keyboard --> A
  Mouse --> A
  Gamepad --> A
  A --> I[Game Interaction Layer]
  I --> E[Game Engine]
```

## chore

- 用 [MD089 - CJK spacing](https://rumdl.dev/md089) 并配置好符号，取代 tests/check-markdown.ts。我认为应该可行，不可行就算了。
