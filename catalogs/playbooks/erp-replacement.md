---
id: erp-replacement
title: ERP replacement or upgrade map
occasion: erp-replacement
phases: [init, research, identity, capabilities, organisation, applications, information, value-streams, review]
outputs: [functional-scope, application-landscape, data-migration-scope, requirements-baseline, report, viewer]
license: CC-BY-SA-4.0
---

# Playbook: ERP replacement or upgrade map

## Goal

Prepare the decision and the selection for a new or upgraded ERP with a business-side view: which capabilities the ERP must support, which satellites it replaces or integrates, which data must be migrated, and where the pain points are. The map becomes the requirements baseline that vendors respond to.

## Scope questions (phase 1)

These questions are in the init question catalog for this occasion; `mme_next_questions` returns them and `mme_progress` tracks them.

- `q-init-erp-replacement-trigger`: What triggers the change: end of support, growth, acquisition, cloud strategy, dissatisfaction?
- `q-init-erp-replacement-decision-status`: Is the decision open (replace, upgrade, consolidate) or already made?
- `q-init-erp-replacement-scope`: Which entities, sites and business areas will run on the ERP?
- `q-init-erp-replacement-timeline`: What is the timeline: selection, contract, go-live?

## Facets in depth

| Facet | Depth | Why |
| --- | --- | --- |
| capabilities | deep | Functional scope and fit gaps per capability |
| applications | deep | Today's ERP, satellites, integrations, what can be retired |
| information | deep | Master data, quality, migration scope |
| experience, organisation, value-streams, change | standard | Channels, owners, end-to-end flows, running projects |
| identity | light | Goals only as context for priorities |

## Extra questions

- `q-capabilities-erp-fit`: which capabilities the ERP should support, and where today's solution falls short.
- `q-applications-integrations`: integration hot spots.
- `q-applications-end-of-support`, `q-applications-cost`: lifecycle and cost of current systems.
- `q-information-migration`: data to migrate and history needed.
- `q-information-quality`: known data quality problems.

## Analyses to run

1. **Functional scope.** For every L2/L3 capability: in ERP scope (yes / no / maybe), today's supporting applications, importance and maturity. Capabilities with high importance and low maturity are where the new ERP must be strongest.
2. **Application landscape.** All applications supporting in-scope capabilities, with disposition: which the ERP replaces (`eliminate` or `migrate`), which stay and must be integrated (`tolerate`, `invest`).
3. **Data migration scope.** Information objects whose master is today's ERP or a satellite being replaced; quality issues; history needed; target master system.
4. **Value-stream walk-through.** For the key streams (order to cash, procure to pay, plan to produce or deliver): which stages change, which integrations are needed.
5. **Requirements baseline.** Generate a requirements list per in-scope capability from descriptions, assessment notes and interview findings. Keep it at business level; vendors respond with how they cover each capability.

## Outputs

- Functional scope table and heatmap (ERP scope × importance × maturity).
- Target application landscape (keep, replace, integrate).
- Data migration scope with owners and quality actions.
- Requirements baseline (CSV export filtered by scope, or a section of the report).
- Exchange file (ArchiMate®) if a system integrator works in an EA tool.

## Pitfalls

- **Copying today's processes into requirements.** Describe capabilities and outcomes, not today's screens.
- **Forgetting the satellites.** Excel tools, small add-ons and interfaces often hold critical logic.
- **Underestimating data.** Data cleaning and migration are a project of their own; start early.
- **Scope creep.** Not every capability belongs in the ERP. Specialised systems may stay.
- **Vendor-shaped maps.** Keep the map vendor-neutral until the decision is made.
