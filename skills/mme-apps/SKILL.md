---
name: mme-apps
description: Phase 6 of /mapmyenterprise. Builds the application and technology inventory. Imports lists from Excel/CSV, CMDB exports, SSO or licence lists, de-duplicates them, maps applications to the capabilities they support, records owners, hosting and lifecycle, and sets the TIME disposition (tolerate, invest, migrate, eliminate). Use when the user has an application list to import, wants an application portfolio, application rationalisation, APM status, or wants to know which systems support which capabilities.
license: Apache-2.0
metadata:
  part-of: mapmyenterprise
  phase: "6"
---

# Phase 6: Applications and technology

## Purpose

Know which systems the organisation runs on, what each one does for the business, who owns it and what its future is. Keep it at application level: no servers, no interfaces, no licences in detail.

Facet: **applications** (`application`, `technology`).

## Inputs

- Any list: spreadsheet, CMDB or ITSM export, SSO app catalogue (Entra ID, Okta, Google), licence or SaaS spend list, the privacy policy's list of processors.
- The capability map (phase 4) and owners (phase 5).
- 60 minutes with the IT lead; 15 minutes per business owner for TIME decisions if needed.

## Procedure

1. **Import.** Save the list as CSV (UTF-8, header row). Call `mme_import` with a dry run and a column mapping:

   ```json
   { "type": "application", "path": "sources/apps.csv", "dry_run": true,
     "mapping": { "Application": "name", "Vendor": "vendor", "Product": "product_name", "Hosting": "hosting",
                  "Business owner": "owner", "Users": "users", "Description": "description" } }
   ```

   Review the plan with the user: *create*, *update* (matched by id, name or alias, case- and punctuation-insensitive) and *skip*. Then run it with `dry_run: false`. Without a list, collect applications in the interview by walking through the L1 capabilities: "Which systems do you use for sales and service?"
2. **De-duplicate.** Lists merge badly: "SAP", "S/4", "SAP S/4HANA Cloud" are one application. Keep one element, put the others into `aliases`, move relations, delete the duplicates. Different instances that are managed separately (two ERPs after an acquisition) stay separate.
3. **Filter.** An MVM keeps business applications and the platforms they depend on. Drop desktop tools (PDF reader, browser), drivers and pure infrastructure unless the occasion needs it (NIS2: keep security-relevant infrastructure as `technology`). Office suites and collaboration tools count as one application each.
4. **Map to capabilities.** For each application ask "What business capability would stop if this system were gone?" Link with `supports`:

   ```json
   { "relations": [
       { "source": "app-erp", "type": "supports", "target": "cap-financial-accounting" },
       { "source": "app-erp", "type": "supports", "target": "cap-order-management" },
       { "source": "app-route-planner", "type": "supports", "target": "cap-route-planning" }
   ] }
   ```

   Support the most specific capability that applies (L2 or L3), not the L1.
5. **Technology.** Record only platforms that matter for decisions: cloud platforms, core databases, integration platforms, mobile devices and scanners in warehouses. Link with `runs_on`.
6. **Ownership and attributes.** Set the business owner (an org unit or role, never the vendor: a vendor is a `partner`) and, if known, `hosting`, `vendor`, `product_name`, `users`, `lifecycle`. `annual_cost` only from a provided source.
7. **TIME disposition.** For each application, agree one value with IT and the business owner:

   | Disposition | Meaning | Typical signal |
   | --- | --- | --- |
   | `tolerate` | Keep running, minimal investment | Fit is fine, value is low |
   | `invest` | Develop further | High business value, good technical fit |
   | `migrate` | Move to another platform or version | High value, poor technical fit (end of support, on-premise to SaaS) |
   | `eliminate` | Retire, replace or consolidate | Low value, poor fit, or redundant |

   Record with `mme_upsert` (`disposition`). If the occasion is ERP replacement or M&A, also capture the reasoning in `description`.
   An owner or disposition you infer instead of agreeing it with people needs its own evidence: give the owner as a `responsible_for` relation with its own `provenance` (confidence, source), and put the basis of an inferred disposition in `extra.disposition_basis` with `confidence: low`.
8. **Check.** `mme_gaps` with `codes: ["G01","G02","G09"]`: leaf capabilities without support (manual work is a valid answer: note it in the capability's description), applications without owner, applications without disposition.
9. **Confirm and record.** `mme_confirm` with the IT lead as source; `mme_progress` with `phase: "applications"`, `phase_status: "done"` (unattended mode: `"ready_for_review"` when only confirmation by people is missing).

## Good proposals look like

```json
{ "id": "app-route-planner", "type": "application", "name": "Route planner", "vendor": "PTV",
  "hosting": "saas", "lifecycle": "active", "disposition": "invest", "owner": "role-head-of-logistics",
  "provenance": { "status": "confirmed", "confidence": "high", "source": "Interview IT lead, 2026-12-16", "by": "human" } }
```

## Done when

- All business applications in scope captured, de-duplicated and named consistently.
- Every application supports at least one capability and has an owner and a disposition.
- Leaf capabilities without application are either linked or explained.

## Hand-off

Next: **information** (`/mapmyenterprise information`, skill `mme-information`). The application list just built is the input for "which system is the master of which data".
