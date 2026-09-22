---
description: "The Brave-backed search provider for ctx.web: how deployments mount the Brave Search API Data for Search endpoint with a per-search subscription token and portable snippets."
kind: "package-reference"
---

# @deepseek-ai/dsh-web-search-brave

English | [中文](README.zh.md)

## Summary

With `dsh-web-search-brave`, the harness searches the web through the Brave Search API and gets vendor-native results whose every entry carries its own description, so each source arrives with a snippet. Choose it when a deployment holds a Brave subscription token and wants an independent index rather than DeepSeek's model-side retrieval. Brave returns no generated answer, so results carry no `content` — only citeable sources. A missing credential fails the call with a structured error; the model-facing `web_search` tool lives in `dsh-tool-web`.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount the provider in a composition that already loads the web service; it registers as the `brave` search provider, so `ctx.web.search()` resolves it automatically when it is the only usable search backend — or pin it with `searchProvider: brave`. The shipped Web bundle already mounts this row over a `deepseek-official` pin, so choosing `brave` on the Plugins page's Web search routing card — or writing the pin in composition — moves each following search here.

### When to choose it

Choose this backend when a deployment holds a Brave subscription token (Data for Search plan) and wants Brave's index with per-result descriptions and publication dates. One search is one lightweight HTTP request, unlike the DeepSeek route where a search costs an auxiliary model turn. The provider is unavailable — and every search call fails with a structured error — when the section declares neither a literal key nor a credential resolver, or the endpoint base does not parse.

### Minimal configuration

Load the web service and the provider; the token falls back to `$BRAVE_API_KEY` from the launch environment, and all other settings have safe defaults.

```yaml
- name: '@deepseek-ai/dsh-web'
  config:
    searchProvider: brave
- name: '@deepseek-ai/dsh-web-search-brave'
  config:
    apiKeyEnv: BRAVE_API_KEY
```

| Field | Default | Meaning |
|---|---|---|
| `apiKey` | omitted | Literal Brave subscription token; prefer `apiKeyEnv` so no secret enters configuration. A non-empty literal wins |
| `apiKeyEnv` | `BRAVE_API_KEY` | Credential reference resolved for each search through `ctx.credentials`, or from the process environment when that service is absent. A missing value fails the call as `WEB_PROVIDER_CREDENTIAL_MISSING` |
| `baseURL` | `https://api.search.brave.com` | Endpoint base; `/res/v1/web/search` is appended. Falls back to `$BRAVE_SEARCH_BASE_URL`; an unparseable value makes the provider unavailable |
| `count` | (unset) | Result count requested when a search carries no `maxResults`; must be 1 to 20 (Brave's cap) |
| `country` | (unset) | ISO 3166-1 alpha-2 country code sent as Brave's `country` (for example `US`) |
| `searchLang` | (unset) | Two-letter language code sent as Brave's `search_lang` (for example `en`) |

The generated [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-web-search-brave) is the exhaustive source for every accepted field and its JSDoc. The entry above is the base layer of the provider's Settings section; a user layer over it reaches the next search, because the provider projects the section per call rather than capturing it at registration.

### What a search returns

Each Brave result maps to a `WebSearchSource`: `url`, `title`, the `description` as `snippet`, and `publishedAt` from `page_age` (epoch seconds rendered as ISO-8601) or the free-text `age_string`. A request's `maxResults` wins over the configured `count` default and caps at 20, what Brave accepts; the final bound is enforced by the service, which truncates and flags. Brave returns no generated answer, so the result carries no `content`. Location, video, and news envelopes Brave also answers with stay unread: the seam has no portable fields for them.

### Failures and recovery

Provider failures — HTTP errors, network failures, unparseable or wrong-shape bodies — surface as `WebError` `WEB_PROVIDER_ERROR`; an aborted request surfaces as `WEB_ABORTED`; a missing credential surfaces as `WEB_PROVIDER_CREDENTIAL_MISSING` naming the reference and the ways to supply it. An HTTP error message appends Brave's `data.detail` when present, or names the rejected parameters when the body carries only validation metadata. HTTP redirects are rejected before the `Location` target is contacted, which keeps the subscription token on the configured origin. Callers route on the code; the model-facing `web_search` tool surfaces failures to the model under its own error wrapper.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

This section explains the design decisions behind the provider; the observable behavior is fully covered in [Use this package](#use-this-package).

### Design philosophy

The provider is a thin adapter over Brave's REST operation with three deliberate rules:

- **Query parameters, not a body.** Brave reads `q`, `count`, `country`, and `search_lang` from the URL and authenticates through the `X-Subscription-Token` header; the request stays a plain GET.
- **One credential seam per search.** The plugin projects its Settings section at each call, so a token stored or rotated through the credentials plane reaches the next search without re-registration, and the key never rides configuration responses (`role('secret')`).
- **No invented answers.** Brave returns no generated answer, so `content` is omitted rather than fabricating provider prose the model might trust.

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Plugin entry: config schema, Settings section, environment fallback, provider registration |
| [`src/provider.ts`](src/provider.ts) | The `BraveSearchProvider`: credential resolution, request dispatch, abort classification, result mapping |
| [`src/types.ts`](src/types.ts) | Brave wire types: `BraveSearchResponse`, `BraveResult`, `BraveError` |
| — | No runtime invariant companion is published; this package exposes no independent event sequence or mutable data relation beyond contracts enforced at its owning seam. |

### Request and mapping flow

`search()` resolves the token first (a pre-aborted call throws `WEB_ABORTED` before any await), then GETs `{baseURL}/res/v1/web/search?q=…&count=…` with `redirect: 'error'`, so a redirect fails the request without contacting the target. The parsed `web.results[]` map one by one, and the service applies the final `maxResults` bound on the way back. An abort — a `DOMException` named `AbortError` or an aborted caller signal — becomes `WEB_ABORTED`; anything else becomes `WEB_PROVIDER_ERROR`.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

Read these pages when the package-level contract is not enough. They move from the shared vocabulary to the service, the model-facing tools, and the design rationale.

- [Web subsystem](../../../docs/subsystems/web.md) — the exhaustive search request/result vocabulary and error codes.
- [Web package map](../README.md) — the seven-package family and each role.
- [dsh-web](../web/README.md) — the web service this provider registers into.
- [dsh-tool-web](../tool-web/README.md) — the model-facing `web_search` tool that renders this provider's sources.
- [Generated configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-web-search-brave) — every accepted config field and its source declaration.
- [Web capability seam decision](../../../.agents/notes/implemented/architecture/2026-06-24-web-capability-seam.md) — why search and fetch share one provider-selection service.

-----

<a id="model-experience"></a>
## Model Experience

Indirectly, through `dsh-tool-web`, which retains this provider's `maxResults`-bounded URLs, titles, descriptions, and publication dates or its exact `Brave search aborted`, `Brave search request failed: <error>`, and `Brave returned an unprocessable response body: <error>` failures under the consumer's error wrapper.

#### KV Cache effect

No direct invalidation; the named consumer owns any request-prefix changes.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>


These limits define when the provider is a poor fit. They are current package constraints.

- **20 results per query is the hard ceiling** — Brave rejects larger `count`, and the seam cannot paginate a search, so a wider source set needs several queries.
- **Only `count`/`country`/`search_lang` are exposed** — Brave's freshness window, offset, safesearch, and Goggles controls wait on provider-neutral service fields ([seam Agent Note](../../../.agents/notes/implemented/architecture/2026-06-24-web-capability-seam.md)).
- **Settings edits need a mounted settings provider** — without `dsh-settings`, only the composition entry and launch environment configure this provider.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

This Dev Note is working context for maintainers: open questions and undecided directions. It is explicitly non-authoritative — shipped behavior, limits, and rationale live in the sections above and the linked Agent Notes.

#### Open: whether to expose `detail` diagnostics as a typed failure field

Brave appends `data.detail` to HTTP error text today. If another provider ships a comparable machine-readable error envelope, decide then whether the seam grows a structured failure-payload field instead of every provider formatting its own sentence into `WEB_PROVIDER_ERROR`.

</details>
