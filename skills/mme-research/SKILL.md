---
name: mme-research
description: Phase 2 of /mapmyenterprise. Desk research before any interview. Reads the organisation's website, annual reports, org charts, job ads, application lists and other provided documents, and creates proposed elements (goals, segments, products, channels, capabilities, org units, roles, partners, applications, data) with source and confidence. Use after init, whenever new documents arrive, or when the user asks to pre-fill a map from documents or a website.
license: Apache-2.0
metadata:
  part-of: mapmyenterprise
  phase: "2"
---

# Phase 2: Research

## Purpose

Turn documents into a first draft so interviews confirm instead of collect. After this phase the map should hold 30–120 proposed elements, every one with a source. This phase costs the client no time.

## Inputs

- `mme.yaml` (occasion, scope, catalogs) from phase 1.
- Sources, in this order of value: documents the client provided (org chart, application list, strategy, annual report), the public website (about, products, careers, imprint, news), public registers and reports, job ads (they reveal systems and org structure).

## Procedure

1. **Plan.** Call `mme_status` and `mme_next_questions` with `phase: "research"`. List the sources you will read and tell the user in one line. If a step would send client documents to an external service the user has not approved, ask first.
2. **Read and extract.** For each source, extract candidates per facet:
   - identity: purpose statements, mission, stated goals and KPIs → `goal` (purpose / goal / outcome)
   - experience: who they sell to, what they sell, how customers order or contact them → `customer_segment`, `product`, `channel`
   - organisation: legal entities, sites, departments, leadership roles, key partners and suppliers → `org_unit`, `role`, `partner`
   - applications: systems named in job ads, case studies, app stores, login pages, privacy policies (processors list!) → `application`, `technology`
   - information: data the business obviously runs on (customer, order, article, price, stock, invoice) → `information_object`
   - change: announced projects, investments, new sites → `initiative`
3. **Write proposals in batches.** Call `mme_upsert` per source, with honest provenance:

   ```json
   {
     "elements": [
       { "id": "seg-restaurants", "type": "customer_segment", "name": "Restaurants and caterers", "kind": "b2b",
         "description": "Restaurants, hotels and caterers ordering fresh goods for next-day delivery.",
         "provenance": { "status": "proposed", "confidence": "medium", "source": "Website, home page, read 2026-12-14", "by": "agent" } },
       { "id": "app-b2b-webshop", "type": "application", "name": "B2B webshop and app",
         "provenance": { "status": "proposed", "confidence": "high", "source": "Website, /how-it-works, read 2026-12-14", "by": "agent" } }
     ]
   }
   ```

   Use `confidence: low` for inferences ("job ad mentions Salesforce, so there is probably a CRM"), `medium` for clear statements on the website, `high` for client-provided lists and official reports.
4. **Link what the sources link.** Call `mme_link` for relations the source states or clearly implies (a channel used by a segment, an application supporting an obvious capability). Do not guess ownership; leave it for phase 5.
5. **Do not apply the capability catalog yet** unless the user asks; phase 4 does that with the management team. You may propose a handful of industry-specific capabilities the documents clearly reveal (e.g. `cap-cold-chain-management` for a fresh food wholesaler), with `confidence: medium`. Create them at level 1 for now and say in their description which catalog area they belong under (for example "belongs under cap-customer-fulfilment"); phase 4 re-parents them when the catalog is applied.
6. **Import lists.** If the client provided a spreadsheet of applications or org units, use `mme_import` with `dry_run: true`, show the plan, then run it with `dry_run: false` (details in skill `mme-apps`).
7. **Validate.** Call `mme_validate` and fix errors.
8. **Record progress.** `mme_progress` with `phase: "research"`, `phase_status: "done"` (unattended mode: `"ready_for_review"` when only confirmation by people is missing) and a `note` listing the sources read and anything you could not access.

## Good proposals look like

- Specific and sourced: "Customer segment *Restaurants and caterers* (b2b), source: website home page, confidence medium."
- Not padded: do not create twenty capabilities from one marketing sentence.
- Honest about doubt: a supplier named once in a press release is `confidence: low`.

## Done when

- Every source in the plan is read or explicitly noted as unavailable.
- Each facet in scope has at least the proposals the documents support.
- `mme_validate` shows no errors.
- The user has seen a summary: counts per facet, the 5 most interesting findings, and the questions documents could not answer.

## Hand-off

Next: **identity** (`/mapmyenterprise identity`, skill `mme-identity`), an interview with the managing director and the head of sales of about 45 minutes. Hand the user the list of open questions so they can schedule the right people.
