# Outputs: what to export for whom

Run `mme_export` (or `npx -y mapmyenterprise export --format all`). Default folder: `<model>/exports/`.

| Format | File(s) | For whom | Use it to |
| --- | --- | --- | --- |
| `html` | `exports/viewer/index.html` | Management, workshop participants | **Map Viewer**: capability map with heatmaps (maturity, importance, criticality, gap, application coverage, status), applications, data, value streams, gaps. One file, no internet needed, print as poster (A3/A1 landscape) |
| `markdown` | `report.md` | Sponsor, steering committee, wiki | Readable report: summary, coverage, one section per facet, gaps |
| `context` | `context/enterprise-context.md`, `context/enterprise-context.json` | Other AI agents, developers, chatbot builders | **AI context pack**: compact description of the organisation (purpose, customers, capabilities, systems, data, owners) to give other agents company context |
| `archimate` | `archimate/model.xml` | Enterprise architects | Open Group Exchange Format file that opens in Archi and other modelling tools (ArchiMate®), with a capability-map view |
| `csv` | `csv/elements.csv`, `csv/relations.csv` | Analysts, Excel users, tool imports | Filter, pivot, import into other EA tools |
| `mermaid` | `mermaid/capability-map.mmd`, `mermaid/overview.mmd` | Docs, GitHub, wikis | Diagrams that render in Markdown |

## Handover package after the review phase

1. **Map poster** (`exports/viewer/index.html`, printed or as PDF): the capability map coloured by gap (importance − maturity), with high-criticality capabilities marked. This is the single page management remembers.
2. **Report** (`report.md`): what was mapped, coverage, top findings, open points, sources.
3. **Findings list**: the 5–10 most important gaps from `mme_gaps` in plain language, each with a suggested owner and next step.
4. **AI context pack** (`context/`): for the IT lead or whoever builds internal agents and assistants. Explain that it can be given to any agent as background, and that it should be regenerated after each map update.
5. **Exchange file** (`archimate/model.xml`): only if the client has architects or an EA tool.
6. **The repository itself**: the source of truth. Recommend a named model owner, a review rhythm (quarterly), and that changes go through pull requests.

## Before sharing outside the client

- Export only elements with status `confirmed` or `approved` for external audiences, or state clearly that proposed elements are included (the viewer shows status).
- Remove confidential fields (`annual_cost`, `users`, `extra`) and check descriptions. See `interviewing.md`, section on anonymisation.

## Talking about the result

- Lead with decisions, not diagrams: "Three capabilities are critical, important and weak: order management, route planning, cold chain. Two of them run on a system you plan to replace."
- Show coverage honestly: "This map is 68 % covered; applications are well covered, data ownership is still thin."
- Name what the map cannot say yet, and which phase would answer it.
