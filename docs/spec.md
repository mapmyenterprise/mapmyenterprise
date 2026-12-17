# /mapmyenterprise technical specification (v0.1)

Status: draft for v0.1.0 · Licence: CC BY 4.0

This is the binding contract for every part of the toolkit: the `mme-core` metamodel, the model folder format, the MCP server, the CLI, the catalogs and the exporters. If code and this document disagree, fix one of them in the same pull request.

## 1. Principles

1. **Minimal Valuable Map (MVM).** As little model as possible, as much as decisions need. 14 element types, 9 relation types.
2. **Business first.** Capabilities are the anchor. Goals, organisation, customers, applications and data connect through them.
3. **Provenance on everything.** Every element and every relation carries source, confidence and status. The agent proposes, a human confirms.
4. **Model as code.** One YAML file per element in Git. Diff-able, reviewable by pull request, readable by any agent without special tooling.
5. **Vendor-neutral.** Open schema, open standards (Agent Skills, MCP), exports to the formats people already use.

## 2. Model folder

A model is a folder (usually a Git repository):

```
acme-map/
├── mme.yaml                    # manifest: organisation, occasion, progress
├── elements/
│   ├── goal/goal-grow-export.yaml
│   ├── capability/cap-order-management.yaml
│   ├── application/app-sap-s4.yaml
│   └── …                       # one folder per element type
├── open-questions.md           # optional: questions for people, see 2.2
├── sources/                    # optional: documents the agent read (not parsed)
├── survey/                     # optional: answers from the survey page; usually git-ignored
└── exports/                    # generated; safe to delete, usually git-ignored
```

Rules:

- The file path is `elements/<type>/<id>.yaml`. Type folder and id prefix must match the `type` field.
- Element files are UTF-8 YAML, one element per file.
- Relations are stored **in the source element** (`relations:` list). There is no separate relations file.
- The MCP server and the CLI resolve the model folder in this order: `--model <dir>` flag, `MME_MODEL_DIR` environment variable, the nearest ancestor of the working directory that contains `mme.yaml`, the working directory itself.

### 2.1 Manifest `mme.yaml`

```yaml
mme: "0.1"                       # mme-core version, required
name: SouthGate Enterprise Map   # required
organisation:                    # required
  name: SouthGate Inc.           # required
  industry: wholesale-distribution   # free text or catalog id
  size: "about 240 employees"    # free text
  country: AT                    # ISO 3166-1 alpha-2, optional
  website: https://example.com   # optional
  markets: [AT, HU]              # optional: countries/markets, for multi-country organisations
  source: "Company profile 2026" # optional: where size and markets come from
  confidence: high               # optional: low | medium | high
engagement:                      # optional, filled in phase init
  sponsor: CEO                   # role that commissioned the map
  decisions: [Where to apply AI first]   # decisions the map has to inform
  deadline: 2027-03-31
  scope: { included: [SouthGate Inc. (AT)], excluded: [Hungarian subsidiary] }
  confirmers: [CEO, Head of Logistics]   # roles who may confirm or approve
  interviewees: [Head of Sales]
occasion: ai-adoption            # id from catalogs/occasions.yaml, default "baseline"
language: en                     # language of names and descriptions
description: Why this map exists, in one or two sentences.
catalogs: [cross-industry, wholesale-distribution]   # capability catalogs in use
progress:
  phases:                        # phase id -> not_started | in_progress | ready_for_review | done | skipped
    init: done
    research: in_progress
  answered_questions: [q-init-occasion]   # question ids already answered
  partly_answered:                         # question id -> what is still missing
    q-org-owners: Owners below group management
  log:                           # optional decisions/notes, newest last
    - at: 2026-12-14
      note: Scope limited to Austrian entity.
created: 2026-12-14
updated: 2026-12-14
```

### 2.2 Open questions `open-questions.md`

Questions nobody could answer during the survey, one list item each, grouped by phase. The id is the phase prefix (`INIT`, `RES`, `ID`, `CAP`, `ORG`, `APP`, `INF`, `VS`, `REV`) and a number. Every field after the question is optional, on the same line or on an indented line of its own:

```markdown
## Phase 4: capabilities

- **CAP-3** (Head of Sales) Is field sales a capability of its own? *Why:* decides the L2 split
  *Proposal:* Keep it inside Sales.
  *Options:* Keep it | Split it
  *Answer 2026-12-17, Head of Sales:* Keep it inside Sales.
```

- `*Answer <date>, <role>:*` is what a person said, word for word, for example on the survey page. It is not in the map yet. `mme_status` lists these under `open_questions.answers_to_work_in` until the question is marked answered (`mme_progress`).
- `*Answered <date>:*` is the note of the agent that worked the answer into the map.
- `*Catalog question:* <id>` links the entry to a question of the catalog (8.2).

## 3. Elements

### 3.1 Element types and id prefixes

| Type (`type`) | Prefix | Facet | Meaning |
| --- | --- | --- | --- |
| `goal` | `goal-` | identity | Purpose, goal or outcome (`kind`) |
| `capability` | `cap-` | capabilities | What the organisation is able to do, L1–L3 |
| `value_stream` | `vs-` | value-streams | End-to-end value delivery, in stages |
| `process` | `proc-` | value-streams | Top-level process (no BPMN depth) |
| `customer_segment` | `seg-` | experience | Customer group or other external beneficiary |
| `product` | `prod-` | experience | Product or service offered |
| `channel` | `chan-` | experience | Way customers interact with the organisation |
| `org_unit` | `org-` | organisation | Legal entity, division, department, team, location |
| `role` | `role-` | organisation | Role or position (never a named person) |
| `partner` | `partner-` | organisation | External organisation: supplier, service provider, alliance, regulator |
| `information_object` | `info-` | information | Core business data, e.g. customer, order, article |
| `application` | `app-` | applications | Application or SaaS used by the organisation |
| `technology` | `tech-` | applications | Platform, infrastructure, database, device |
| `initiative` | `init-` | change | Project, programme or epic that changes the map |

Ids match `^[a-z][a-z0-9]*(-[a-z0-9]+)+$`, at most 80 characters, start with the type prefix and are stable: rename the `name`, never the id.

### 3.2 Common fields (all types)

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | string | See 3.1 |
| `type` | yes | enum | See 3.1 |
| `name` | yes | string | Short, human name |
| `description` | no | string | One to three sentences |
| `aliases` | no | string[] | Other names, used for de-duplication on import |
| `parent` | no | id | Same-type hierarchy only (see 4.2) |
| `owner` | no | string | Person role or element id (`role-…`, `org-…`) accountable for the element |
| `lifecycle` | no | enum | `planned`, `active`, `phasing_out`, `retired` (default `active`) |
| `tags` | no | string[] | Free tags |
| `links` | no | string[] | URLs to more information |
| `extra` | no | map | Custom properties; never interpreted by the toolkit |
| `provenance` | yes | object | See 3.4 |
| `relations` | no | Relation[] | See section 4 |

### 3.3 Type-specific fields

| Type | Field | Values |
| --- | --- | --- |
| `goal` | `kind` | `purpose`, `principle` (a value or guiding principle), `goal`, `outcome` (default `goal`) |
| | `kpi` | string, e.g. "On-time delivery ≥ 98 %" |
| | `horizon` | string, e.g. "2028" |
| `capability` | `level` | 1, 2 or 3 (required). A child's level is its parent's level + 1 |
| | `assessment` | object, see 3.5 |
| | `catalog_ref` | string `"<catalog-id>@<version>#<capability-id>"` when taken from a catalog |
| `value_stream` | `stages` | list of `{ name, description? }`, 3–7 recommended |
| | `trigger`, `value` | string: what starts it, what value the beneficiary gets |
| `process` | `kind` | `core`, `management`, `support` |
| `customer_segment` | `kind` | `b2b`, `b2c`, `public`, `internal` |
| `product` | `kind` | `product`, `service`, `digital` |
| `channel` | `kind` | `digital`, `physical`, `personal`, `partner` |
| `org_unit` | `kind` | `legal_entity`, `division`, `department`, `team`, `location`, `board` (governance body) |
| | `headcount` | integer |
| `role` | – | – |
| `partner` | `kind` | `supplier`, `service_provider`, `alliance`, `regulator`, `other` |
| `information_object` | `classification` | `public`, `internal`, `confidential`, `secret` |
| | `personal_data` | boolean |
| `application` | `vendor` | string, e.g. "SAP" |
| | `product_name` | string, e.g. "S/4HANA Cloud" |
| | `hosting` | `on_premise`, `private_cloud`, `public_cloud`, `saas`, `hybrid` |
| | `disposition` | APM status (TIME): `tolerate`, `invest`, `migrate`, `eliminate` |
| | `users` | string or integer |
| | `annual_cost` | number (EUR) |
| `technology` | `kind` | `platform`, `infrastructure`, `database`, `middleware`, `device`, `network`, `other` |
| | `vendor`, `version` | string |
| `initiative` | `kind` | `project`, `programme`, `epic` |
| | `state` | `idea`, `planned`, `running`, `done`, `stopped` |
| | `start`, `end` | ISO date |

Unknown top-level fields are a validation error; put custom data into `extra`.

### 3.4 Provenance

```yaml
provenance:
  status: proposed          # proposed | confirmed | approved
  confidence: medium        # low | medium | high
  source: "Website, about page, read 2026-12-14"   # free text, required
  by: agent                 # agent | human
  updated: 2026-12-14       # ISO date
```

- `proposed`: suggested by an agent or a catalog, not yet checked by a human.
- `confirmed`: a knowledgeable person confirmed it (in an interview or review).
- `approved`: released by the model owner for use in decisions and exports.

Relations may carry their own `provenance` (same shape, all fields optional). Missing fields are inherited from the source element's provenance. When a relation is given partial provenance, the tools fill in `status` (default `proposed`), `by` and `updated`. A relation added to an element that is no longer `proposed` is written with `status: proposed`, so it never inherits a confirmation it did not get.

### 3.5 Capability assessment

```yaml
assessment:
  maturity: 3        # 0–5, 0 = not assessed
  importance: 5      # strategic importance 0–5, 0 = not assessed
  criticality: high  # none | low | medium | high  (operational criticality)
  note: Webshop orders automated, phone orders manual.
  confidence: medium # optional: confidence in the assessment itself
  source: Management workshop 2026-03-12   # optional: basis of the assessment
```

Maturity scale: 1 initial (ad hoc), 2 repeatable, 3 defined, 4 managed (measured), 5 optimised. Importance scale: 1 commodity … 5 differentiating. The **gap** of a capability is `importance - maturity` when both are assessed.

## 4. Relations

### 4.1 Relation types

A relation is stored in the source element:

```yaml
relations:
  - type: supports
    target: cap-order-management
    description: Order entry for webshop and app   # optional
  - type: accesses
    target: info-customer-order
    mode: master                                   # only for accesses
```

| Type | Meaning | Allowed source → target |
| --- | --- | --- |
| `responsible_for` | is accountable for | `org_unit`, `role`, `partner` → `capability`, `value_stream`, `process`, `application`, `information_object`, `product`, `channel`, `technology`, `initiative` |
| `supports` | supports, automates | `application`, `technology` → `capability`, `process`, `value_stream`, `channel` (the system behind a channel, e.g. the webshop behind the online shop) |
| `uses` | uses, depends on | `value_stream`, `process` → `capability`; `customer_segment` → `channel`, `product` |
| `accesses` | creates, reads, updates or is master of data; `mode`: `create`, `read`, `update`, `master` (default `read`) | `capability`, `process`, `value_stream`, `application`, `initiative` (data needs of a use case) → `information_object` |
| `contributes_to` | contributes to | `capability`, `value_stream`, `product`, `initiative` → `goal` |
| `enables` | makes possible | `capability` → `product`, `channel`, `customer_segment` |
| `runs_on` | is deployed on | `application`, `technology` → `technology` |
| `changes` | changes | `initiative` → any type except `initiative` |
| `part_of` | belongs to (cross-type) | `process` → `value_stream`; `role` → `org_unit` |

### 4.2 Hierarchy

Same-type hierarchy uses the `parent` field. It is allowed on every type and must point to an element of the same type (typical: `capability`, `goal`, `process`, `org_unit`, `product`, `application`, `technology`, `information_object`). Cross-type belonging uses the `part_of` relation. Cycles are a validation error.

## 5. Validation

`validate` returns **errors** (the model is broken) and **warnings** (the model is valid but suspicious).

Errors:

| Code | Rule |
| --- | --- |
| `E001` | Element file does not match the JSON Schema |
| `E002` | Duplicate id |
| `E003` | Id prefix or file path does not match the type |
| `E004` | `parent` or relation `target` refers to an unknown id |
| `E005` | Relation type not allowed for this source/target type pair |
| `E006` | `parent` has a different type |
| `E007` | Cycle in the `parent` hierarchy |
| `E008` | Capability level is not parent level + 1 (or a level-1 capability has a parent) |
| `E009` | `mme.yaml` missing or invalid |

Warnings: `W001` duplicate relation (one relation per type and target; for `accesses` the mode states the strongest access), `W002` element name used by two elements of the same type, `W003` `mode` set on a relation that is not `accesses`, `W004` `owner` refers to an unknown element id, `W005` a value-stream stage names a capability id that does not exist.

## 6. Gaps and coverage

### 6.1 Gap checks

| Code | Severity | Check |
| --- | --- | --- |
| `G01` | warning | Leaf capability (no children) without a supporting application or technology |
| `G02` | warning | Application without business owner (`owner` field, or incoming `responsible_for` from an org unit or role; a partner such as the vendor does not count) |
| `G03` | warning | Information object without a master system (no incoming `accesses` with `mode: master` from an application) |
| `G04` | warning | Level-1 capability without a responsible org unit, role or partner (on it or an ancestor) |
| `G05` | info | Capability not assessed: importance is 0 or missing, or importance is 3 or more and maturity is 0 or missing |
| `G06` | info | Goal (kind `goal` or `outcome`) without anything contributing to it |
| `G07` | info | Value stream without stages or without used capabilities |
| `G08` | info | Element still `proposed` |
| `G09` | info | Application without `disposition` or `lifecycle` |
| `G10` | info | Product without an enabling capability |
| `G11` | info | Element without any relation, parent or child (orphan); goals of kind `purpose` excepted. Never add placeholder relations to silence it |
| `G12` | warning | `proposed` element with `confidence: low`, except elements whose source is a catalog (`catalog:…`) and initiatives in state `idea` |
| `G13` | warning | High gap: capability with importance − maturity ≥ 2 and criticality `high` |
| `G14` | info | Capability with more than one responsible owner (`owner` plus incoming `responsible_for`) |
| `G15` | info | Element with outgoing relations that are `proposed` with `confidence: low` (one gap per source element, listing the relations) |
| `G16` | warning | Information object with more than one master system (a known conflict; resolve it or explain it in the description) |
| `G17` | info | Information object without data owner (`owner` field, or incoming `responsible_for` from an org unit, a role or a partner that governs the data, such as a franchisor) |
| `G18` | info | Customer segment that uses no channel or no product |

### 6.2 Facets and coverage

Facets: `identity` (goal), `experience` (customer_segment, product, channel), `capabilities` (capability), `organisation` (org_unit, role, partner), `applications` (application, technology), `information` (information_object), `value-streams` (value_stream, process), `change` (initiative).

Coverage per facet is a score from 0 to 100, the mean of three parts:

1. **Presence**: 100 if the facet has at least the minimum number of elements for the occasion's depth (`light` 1, `standard` 3, `deep` 5), else proportional.
2. **Confirmation**: share of the facet's elements with status `confirmed` or `approved`.
3. **Connection**: share of the facet's elements that pass all connection checks that apply to them (G01–G04, G06, G07, G09–G11). The capabilities facet also reports `assessed`, the share (0–100) of capabilities with an importance score, with `assessed_count`, and `maturity_missing`, the number with importance 3 or more but no maturity; assessment is not part of the score.

A connection gap lowers coverage only once the model holds an element type that could close it (G01: application or technology; G02, G04: org unit, role or partner; G03: application; G07, G10: capability), so an early phase is not marked down for work planned in a later one; the gap is still reported. Each facet also reports `connection_gaps`: the gap codes and counts that lower its connection part (for example `{ G03: 14 }` when no information object has a master system yet). Facets with depth `none` for the occasion are excluded. The overall score is the mean of included facets, rounded to an integer. Each facet and the whole map also report a `draft` score, the mean of presence and connection without confirmation: it shows how far the agent's part is, for example after an unattended run.

## 7. Method: phases

| # | Phase id | Facets | Result |
| --- | --- | --- | --- |
| 1 | `init` | – | `mme.yaml`: organisation, occasion, scope, catalogs |
| 2 | `research` | all | Proposals from website, reports, org charts, lists (status `proposed`, with source) |
| 3 | `identity` | identity, experience | Purpose, goals, customer segments, products, channels confirmed |
| 4 | `capabilities` | capabilities | L1–L3 map from the catalog, tailored and assessed |
| 5 | `organisation` | organisation | Units, roles, partners and ownership per capability |
| 6 | `applications` | applications | Application and technology inventory, mapped to capabilities, APM status |
| 7 | `information` | information | Core data per capability, master system, key flows |
| 8 | `value-streams` | value-streams | The 3–7 most important value streams, in stages |
| 9 | `review` | all + change | Gap check, coverage, confirmation round, exports |

Three rules apply in every phase: the agent proposes and the human confirms; the agent only asks what it cannot learn from documents; every statement gets a source and a confidence.

## 8. Catalogs

All catalogs live in `catalogs/` and are licensed CC BY-SA 4.0.

### 8.1 Capability catalogs `catalogs/capabilities/<id>.yaml`

```yaml
id: cross-industry
name: Cross-industry capability catalog
version: 0.1.0
license: CC-BY-SA-4.0
description: Capabilities almost every organisation has.
extends: null                 # or the id of the catalog this one extends
capabilities:
  - id: cap-strategy-management
    name: Strategy Management
    description: Set direction, goals and priorities and steer the portfolio.
    children:
      - id: cap-strategic-planning
        name: Strategic Planning
        description: …
        children: [ … ]       # L3, optional
```

An extending catalog (e.g. `wholesale-distribution`, `extends: cross-industry`) may attach entries under an existing capability with `parent: <id>` on a top-level entry. Ids are unique across all catalogs. Levels follow nesting depth (top level = L1 unless `parent` is given, then parent level + 1).

### 8.2 Question catalogs `catalogs/questions/<phase-id>.yaml`

```yaml
phase: identity
questions:
  - id: q-identity-purpose
    text: In one sentence, why does the organisation exist beyond making money?
    why: Anchors goals and the value proposition.
    creates: [goal]                 # element types the answer feeds
    depth: light                    # light | standard | deep: lowest depth that asks it
    occasions: [all]                # or a list of occasion ids
    skip_if_exists: { type: goal, kind: purpose }   # optional; skip when the model already has it
    follow_ups: [q-identity-goals]  # optional
```

### 8.3 Occasions `catalogs/occasions.yaml`

```yaml
occasions:
  - id: baseline
    name: Baseline map
    description: …
    depth: { identity: standard, experience: standard, capabilities: standard, organisation: standard, applications: standard, information: light, value-streams: light, change: light }
    playbook: null
```

Occasion ids: `baseline`, `nis2-dora`, `ai-adoption`, `erp-replacement`, `m-and-a`, `reorganisation`. Depth values: `none`, `light`, `standard`, `deep`.

### 8.4 Playbooks `catalogs/playbooks/<id>.md`

Markdown with YAML front matter (`id`, `title`, `occasion`, `phases`, `outputs`). A playbook tells the agent what to emphasise, which questions to add and which outputs to produce for an occasion.

## 9. MCP server

Name `mapmyenterprise`, transport stdio. One server works on one model folder (resolved as in section 2). All tools return JSON text content; mutating tools write YAML files immediately and return the changed ids plus validation errors for those elements.

| Tool | Input (main fields) | Result |
| --- | --- | --- |
| `mme_init` | `organisation` {name, industry?, size?, country?, website?, markets?, source?, confidence?}, `engagement?`, `occasion?`, `name?`, `language?`, `catalogs?` | Creates `mme.yaml` and `elements/` with init `in_progress`; refuses if `mme.yaml` exists unless `overwrite: true` |
| `mme_status` | – | Manifest, counts per type and status, coverage per facet, top 10 gaps, phase progress, suggested next phase, playbook; `initialised: false` (not an error) in a folder without a map |
| `mme_upsert` | `elements`: list of partial elements (id required; type and name required when creating) ; `merge?` (default true) | Created/updated ids, per-element errors. Missing provenance defaults to `{status: proposed, confidence: medium, by: agent, source: "agent"}` |
| `mme_get` | `id` or `ids` (up to 50) | Element(s) with outgoing and incoming relations and children |
| `mme_search` | `type?` (string or list), `status?`, `text?`, `parent?`, `tag?`, `limit?` (50) | Matching elements (id, type, name, status, confidence, parent) |
| `mme_delete` | `ids`, `cascade?` (false) | Deleted ids; without cascade refuses when other elements reference them; with cascade also removes incoming relations and deletes the subtree of children |
| `mme_link` | `relations`: list of {source, type, target, mode?, description?, provenance?} | Added, updated (existing relation with new provenance or description, kept in place), mode-changed and already present relations as one line each ("source type target"), rejected ones with reason |
| `mme_unlink` | `relations`: list of {source, type, target} | Removed relations |
| `mme_confirm` | `ids`, `status` (`confirmed` or `approved` or `proposed`), `source?`, `confidence?`, `include_relations?` (also set the status on the outgoing relations) | Updated ids (sets `by: human`, `updated: today`; a new `source` is appended to the existing one with ` \| ` so the history stays; `low` confidence is raised to `medium` unless a confidence is given) |
| `mme_assess` | `assessments`: list of {id, maturity?, importance?, criticality?, note?} | Updated capability ids |
| `mme_validate` | – | `{ valid, errors[], warnings[] }` |
| `mme_gaps` | `codes?`, `facet?`, `severity?` | Gaps `{code, severity, element, message}`, coverage per facet, and `caveats` for checks that cannot be evaluated yet (for example G13 without maturity or criticality) |
| `mme_impact` | `id`, `depth?` (3) | Elements reachable through relations and hierarchy, upstream and downstream, grouped by type |
| `mme_next_questions` | `phase?` (default: current phase), `limit?` (5) | Open questions for the phase filtered by occasion depth, answered list and `skip_if_exists` (`skipped_ids` names the skipped ones; a question is skipped only when a matching element is confirmed or approved; with proposals only, it stays open with `proposals` as a confirmation question); partly answered questions carry `still_missing` |
| `mme_progress` | `phase?`, `phase_status?`, `answered?` (question ids), `partly_answered?` (id → what is missing), `note?`, `engagement?`, `organisation?`, `open_questions?` (list of {phase, text, to?, why?, proposal?, options?}, appended to `open-questions.md` with ids such as `VS-2`) | Updated progress, engagement and organisation facts |
| `mme_catalog` | `action`: `list` / `show` / `apply` / `playbook`; `catalog?` (catalog or playbook id); `include?` (capability ids of any level, with subtrees); `parents?` (catalog id → model capability to place it under); `max_level?` (default 2) | List or tree; apply creates capabilities as `proposed`, `confidence: low` (a template is not evidence) with `source: "catalog:<id>@<version>"` and `catalog_ref`, skipping existing ids; playbook returns the occasion's playbook as Markdown |
| `mme_import` | `type` (default `application`), `csv` (text) or `path`, `mapping?` {column: field}, `dry_run?` (true) | Plan or result: create / update (matched by id, name or alias, case- and punctuation-insensitive) / skip |
| `mme_survey` | `action`: `open` / `page` / `answers` / `import` / `close`; `phase?`, `to?`, `only?` (`questions`, `ratings`), `include?` (capability ids with subtrees), `max_level?` (2), `all?`, `proposals?` (list of {id, proposal?, options?}), `file?`, `by?`, `dry_run?` (true) | open: url of the page on this computer; page: path of one HTML file to send; answers: counts; import: plan or result (ratings written with source and `confidence: medium`, answers recorded in `open-questions.md`) |
| `mme_export` | `formats` (list of `markdown`, `context`, `archimate`, `csv`, `mermaid`, `html`, or `all`), `out?` (default `<model>/exports`) | Written file paths |

Resources: `mme://schema/element` (JSON Schema), `mme://model/manifest`, `mme://model/status`.
Prompts: one per phase (`phase-<id>`), returning the phase instructions with the model's open questions.

`mme_status` and `mme_next_questions` also return `suggested_next_phase` and the `playbook` (id, title, path) for the model's occasion. A model may override or add catalogs in `<model>/catalogs/`, which take precedence over the built-in ones.

## 10. CLI

Package `mapmyenterprise` (npm). Binaries `mapmyenterprise` and `mme` (alias).

```
mapmyenterprise init [dir] --org <name> [--industry] [--size] [--country] [--occasion] [--catalog <id>...]
mapmyenterprise status [--model dir] [--json]
mapmyenterprise validate [--model dir] [--json] [--strict]   # exit code 1 on errors (--strict: also on warnings)
mapmyenterprise gaps [--model dir] [--json] [--all]
mapmyenterprise catalog list | show <id> | apply <id> [--max-level 2] [--include cap-a,cap-b]
mapmyenterprise import <file.csv> [--type application] [--map "Column=field"...] [--apply]
mapmyenterprise survey [--phase <id>] [--to <role>] [--only questions|ratings] [--include cap-a,cap-b] [--port 4747]
mapmyenterprise survey page [--out file.html] | import [answers.json] [--by <role>] [--apply]
mapmyenterprise export [--format all|markdown|context|archimate|csv|mermaid|html] [--out dir]
mapmyenterprise mcp [--model dir]                       # start the MCP server (stdio)
mapmyenterprise setup [--agent claude-code|codex|cursor|copilot|gemini|all] [--global] [--dry-run]
mapmyenterprise --version | --help
```

`setup` copies the skills from the package's `skills/` folder into the agent's skill folder (`.claude/skills/` for Claude Code, `.agents/skills/` for the others; `~/.claude/skills/` or `~/.agents/skills/` with `--global`) and prints the MCP configuration snippet for that agent.

## 11. Exports

Default output folder `<model>/exports/`.

| Format | Files | Content |
| --- | --- | --- |
| `markdown` | `report.md` | Readable report: summary, coverage, then one section per facet with tables, gaps at the end |
| `context` | `context/enterprise-context.md`, `context/enterprise-context.json` | **AI context pack**: compact narrative plus the JSON below, for other agents in the organisation |
| `archimate` | `archimate/model.xml` | Open Group Exchange Format 3.x XML that opens in Archi; one capability-map view |
| `csv` | `csv/elements.csv`, `csv/relations.csv` | Spreadsheet-friendly: UTF-8 with BOM, comma-separated, RFC 4180 quoting |
| `mermaid` | `mermaid/capability-map.mmd`, `mermaid/overview.mmd` | Diagrams for Markdown renderers |
| `html` | `viewer/index.html` | **Map Viewer**: single self-contained HTML file, no external requests |

### 11.1 Context pack JSON (`enterprise-context.json`)

Also the input of the Map Viewer.

```json
{
  "mme": "0.1",
  "generated_at": "2026-12-14T20:00:00Z",
  "generator": "mapmyenterprise 0.1.0",
  "model": { "name": "…", "organisation": { "name": "…", "industry": "…", "size": "…", "country": "AT" }, "occasion": "ai-adoption", "description": "…" },
  "elements": [
    { "id": "cap-order-management", "type": "capability", "name": "Order Management", "description": "…",
      "parent": "cap-sales", "level": 2, "owner": "role-head-of-sales", "lifecycle": "active",
      "assessment": { "maturity": 3, "importance": 5, "criticality": "high" },
      "status": "confirmed", "confidence": "high", "source": "…", "fields": { } }
  ],
  "relations": [ { "source": "app-webshop", "type": "supports", "target": "cap-order-management", "mode": null, "status": "confirmed" } ],
  "coverage": { "overall": 72, "facets": { "capabilities": { "score": 80, "elements": 42, "confirmed": 30, "depth": "standard" } } },
  "gaps": [ { "code": "G01", "severity": "warning", "element": "cap-returns", "message": "…" } ]
}
```

`fields` holds all type-specific fields not listed at the top level (e.g. `vendor`, `hosting`, `disposition`, `stages`, `kind`, `kpi`).

### 11.2 ArchiMate exchange mapping

| mme-core | Exchange `xsi:type` |
| --- | --- |
| goal (purpose, goal) / goal (outcome) | `Goal` / `Outcome` |
| capability | `Capability` |
| value_stream | `ValueStream` |
| process | `BusinessProcess` |
| customer_segment | `Stakeholder` |
| product | `Product` |
| channel | `BusinessInterface` |
| org_unit, partner | `BusinessActor` |
| role | `BusinessRole` |
| information_object | `BusinessObject` |
| application | `ApplicationComponent` |
| technology | `SystemSoftware` (`device` → `Device`, `infrastructure`/`network` → `Node`) |
| initiative | `WorkPackage` |

`parent` becomes `Composition`. All relation types are exported as named `Association` relationships (always valid), with the mme relation type as name. Provenance, assessment and type-specific fields become properties. A semantic mapping (serving, realization, assignment) is planned for v0.2.

## 12. Packaging

- One repository `mapmyenterprise/mme`, Apache-2.0 for code, CC BY-SA 4.0 for `catalogs/`, CC BY 4.0 for `docs/` and `examples/`.
- npm package `mapmyenterprise`, Node.js ≥ 22.18, ESM. Source in `src/` (TypeScript, erasable syntax only so Node can run it directly), bundled with esbuild into `dist/mapmyenterprise.mjs` (committed, so the Claude Code plugin needs no install step).
- Claude Code: the repository root is both the marketplace (`.claude-plugin/marketplace.json`) and the plugin (`.claude-plugin/plugin.json`, `skills/`), and the plugin starts the bundled MCP server with `node ${CLAUDE_PLUGIN_ROOT}/dist/mapmyenterprise.mjs mcp`.
- Agent Skills: `skills/<name>/SKILL.md` following the open Agent Skills standard. Main skill `mapmyenterprise`, phase skills `mme-init`, `mme-research`, `mme-identity`, `mme-capabilities`, `mme-organisation`, `mme-apps`, `mme-information`, `mme-value-streams`, `mme-review`.
- Docker image `ghcr.io/mapmyenterprise/mme` running `mapmyenterprise mcp` with the model mounted at `/model`.

## 13. Naming and trademarks

- Product name: **/mapmyenterprise** (with slash when it refers to the agent command or the toolkit as a whole), **mapmyenterprise** in code. Short form **mme** for packages and prefixes.
- Never use "ArchiMate" or "TOGAF" in a product, package or tool name. Say "exports to the Open Group Exchange Format (ArchiMate®)". ArchiMate® and TOGAF® are registered trademarks of The Open Group.
- Say "EDGY-compatible", never "by EDGY" or "official EDGY". EDGY is licensed CC BY-SA 4.0 by Intersection Group.
- Capability catalogs are original work. APQC PCF may be named as inspiration, never copied.
