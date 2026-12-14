# Changelog

All notable changes are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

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

[0.1.0]: https://github.com/mapmyenterprise/mapmyenterprise/releases/tag/v0.1.0
