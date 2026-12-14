---
name: mme-identity
description: Phase 3 of /mapmyenterprise. Interviews leadership to confirm and complete the organisation's identity and customer experience in an EDGY-compatible way - purpose, goals and outcomes with KPIs, customer segments, products and services, and channels. Use after research, when the user wants to capture purpose, strategy, goals, customers, offerings or channels of an organisation, or when goals have nothing contributing to them.
license: Apache-2.0
metadata:
  part-of: mapmyenterprise
  phase: "3"
---

# Phase 3: Identity and experience

## Purpose

Capture why the organisation exists, what it wants to achieve, whom it serves, with what and through which channels. These elements give every later phase its meaning: capabilities are assessed against goals, applications against capabilities that serve customers.

Facets: **identity** (`goal`) and **experience** (`customer_segment`, `product`, `channel`).

## Inputs

- Proposals from research (`mme_search` with `type: ["goal","customer_segment","product","channel"]`).
- An interview of about 45 minutes with the managing director or CEO, ideally joined by the head of sales or marketing.

## Procedure

1. **Prepare.** Call `mme_search` for the facet types and `mme_next_questions` with `phase: "identity"`. Build two confirmation batches: (a) purpose and goals, (b) segments, products, channels.
2. **Purpose and goals.**
   - Confirm or ask for the purpose: one sentence, beyond making money. Store as `goal` with `kind: purpose`. Values and guiding principles (for example "open standards, no lock-in") are goals with `kind: principle`, with `parent` set to the purpose.
   - Ask for 3–6 goals for the next two to three years. For each, ask how they would know it is achieved; store measurable ones as `kind: outcome` with `kpi`, and link them to their goal via `parent`.
   - Do not accept more than about eight goals in total. If there are more, ask which three matter most and mark the rest `confidence: low`.
3. **Customer segments.** Confirm the research batch. Ask which segment brings the most revenue, which grows fastest, and which is hardest to serve. Note these in `description`.
4. **Products and services.** Group into 4–10 products or product families; do not list SKUs. Mark services (delivery, consulting, support) as `kind: service`, digital offers as `kind: digital`.
5. **Channels.** How do customers find, order, get support, pay? Record 3–8 channels.
6. **Link.** Call `mme_link`:
   - `seg-… uses chan-…` and `seg-… uses prod-…`
   - `prod-… contributes_to goal-…` where a product clearly serves a goal
   - capability links (`enables`, `contributes_to`) come in phase 4.
7. **Confirm.** Write corrections with `mme_upsert`, then `mme_confirm` everything the interviewee agreed to, with source "Interview <role>, <date>". Delete rejected proposals with `mme_delete`.
8. **Record progress.** `mme_progress` with answered question ids, a short note on the interview, `phase: "identity"`, `phase_status: "done"` (unattended mode: `"ready_for_review"` when only confirmation by people is missing) (or `in_progress` if something is missing).

## Good proposals look like

```json
{ "id": "goal-on-time-delivery", "type": "goal", "name": "Deliver on time, every time", "kind": "outcome",
  "kpi": "On-time-in-full ≥ 98 %", "horizon": "2027", "parent": "goal-reliable-partner",
  "provenance": { "status": "confirmed", "confidence": "high", "source": "Interview CEO, 2026-12-15", "by": "human" } }
```

- Goals are outcomes, not activities: "Grow export share to 30 %", not "Do more export marketing".
- Segments are groups with distinct needs, not a list of customer names.
- Never store named customers; use segments.

## Done when

- One purpose, 3–8 goals and outcomes, at least one KPI.
- Segments, products and channels at the depth the occasion asks (see `mme_status` coverage for identity and experience).
- Every segment uses at least one channel and one product.
- Facet elements confirmed by a leadership role.

## Hand-off

Next: **capabilities** (`/mapmyenterprise capabilities`, skill `mme-capabilities`), a 60-minute workshop with the management team. Tell the user the goals just captured will be used to judge which capabilities are important.
