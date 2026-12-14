# SouthGate in five days

> **SouthGate Inc. is a fictional company.** It is the training company of the mapmyenterprise community
> ([website source](https://github.com/mapmyenterprise/southgateinc)). All names, figures, interviews and
> decisions in this example are invented. Vendor and product names of applications are used only to make the
> example realistic.

This example shows a complete **Minimal Valuable Map** built with `/mapmyenterprise` for a B2B food wholesaler
in Vienna: about 240 employees, 1,900 business customers, 500+ articles from 12 countries, 98 % on-time
delivery. The occasion is **AI adoption**: the CEO wants to know where AI pays off first and what has to be
fixed before it can work.

| | |
| --- | --- |
| Occasion | `ai-adoption` |
| Elements | 163 across all 14 types (64 capabilities, 19 applications, 12 information objects …) |
| Relations | 305 across all 9 relation types |
| Status | 45 approved, 109 confirmed, 9 still proposed |
| Effort | 5 days, about 14 hours of client time in interviews and workshops |
| Phases | all done, `review` still in progress |

## What is in this folder

```
southgate/
├── mme.yaml                 # manifest: organisation, occasion, catalogs, progress and decision log
├── elements/                # one YAML file per element, one folder per type
│   ├── capability/          # 64 capabilities, L1–L3, assessed
│   ├── application/         # 17 applications in use, 2 planned
│   └── …
└── sources/                 # the documents the agent read in the research phase
    ├── company-profile.md   # website content plus the CEO's kick-off notes
    ├── org-chart.md         # organisation chart from HR
    └── application-list.csv # messy export from licences and SSO, used for the import demo
```

Every element carries its provenance. A capability confirmed in the workshop looks like this:

```yaml
id: cap-demand-and-supply-planning
type: capability
name: Demand and Supply Planning
parent: cap-supply-chain-and-logistics
level: 2
assessment:
  maturity: 2
  importance: 5
  criticality: high
  note: Each category manager forecasts in their own Excel workbook; no seasonality or weather effects.
catalog_ref: cross-industry@0.1.0#cap-demand-and-supply-planning
provenance:
  status: confirmed
  confidence: high
  source: Capability workshop with heads of department, 2026-12-08 (started from catalog:cross-industry@0.1.0); assessment from Interview Category Manager, 2026-12-10
  by: human
  updated: 2026-12-08
relations:
  - type: contributes_to
    target: goal-reduce-food-waste
  - type: accesses
    target: info-sales-history
    mode: read
```

## The five days

The map was built by one consultant with an AI agent running the `/mapmyenterprise` skill and the
`mapmyenterprise` MCP server. The agent wrote every change to the YAML files; the consultant reviewed them
as Git commits at the end of each day.

### Day 1 (Monday): init and research

**Phase `init`.** A 45-minute kick-off with the CEO.

```
> /mapmyenterprise init

Agent: Let's set up the map. What is the occasion: a baseline, NIS2/DORA, AI adoption, ERP replacement,
       M&A or a reorganisation? The occasion decides which parts we map in depth.
CEO:   AI. Everybody talks about it. I want to know where it pays off for us first.
Agent: Then I will go deep on capabilities, information and applications, and keep value streams light.
       Which decisions should the map support by the end of the week?
CEO:   Which two or three AI use cases we start in 2027, and what we have to fix before.
Agent: Created mme.yaml for SouthGate Inc. (occasion ai-adoption, catalogs cross-industry and
       wholesale-distribution). Please send me what you have: org chart, application list, strategy slides.
```

**Phase `research`.** The agent read the website, the company profile, the org chart and the SSO export
(see [`sources/`](sources/)) and created **71 proposals**, each with `status: proposed`, a source and a
confidence. It asked no questions it could answer from the documents. Examples:

- From the website: purpose, five product groups, digital services, scheduled delivery, four channels,
  "98 % on-time delivery" as a goal, "CO2-optimised routes" as an outcome (still proposed, target unknown).
- From the org chart: 11 org units, 10 roles, and the remark "There is no data, analytics or AI role".
- From "12 countries": a partner *Freight Forwarders*, low confidence. It is still in the map as an open
  proposal; nobody has confirmed it yet.

### Day 2 (Tuesday): identity, experience and capabilities

**Phase `identity`.** A one-hour interview with the CEO and the Head of Sales confirmed and corrected the
proposals:

```
Agent: The website says "Simple. Efficient. Sustainable." I proposed as purpose: "Make good food supply
       simple and sustainable for independent food businesses." Does that fit?
CEO:   Yes, keep it.
Agent: I proposed "Become the leading digital food wholesaler in Austria" as a goal (source: website,
       confidence low). Is that a goal you measure?
CEO:   No, that's marketing. What we measure is on-time delivery and the digital order share.
Agent: Removed. Added "Grow the digital order share to 85 % by 2028" (today 72 %). Anything else?
Head of Sales: Personalisation. Customers want us to suggest what fits their menu.
```

**Phase `capabilities`.** A three-hour workshop with all heads of department. The agent started from the
`cross-industry` and `wholesale-distribution` catalogs and tailored them on screen:

- kept 63 of the 181 catalog entries and dropped the rest (e.g. private label, cross-docking, internal
  audit, most of the HR and IT detail),
- moved 6 (shelf-life management under inventory, replenishment under purchasing, sustainability under
  strategy, credit management, recruiting and payroll one level up),
- renamed 5 to SouthGate's words (e.g. *Customer Account Management* became *Key Account Management*),
- added 1 that no catalog had: **Personalised Recommendations**.

Then the group assessed maturity (1–5) and strategic importance (1–5). Six capabilities were left
unassessed on purpose (recruiting, payroll, campaigns, innovation, compliance, product recall): not relevant
for the AI decision.

### Day 3 (Wednesday): organisation and applications

**Phase `organisation`.** Ownership per capability, from the org chart and a short round with the CEO. One
level-1 capability found no owner: **Data and Analytics**. Nobody felt responsible, and the CEO did not want
to assign it on the spot.

**Phase `applications`.** The agent imported [`sources/application-list.csv`](sources/application-list.csv),
with a dry run first:

```
> Import the application list in sources/ as applications. Dry run first.

Agent: The dry run (mme_import) would create 26 applications, but several rows are the same system under
       another name. I suggest merging them and keeping the other names as aliases:
         Navision        ← "MS Dynamics NAV 2018", "ERP (NAV)"
         Shopware        ← "Webshop B2B"        Salesforce ← "SFDC"
         BMD NTCS        ← "BMD"                Microsoft 365 ← "Teams"
         WMS             ← "Lagerverwaltung"    Forecast Excel ← "Dispo-Listen"
       "ChatGPT" is personal accounts used for a test. Skip it and note it for the review?
       "Cold chain portal" has no vendor, department or owner. Who knows it?
Head of IT: The merges are right. Skip ChatGPT. The portal is something Logistics bought; ask them.
Agent: Created 17 applications with their aliases (mme_upsert). When you import an updated list later,
       mme_import matches rows by name and alias and updates instead of creating duplicates.
```

The Head of IT confirmed the list, added the two planned applications (Business Central, a recommendation
engine) and the APM status (tolerate, invest, migrate, eliminate). The cold chain portal is still
`proposed` with low confidence and no owner.

### Day 4 (Thursday): information and value streams

**Phase `information`.** Twelve core information objects with their master system. The important finding:

```
Agent: Which system is the master for sales history: who bought which article when?
Head of IT: The ERP has invoices, the webshop has orders, the order desk has phone orders in the ERP,
            and the category managers copy everything into Excel. There is no single sales history.
Agent: Recorded info-sales-history without a master system (gap G03). Personalised recommendations and
       demand forecasting both read it.
```

**Phase `value-streams`.** Four value streams in stages, no BPMN: *Order to Delivery*, *Source to Shelf*,
*Prospect to Active Customer*, *Issue to Resolution*, with six top processes.

### Day 5 (Friday): review and outputs

**Phase `review`.** The agent ran the gap check, showed coverage per facet, and walked the management board
through the open proposals. Then it exported the map:

```
> /mapmyenterprise review

Agent: Coverage per facet is in the status report. The open points that matter for the AI decision:
  - G04  Data and Analytics has no responsible unit.
  - G03  Sales history has no master system.
  - G13  8 capabilities with high criticality are 2+ levels below their importance, 3 of them in data.
  - G02  Cold chain portal has no owner.
  - 9 proposals are still unconfirmed.
  Do you want to decide on the AI use cases now, or first assign data ownership?
```

The board decided (see the log in [`mme.yaml`](mme.yaml)):

1. Start the **Data Foundation** programme in January 2027, owned by the Head of IT and Digital.
2. Start the **AI Demand Forecasting Pilot** in February 2027, owned by a category manager.
3. Keep **Personalised Recommendations** as an idea until the sales history is consolidated.

## What the map shows

- **Logistics is strong.** Route planning, last-mile delivery, cold chain and warehouse are at maturity 4.
  AI would only optimise at the margin there.
- **The largest gaps are in planning and data.** Demand and supply planning (2 of 5 against importance 5),
  shelf-life management (2/5), master data (2/5) and data governance (1/5). Food waste and the
  personalisation goal both depend on them.
- **Data has no owner.** No role or unit is responsible for Data and Analytics, and sales history has no
  master system. Both block every AI use case that learns from orders.
- **The ERP migration is the chance.** Business Central replaces NAV by the end of 2027. Data ownership and
  master data rules decided now go straight into the migration.
- **A quick win nobody planned.** Manual order capture causes about one in five complaints. Reading e-mail
  orders with AI is a candidate for the next review round; it is not yet an initiative.

## Gaps left open on purpose

The example keeps realistic loose ends so that `gaps`, `status` and the viewer have something to show:

| Code | Element | Why it is open |
| --- | --- | --- |
| G02, G09, G12 | `app-cold-chain-portal` | Found in the SSO export only; vendor and owner unknown |
| G03 | `info-sales-history` | Spread over ERP, webshop and Excel; no agreed master |
| G04 | `cap-data-and-analytics` | Nobody is responsible for data yet |
| G05 | 6 capabilities | Not relevant for the AI decision, left unassessed |
| G01 | 8 capabilities | No supporting application, e.g. sustainability and data governance |
| G08 | 9 elements | Still proposed, e.g. the CO2 outcome and the temperature sensors |
| G09 | `app-edi-gateway` | No APM disposition decided yet |
| G11, G12 | `partner-freight-forwarders` | Inferred from "12 countries", never confirmed |
| G13 | 8 capabilities | Importance far above maturity and high criticality |

## Try it yourself

From the root of this repository:

```bash
npx -y mapmyenterprise status   --model examples/southgate
npx -y mapmyenterprise validate --model examples/southgate
npx -y mapmyenterprise gaps     --model examples/southgate
npx -y mapmyenterprise export   --model examples/southgate --format all
```

In a clone of this repository you can run the same commands without npm: replace `npx -y mapmyenterprise` with
`node dist/mapmyenterprise.mjs`.

The export writes to `examples/southgate/exports/`: a Markdown report, the AI context pack, CSV files,
Mermaid diagrams, an exchange-format XML that opens in Archi, and the Map Viewer in
`exports/viewer/index.html`.

To talk to the map through an agent, start the MCP server on it, for example in Claude Code:

```bash
claude mcp add southgate -- npx -y mapmyenterprise mcp --model ./examples/southgate
```

Then ask questions like these:

- "Which capabilities have the largest gap between importance and maturity, and who owns them?"
- "What is affected if we switch off the forecast workbooks?" (uses `mme_impact`)
- "Which applications have no owner or no APM status?"
- "Write a one-page brief for the AI demand forecasting pilot, with the capabilities, data and
  applications it touches."
- `/mapmyenterprise review`: continue the review where the consultant stopped, and confirm or remove the
  nine open proposals.

## Licence

This example is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The capability
entries derived from the catalogs follow the catalogs' licence, CC BY-SA 4.0.
