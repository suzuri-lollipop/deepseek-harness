---
description: "Web GUI 的日语语言包：它如何把 日本語 加入 locale 目录，并为已发布客户端插件各自拥有的命名空间提供日语词典。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-locale-ja

[English](README.md) | 中文

## 概述

有了 `dsh-client-ui-locale-ja`，用户可以在 Web GUI 中以日语阅读。本包把 日本語 加入共享语言目录，并为每个已发布命名空间注册一份日语词典：Settings、Chat、Session 侧栏、Plugin 管理与各张卡片。选择权留在用户手中——Settings > General 把该语言与自带语言并列列出，而有序语言列表点名日语的浏览器会直接获得它。本包未涵盖的键经回退链解析到英文，因此翻译未完成的命名空间依旧可读，而不会显示原始键。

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

把该行加入 web 组合，置于它所扩展的 locale 服务旁：

```yaml
- name: '@deepseek-ai/dsh-client-locale'
- name: '@deepseek-ai/dsh-client-ui-locale-ja'
```

| 事实 | 行为 |
|---|---|
| 语言出现 | 目录条目 `{ id: 'ja', label: '日本語', fallback: 'en' }`，列于 Settings > General 的语言行中 |
| 初始选择 | 浏览器的有序语言列表；注册完成后日语立即胜出 |
| 显式选择 | Settings > General，持久化为 `locale` 设置段的 `preference` 字段，并由读取该部署的每台设备共享 |
| 移除 | 该行是唯一依赖；缺少它时界面回到已发布的语言，其余一切不变 |

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

本节解释本包背后的设计决策；可观察行为已在 [使用本包](#use-this-package) 中完整覆盖。

### 设计理念

- **以语言包方式注册，而非分叉自带词典。** 浏览器半调用 `ctx.locale.addLanguage({ id: 'ja', label: '日本語', fallback: 'en' })`，随后调用 `ctx.locale.register(namespace, 'ja', dict)`——即 locale 服务为语言包提供的单语注册形式。每个命名空间的键以及英文与中文文本，其唯一来源仍是所属的特性插件；本包只新增一种语言，绝不重新声明命名空间。
- **回退按键进行。** 日语词典省略的键会经回退链解析到英文，再经共享的 `common` 词汇，最后才可能显示原始键。因此覆盖不完整只是降级状态，而非故障状态。
- **词典与来源保持一致。** [`src/client/locales/`](src/client/locales/) 下每个文件导出一份 `ja` 对象，键序沿用来源命名空间，`{placeholders}`、代码片段、命令、标志、配置键、URL 与资源路径一律逐字保留。
- **自身没有行为。** 本包不注册 slot、组件、store 或服务，不导入其他特性插件的值，node 半保持惰性。

### 源码地图

| 文件 | 职责 |
|---|---|
| [`src/index.ts`](src/index.ts) | Host Loader 入口（空 body；一切由浏览器半负责） |
| [`src/client/index.ts`](src/client/index.ts) | 浏览器插件：语言定义，以及每个命名空间一份词典注册 |
| [`src/client/locales/language.ts`](src/client/locales/language.ts) | 日本語 的目录条目：id、label 与 fallback |
| [`src/client/locales/<namespace>.ts`](src/client/locales/) | 一个命名空间的日语文案 |
| — | 不发布运行时 invariant 伴随件；本包通过 locale 服务自身的注册约定贡献词典条目，该约定由服务在 seam 处强制。 |

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [dsh-client-locale](../locale/README.zh.md) —— locale 服务、语言目录与 Settings 中的语言行。
- [dsh-client-ui-settings-general](../ui-settings-general/README.zh.md) —— 承载语言行的 Settings 分区。
- [Web 客户端架构](../../../docs/subsystems/web-client.zh.md) —— 浏览器插件位于客户端栈的哪一层。
- [客户端 UI 文案归 locale 所有](../../../.agents/notes/implemented/architecture/2026-08-23-locale-owned-client-ui-copy.zh.md) —— 本包遵循的词典规则。

-----

<a id="model-experience"></a>
## 模型体验

无，因为本包是不注册任何模型表面的浏览器侧语言包。

#### KV 缓存影响

无直接失效；译后的界面字符串从不进入模型请求或 Session 日志。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

这些限制界定了本包不适合的场景。它们是当前的包约束。

- **覆盖需人工核对。** 特性插件新增本包尚未翻译的键时，没有任何构建会失败；该键会在本已日文化的界面中回退到英文。
- **产品词汇保持英文。** Session、Model、Plugin、Workspace、Plan、Goal、Deliverable、Skill、Subagent、Token 与 Prompt 在标题、标签与按钮位置保留英文形式，因此全日文化的界面并非目标。
- **本包翻译界面，不翻译内容。** Session 日志、工具输出、模型回复、文件内容以及 Host 产生的错误文本，均按其产生语言逐字呈现。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

本开发备注是维护者的工作上下文：开放问题与未定方向。它明确不具权威性——已交付的行为、限制与理由保存在上文各节与链接的 Agent Notes 中。

#### 未来：为词典键一致性设置门禁

来源命名空间新增、重命名或移除键时，本包会无声地落后。一道把每个 `src/client/locales/<namespace>.ts` 的键集与所属包的 `en` 词典比较的门禁——允许子集、拒绝多余键——能让回退清单保持可信；它需要一张命名空间到所有者的映射表，而现有脚本都不携带这张表。

</details>
