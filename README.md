<div align="center">

# /mapmyenterprise

**Map your enterprise in a week.**

An open, AI-first toolkit that guides architects and consultants through surveying a whole organisation and turns it into a *Minimal Valuable Map*: as little model as possible, as much as decisions need.

[![CI](https://github.com/mapmyenterprise/mme/actions/workflows/ci.yml/badge.svg)](https://github.com/mapmyenterprise/mme/actions/workflows/ci.yml)
[![Licence: Apache 2.0](https://img.shields.io/badge/code-Apache%202.0-blue)](LICENSE)
[![Catalogs: CC BY-SA 4.0](https://img.shields.io/badge/catalogs-CC%20BY--SA%204.0-lightgrey)](catalogs/LICENSE)
[![Discussions](https://img.shields.io/github/discussions/mapmyenterprise/mme)](https://github.com/mapmyenterprise/mme/discussions)

[Website](https://mapmyenterprise.com) · [Docs](https://mapmyenterprise.com/docs/) · [Example map](https://mapmyenterprise.com/examples/southgate/viewer/) · [Discussions](https://github.com/mapmyenterprise/mme/discussions) · [Roadmap](ROADMAP.md)

</div>

---

## Why

Enterprise architecture rarely fails because of the method. It fails because of the effort: tools cost a fortune, modelling needs specialists, and models go stale the day the project ends. AI changes that: surveying happens through conversation and document reading, maintenance through agents, analysis through plain-language questions.

Plenty of tools already store models or draw notation. What is missing is a **guided survey** that captures an organisation from the business side, completely and traceably. That is what `/mapmyenterprise` does.

## What's inside

| Building block | What it does | Where |
| --- | --- | --- |
| **Skill `/mapmyenterprise`** | Guides the survey in nine phases, in any agent that supports the open [Agent Skills](https://agentskills.io) standard | [`skills/`](skills/) |
| **Metamodel `mme-core`** | 14 element types, 9 relation types, provenance on every element. JSON Schema | [`schema/`](schema/), [`docs/spec.md`](docs/spec.md) |
| **MCP server** | 19 tools to create, link, confirm, assess, validate, query and export the model | [`src/mcp/`](src/mcp/) |
| **CLI** | `init`, `status`, `validate`, `gaps`, `catalog`, `import`, `survey`, `export`, `setup` | [`src/cli/`](src/cli/) |
| **Catalogs** | Capability reference catalogs, question catalogs, occasions and playbooks | [`catalogs/`](catalogs/) |
| **Exporters** | Markdown report, AI context pack, Open Group Exchange Format (opens in Archi), CSV, Mermaid | [`src/export/`](src/export/) |
| **Map Viewer** | One self-contained HTML file: capability map, heatmaps, gaps, poster print | [`src/viewer/`](src/viewer/) |
| **Survey page** | Open questions and capability ratings as a web page, for people without an AI agent: open it locally or send it as one HTML file | [`src/survey/`](src/survey/) |
| **Examples** | SouthGate Inc., a complete fictional wholesaler, and a minimal bakery map | [`examples/`](examples/) |

The model is plain YAML in Git: one file per element, diff-able, reviewable by pull request, readable by any agent. No account, no cloud, no telemetry.

## Quickstart

### Claude Code (plugin, includes the MCP server)

```text
/plugin marketplace add mapmyenterprise/mme
/plugin install mapmyenterprise@mme
```

Then, in an empty folder that will hold your map:

```text
/mapmyenterprise init
```

`/mapmyenterprise` with no argument continues where the map left off; `/mapmyenterprise status` shows coverage and gaps. (If another plugin uses the same name, the fully qualified command is `/mapmyenterprise:mapmyenterprise`.)

### Any agent (Claude Code, Codex, GitHub Copilot, Cursor, Gemini CLI …)

```bash
npx -y mapmyenterprise setup --agent all     # installs the skills into .claude/skills and .agents/skills
```

Then run `/mapmyenterprise init` in your agent. `setup` also prints the MCP configuration for your client, for example:

```bash
claude mcp add --transport stdio --scope user mapmyenterprise -- npx -y mapmyenterprise mcp
```

```json
{
  "mcpServers": {
    "mapmyenterprise": { "command": "npx", "args": ["-y", "mapmyenterprise", "mcp"] }
  }
}
```

### Docker

```bash
docker run -i --rm -v "$PWD:/model" ghcr.io/mapmyenterprise/mme
```

### Without any AI

```bash
npx -y mapmyenterprise init my-map --org "ACME GmbH" --occasion baseline --catalog cross-industry
cd my-map
npx -y mapmyenterprise catalog apply cross-industry --max-level 2
npx -y mapmyenterprise status
npx -y mapmyenterprise export --format all
```

> The npm package is published with the first release. Until then, clone this repository and use `node dist/mapmyenterprise.mjs` instead of `npx -y mapmyenterprise`. Run from the clone, `node dist/mapmyenterprise.mjs setup` prints an MCP configuration that starts the clone with `node`.

## How a survey runs

| # | Phase | What happens |
| --- | --- | --- |
| 1 | `init` | Organisation, scope and, above all, the **occasion** (NIS2/DORA, AI adoption, ERP replacement, M&A, reorganisation). The occasion sets how deep each facet goes. |
| 2 | `research` | The agent reads the website, annual report, org chart and existing lists and records **proposals with sources**. |
| 3 | `identity` | Purpose, goals, customer segments, products and channels, confirmed in an interview. |
| 4 | `capabilities` | Capability map L1–L3 from a reference catalog, tailored and assessed for maturity and strategic importance. |
| 5 | `organisation` | Units, roles, partners and ownership per capability. |
| 6 | `applications` | Import from Excel, CMDB, SSO or licence lists; de-duplication; mapping to capabilities; TIME disposition. |
| 7 | `information` | Core data per capability, master systems, key flows. |
| 8 | `value-streams` | The 3–7 most important value streams, in stages. |
| 9 | `review` | Gap check, coverage per facet, confirmation round, exports. |

Three rules hold in every phase: **the agent proposes, the human confirms**; the agent only asks what documents cannot answer; **every statement carries a source and a confidence**.

### Ask people without an AI agent

Not everybody who knows the answers works with an AI agent. The survey page shows the open questions of the map, with the agent's suggested answer where there is one, and the capabilities that still need a rating:

```bash
npx -y mapmyenterprise survey                                        # opens on your computer only
npx -y mapmyenterprise survey page --to "Head of Sales" --include cap-sales --out sales.html   # one file to send
npx -y mapmyenterprise survey import survey-answers.json --apply     # bring the answers into the map
```

Ratings go straight into the map. Written answers are kept word for word in `open-questions.md`, with role and date; the agent works them in the next time you run `/mapmyenterprise`.

## The metamodel in one picture

```mermaid
flowchart LR
  GOAL["Goal"]
  ORG["Org unit · Role · Partner"]
  VS["Value stream · Process"]
  INI["Initiative"]
  CAP(["Capability L1–L3<br/>maturity · importance · criticality"])
  CX["Customer segment · Product · Channel"]
  APP["Application · Technology"]
  INF["Information object"]
  CAP -- contributes_to --> GOAL
  ORG -- responsible_for --> CAP
  VS -- uses --> CAP
  INI -- changes --> CAP
  CAP -- enables --> CX
  APP -- supports --> CAP
  CAP -- accesses --> INF
```

Every element carries id, name, description, owner, lifecycle and **provenance** (source, confidence, status `proposed → confirmed → approved`). Full details: [`docs/spec.md`](docs/spec.md).

## Repository layout

```
.claude-plugin/   Claude Code marketplace and plugin manifests
skills/           Agent Skills: mapmyenterprise + one skill per phase
schema/           mme-core JSON Schemas and relation rules
src/              TypeScript: core, mcp, cli, export, viewer
dist/             Bundled CLI + MCP server (committed, so the plugin needs no install)
catalogs/         Capability, question and occasion catalogs, playbooks (CC BY-SA 4.0)
examples/         SouthGate (complete) and minimal example maps (CC BY 4.0)
docs/             Specification and generated reference (CC BY 4.0)
```

## Develop

```bash
npm ci
npm run check      # typecheck, tests, bundle, validate examples
node src/cli/index.ts status --model examples/southgate
```

## Community

- **[GitHub Discussions](https://github.com/mapmyenterprise/mme/discussions)**: questions, ideas, show your map.
- **Map Night**: a monthly 45-minute online session. We survey a map live and present a community map. Dates are announced in Discussions.
- **Blog**: [mapmyenterprise.com/blog](https://mapmyenterprise.com/blog/) with RSS.

Contributing does not need code. The easiest way in is to improve a question or a capability description; the most valuable is an industry catalog. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [good first issues](https://github.com/mapmyenterprise/mme/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

## Open core

Everything you need to map an organisation is open and stays open: skill, metamodel, MCP server, CLI, exporters, viewer, cross-industry catalog and basic question catalogs. Commercial offerings build on the same open model: monitoring over time (Capability Radar), a hosted team edition, premium industry catalogs and playbooks, and a partner programme with training and certification. See [mapmyenterprise.com/open-core](https://mapmyenterprise.com/open-core/).

## Licences

| Part | Licence |
| --- | --- |
| Code, schemas (`src/`, `schema/`, `skills/`, `dist/`) | [Apache 2.0](LICENSE) |
| Catalogs (`catalogs/`) | [CC BY-SA 4.0](catalogs/LICENSE) |
| Documentation and examples (`docs/`, `examples/`) | [CC BY 4.0](docs/LICENSE) |

"mapmyenterprise" and "/mapmyenterprise" are names of the project. See [TRADEMARK.md](TRADEMARK.md) for how to use them. ArchiMate® and TOGAF® are registered trademarks of The Open Group. This project is EDGY-compatible; EDGY is published by Intersection Group under CC BY-SA 4.0. This project is not affiliated with or endorsed by either organisation.
