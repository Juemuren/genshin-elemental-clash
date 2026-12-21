# 待办清单

本文档记录临时想法、小型待办和所有尚未完成的 [提案](#提案)。

复杂需求在 [docs/proposals](docs/proposals/) 下写成正式提案后，将原待办移到提案索引，只保留链接。提案完成后，按 [文档规范](docs/standards/documentation.md#维护与审阅) 整理结论，移除提案及其索引条目。

## fix

- [x] 已安装 PWA 后，在网站中点击【关于】中的【安装应用】，会插入无法关闭的【安装指南】。首先，【安装指南】应该改成一个弹窗或者提示，而不是插入【关于】页面中；其次，检测到已安装 PWA 时【安装应用】按钮改成【已安装】（目前打开 PWA 应用能显示，但浏览器里不显示）

## feat

- [x] PWA 应用的关于页里可以显示版本号（包含 package.json 的 version 和 commit 的 hash）以及一个检测更新的按钮：如果存在更新会自动更新然后提示刷新，如果已是最新就提示已是最新，如果检查失败就提示检查失败

## chore

- [x] Web 站点的关于页提供游戏图鉴、游戏规则和实体卡套装的下载
- [ ] `pnpm check:markdown` 里有奇怪的 `--exclude LICENSE.md`，以及 `tests/check-markdown.ts` / `tests/check-workspaces.ts` 可能更适合移入 `scripts` 目录

## 提案

### 玩法与内容

- [ ] [完善故事模式](docs/proposals/完善故事模式.md)
- [ ] [目标与伤害的结算顺序](docs/proposals/目标与伤害的结算顺序.md)
- [ ] [高级人工智能](docs/proposals/高级人工智能.md)

### 用户体验

- [ ] [纯键盘和纯手柄操作](docs/proposals/纯键盘和纯手柄操作.md)

### 工程与维护

- [ ] [索引访问安全](docs/proposals/索引访问安全.md)
- [ ] [美术资源管理与发布](docs/proposals/美术资源管理与发布.md)
