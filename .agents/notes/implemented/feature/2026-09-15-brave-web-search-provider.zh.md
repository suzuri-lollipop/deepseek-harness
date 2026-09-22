# Agent Note: Brave Search API provider for the web seam

Status: implemented

[English](2026-09-15-brave-web-search-provider.md) | 中文

## Problem

web seam 此前有三个搜索后端——DeepSeek 原生检索、Exa 与 Perplexity——持有 Brave Search API 订阅令牌的部署没有途径使用它。既有提供方还共享一个值得保留的形态：每个包拥有自己的厂商线格式，向 `ctx.web` 注册一个 `WebSearchProvider`，并把选择、取消、错误路由与结果上限留给 seam。第四个后端必须在不扩展服务、不改变模型可见内容的前提下契合该形态。

## Decision

`packages/web/web-search-brave` 通过 Brave Data for Search 操作（`GET {baseURL}/res/v1/web/search`）注册 `brave` 搜索提供方。鉴权使用 `X-Subscription-Token` 头而非 bearer 方案，请求以查询参数（`q`、`count`、`country`、`search_lang`）而非 JSON 体承载；`redirect: 'error'` 使令牌停留在已配置来源上，遵循 web 家族的重定向规则，并以真实服务器覆盖证明从不接触 `Location` 目标。Brave 的每条结果自带 `description`，因此不同于 Exa，没有任何条目因缺少 snippet 被丢弃；`publishedAt` 来自渲染为 ISO-8601 的 `page_age` epoch 秒或自由文本 `age_string`。Brave 不返回生成答案，因此 `content` 保持缺席。

本提供方采用 DeepSeek 提供方的按次投影，而非 Exa 的注册时冻结选项：`apply` 在 namespace `web-search-brave` 下安装 Settings 段，在每次 `search()` 入口快照该段，并通过可选的 `ctx.credentials` 按 `apiKeyEnv` 指名的引用解析凭据（默认 `BRAVE_API_KEY`，回退启动环境），因此存入或轮换的密钥无需重新注册即可作用于下一次搜索，且字面 `apiKey` 携带 `role('secret')`。`$BRAVE_SEARCH_BASE_URL` 独立于聊天配置覆盖端点，镜像 `DEEPSEEK_SEARCH_BASE_URL`。凭据缺失时操作以 `WEB_PROVIDER_CREDENTIAL_MISSING` 失败并指明引用名与各种补齐方式；因为 seam 的检查是同步的，`available()` 将已安装的解析器视为本地可用。

选择不需要新机制：与本组合一同挂载本包后，直到 profile 固定 `searchProvider: brave`（或 `$DSH_WEB_SEARCH_PROVIDER`，或用户在 Settings 页的网页搜索路由卡中选择 `brave`）之前都会得到 `WEB_PROVIDER_AMBIGUOUS`，这是 seam 的既定行为而非特例。

## Alternatives considered

**把 DeepSeek 提供方的自定义 Endpoint 指向 Brave。** 拒绝：该提供方说 Anthropic Messages 协议并使用服务端搜索工具，让同一个配置字段背后接受两种线协议会分叉其恢复指引。

**增加带用户手写响应映射的通用 custom HTTP 搜索提供方。** 拒绝：seam 已让后端在包级别可插拔，而写在配置里的映射 DSL 会把提供方正确性从有测试的代码移入未校验的组合文件。

**像 Exa/Perplexity 那样在注册时冻结选项。** 对本提供方拒绝：Settings 段加按搜索解析凭据正是 GUI 存入的令牌能立即生效的原因，thunk 形态已存在于同门的 DeepSeek 提供方。

**让 DeepSeek 提供方的 Settings 卡片指向 Brave。** 拒绝：该卡片的控制器绑定 `web-search-deepseek` 命名空间及其 Messages 形态字段；用它编辑另一厂商的段会让两者都名不副实。已交付形态是独立的功能插件 `dsh-client-ui-settings-web-search-brave`，在 `web-search-brave` key 下注册自己的卡片——这正是 cookbook 的按命名空间键控路径，无需改动标签页。

## Related records

[Web 能力 seam 决策](../architecture/2026-06-24-web-capability-seam.zh.md)拥有本提供方所实现的共享契约——其提供方列表以"例如"措辞，因此新增后端既不修订也不取代它。[默认 Web 搜索记录](2026-07-31-web-default-search.zh.md)继续拥有组合包默认固定的提供方；本文不改变任何默认值。

## Consequences

部署获得第四种搜索后端，其成本是每次查询一次普通 HTTP 请求而非一次辅助模型轮次，并且每个来源都携带 snippet。代价是 Brave 每查询 20 条的上限以及 seam 不分页，更宽的来源集需要多次查询。本包进入生成的配置目录、模块图与 seam 图以及双语 web 家族地图；其测试以逐文件全覆盖钉住映射、可用性、请求形态、取消分类、重定向拒绝、代理出口、凭据存入/轮换、schema 拒绝与 Settings 段生命周期。`dsh-web-app` 组合同时挂载提供方配置项与匹配的卡片插件，因此部署只需一个 Brave 密钥，接口、令牌、结果数、国家与语言的编辑控件就在 Settings > Plugins 页上；Host 未服务该命名空间前卡片不渲染任何内容。base（TUI/headless）组合包仍只挂载 DeepSeek 路线，而继承的 `deepseek-official` 固定值让 Web 组合包的该行在网页搜索路由卡选择 `brave` 之前保持休眠（见[路由卡决策](2026-09-22-web-search-provider-routing-card.zh.md)）。
