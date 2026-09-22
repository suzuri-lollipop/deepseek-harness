# Agent Note: Model discovery carries disclosed capabilities

Status: implemented

English | [中文](2026-09-20-model-discovery-carries-disclosed-capabilities.zh.md)

## Problem

A route the installed pi-ai catalog does not describe — a self-hosted server or a gateway — is fully describable from `settings.yaml`, and nothing interrogates an endpoint for what it accepts. A hand-declared entry that names no capability therefore resolves as text-only with no reasoning effort, and the harness refuses an image before it is attached and rejects a named effort before provider I/O. Endpoints do disclose these facts: vLLM answers `GET /models` with `supported_reasoning_efforts`, and OpenRouter nests `reasoning.supported_efforts` and `architecture.input_modalities` per entry. Discovery read only the id, display name, and the two capacities, so the Models page offered adoption of a row that had to be re-declared by hand before its own endpoint's capabilities could be used.

## Decision

`LlmDiscoveredModel` carries two optional disclosures beside the capacities: `inputModalities` and `reasoningEfforts`. Both are shaped the way the reporting adapter's own model entry declares them, so a surface adopts them verbatim rather than translating a provider-neutral vocabulary it cannot own. `dsh-llm` passes both through `discoverModels()` while dropping an empty list or dict, which states nothing rather than "no capability".

`dsh-llm-pi-ai` reads modalities from `architecture.input_modalities` and efforts from a flat `supported_reasoning_efforts` list or a nested `reasoning.supported_efforts` list, mapping each disclosed spelling to itself as its wire value. A disclosed name pi-ai has no thinking level or modality for (`auto`, `file`, `audio`) is dropped: the settings schema keys `reasoningEfforts` by pi-ai levels and restricts `input` to its declared modalities, so an invented key would refuse the whole route at write time, and an effort a picker shows but the endpoint rejects fails mid-turn after the message is durable. Absence stays absence — the reply never claims text-only for a listing that said nothing.

The Web Models page copies both disclosures into the adopted row as `input` and `reasoningEfforts`. Fields the editor does not show already survive a row rewrite, so the adopted entry needs no new control to keep working; a deployment that must correct the endpoint's claim edits the row in `settings.yaml`.

## Alternatives considered

**Interrogate the endpoint at request time.** This makes every dispatch depend on a gateway round trip and puts a network failure inside the loop. `settings.yaml` stays the only thing that decides what a route serves.

**Default a self-hosted openai-completions route to image input and full efforts.** Over-claiming admits an image the provider then rejects mid-turn, leaving the session repeating a request that cannot succeed, and offers effort controls a non-reasoning model discards. Under-claiming costs one configuration line, so the fallback stays `[text]` with no reasoning.

**Carry the endpoint's default effort too.** The pi-ai profile has no per-model default — only the route-level `reasoning` field, which applies to every model on the route — so adopting a per-entry default would need a new configuration field for one disclosed fact the deployment can already state.

**Add capability controls to the model row editor.** Effort is a per-model capability with an adapter-owned vocabulary, and the row editor deliberately exposes only identity and capacities. Copying the disclosure on adoption closes the reported gap without inventing a second vocabulary in the browser.

## Consequences

A discovered row can now carry exactly what its endpoint stated about itself, so a vision-and-effort gateway stops being refused after adoption. Disclosure remains the endpoint's claim, not a probe of it: a gateway that advertises efforts it does not honor still fails at the provider, and a listing that discloses nothing still needs the capability declared by hand.

`discovery.spec.ts` pins both spellings, the drop of unusable names, and the recorded OpenRouter reply; `topology.spec.ts` pins the pass-through and the empty-disclosure rule; `provider-form.client.spec.tsx` pins that adoption writes `input` and `reasoningEfforts` into the stored row.
