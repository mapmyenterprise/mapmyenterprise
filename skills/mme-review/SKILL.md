---
name: mme-review
description: Phase 9 of /mapmyenterprise. Reviews and releases the map. Runs validation and gap checks (G01-G18), reports coverage per facet against the occasion, runs a final confirmation round for proposed elements, captures initiatives that already change the map, approves elements, and produces the exports - Map Viewer and poster, report, AI context pack, ArchiMate exchange file, CSV, Mermaid. Use when the user wants to review, check, finish, approve, publish or hand over a map, check coverage or gaps, or produce exports for management, architects or other AI agents.
license: Apache-2.0
metadata:
  part-of: mapmyenterprise
  phase: "9"
---

# Phase 9: Review and output

## Purpose

Turn a working map into a released one: correct, honest about its gaps, approved by its owner, and delivered in the formats people use. Also the phase to rerun whenever the map is updated.

Facets: all, plus **change** (`initiative`).

## Inputs

- The model after phases 1–8 (or whatever subset the occasion needs).
- 60 minutes with the sponsor, ideally with the management team.

## Procedure

In unattended mode, prepare steps 4–7 instead of holding them: write the findings, the confirmation batches and the approval scope to `review-findings.md`, add the questions with `mme_progress open_questions`, and leave confirmation and approval to the interactive session.

0. **Open questions first.** If `open-questions.md` exists (from an unattended run), go through it with the people it names before the confirmation round, and record answers with `mme_upsert`, `mme_confirm` and `mme_progress`. For more than about ten questions offer the survey page (`mme_survey`), with a proposal for every question a source can support.
1. **Validate.** Call `mme_validate`. Fix every error before anything else. Look at warnings and fix the cheap ones (duplicates, unknown owners).
2. **Gaps and coverage.** Call `mme_gaps` and `mme_status`. Build a short findings list:
   - Coverage per facet vs. the occasion's depth (what is good enough, what is thin).
   - Structural gaps: G01 (capabilities without system), G02 (apps without owner), G03 (data without master), G04 (capabilities without owner), G11 (orphans).
   - **Decision findings**: G13 (important, critical, weak capabilities), applications with disposition `migrate` or `eliminate` supporting critical capabilities, information objects with two masters.
   Prioritise by the occasion: for `nis2-dora` critical capabilities and their systems first; for `ai-adoption` data quality and master systems first; for `erp-replacement` capabilities supported by the ERP and its satellites.
3. **Initiatives.** Ask which projects are running or planned that change mapped elements. Record them as `initiative` with `changes` and `contributes_to` links. This shows whether the important gaps are already being addressed.
4. **Confirmation round.** `mme_search` with `status: "proposed"`. Group by facet and owner, present batches, and confirm, correct or delete. Low-confidence proposals (G12) that nobody can confirm are deleted or explicitly kept with a note. When the person also confirmed the element's links, pass `include_relations: true`; go through low-confidence relations (G15) explicitly.
5. **Approval.** Walk the sponsor through the Map Viewer (heatmap "gap", then applications, then value streams) and the findings list. With their consent, approve the elements they reviewed:

   ```json
   { "ids": ["cap-order-management", "cap-route-planning", "app-erp"], "status": "approved",
     "source": "Review with sponsor (Managing Director), 2026-12-19" }
   ```

   Approve per facet or for the whole map, never silently. Unreviewed elements stay `confirmed` or `proposed`.
6. **Export.** Call `mme_export` with `formats: ["all"]`. Hand over as described in `../mapmyenterprise/references/outputs.md`:
   - **Map poster**: `exports/viewer/index.html`, gap heatmap, printed A3/A1 or as PDF.
   - **Report**: `report.md` with findings and coverage.
   - **AI context pack**: `context/enterprise-context.md` and `.json` for teams building internal agents.
   - **Exchange file**: `archimate/model.xml` for architects (opens in Archi).
   - **CSV and Mermaid** for analysts and wikis.
7. **Operate the map.** Recommend: a named model owner (role), a quarterly review (rerun this phase), changes by pull request, and regenerating the context pack after each change. If the repository will be shared beyond the client, anonymise first (`../mapmyenterprise/references/interviewing.md`).
8. **Record.** `mme_progress` with a note summarising findings and approval, `phase: "review"`, `phase_status: "done"` (unattended mode: `"ready_for_review"` when only confirmation by people is missing). Suggest a Git tag for the released version (e.g. `map-2026-12`). `exports/` is git-ignored because every export can be regenerated from the tagged model; if the recipients need the exact files, attach them to the release or commit them on purpose.

## Findings list format

| # | Finding | Evidence | Suggested next step | Owner |
| --- | --- | --- | --- | --- |
| 1 | Route planning is important (5), weak (2) and critical | `cap-route-planning`, G13; supported by an Excel sheet | Evaluate route-planning software; pilot Q2 | Head of Logistics |
| 2 | Customer data has two masters (ERP and CRM) | `info-customer`, two `master` links | Decide master; define sync | IT Lead |

## Done when

- No validation errors; warnings explained.
- Coverage meets the occasion's needs, or the gaps are listed as open points.
- Proposed elements are confirmed, deleted, or explicitly kept with a reason.
- The sponsor approved the map (or the parts they reviewed).
- Exports are generated and the user knows which file goes to whom.

## Hand-off

The map is released. Next steps depend on the occasion's playbook (`mme_catalog` with `action: "playbook"`): e.g. an AI use-case shortlist, a NIS2 scope statement, an ERP requirements baseline. For updates later, run `/mapmyenterprise` without argument; it resumes from `mme.yaml`.
