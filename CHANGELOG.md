# Changelog

All notable changes are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

Fixes and additions from two complete unattended test surveys of a real retailer (desk research, nine phases, about 45 minutes each) and one of a two-person consultancy.

### Added

- Unattended mode in the skills: questions go to `open-questions.md` with phase prefixes, nothing is confirmed, no placeholder links.
- Phase status `ready_for_review`: the agent's part is done, only human confirmation is missing; counts as finished for the next phase.
- `engagement` in `mme.yaml` (sponsor, decisions, deadline, scope, confirmers, interviewees) and organisation `markets`, `source`, `confidence`; `mme_init` and `mme_progress` accept them.
- `mme_catalog` action `playbook`; 20 occasion scope questions with ids in the init question catalog.
- `assessment.confidence` and `assessment.source`; `mme_confirm include_relations`; `mme_progress partly_answered`; `mme_unlink` by access mode.
- Gap checks G14 (several capability owners), G15 (low-confidence proposed relations), G16 (several master systems), G17 (information object without data owner).
- `org_unit` kind `board`; initiative dates `YYYY` and `YYYY-MM`; question `q-identity-goal-priorities`.
- `mme_gaps` caveats for checks that cannot be evaluated yet; coverage reports `connection_gaps` and, for capabilities, `assessed`, `assessed_count` and `maturity_missing`.
- `draft` coverage (presence and connection, without confirmation) next to the overall score.
- `mme_progress open_questions`: appends questions to `open-questions.md`, numbered per phase (INIT-1, RES-1, ...).
- Gap check G18 (customer segment without channel or product); validation warning W005 (stage names an unknown capability).
- Value-stream stages take `capabilities` and `bottleneck`; goal kind `principle` for values; `supports` may target a channel; initiatives may `access` information objects (data needs of a use case).
- `mme_catalog apply` takes `include` ids of any level and `parents` to place them under existing capabilities; `mme_get` accepts `ids` (up to 50); `mme_init` returns the playbook or says there is none.

- Survey page for people without an AI agent: `mapmyenterprise survey` and the tool `mme_survey` show open questions and unrated capabilities as a web page on the own computer, or as one HTML file to send. `survey import` writes the ratings and records the answers in `open-questions.md`; `mme_status` lists answers that still have to be worked into the map.
- Open questions take a `proposal` and `options`.

### Changed

- New maps git-ignore `survey/` next to `exports/`.
- `setup` run from a local copy such as a clone prints an MCP configuration that starts that copy with `node` and the absolute bundle path instead of `npx`, so it works before the npm package is published.
- `mme_init` leaves phase init `in_progress`; `mme_status` in a folder without a map reports `initialised: false` instead of an error.
- Catalog capabilities start with `confidence: low` and are exempt from G12; G11 (orphan) is info; G05 asks for importance first and is no longer a connection gap; connection gaps count once the model holds a type that could close them.
- G02 needs an org unit or role as business owner; a vendor does not count.
- One `accesses` relation per source and target: linking with another mode changes the mode and keeps the provenance.
- New relations get `status: proposed` when they carry provenance or their element is already confirmed.
- `mme_link` returns one line per relation; `mme_progress` returns the last three log entries; `mme_upsert` notes facts changed without a new source; `mme_get` shows importance and maturity of used capabilities; `mme_next_questions` lists skipped ids.
- Schema errors name only the invalid field instead of reporting every field as unknown.
- A question counts as answered by an element only when that element is confirmed; until then it stays open with the proposals to confirm.
- `mme_link` updates provenance and description of an existing relation in place; `mode_changed` shows the previous mode.
- Initiatives in state `idea` are exempt from G12; G17 accepts a partner that governs the data; structural moves (parent, level, tags) need no new source; one kept-source note per upsert call.
- `mme_get` lists relations once (in `outgoing`); `mme_progress` returns `recent_log`.
- `mme.yaml` is validated before it is written, so an invalid engagement value is refused instead of breaking the file.
- Dates and log times use local time instead of UTC.

## [0.1.0] - 2026-12-14

First public alpha.

### Added

- `mme-core` v0.1 metamodel: 14 element types, 9 relation types, provenance on every element, JSON Schemas and relation rules.
- Agent Skills: `/mapmyenterprise` plus nine phase skills (`mme-init` … `mme-review`).
- MCP server with 18 tools to create, link, confirm, assess, validate, query, import and export the model.
- CLI `mapmyenterprise` (`mme`): `init`, `status`, `validate`, `gaps`, `catalog`, `import`, `export`, `mcp`, `setup`.
- Exporters: Markdown report, AI context pack (Markdown + JSON), Open Group Exchange Format XML with a capability-map view, CSV, Mermaid, Map Viewer (single HTML file).
- Catalogs: cross-industry capability catalog, wholesale & distribution, manufacturing and professional services extensions, question catalogs for all nine phases, six occasions, five playbooks.
- Examples: SouthGate Inc. (complete fictional B2B food wholesaler) and a minimal bakery map.
- Claude Code plugin marketplace, Docker image, CI and release workflows.

[Unreleased]: https://github.com/mapmyenterprise/mme/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/mapmyenterprise/mme/releases/tag/v0.1.0
