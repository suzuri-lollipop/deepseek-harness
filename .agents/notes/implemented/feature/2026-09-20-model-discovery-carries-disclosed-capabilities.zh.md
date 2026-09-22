# Agent Note: Model discovery carries disclosed capabilities

Status: implemented

[English](2026-09-20-model-discovery-carries-disclosed-capabilities.md) | 中文

## Problem

已安装 pi-ai catalog 未描述的路由——自托管服务器或网关——完全可以由 `settings.yaml` 声明，而没有任何东西会去询问端点接受什么。因此未声明能力的条目会被解析为纯文本且没有推理（reasoning）强度，harness 会在图片附加之前拒绝它，并在任何提供方 I/O 之前拒绝点名的强度。端点确实会披露这些事实：vLLM 以 `supported_reasoning_efforts` 回答 `GET /models`，OpenRouter 则在每个条目下嵌套 `reasoning.supported_efforts` 与 `architecture.input_modalities`。发现只读取 id、显示名与两项容量，于是 Models 页面提供的采纳结果是一条必须再手工重新声明能力才能用上其自身端点已经报告的能力的行。

## Decision

`LlmDiscoveredModel` 在容量之外携带两项可选披露：`inputModalities` 与 `reasoningEfforts`。两者的形状都按公布它们的适配器自身模型条目声明它们的方式给出，因此界面原样采纳，而不翻译一套它无法拥有的提供方无关词汇。`dsh-llm` 在 `discoverModels()` 中透传两者，并丢弃空列表或空字典——那是什么都没说，而不是「无能力」。

`dsh-llm-pi-ai` 从 `architecture.input_modalities` 读取模态，并从扁平的 `supported_reasoning_efforts` 列表或嵌套的 `reasoning.supported_efforts` 列表读取强度，把每个披露拼写映射为它自身作为线上取值。pi-ai 没有对应思考等级或模态的披露名称（`auto`、`file`、`audio`）会被丢弃：settings schema 以 pi-ai 等级作为 `reasoningEfforts` 的键，并把 `input` 限定在其声明的模态内，因此凭空造出的键会在写入时拒绝整条路由，而选择器展示但端点拒绝的强度会在消息已持久化之后于轮次中途失败。缺席仍是缺席——对什么都没说的列表，回复从不声称只有文本。

Web 的 Models 页面把两项披露复制进采纳后的行，即 `input` 与 `reasoningEfforts`。编辑器不展示的字段本就能在行重写后存活，所以采纳后的条目不需要新控件即可继续工作；必须纠正端点所给声明的部署仍在 `settings.yaml` 中编辑该行。

## Alternatives considered

**在请求时询问端点。** 这会让每次调度依赖一次网关往返，并把网络故障放进 loop 内部。`settings.yaml` 仍然是决定路由服务内容的事物。

**把自托管 openai-completions 路由默认设为支持图片输入与全部强度。** 过度声明会放入提供方随后在轮次中途拒绝的图片，让会话不断重复一个不可能成功的请求，并为不推理的模型提供会被丢弃的强度控件。不足声明的成本是一行配置，因此回退保持 `[text]` 且无推理。

**同时承载端点的默认强度。** pi-ai profile 没有逐模型默认值——只有作用于整条路由每个模型的 route 级 `reasoning` 字段——所以采纳逐条目默认值会为一条部署本就能说明的披露事实新增配置字段。

**在模型行编辑器中加入能力控件。** 强度是逐模型能力，词汇由适配器拥有，而行编辑器有意只暴露身份与容量。采纳时复制披露在不于浏览器里发明第二套词汇的前提下闭合了被报告的空缺。

## Consequences

发现的行现在可以精确携带其端点关于自己所说的内容，因此一个支持视觉与强度的网关不再在采纳后被拒绝。披露仍是端点的声明而非对其的探测：宣传它并不遵守的强度的网关仍会在提供方处失败，什么都没披露的列表仍需手工声明能力。

`discovery.spec.ts` 固定两种拼写、不可用名称的丢弃与记录的 OpenRouter 回复；`topology.spec.ts` 固定透传与空披露规则；`provider-form.client.spec.tsx` 固定采纳会把 `input` 与 `reasoningEfforts` 写入存储的行。
