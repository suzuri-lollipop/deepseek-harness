# Agent Note: Brave Search API provider for the web seam

Status: implemented

English | [中文](2026-09-15-brave-web-search-provider.zh.md)

## Problem

The web seam shipped three search backends — DeepSeek native retrieval, Exa, and Perplexity — and a deployment holding a Brave Search API subscription token had no way to use it. The existing providers also share one shape worth keeping: each package owns its vendor wire format, registers one `WebSearchProvider` on `ctx.web`, and leaves selection, cancellation, error routing, and result bounds to the seam. A fourth backend had to fit that shape without widening the service or changing what the model sees.

## Decision

`packages/web/web-search-brave` registers the `brave` search provider over Brave's Data for Search operation (`GET {baseURL}/res/v1/web/search`). Authentication is the `X-Subscription-Token` header rather than a bearer scheme, and the request carries query parameters (`q`, `count`, `country`, `search_lang`) instead of a JSON body; `redirect: 'error'` keeps the token on the configured origin, following the web family's redirect rule with real-server coverage that proves the `Location` target is never contacted. Every Brave result carries its own `description`, so unlike Exa no entry is dropped for lacking a snippet, and `publishedAt` comes from `page_age` epoch seconds rendered as ISO-8601 or the free-text `age_string`. `content` stays absent because Brave returns no generated answer.

The provider follows the DeepSeek provider's per-call projection rather than Exa's frozen options: every config field is declared `Volatile` (zod `.volatile()`), `search()` reads those live references at each entry, and the credential resolves through optional `ctx.credentials` by the reference named in `apiKeyEnv` (default `BRAVE_API_KEY`, launch-environment fallback), so a stored or rotated key reaches the next search without re-registration and the literal `apiKey` carries `role('secret')`. The Host settings service publishes volatile fields to the browser by plugin entry id, so the Plugins page's generated Plugin configuration form edits this provider without a Brave-specific card. `$BRAVE_SEARCH_BASE_URL` overrides the endpoint independently of chat configuration, mirroring `DEEPSEEK_SEARCH_BASE_URL`. Missing credentials fail the operation with `WEB_PROVIDER_CREDENTIAL_MISSING` naming the reference and the ways to supply it; `available()` treats an installed resolver as locally usable because the seam's check is synchronous.

Selection needs no new mechanism: mounting the package alongside the base composition yields `WEB_PROVIDER_AMBIGUOUS` until a profile pins `searchProvider: brave` (or `$DSH_WEB_SEARCH_PROVIDER`), which is the documented seam behavior, not a special case.

## Alternatives considered

**Point the DeepSeek provider's custom Endpoint at Brave.** Rejected: that provider speaks the Anthropic Messages protocol with a server-side search tool, and accepting Brave's REST contract there would fork two wire protocols behind one config field and duplicate its recovery guidance.

**Add a generic "custom HTTP search" provider with a user-written response mapping.** Rejected: the seam already makes backends pluggable at package level, and an in-config mapping DSL would move provider correctness out of tested code into unvalidated composition files.

**Freeze options at registration like Exa/Perplexity.** Rejected for this provider: volatile config fields plus per-search credential resolution are what let a GUI-stored token take effect immediately, and the live-read shape already exists in the sibling DeepSeek provider.

**Point the DeepSeek provider's Settings card at Brave.** Rejected: that card's controller is bound to the `web-search-deepseek` entry and its Messages-shaped fields; editing a different vendor's configuration from it would mislabel both. The shipped shape needs no card at all — the Plugins page builds a configuration form for any served entry, so Brave's own volatile fields surface under this entry's id.

## Related records

The [Web capability seam decision](../../archived/architecture/2026-06-24-web-capability-seam.md) owns the shared contract this provider implements — its provider list says "for example", so adding a backend neither amends nor supersedes it. The [default Web search record](../../archived/feature/2026-07-31-web-default-search.md) continues to own which provider shipped compositions pin; this note changes no default.

## Consequences

Deployments gain a fourth search backend whose cost is one plain HTTP request per query instead of an auxiliary model turn, and every source arrives with a snippet. The trade is Brave's 20-results-per-query ceiling and no pagination through the seam, so a wider source set needs multiple queries. The package joins the generated config catalog, module and seam graphs, and the bilingual web-family maps; its tests pin mapping, availability, request shape, abort classification, redirect rejection, proxy egress, credential storage/rotation, schema rejection, and live-config reads at full per-file coverage. The `dsh-bundle-base` patch composes the provider row behind the inherited `deepseek-official` pin, so a deployment that wants Brave by default adds one `searchProvider: brave` override, and the endpoint, token, count, country, and language controls arrive on the Settings > Plugins page from the generated form as soon as the Host serves the entry.

This merge also removes the develop-only web-search routing card and the `providers()` inventory method it read, so switching backends again means editing composition or the launch environment. The card existed so a user could pick a backend without touching composition files; the generated plugin-config form already edits the same volatile fields per provider, and the seam selects from the composed `searchProvider` value or `$DSH_WEB_SEARCH_PROVIDER`, so what the card uniquely supplied — a rendered availability list to click — is given up rather than duplicated. Reintroducing it needs a Host-served inventory of registered providers and their availability, which no shipped service answers today; `searchProvider` stays a plain string in `dsh-web`'s `Config`.
