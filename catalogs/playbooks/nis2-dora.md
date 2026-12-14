---
id: nis2-dora
title: NIS2 / DORA readiness map
occasion: nis2-dora
phases: [init, research, identity, capabilities, organisation, applications, information, value-streams, review]
outputs: [critical-services-overview, dependency-map, ict-provider-list, gap-list, report, viewer]
license: CC-BY-SA-4.0
---

# Playbook: NIS2 / DORA readiness map

> **Not legal advice.** This playbook helps build the factual basis (what is critical, what depends on what, who is responsible) that NIS2 and DORA work needs. Whether and how the rules apply to an organisation must be assessed against the official texts and, where needed, with legal counsel. The official texts are **Directive (EU) 2022/2555 (NIS2 Directive)**, the national law that transposes it in the organisation's country, and **Regulation (EU) 2022/2554 (Digital Operational Resilience Act, DORA)** with its technical standards. Read them on EUR-Lex and the national legal information system.

## Goal

A map that shows, for every critical or important service of the organisation, which capabilities, applications, technologies, data and third-party providers it depends on, who is responsible, and where the weak points are. This map is the input for scoping, risk assessment, business continuity planning, incident response and, under DORA, the register of ICT third-party arrangements.

## Scope questions (phase 1)

These questions are in the init question catalog for this occasion; `mme_next_questions` returns them and `mme_progress` tracks them.

- `q-init-nis2-dora-applicability`: Has the organisation already established whether it falls under NIS2 (sector, size) or DORA (financial entity or ICT provider to one)?
- `q-init-nis2-dora-entities`: Which legal entities and sites are in scope?
- `q-init-nis2-dora-responsibility`: Who is responsible for information security, and who for the regulatory topic overall (role)?
- `q-init-nis2-dora-existing-docs`: Are there existing risk registers, business impact analyses, continuity plans or ISO 27001 documents?

## Facets in depth

| Facet | Depth | Why |
| --- | --- | --- |
| capabilities | deep | Criticality per capability is the core of the analysis |
| applications | deep | Systems and platforms behind critical capabilities, end of support, hosting |
| information | deep | Critical data, classification, recovery needs |
| organisation | standard | Owners, security roles, ICT providers |
| value-streams | standard | Critical services end to end |
| identity, experience, change | light | Context only |

## Extra questions

Use the occasion-specific questions in the question catalogs (`occasions: [nis2-dora]`), especially:

- `q-capabilities-critical-services`: which services must keep running, and maximum tolerable downtime.
- `q-organisation-ict-providers`: ICT providers behind critical services, contracts, exit options.
- `q-applications-end-of-support`, `q-applications-platforms`: outdated systems, shared platforms.
- `q-information-recovery`: tolerable data loss and recovery time.
- `q-value-streams-disruption`: impact when a stream stops.

## Analyses to run

1. **Critical services overview.** All capabilities with `criticality: high`, the value streams that use them, and the goals or obligations they serve. Use `mme_search` and `mme_impact` per critical capability.
2. **Dependency chains.** For each critical capability: supporting applications → technologies they run on → partners responsible for them. Any chain that ends at a single application, platform or provider without alternative is a single point of failure.
3. **Ownership gaps.** `mme_gaps` codes G02 (applications without owner) and G04 (capabilities without owner), restricted to critical elements.
4. **Weak critical capabilities.** G13: high criticality, high importance, low maturity.
5. **Data at risk.** Information objects classified `confidential` or `secret`, or with `personal_data: true`, used by critical capabilities, and their master systems.
6. **Third-party view.** All partners with `responsible_for` relations to critical capabilities or applications, plus `kind: service_provider` partners hosting critical systems. Under DORA this list is a starting point for the register of information on ICT third-party arrangements; the register itself has a prescribed format.
7. **Outdated systems.** Applications with `lifecycle: phasing_out` or disposition `migrate`/`eliminate` that support critical capabilities.

## Outputs

- Critical services overview (table in `report.md`, heatmap "criticality" in the Map Viewer).
- Dependency map per critical service (Mermaid or viewer).
- List of ICT and other third-party providers behind critical services.
- Gap list with owners and suggested measures, mapped to the topics the regulation names (e.g. risk management, incident handling, business continuity, supply chain security, access control). Leave the legal mapping to the responsible role.
- AI context pack, so security and compliance assistants work from the same facts.

## Pitfalls

- **Treating the map as compliance.** The map is evidence and a planning tool, not a compliance statement.
- **Too much technology detail.** Stop at platforms that matter for decisions; asset inventories belong in the CMDB.
- **Missing the suppliers.** Many critical dependencies sit at IT service providers, cloud platforms and logistics partners. Ask explicitly.
- **Criticality by gut feeling.** Ask what breaks after a day (revenue, legal obligations, safety) and record the reasoning in `assessment.note`.
- **Confidentiality.** A map of critical dependencies is sensitive information. Keep the repository private and restrict access.
