---
name: mme-capabilities
description: Phase 4 of /mapmyenterprise. Builds the business capability map (L1 to L3) from a reference catalog, tailors it to the organisation with the management team, and assesses each capability for maturity (1-5), strategic importance (1-5) and operational criticality. Links capabilities to goals and products. Use when the user wants a capability map, a heatmap, a maturity or importance assessment, or to apply or tailor a capability catalog.
license: Apache-2.0
metadata:
  part-of: mapmyenterprise
  phase: "4"
---

# Phase 4: Capability map

## Purpose

The capability map is the anchor of the whole model: a stable picture of what the organisation must be able to do, independent of departments and systems. Assessed capabilities show where to invest.

## Inputs

- `mme.yaml` catalogs (from init) and goals, products from phase 3.
- A workshop with the management team: 60 minutes to tailor, 30–60 minutes to assess (can be two sessions).

## Procedure

1. **Start from the catalog, not a blank page.** Call `mme_catalog` with `action: "show"` for each catalog in `mme.yaml`. Then apply it as proposals, L1–L2 only:

   ```json
   { "action": "apply", "catalog": "cross-industry", "max_level": 2 }
   ```

   Then the industry catalog (e.g. `wholesale-distribution`), which attaches extra capabilities under existing ones. Existing ids are skipped, so research proposals stay.
2. **Tailor before the workshop.** Use what research found to pre-trim: remove L1s that clearly do not apply (a pure trader has no product development in the manufacturing sense), rename to the organisation's words where it helps, add clearly missing ones. For a small company, apply only what fits: `include` takes catalog ids of any level, and `parents` places them under capabilities you already have (`{ "action": "apply", "catalog": "professional-services", "include": ["<l2-id>"], "parents": { "<l2-id>": "cap-delivery" } }`). Aim for 8–15 L1 and 40–80 L2 in total for a mid-sized company. For a large group, keep the same L1 count and 60–120 L2, and go to L3 only for the areas the occasion focuses on. Catalog capabilities arrive with `confidence: low`; raise it when a source or a person shows the organisation actually has the capability.
3. **Workshop part 1: shape (one L1 at a time).** Show each L1 with its L2s as a confirmation batch. Ask: "Is this something you do? Is anything missing? Is anything here really two things, or two things really one?" Write changes with `mme_upsert` (renames keep the id), `mme_delete` for rejected ones, new ones with `by: human`. Then `mme_confirm`.
   - Add L3 only where the occasion needs detail (e.g. NIS2 critical areas, ERP scope) or where a capability is clearly too coarse to assess.
   - Keep names as noun phrases ("Route Planning"), never departments ("Logistics department") or systems ("SAP").
4. **Workshop part 2: assess.** For each L2 (and L1 where L2 is not needed), ask importance first, then maturity, then criticality (scales in `../mapmyenterprise/references/method.md`). Record with `mme_assess` in batches:

   ```json
   { "assessments": [
       { "id": "cap-order-management", "importance": 5, "maturity": 3, "criticality": "high", "note": "Phone orders keyed in manually" },
       { "id": "cap-route-planning", "importance": 4, "maturity": 2, "criticality": "high" }
   ] }
   ```

   When there is no workshop, or each area is rated by its own head, use the survey page: `mme_survey` with `only: "ratings"` and `include: ["cap-sales"]`. It writes the scores with role and date as source.

   If time is short, assess importance for all and maturity for importance ≥ 3 (`G05` then stays quiet on the rest). An earlier assessment (for example a heatmap from a past workshop) may be entered as it was, with its date in `source` ("Heatmap workshop 2026-08-25"); the review confirms or updates it. Give each assessment its own `confidence` and `source`: a score derived from public sources is `confidence: low`, a workshop result `medium` or `high`.
5. **Link to identity.** Call `mme_link`:
   - `cap-… contributes_to goal-…` for the 1–3 goals each important capability serves.
   - `cap-… enables prod-…` / `chan-…` / `seg-…` where a capability directly makes an offering possible.
6. **Show the heatmap.** Call `mme_export` with `formats: ["html"]` and point the user to `exports/viewer/index.html` (heatmap "gap"). Highlight capabilities flagged `G13` by `mme_gaps` (important, critical, weak).
7. **Record progress.** `mme_progress` with answered questions, a note on decisions (merged, renamed, out-of-scope capabilities), `phase: "capabilities"`, `phase_status: "done"` (unattended mode: `"ready_for_review"` when only confirmation by people is missing).

## Good proposals look like

- One-sentence descriptions that say what the capability achieves: "Plan delivery routes and time windows so goods arrive fresh and on time at the lowest cost."
- Level discipline: L1 = broad area (Sales and Service), L2 = distinct ability (Order Management), L3 = sub-ability for detailed decisions (Order Capture).
- Assessment notes explain the score: "Maturity 2: routes planned in Excel by one dispatcher."

## Done when

- Every L1 confirmed, kept or removed by the management team.
- L2 importance assessed for all, maturity for those with importance 3 or more (no `G05` left on L2).
- Important capabilities contribute to at least one goal; products have an enabling capability (G10 clear or explained).
- The user has seen the heatmap and the top 5 gaps.

## Hand-off

Next: **organisation** (`/mapmyenterprise organisation`, skill `mme-organisation`) to settle who is accountable for each L1 and the critical L2s. Ask the user for the current org chart if research did not find one.
