---
description: "The Brave search provider's settings card for the Web Settings Plugins section: how a deployment edits the endpoint, token, and result bounds of the web-search-brave namespace from the browser."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-settings-web-search-brave

English | [中文](README.zh.md)

## Summary

With `dsh-client-ui-settings-web-search-brave`, a user configures the Brave Search API provider from the Web GUI instead of editing composition files. The card appears in the Settings > Plugins page only when the deployment composes the `web-search-brave` provider, as a one-line summary that opens its configuration form, editing that provider's whole surface: subscription token (stored through the credentials domain, never in the settings document), endpoint, default results per search, country, and search language. Edits are staged until Save; a committed change reaches the next search without a restart. A deployment that never mounts the provider shows no trace of this card.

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

Mount the provider and this card together in a web composition; the card contributes a one-line summary and its configuration form for the `web-search-brave` namespace to the Plugins page, and neither appears while that namespace is not served.

```yaml
- name: '@deepseek-ai/dsh-web'
  config:
    searchProvider: brave
- name: '@deepseek-ai/dsh-web-search-brave'
- name: '@deepseek-ai/dsh-client-ui-settings-web-search-brave'
```

### What the card edits

| Control | Section field | Behavior |
|---|---|---|
| Subscription token | none — written to the credential the section names (`apiKeyEnv`, default `BRAVE_API_KEY`) | Write-only: the literal never rides a response, the badge reports whether one is configured, and a blank draft keeps the stored token |
| Endpoint | `baseURL` | Blank clears back to the provider default or `$BRAVE_SEARCH_BASE_URL` |
| Results per search | `count` | Whole number 1–20; an out-of-range draft blocks the save rather than being dropped |
| Country | `country` | Exactly two upper-case letters (for example `US`); blank clears |
| Search language | `searchLang` | Exactly two lower-case letters (for example `en`); blank clears |

Save writes every staged edit, then re-seeds from what the Host accepted; a rejected save keeps its drafts and says so. Reset stages the composed default instead of writing immediately. Because the provider projects its settings section at each search, a saved value reaches the next `web_search` with no restart, and a token written elsewhere (the environment, another page addressing the same reference) reaches the badge through the credentials invalidation event.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

This section explains the design decisions behind the card; the observable behavior is fully covered in [Use this package](#use-this-package).

### Design philosophy

- **Namespace-keyed contribution.** This package registers a `plugins.item` for the `web-search-brave` namespace, so the Plugins page pairs its one-line summary and configuration form with the served namespace and never learns what the namespace means. When the Host does not serve it — a deployment without the provider — the card is never dispatched.
- **Own controls, shared slot.** A feature plugin cannot import another plugin's components, so this package renders its own field controls; the Plugins page supplies the title chrome, and the card contributes only the summary line and the form body through the page's `plugins.item` slot and the shared locale and settings-scope Context.
- **The token stays outside the section.** Its literal would otherwise ride every redacted-but-present settings read; the credentials domain answers only whether a reference is configured, and writes go through it.

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Host loader entry (inert body; the browser half owns everything) |
| [`src/client/index.ts`](src/client/index.ts) | Browser plugin: dictionaries, scope binding, slot registration |
| [`src/client/brave-search-card-controller.ts`](src/client/brave-search-card-controller.ts) | Staged form, field specs, credential join, injected face |
| [`src/client/brave-search-card-form.tsx`](src/client/brave-search-card-form.tsx) | Page form body — staged field controls and the save footer — rendered from the snapshot |
| [`src/client/BraveSearchCard.tsx`](src/client/BraveSearchCard.tsx) | Slot component: the one-line summary, or the form bound to the snapshot hook and actions |
| [`src/client/locales.ts`](src/client/locales.ts) | English and Chinese copy for the card |
| — | No runtime invariant companion is published; this package exposes no independent event sequence or mutable data relation beyond contracts enforced at its owning seam. |

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Web search provider card cookbook](../../../docs/cookbook/adding-a-settings-card.md) — the namespace-keyed card path this package follows.
- [dsh-client-ui-settings-plugins](../ui-settings-plugins/README.md) — the Plugins page that hosts this card's summary and form.
- [dsh-web-search-brave](../../web/web-search-brave/README.md) — the Host provider whose settings namespace this card edits.
- [Web subsystem](../../../docs/subsystems/web.md) — the search seam behind the provider.

-----

<a id="model-experience"></a>
## Model Experience

None, as the package is a browser-side settings card that registers no model surface.

#### KV Cache effect

No direct invalidation; the named consumer owns any request-prefix changes.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>


These limits define when the card is a poor fit. They are current package constraints.

- **The card edits one provider's settings, not the backend choice.** Deciding which search backend answers `ctx.web` searches is the Web search routing card's job; it edits the `web` namespace owned by [dsh-client-ui-settings-plugins](../ui-settings-plugins/README.md).
- **Credential-reference editing is not exposed.** The section's `apiKeyEnv` remains composition configuration because the write-only control addresses whatever reference the section already names; changing the reference from the GUI needs a second round-trip design.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

This Dev Note is working context for maintainers: open questions and undecided directions. It is explicitly non-authoritative — shipped behavior, limits, and rationale live in the sections above and the linked Agent Notes.

#### Future: fold the card chrome back into one owner

Two packages now render the same field controls (this one and `ui-settings-plugins`). If a third provider card lands, promote the controls and staged-form model to a narrow static owner instead of copying again; the cookbook records why they cannot be imported today.

</details>
