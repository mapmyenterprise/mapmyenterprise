---
name: mme-organisation
description: Phase 5 of /mapmyenterprise. Captures the organisation structure (legal entities, divisions, departments, teams, locations), key roles and external partners, and assigns accountability for capabilities, value streams, applications and data. Use when the user wants to map an org chart, clarify ownership or accountability, find capabilities without an owner, or record suppliers, service providers and outsourcing partners.
license: Apache-2.0
metadata:
  part-of: mapmyenterprise
  phase: "5"
---

# Phase 5: Organisation and ownership

## Purpose

Make accountability explicit. A capability without an owner does not improve; an application without an owner is not managed. This phase is short if an org chart exists.

Facet: **organisation** (`org_unit`, `role`, `partner`).

## Inputs

- Org chart or list of departments (provided or from research).
- The capability map from phase 4.
- 30–45 minutes with the managing director or HR.

## Procedure

1. **Structure.** If a spreadsheet exists, import it with `mme_import` (`type: "org_unit"`, `dry_run: true` first). Otherwise propose units from research. Use `parent` for the hierarchy: legal entity → division → department → team. Stop at the level where accountability for capabilities sits; teams below that are noise for an MVM. Each legal entity is an `org_unit` with `kind: "legal_entity"`; put legal form and register number in `extra` (for example `{ "legal_form": "GmbH", "register_id": "FN 123456 a" }`) with the register as source. Governance bodies (supervisory board, management board, country boards) are `kind: "board"`. Give each capability one accountable owner; `G14` flags capabilities with several.
2. **Roles.** Create one `role` per accountable position (Head of Logistics, IT Lead, CFO). Link each role to its unit: `role-… part_of org-…`. Never create elements for named people.
3. **Partners.** Ask which external organisations perform or support important work: logistics carriers, IT service providers, outsourced accounting, key suppliers, regulators. Create `partner` elements; use generic names ("Regional cold-chain carrier") if the client prefers not to name them.
4. **Ownership round.** Show the L1 capabilities (and critical L2s) as a batch with a proposed owner role or unit each. Ask "Who decides how this works and is accountable for results?" Record with `mme_link`:

   ```json
   { "relations": [
       { "source": "role-head-of-logistics", "type": "responsible_for", "target": "cap-warehouse-management" },
       { "source": "partner-cold-chain-carrier", "type": "responsible_for", "target": "cap-last-mile-delivery",
         "description": "Deliveries outside Vienna" }
   ] }
   ```

   Ownership is accountability, not "who works on it". One owner per capability; if two people claim it, note the conflict and leave it to the review.
5. **Headcount (optional).** Record `headcount` on units only from the org chart or HR, never guessed.
6. **Check.** Call `mme_gaps` with `codes: ["G04"]`. Every L1 should have a responsible unit, role or partner on it or an ancestor.
7. **Confirm and record.** `mme_confirm` what was agreed; `mme_progress` with `phase: "organisation"`, `phase_status: "done"` (unattended mode: `"ready_for_review"` when only confirmation by people is missing).

## Good proposals look like

```json
{ "id": "org-logistics", "type": "org_unit", "name": "Logistics", "kind": "department", "headcount": 85,
  "parent": "org-southgate-at",
  "provenance": { "status": "confirmed", "confidence": "high", "source": "Org chart 2026-11", "by": "human" } }
```

## Done when

- Units down to the accountable level, roles for every owner, relevant partners.
- No `G04` gaps, or each remaining one is explained in a log note.
- Ownership confirmed by the managing director or sponsor.

## Hand-off

Next: **applications** (`/mapmyenterprise applications`, skill `mme-apps`). Ask the IT lead for any list of applications: licence list, SSO app list, CMDB export, or a spreadsheet. Even a partial list saves an hour of interview.
