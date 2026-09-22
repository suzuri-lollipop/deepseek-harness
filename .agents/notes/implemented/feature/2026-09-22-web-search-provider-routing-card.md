# Agent Note: Choosing the web search backend from the GUI

Status: implemented

English | [中文](2026-09-22-web-search-provider-routing-card.zh.md)

## Problem

Switching which backend answers `ctx.web.search()` meant editing the `dsh-web` entry's configuration in the composition, or its launch environment. The Plugins page could edit each provider's own section — including the shipped Brave card — yet it could not move the seam itself, and nothing listed which provider ids a live Host registered or which of them could currently take a request. The README family recorded this as an open presentation decision.

## Decision

The seam owns its selection state. `WebRuntime` installs its own `Config` as a settings section under the `web` namespace (`WEB_SETTINGS_NAMESPACE`) through `installSection` and reads the live section at each selection: the effective search pin is the section value, then the launch-environment variable, then unset auto-select. A settings user-layer edit therefore wins over the composed value and a cleared edit re-inherits it, with no priority chain beyond the fields `$DSH_WEB_SEARCH_PROVIDER` already feeds — the rule the `Config` JSDoc states. The service also exposes `providers()`, a `@Remote` method answering a `WebProviderInventory` (search and fetch rows, each id with its availability evaluated at read time) over the existing typert `web` remote namespace.

The client half is the "Web search routing" card in `dsh-client-ui-settings-plugins`, registered under slot key `web`: one choice field whose options are the inventory plus "Auto (deployment default)". An option the inventory reports as unable to take a request renders disabled; a stored id the Host no longer registers is appended as unavailable instead of vanishing; a failed inventory read offers Retry, and `connection/reset` re-reads the list. Selecting writes `searchProvider` through the same staged save and read-back path as the sibling cards, using a new `ChoiceField` (native `<select>`) in the package's fields module. `fetchProvider` has a settings field but no GUI control yet.

## Alternatives considered

**Put the backend choice on the Brave card.** Rejected: cards are keyed to one provider's namespace, and the choice is about the seam, so it needs the `web` namespace's card — the same reason the Brave note rejected pointing the DeepSeek card at Brave.

**Serve the GUI from a new provider-registry service.** Rejected: `providers()` is a two-line projection over the private registries, and the typert remote already carries `ctx.web`; a second service would add lifecycle without new data.

**Announce provider availability with an event.** Rejected for now: the card reads on mount, re-reads on connection reset, and lets the user retry, which covers its freshness need; whether the seam should carry per-provider reasons stays an open question in the `dsh-web` README dev note.

**Keep the provider a free-text field.** Rejected: a choice list prevents a typo'd id failing every search as `WEB_PROVIDER_CONFIGURED_MISSING`; composition files keep free text.

## Related records

The [Brave provider note](2026-09-15-brave-web-search-provider.md) ships the provider and its key card; this note mounts that row in the Web bundle by default. The [Web capability seam decision](../architecture/2026-06-24-web-capability-seam.md) is unchanged: the selection rules are identical, only the configured id gains the settings section as a source. The [default Web search record](2026-07-31-web-default-search.md) continues to own that shipped compositions pin `deepseek-official`; the card's default (Auto) preserves that outcome wherever nobody edits.

## Consequences

Users switch search backends without touching composition files, effective at the next search and without a restart, because selection reads the live section. A selection pointing at a provider that lost its key fails the next search as `WEB_PROVIDER_CONFIGURED_UNAVAILABLE`, matching the seam's pinned-id semantics — the disabled option is a hint, not a guard. The `dsh-web-app` bundle now mounts `web-search-brave` by default: under the inherited pin the row is inert, and its option renders unavailable until the credential store or launch environment supplies a key. The base (TUI/headless) bundle is unchanged. The typert remote-client roster gained the `web` namespace, the client slot catalog gained the routing card, and the Cordis catalog gained `providers()` with its inventory types. Tests cover the section lifecycle through a MemorySettings composition, the controller's inventory staleness and refresh paths, and the card's user-visible behavior.
