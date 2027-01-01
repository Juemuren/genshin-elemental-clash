<p align="center">
  <img src="assets/icons/favicon.svg" width="96" height="96" alt="">
</p>

<h1 align="center">原神杀 · Genshin: Elemental Clash</h1>

<p align="center">原神杀是《原神》的非官方同人策略卡牌游戏，支持单机和局域网联机，可直接在浏览器中游玩。</p>

<p align="center">
  <a href="https://github.com/Juemuren/genshin-elemental-clash/actions/workflows/ci.yml"><img src="https://github.com/Juemuren/genshin-elemental-clash/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://github.com/Juemuren/genshin-elemental-clash/deployments/github-pages"><img src="https://img.shields.io/github/deployments/Juemuren/genshin-elemental-clash/github-pages?label=Deploy" alt="Deploy"></a>
  <a href="https://github.com/Juemuren/genshin-elemental-clash/releases/latest"><img src="https://img.shields.io/github/v/release/Juemuren/genshin-elemental-clash?label=Release" alt="Release"></a>
  <br>
  <a href="package.json"><img src="https://img.shields.io/badge/dynamic/json?url=https://raw.githubusercontent.com/Juemuren/genshin-elemental-clash/main/package.json&amp;query=$.engines.node&amp;label=Node.js&amp;logo=nodedotjs&amp;logoColor=white&amp;color=5FA04E" alt="Node.js"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/dynamic/regex?url=https://raw.githubusercontent.com/Juemuren/genshin-elemental-clash/main/package.json&amp;search=pnpm%40%28%5B0-9.%5D%2B%29&amp;replace=%241&amp;label=pnpm&amp;logo=pnpm&amp;logoColor=white&amp;color=F69220" alt="pnpm"></a>
  <br>
  <a href="LICENSE.md"><img src="https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-5366a3" alt="PolyForm Noncommercial 1.0.0"></a>
</p>

<p align="center">
  <a href="https://juemuren.github.io/genshin-elemental-clash/"><img src="assets/icons/play-online.svg" width="184" height="48" alt="在线游玩"></a>
</p>

<p align="center">
  <a href="https://juemuren.github.io/genshin-elemental-clash/downloads/rules.pdf"><img src="https://img.shields.io/badge/PDF-游戏规则-B4534B?logo=files&amp;logoColor=white" alt="游戏规则 PDF"></a>
  <a href="https://juemuren.github.io/genshin-elemental-clash/downloads/archives.pdf"><img src="https://img.shields.io/badge/PDF-游戏图鉴-B4534B?logo=files&amp;logoColor=white" alt="游戏图鉴 PDF"></a>
  <a href="https://juemuren.github.io/genshin-elemental-clash/downloads/deck.pdf"><img src="https://img.shields.io/badge/PDF-实体卡套装-B4534B?logo=files&amp;logoColor=white" alt="实体卡套装 PDF"></a>
</p>

## 玩家文档

- [游戏规则](docs/user/rules.md) 介绍对局流程和结算规则。
- [游戏图鉴](docs/user/archives.md) 可供查阅角色、技能和卡牌。
- [无障碍说明](ACCESSIBILITY.md) 介绍键盘、手柄及屏幕阅读器的使用方法。
- [更新日志](CHANGELOG.md) 介绍各版变化。补印实体卡时，可从 [历次发行](https://github.com/Juemuren/genshin-elemental-clash/releases) 下载同版规则、图鉴和卡牌。

## 本地运行

安装 [package.json](package.json) 中指定版本的 Node.js 和 pnpm。

在项目根目录执行：

```sh
pnpm install
pnpm dev
```

然后打开终端显示的地址，开始享受游戏吧！

## 开发文档

- 初次参与开发，先看 [贡献指南](CONTRIBUTING.md) 和 [待办清单](TODO.md)。
- 查找功能由哪个模块负责，见 [架构概览](docs/architecture/README.md#模块与入口)。跟踪一次操作从提交到结算的过程，见 [对局边界](docs/architecture/README.md#对局边界)。
- 编写角色、技能或关卡，从 [添加游戏内容](docs/DSL/README.md) 开始。
- 其它维护任务和开发规范见 [文档索引](docs/README.md)。

## 许可证

本项目的原创代码采用 [PolyForm Noncommercial 1.0.0](LICENSE.md) 许可证。可以遵照许可条款，为非商业目的使用、修改和分发代码。商业使用须另行获得授权。

本项目为非官方同人作品，与米哈游无关联。《原神》相关角色、名称及美术素材等内容的权利归各自权利人所有，不在上述许可范围内。
