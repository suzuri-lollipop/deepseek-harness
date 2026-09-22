---
description: "Web 设置「插件」分区中的 Brave 搜索提供方卡片：部署方如何在浏览器中编辑 web-search-brave 命名端点的接口、令牌与结果范围。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-web-search-brave

[English](README.md) | 中文

## 概述

有了 `dsh-client-ui-settings-web-search-brave`，用户可以在 Web GUI 中配置 Brave Search API 提供方，而不必编辑组合文件。卡片仅在部署组装了 `web-search-brave` 提供方时出现在 Settings > Plugins 页面，以一行摘要列出并展开其配置表单，覆盖该提供方的全部可配置面：订阅令牌（经凭据域存储，绝不写入设置文档）、接口地址、每次搜索默认结果数、国家与搜索语言。编辑在保存前保持暂存；已提交的变更无需重启即作用于下一次搜索。从未挂载该提供方的部署完全看不到此卡片。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

在 web 组合中同时挂载提供方与本卡片；卡片以 `web-search-brave` 命名空间向 Plugins 页面贡献一行摘要与其配置表单，且在该命名空间未被服务时两者都不出现。

```yaml
- name: '@deepseek-ai/dsh-web'
  config:
    searchProvider: brave
- name: '@deepseek-ai/dsh-web-search-brave'
- name: '@deepseek-ai/dsh-client-ui-settings-web-search-brave'
```

### 卡片编辑什么

| 控件 | 段字段 | 行为 |
|---|---|---|
| 订阅令牌 | 无——写入段所指的凭据引用（`apiKeyEnv`，默认 `BRAVE_API_KEY`） | 只写：字面值从不随响应外流，徽标仅报告是否已配置，留空草稿保持已存令牌 |
| 接口地址 | `baseURL` | 留空即清除回提供方默认值或 `$BRAVE_SEARCH_BASE_URL` |
| 每次搜索结果数 | `count` | 1–20 的整数；越界草稿阻止保存而非被丢弃 |
| 国家 | `country` | 恰好两个大写字母（例如 `US`）；留空即清除 |
| 搜索语言 | `searchLang` | 恰好两个小写字母（例如 `en`）；留空即清除 |

保存会写入全部暂存编辑，随后以 Host 实际接受的值重新取种；被拒绝的保存保留草稿并明示失败。重置把组合默认值放入暂存而非立即写入。因为提供方在每次搜索时投影其 Settings 段，已保存的值无需重启即作用于下一次 `web_search`；在别处写入的令牌（环境、寻址同一引用的其他页面）通过凭据失效事件到达徽标。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

本节解释卡片背后的设计决策；可观察行为已在 [使用本包](#use-this-package) 中完整覆盖。

### 设计理念

- **按命名空间键控的贡献。** 本包为 `web-search-brave` 注册一个 `plugins.item`，因此 Plugins 页面把其一行摘要与配置表单同受服务的命名空间配对，页面永远不需要理解该命名空间的含义。Host 未服务它——即部署没有该提供方——时，卡片根本不会被派发。
- **自有控件，共享 slot。** 功能插件不能导入另一插件的组件，因此本包自带字段控件；Plugins 页面提供标题外观，卡片仅通过页面的 `plugins.item` slot 与共享的 locale 和 settings-scope Context 贡献摘要行与表单主体。
- **令牌留在段外。** 否则字面值会随每一次（虽经脱敏但字段仍在的）设置读取外流；凭据域只回答某引用是否已配置，写入也经由该域。

### 源码地图

| 文件 | 职责 |
|---|---|
| [`src/index.ts`](src/index.ts) | Host Loader 入口（空 body；一切由浏览器半负责） |
| [`src/client/index.ts`](src/client/index.ts) | 浏览器插件：词典、scope 绑定、slot 注册 |
| [`src/client/brave-search-card-controller.ts`](src/client/brave-search-card-controller.ts) | 暂存表单、字段规格、凭据联接、注入 face |
| [`src/client/brave-search-card-form.tsx`](src/client/brave-search-card-form.tsx) | 由快照渲染的页面表单主体——暂存字段控件与保存页脚 |
| [`src/client/BraveSearchCard.tsx`](src/client/BraveSearchCard.tsx) | slot 组件：一行摘要，或绑定快照 hook 与动作的表单 |
| [`src/client/locales.ts`](src/client/locales.ts) | 卡片的英文与中文文案 |
| — | 不发布运行时 invariant 伴随件；本包除所属 seam 上已强制的约定外，不暴露独立事件序列或可变数据关系。 |

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [Web 搜索提供方卡片 cookbook](../../../docs/cookbook/adding-a-settings-card.zh.md) —— 本包遵循的按命名空间键控卡片路径。
- [dsh-client-ui-settings-plugins](../ui-settings-plugins/README.zh.md) —— 承载本卡片摘要与表单的 Plugins 页面。
- [dsh-web-search-brave](../../web/web-search-brave/README.zh.md) —— 本卡片所编辑 Settings 段的 Host 提供方。
- [Web 子系统](../../../docs/subsystems/web.zh.md) —— 提供方身后的搜索 seam。

-----

<a id="model-experience"></a>
## 模型体验

无，因为本包是不注册任何模型表面的浏览器侧设置卡片。

#### KV 缓存影响

无直接失效；具名消费者负责其请求前缀的任何变化。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>


这些限制界定了卡片不适合的场景。它们是当前的包约束。

- **卡片编辑一个提供方的设置，而非后端选择。** 决定哪个搜索后端应答 `ctx.web` 搜索是「网页搜索路由」卡片的职责；它编辑由 [dsh-client-ui-settings-plugins](../ui-settings-plugins/README.zh.md) 拥有的 `web` 命名空间。
- **不暴露凭据引用编辑。** 段内 `apiKeyEnv` 保持为组合配置，因为只写控件寻址段已指明的引用；从 GUI 更改引用需要另一轮往返设计。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

本开发备注是维护者的工作上下文：开放问题与未定方向。它明确不具权威性——已交付的行为、限制与理由保存在上文各节与链接的 Agent Notes 中。

#### 未来：把卡片外观收拢到单一所有者

目前有两个包渲染同一套字段控件（本包与 `ui-settings-plugins`）。若第三个提供方卡片落地，应把控件与暂存表单模型提升到一个窄的静态所有者，而不是再复制一份；cookbook 记录了它们今天为何无法互相导入。

</details>
