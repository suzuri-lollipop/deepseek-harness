---
description: "The Japanese language pack for the Web GUI: how it adds 日本語 to the locale catalog and supplies the Japanese dictionary for each namespace the shipped client plugins own."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-locale-ja

English | [中文](README.zh.md)

## Summary

With `dsh-client-ui-locale-ja`, a user reads the Web GUI in Japanese. The package adds 日本語 to the shared language catalog and registers one Japanese dictionary per shipped namespace: Settings, Chat, the Session sidebars, Plugin management, and each card. Selection stays the user's — Settings > General lists the language beside the shipped ones, and a browser whose ordered language list names Japanese gets it unprompted. A key the pack does not carry resolves through the fallback chain to English, so a namespace mid-translation stays readable instead of showing raw keys.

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

Add the row to a web composition beside the locale service it extends:

```yaml
- name: '@deepseek-ai/dsh-client-locale'
- name: '@deepseek-ai/dsh-client-ui-locale-ja'
```

| Fact | Behavior |
|---|---|
| Language appears | Catalog entry `{ id: 'ja', label: '日本語', fallback: 'en' }`, listed in the Settings > General language row |
| Initial choice | The browser's ordered language list; Japanese wins as soon as it is registered |
| Explicit choice | Settings > General, persisted as the `locale` settings section's `preference` field and shared by every device reading that deployment |
| Removal | The row is the only dependency; without it the interface returns to the shipped languages and nothing else changes |

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

This section explains the design decisions behind the pack; the observable behavior is fully covered in [Use this package](#use-this-package).

### Design philosophy

- **Language-pack registration, not a fork of the shipped dictionaries.** The browser half calls `ctx.locale.addLanguage({ id: 'ja', label: '日本語', fallback: 'en' })` and then `ctx.locale.register(namespace, 'ja', dict)` — the single-locale registration arm the locale service provides for language packs. Each namespace keeps its owning feature plugin as the source of truth for keys and English and Chinese text; the pack adds a locale and never redeclares a namespace.
- **Fallback is per key.** A key the Japanese dictionary omits resolves through the fallback chain to English, then through the shared `common` vocabulary, before the raw key is ever shown. Partial coverage is therefore a degraded state, not a broken one.
- **Dictionaries mirror their source.** Each file under [`src/client/locales/`](src/client/locales/) exports one `ja` object in the source namespace's key order, with `{placeholders}`, code spans, commands, flags, configuration keys, URLs, and asset paths kept verbatim.
- **No behavior of its own.** The pack registers no slots, components, stores, or services, imports no other feature plugin's values, and keeps its node half inert.

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Host loader entry (inert body; the browser half owns everything) |
| [`src/client/index.ts`](src/client/index.ts) | Browser plugin: language definition and one dictionary registration per namespace |
| [`src/client/locales/language.ts`](src/client/locales/language.ts) | The 日本語 catalog entry: id, label, and fallback |
| [`src/client/locales/<namespace>.ts`](src/client/locales/) | Japanese copy for one namespace |
| — | No runtime invariant companion is published; the pack contributes dictionary entries through the locale service's own registration contract, which the service enforces at the seam. |

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [dsh-client-locale](../locale/README.md) — the locale service, language catalog, and the Settings language row.
- [dsh-client-ui-settings-general](../ui-settings-general/README.md) — the Settings section that hosts the language row.
- [Web Client architecture](../../../docs/subsystems/web-client.md) — where a browser plugin sits in the client stack.
- [Locale-owned client UI copy](../../../.agents/notes/implemented/architecture/2026-08-23-locale-owned-client-ui-copy.md) — the dictionary rule this pack follows.

-----

<a id="model-experience"></a>
## Model Experience

None, as the package is a browser-side language pack that registers no model surface.

#### KV Cache effect

No direct invalidation; translated interface strings never enter a model request or the Session log.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

These limits define when the pack is a poor fit. They are current package constraints.

- **Coverage is reconciled by hand.** Nothing fails a build when a feature package adds a key this pack has not translated; that key falls back to English inside an otherwise Japanese interface.
- **Product vocabulary stays English.** Session, Model, Plugin, Workspace, Plan, Goal, Deliverable, Skill, Subagent, Token, and Prompt keep their English form at heading, label, and button positions, so a fully Japanese interface is not the target.
- **The pack translates the interface, not its content.** Session logs, tool output, model replies, file contents, and error text produced by the Host render verbatim in whatever language produced them.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

This Dev Note is working context for maintainers: open questions and undecided directions. It is explicitly non-authoritative — shipped behavior, limits, and rationale live in the sections above and the linked Agent Notes.

#### Future: gate dictionary key parity

A key added to a source namespace, renamed, or removed leaves this pack silently behind. A gate that compares each `src/client/locales/<namespace>.ts` key set against the owning package's `en` dictionary — allowing a subset, rejecting extras — would keep the fallback list honest; it needs a namespace-to-owner table, which no existing script carries.

</details>
