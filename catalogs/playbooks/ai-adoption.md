---
id: ai-adoption
title: AI adoption map
occasion: ai-adoption
phases: [init, research, identity, capabilities, organisation, applications, information, value-streams, review]
outputs: [use-case-shortlist, data-readiness-overview, ai-context-pack, report, viewer]
license: CC-BY-SA-4.0
---

# Playbook: AI adoption map

## Goal

Decide where AI creates value first and whether the organisation is ready for it. The result is a shortlist of AI use cases, each tied to a capability, a value stream, the data it needs, an owner and a goal, plus an **AI context pack** that gives every internal agent the same picture of the company.

## Scope questions (phase 1)

These questions are in the init question catalog for this occasion; `mme_next_questions` returns them and `mme_progress` tracks them.

- `q-init-ai-adoption-trigger`: What triggered the interest in AI: cost pressure, growth, competition, skills shortage, a board request?
- `q-init-ai-adoption-tools-in-use`: Are there AI tools in use already, officially or unofficially?
- `q-init-ai-adoption-rules`: Are there rules for using AI tools (policy, approved services, data that must not leave the company)?
- `q-init-ai-adoption-owner`: Who will own AI use cases and their results (role)?

## Facets in depth

| Facet | Depth | Why |
| --- | --- | --- |
| capabilities | deep | Use cases attach to capabilities; importance and maturity show where AI pays |
| applications | deep | Systems that hold the data and would host or feed AI |
| information | deep | Data availability, quality, ownership and classification decide feasibility |
| identity, experience | standard | Goals and customers decide which use cases matter |
| organisation, value-streams, change | standard | Owners, bottlenecks, running initiatives |

## Extra questions

- `q-capabilities-ai-potential`: where people repeatedly read, write, check, answer or plan.
- `q-value-streams-automation`: repetitive steps in the most important flows.
- `q-information-ai-sources`: documents, tickets and knowledge bases people search every day.
- `q-applications-ai-tools`: AI tools in use, including shadow AI.
- `q-organisation-ai-roles`: owners for use cases, data quality and AI rules.

## Analyses to run

1. **Opportunity heatmap.** Capabilities with importance ≥ 4 and maturity ≤ 3, especially where the assessment note or interviews mention manual, repetitive knowledge work. Export the Map Viewer with heatmap "gap".
2. **Use-case candidates.** For each candidate capability or value-stream stage, describe the use case in one sentence (what the AI does, for whom, with which data). Record promising ones in phase 8 (value streams), as soon as a stage shows them, as `initiative` with `state: idea`; the review ranks them. Link each with `changes` to the capability and `contributes_to` the goal, and record its data needs with `accesses` (mode `read`) to the information objects it needs.
3. **Data readiness.** For each candidate: which information objects it needs, whether each has a master system (G03), an owner, known quality problems, and its classification. Personal or secret data raises the bar.
4. **Feasibility vs value.** Rate each candidate: value (goal contribution, importance of the capability), feasibility (data readiness, system access, owner available), risk (data classification, customer impact, regulatory exposure). Keep it to a simple 1–3 scale.
5. **Regulatory check (no legal advice).** Note for each candidate whether it might fall into a regulated category under the EU AI Act (Regulation (EU) 2024/1689), e.g. use in employment decisions or credit scoring, and flag it for review by the responsible role.

## Outputs

- **Use-case shortlist**: 3–7 candidates with value, feasibility, risk, owner and the first step (pilot, data clean-up, policy).
- **Data readiness overview** for the information objects the shortlist needs.
- **AI context pack** (`mme_export` format `context`): hand it to the teams building assistants and agents, and regenerate it after each map update.
- Report and Map Viewer for management.

## Pitfalls

- **Starting from tools.** Begin with capabilities and goals, not with a vendor's feature list.
- **Ignoring data ownership.** Most AI pilots stall on data that nobody owns or nobody trusts.
- **Pilots without an owner.** Every shortlisted use case needs a business owner role, not only IT.
- **Sending confidential data to unapproved services.** Respect the organisation's AI rules while mapping, too.
- **Overpromising.** Record expected benefits as hypotheses; measure them in the pilot.
