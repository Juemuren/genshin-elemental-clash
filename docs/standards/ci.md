# 持续集成

[Build](../../.github/workflows/build.yml) 在拉取请求中检查代码、运行测试并构建 Web。[Deploy](../../.github/workflows/deploy.yml) 和 [Release](../../.github/workflows/release.yml) 复用该工作流，同时生成并验证 PDF。检查通过后，调用方使用本次构建的产物部署站点或发布附件。

## 复现检查

按 [环境配置](../../.github/actions/setup/action.yml) 安装依赖和 Chromium，依次运行 `pnpm check`、`pnpm test:unit`、`pnpm test:integration` 和 `pnpm test:e2e`。复现拉取请求时运行 `pnpm build`，复现部署或发行时运行 `pnpm build:site` 和 `pnpm check:downloads`。

失败时先查首个失败步骤，再按 [代码质量](quality.md) 定位对应测试。检查和测试通过后，`pnpm build` 将静态站点输出到 `dist/`。

## 部署

推送到 `main` 或在该分支手动运行 Deploy 会部署到 GitHub Pages。自行托管时将整个 `dist/` 发布到支持 HTTPS 的静态站点，更新时沿用原部署路径。

## 版本与发行

Web 和三份 PDF 共用根 [package.json](../../package.json) 的产品版本。网页「关于」和 PDF 封面还显示 Git 提交短哈希，用于区分同版构建。无法读取 Git 时只显示产品版本。短哈希不包含未提交的改动。

- 新增卡牌、调整玩法或平衡性、发布重要功能时递增次版本号，修订号归零。影响实体卡与规则兼容性的变更须在部署前随代码一起升版。
- 发布缺陷修复、规则勘误或印刷修正时递增修订号。日常重构、测试和零散界面调整可沿用当前版本。
- 核心玩法稳定并正式发行时使用 `1.0.0`。此后若旧版实体卡或规则不再兼容，递增主版本号，其余两段归零。

在 `main` 上提交游戏改动，保留 [更新日志](../../CHANGELOG.md) 的编辑。在文件开头的一级标题下新增本版二级标题（如 `## v0.3.0`），写明玩家可见的变化及兼容性影响。运行以下命令准备发行：

```sh
pnpm release minor
```

[发行脚本](../../scripts/release.ts) 接受 `patch`、`minor`、`major` 或更高的具体版本（如 `0.3.0`）。它检查分支、工作区、标签和日志，更新根版本号，提交版本与日志并创建附注标签。核对本地提交后执行脚本输出的推送命令，如 `git push --atomic origin main v0.3.0`。

推送 `v*` 标签触发 [Release 工作流](../../.github/workflows/release.yml)。Build 从标签构建站点并验证下载后，运行 `pnpm release:prepare` 核对标签和版本，将本版日志、提交哈希和三份 PDF 收集到 `$RUNNER_TEMP/publication`。Release 核对远端标签仍指向该提交后，发布到 [GitHub Releases](https://github.com/Juemuren/genshin-elemental-clash/releases)。站点仍由 `main` 独立部署。

自动发行使用标签所指提交中的工作流和脚本。发行标题与标签一致，例如 `v0.3.0`。
