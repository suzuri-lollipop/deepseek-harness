# Agent Note: Choosing the web search backend from the GUI

Status: implemented

[English](2026-09-22-web-search-provider-routing-card.md) | 中文

## Problem

要改变应答 `ctx.web.search()` 的后端，就得编辑组合中 `dsh-web` 配置项的配置或其启动环境。Plugins 页能编辑每个提供方自己的段——包括已交付的 Brave 卡片——却无法移动 seam 本身；也没有任何东西列出存活的 Host 注册了哪些提供方 id，或其中哪些当前能接受请求。README 家族把这记录为一项未决的呈现决策。

## Decision

选择状态由 seam 自己拥有。`WebRuntime` 通过 `installSection` 把自己的 `Config` 作为 `web` 命名空间（`WEB_SETTINGS_NAMESPACE`）下的 settings 段安装，并在每次选择时读取实时的段：生效的搜索固定值先取段的值，再取启动环境变量，最后才是未设置时的自动选择。因此 settings 用户层的编辑优先于组装值，清除后的编辑重新继承组装值，除此之外不存在新的优先级链，`$DSH_WEB_SEARCH_PROVIDER` 喂养的仍是这些字段——这是 `Config` JSDoc 陈述的规则。服务还暴露 `providers()`：一个 `@Remote` 方法，经既有的 typert `web` remote 命名空间应答 `WebProviderInventory`（搜索与抓取两行，每个 id 附带读取时评估的可用性）。

客户端一侧是 `dsh-client-ui-settings-plugins` 中的「网页搜索路由」卡片，在 slot 键 `web` 下注册：一个选择字段，选项是提供方清单加上「自动（部署默认）」。清单报告无法接受请求的选项渲染为不可选；Host 已不再注册的已存 id 以不可用身份追加显示而不会消失；清单读取失败时提供重试，`connection/reset` 会重读列表。选择会经与同辈卡片相同的暂存保存与回读路径写入 `searchProvider`，使用包的字段模块中新增的 `ChoiceField`（原生 `<select>`）。`fetchProvider` 有 settings 字段但尚无 GUI 控件。

## Alternatives considered

**把后端选择放进 Brave 卡片。** 拒绝：卡片以单一提供方的命名空间为键，而这个选择关乎 seam，因此需要 `web` 命名空间的卡片——与 Brave 笔记拒绝让 DeepSeek 卡片指向 Brave 是同一理由。

**为 GUI 新建一个提供方注册表服务。** 拒绝：`providers()` 是对私有注册表的两行投影，而 typert remote 已经承载 `ctx.web`；第二个服务只会增加生命周期，不带来新数据。

**用事件宣告提供方可用性。** 暂时拒绝：卡片在挂载时读取、在连接重置后重读、并让用户重试，已满足其新鲜度需求；seam 是否应携带逐提供方原因，仍是 `dsh-web` README 开发备注中的开放问题。

**让提供方保持自由文本字段。** 拒绝：选择列表能防止拼错的 id 让每次搜索都以 `WEB_PROVIDER_CONFIGURED_MISSING` 失败；组合文件保留自由文本。

## Related records

[Brave 提供方笔记](2026-09-15-brave-web-search-provider.zh.md)交付了该提供方与其密钥卡片；本笔记把该配置项默认挂载进 Web 组合包。[Web 能力 seam 决策](../architecture/2026-06-24-web-capability-seam.zh.md)不变：选择规则完全相同，只是已配置 id 多了一个 settings 段来源。[默认 Web 搜索记录](2026-07-31-web-default-search.zh.md)继续拥有「已交付组合固定 `deepseek-official`」这一事实；卡片的默认值（自动）在无人编辑之处保持该结果。

## Consequences

用户无需触碰组合文件即可切换搜索后端，并在下一次搜索即刻生效、无需重启，因为选择读取实时的段。指向已失去密钥的提供方的选择会让下一次搜索以 `WEB_PROVIDER_CONFIGURED_UNAVAILABLE` 失败，与 seam 的固定 id 语义一致——不可用选项是提示，不是防护。`dsh-web-app` 组合包现在默认挂载 `web-search-brave`：在继承的固定值之下该行休眠，且在凭据库或启动环境提供密钥之前，其选项渲染为不可用。base（TUI/headless）组合包不变。typert remote-client 名单新增了 `web` 命名空间，客户端 slot 目录新增了路由卡，Cordis 目录新增了 `providers()` 及其清单类型。测试以 MemorySettings 组合覆盖段的生命周期，并覆盖控制器的清单时效与刷新路径以及卡片的用户可见行为。
