---
description: "ctx.web 的 Brave 搜索提供方：部署方如何挂载 Brave Search API Data for Search 端点，按每次搜索解析订阅令牌并获得可移植 snippet。"
kind: "package-reference"
---

# @deepseek-ai/dsh-web-search-brave

[English](README.md) | 中文

## 概述

有了 `dsh-web-search-brave`，harness 可以通过 Brave Search API 搜索 web；Brave 的每条结果自带 description，因此每个来源都携带 snippet。当部署持有 Brave 订阅令牌、并希望使用独立索引而非 DeepSeek 的模型侧检索时选择它。Brave 不返回生成答案，因此结果不携带 `content`——只产出可引用的来源。凭据缺失时调用以结构化错误失败。面向模型的 `web_search` 工具位于 `dsh-tool-web`。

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

在已加载 web 服务的组合中挂载本提供方；它以 `brave` 搜索提供方身份注册，因此当它是唯一可用的搜索后端时，`ctx.web.search()` 会自动解析到它——也可以用 `searchProvider: brave` 固定。同时挂载 `dsh-web-search-deepseek` 的部署保留一个显式 `searchProvider` 固定项；没有可用后端时，每次搜索都以 `WEB_PROVIDER_UNAVAILABLE` 失败。

### 何时选择

当部署持有 Brave 订阅令牌（Data for Search 方案），并希望使用 Brave 索引、获得每条结果的 description 与发布日期时，选择此后端。一次搜索只是一次轻量 HTTP 请求，不同于 DeepSeek 路线中一次搜索消耗一次辅助模型轮次。当配置既不声明字面密钥也不声明凭据解析器，或端点基址无法解析时，提供方不可用——每次搜索调用都会以结构化错误失败。

### 最小配置

加载 web 服务与本提供方；令牌回退到启动环境中的 `$BRAVE_API_KEY`，其余设置都有安全默认值。

```yaml
- name: '@deepseek-ai/dsh-web'
  config:
    searchProvider: brave
- name: '@deepseek-ai/dsh-web-search-brave'
  config:
    apiKeyEnv: BRAVE_API_KEY
```

| 字段 | 默认值 | 含义 |
|---|---|---|
| `apiKey` | （省略） | 字面 Brave 订阅令牌；优先使用 `apiKeyEnv`，避免密钥进入配置文件。非空字面值优先 |
| `apiKeyEnv` | `BRAVE_API_KEY` | 每次搜索通过 `ctx.credentials` 解析的凭据引用；该服务缺席时从进程环境解析。值缺失时调用以 `WEB_PROVIDER_CREDENTIAL_MISSING` 失败 |
| `baseURL` | `https://api.search.brave.com` | 端点基址；追加 `/res/v1/web/search`。缺省时回退到 `$BRAVE_SEARCH_BASE_URL`；无法解析时提供方不可用 |
| `count` | （未设置） | 请求不含 `maxResults` 时使用的结果数；必须是 1 到 20（Brave 上限） |
| `country` | （未设置） | 以 Brave `country` 发送的 ISO 3166-1 alpha-2 国家码（例如 `US`） |
| `searchLang` | （未设置） | 以 Brave `search_lang` 发送的两字母语言码（例如 `en`） |

生成的[配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-web-search-brave)是每个受支持字段及其 JSDoc 的穷尽式真源。每个字段都是 volatile：Plugins 页面中该条目的 Plugin configuration 表单写入用户编辑，而每次搜索都读取实时配置，因此保存的密钥或数量会在下一次搜索生效，无需重启。

### 搜索返回什么

每条 Brave 结果映射为一个 `WebSearchSource`：`url`、`title`、以 `description` 充当的 `snippet`，以及来自 `page_age`（epoch 秒渲染为 ISO-8601）或自由文本 `age_string` 的 `publishedAt`。请求的 `maxResults` 优先于配置的 `count` 默认值，并以 Brave 接受的 20 为上限；最终界限由服务执行，超出即截断并标记。Brave 不返回生成答案，因此结果不携带 `content`。Brave 同时返回的 location、video 与 news 信封保持不读取：seam 没有对应可移植字段。

### 失败与恢复

提供方失败——HTTP 错误、网络失败、无法解析或形状错误的响应体——以 `WebError` `WEB_PROVIDER_ERROR` 呈现；被取消的请求以 `WEB_ABORTED` 呈现；凭据缺失以 `WEB_PROVIDER_CREDENTIAL_MISSING` 呈现，并指明引用名与各种补齐方式。HTTP 错误消息在存在时附加 Brave 的 `data.detail`，当响应体只有校验元数据时列出被拒绝的参数。HTTP 重定向会在接触 `Location` 指向的目标之前被拒绝，使订阅令牌停留在已配置的来源上。调用方按 code 路由；面向模型的 `web_search` 工具会在自己的错误包装层内呈现失败。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

本节解释提供方背后的设计决策；可观察行为已在 [使用本包](#use-this-package) 中完整覆盖。

### 设计理念

本提供方是 Brave REST 操作之上的薄适配层，带三条刻意规则：

- **查询参数而非请求体。** Brave 从 URL 读取 `q`、`count`、`country` 与 `search_lang`，并通过 `X-Subscription-Token` 头鉴权；请求保持为普通 GET。
- **每次搜索一个凭据 seam。** 插件在每次调用时重读其 volatile 配置，因此在凭据平面中存入或轮换的令牌无需重新注册即可作用于下一次搜索，且密钥不会随配置响应外流（`role('secret')`）。
- **不编造答案。** Brave 不返回生成答案，因此省略 `content`，而不是伪造模型可能信任的提供方文本。

### 源码地图

| 文件 | 职责 |
|---|---|
| [`src/index.ts`](src/index.ts) | 插件入口：volatile 配置 schema、环境回退、提供方注册 |
| [`src/provider.ts`](src/provider.ts) | `BraveSearchProvider`：凭据解析、请求派发、取消分类、结果映射 |
| [`src/types.ts`](src/types.ts) | Brave 线格式类型：`BraveSearchResponse`、`BraveResult`、`BraveError` |
| — | 不发布运行时 invariant 伴随件；本包除所属 seam 上已强制的约定外，不暴露独立事件序列或可变数据关系。 |

### 请求与映射流程

`search()` 先解析令牌（预先取消的调用在任何 await 之前抛出 `WEB_ABORTED`），随后以 `redirect: 'error'` 对 `{baseURL}/res/v1/web/search?q=…&count=…` 发起 GET，因此重定向会在未接触目标的情况下使请求失败。解析出的 `web.results[]` 逐条映射，最终 `maxResults` 界限在返回途中由服务施加。取消——名为 `AbortError` 的 `DOMException` 或已中止的调用方信号——转为 `WEB_ABORTED`；其余一切转为 `WEB_PROVIDER_ERROR`。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

当包级契约不够时阅读这些页面。它们从共享词汇走向服务、面向模型的工具与设计理由。

- [Web 子系统](../../../docs/subsystems/web.zh.md) —— 穷尽式的搜索请求/结果词汇与错误码。
- [Web 包地图](../README.zh.md) —— 七个包及各自角色。
- [dsh-web](../web/README.zh.md) —— 本提供方注册进入的 web 服务。
- [dsh-tool-web](../tool-web/README.zh.md) —— 渲染本提供方来源、面向模型的 `web_search` 工具。
- [生成配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-web-search-brave) —— 每个受支持配置字段及其源声明。
- [Web 能力 seam 决策](../../../.agents/notes/implemented/architecture/2026-06-24-web-capability-seam.zh.md) —— 搜索与抓取为何共享一个提供方选择服务。

-----

<a id="model-experience"></a>
## 模型体验

经由 `dsh-tool-web` 间接发生：它在消费者的错误包装层内保留本提供方受 `maxResults` 约束的 URL、标题、description 与发布日期，或其精确的 `Brave search aborted`、`Brave search request failed: <error>`、`Brave returned an unprocessable response body: <error>` 失败文本。

#### KV 缓存影响

无直接失效；具名消费者负责其请求前缀的任何变化。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>


这些限制界定了本提供方不适合的场景。它们是当前的包约束。

- **每次查询 20 条是硬上限** —— Brave 拒绝更大的 `count`，且 seam 不能为搜索分页，更宽的来源集需要多次查询。
- **仅暴露 `count`/`country`/`search_lang`** —— Brave 的新鲜度窗口、offset、safesearch 与 Goggles 控制等待提供方无关的服务字段（[seam Agent Note](../../../.agents/notes/implemented/architecture/2026-06-24-web-capability-seam.zh.md)）。
- **Settings 编辑需要挂载 settings 提供方** —— 没有 `dsh-settings` 时，只有组合配置项与启动环境可为本提供方赋值。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

本开发备注是维护者的工作上下文：开放问题与未定方向。它明确不具权威性——已交付的行为、限制与理由保存在上文各节与链接的 Agent Notes 中。

#### 开放：是否把 `detail` 诊断作为类型化失败字段暴露

Brave 目前会把 `data.detail` 附加到 HTTP 错误文本中。若另一个提供方也带有可机读的错误信封，届时再决定 seam 是否增长一个结构化失败负载字段，而不是让每个提供方把自己的句子格式化进 `WEB_PROVIDER_ERROR`。

</details>
