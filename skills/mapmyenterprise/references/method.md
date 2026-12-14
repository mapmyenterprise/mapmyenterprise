# Method: phases, facets, occasions, depth, coverage

## The Minimal Valuable Map

An MVM is the smallest model of an organisation that still supports the decisions at hand. It is built in days, not months, because:

- an agent reads documents first and proposes, so interviews confirm instead of dictate;
- a capability catalog gives a starting map instead of a blank page;
- the occasion decides which facets go deep and which stay light;
- every element carries provenance, so a partial map is still trustworthy: you can see what is confirmed and what is a guess.

## Facets

| Facet | Element types | Question it answers |
| --- | --- | --- |
| identity | goal | Why does the organisation exist, and what does it want to achieve? |
| experience | customer_segment, product, channel | Who does it serve, with what, through which channels? |
| capabilities | capability | What must it be able to do? How well, and how important is it? |
| organisation | org_unit, role, partner | Who does it, who is accountable, who helps from outside? |
| applications | application, technology | Which systems support the capabilities, and what is their future? |
| information | information_object | Which data matters, and which system is its master? |
| value-streams | value_stream, process | How does value flow end to end? |
| change | initiative | What is already changing the map? |

Identity and experience together follow the EDGY-compatible Identity and Experience facets: purpose, outcomes, people and products first, architecture second.

## Phases

| # | Phase id | Facets | Typical effort | Who to talk to |
| --- | --- | --- | --- | --- |
| 1 | init | – | 15 min | Sponsor |
| 2 | research | all | 30–90 min agent time | Nobody (documents only) |
| 3 | identity | identity, experience | 45 min | CEO / managing director, head of sales |
| 4 | capabilities | capabilities | 1–2 × 60 min | Management team |
| 5 | organisation | organisation | 30–45 min | HR, managing director |
| 6 | applications | applications | 60 min + list import | IT lead |
| 7 | information | information | 45 min | IT lead, process owners |
| 8 | value-streams | value-streams | 45–60 min | Process owners, sales, operations |
| 9 | review | all + change | 60 min | Sponsor, management team |

Target: a first reviewed map in about five working days for a company of 50–500 people, with roughly 6–10 hours of client time.

Phase status values in `mme.yaml` → `progress.phases`: `not_started`, `in_progress`, `done`, `skipped`. Set them with `mme_progress`.

## Occasions and depth

The occasion is the reason for mapping. It sets the depth per facet:

| Depth | Meaning | Minimum elements for "presence" |
| --- | --- | --- |
| `none` | Skip the facet | – |
| `light` | Names and key links only, no interview of its own | 1 |
| `standard` | Interview, confirm, link | 3 |
| `deep` | Full interview, assessment, all links, follow-up questions | 5 |

Default depths (see `catalogs/occasions.yaml` for the authoritative values):

| Facet | baseline | nis2-dora | ai-adoption | erp-replacement | m-and-a | reorganisation |
| --- | --- | --- | --- | --- | --- | --- |
| identity | standard | light | standard | light | standard | standard |
| experience | standard | light | standard | standard | deep | standard |
| capabilities | standard | deep | deep | deep | deep | deep |
| organisation | standard | standard | standard | standard | deep | deep |
| applications | standard | deep | deep | deep | deep | light |
| information | light | deep | deep | deep | standard | light |
| value-streams | light | standard | standard | standard | standard | standard |
| change | light | light | standard | standard | standard | standard |

Each occasion has a playbook (in `catalogs/playbooks/`; read it with `mme_catalog` action `playbook`) with extra questions, analyses and outputs. Read it in phase 1 and keep it in mind throughout.

## Coverage

`mme_gaps` and `mme_status` report a coverage score from 0 to 100 per facet. It is the mean of three parts:

1. **Presence**: the facet has at least the minimum number of elements for its depth (proportional below that).
2. **Confirmation**: share of the facet's elements with status `confirmed` or `approved`.
3. **Connection**: share of the facet's elements that pass the gap checks that apply to them.

Facets with depth `none` are excluded. The overall score is the mean of the included facets.

How to read it:

- Below 40: a sketch. Fine after research, not fine for decisions.
- 40–70: a working map. Good enough to discuss priorities.
- Above 70: a decision-ready MVM for the occasion. Do not chase 100; chase the gaps that matter for the decision.

## Gap checks

| Code | Severity | Check | Typical fix |
| --- | --- | --- | --- |
| G01 | warning | Leaf capability without supporting application or technology | Ask the IT lead; if it is manual, say so in the description |
| G02 | warning | Application without owner | Ask who decides about changes to it |
| G03 | warning | Information object without master system | Ask "where is the truth for X?" |
| G04 | warning | L1 capability without responsible org unit, role or partner | Phase 5 |
| G05 | info | Capability not assessed | Phase 4 assessment round |
| G06 | info | Goal without contributor | Link capabilities, value streams or initiatives |
| G07 | info | Value stream without stages or without used capabilities | Phase 8 |
| G08 | info | Element still proposed | Confirmation round |
| G09 | info | Application without disposition or lifecycle | Phase 6 TIME round |
| G10 | info | Product without enabling capability | Link in phase 4 |
| G11 | warning | Orphan element | Link it or delete it |
| G12 | warning | Proposed element with low confidence | Verify or delete |
| G13 | warning | Capability with importance − maturity ≥ 2 and high criticality | Candidate for investment, highlight in review |
| G14 | info | Capability with more than one responsible owner | Agree one accountable owner in the organisation phase |
| G15 | info | Relations proposed with low confidence | Confirmation round; remove what nobody can confirm |
| G16 | warning | Information object with more than one master system | Phase 7: resolve the conflict or explain it |
| G17 | info | Information object without data owner | Phase 7 or 5: name an accountable owner for important data |
| G18 | info | Customer segment without channel or product | Phase 3: how this segment buys and what it buys |

## Scales

**Maturity** (how well the capability works today): 1 initial (ad hoc, depends on individuals), 2 repeatable (works, but informal), 3 defined (documented, consistent), 4 managed (measured and steered), 5 optimised (continuously improved, benchmark level). 0 = not assessed.

**Importance** (strategic importance): 1 commodity (must work, no advantage), 2 necessary, 3 relevant, 4 important for the strategy, 5 differentiating (customers choose us because of it). 0 = not assessed.

**Criticality** (operational): `none`, `low`, `medium`, `high` (an outage stops revenue or breaks a legal obligation within a day).

The gap `importance − maturity` shows where investment pays off. High importance + low maturity + high criticality is the first thing a management team wants to see.
