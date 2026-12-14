---
name: mme-init
description: Phase 1 of /mapmyenterprise. Starts a new enterprise map. Creates mme.yaml with the organisation, the occasion (why we map, e.g. NIS2/DORA, AI adoption, ERP replacement, M&A, reorganisation or a baseline), scope, language and capability catalogs. Use when the user wants to start mapping an organisation, when a folder has no mme.yaml yet, or when the occasion or scope of an existing map must be changed.
license: Apache-2.0
metadata:
  part-of: mapmyenterprise
  phase: "1"
---

# Phase 1: Init

## Purpose

Set up the map so every later phase knows **what** is mapped, **why**, and **how deep**. The occasion matters most: it decides which facets are interviewed in depth and which stay light.

## Inputs

- Organisation name, ideally its website.
- The reason for mapping (occasion) and the decisions the map must support.
- Optional: industry, size, country, language for element names.

## Procedure

1. **Check for an existing map.** Call `mme_status`. If `mme.yaml` exists, show its organisation, occasion and progress and ask whether to continue (hand off to `/mapmyenterprise` without argument) or to change occasion or scope. Never overwrite without explicit consent (`overwrite: true`).
2. **Ask the init questions one at a time.** Call `mme_next_questions` with `phase: "init"`. The essential ones:
   - Which organisation do we map, and where does it end (legal entities, countries, sites in scope)?
   - Why now: which decision or event triggers the map? Map the answer to an occasion id: `baseline`, `nis2-dora`, `ai-adoption`, `erp-replacement`, `m-and-a`, `reorganisation`. If two apply, pick the one that drives the deadline and note the other in the log.
   - Who sponsors the map, and who will confirm the results (roles, not names)?
   - What must be ready by when?
   - Which documents and lists can you share (org chart, application list, annual report, strategy paper)?
3. **Pick catalogs.** Call `mme_catalog` with `action: "list"`. Always include `cross-industry`; add the industry catalog that fits (`wholesale-distribution`, `manufacturing`, `professional-services`, …). If no industry catalog fits, use `cross-industry` alone and note it.
4. **Create the model.** Call `mme_init`:

   ```json
   {
     "organisation": { "name": "SouthGate Inc.", "industry": "wholesale-distribution", "size": "about 240 employees", "country": "AT", "markets": ["AT", "HU"], "website": "https://southgate.example", "source": "Company profile 2026, read 2026-12-14", "confidence": "high" },
     "engagement": {
       "sponsor": "CEO",
       "decisions": ["Where to apply AI first", "What data and application work comes before that"],
       "deadline": "2027-03-31",
       "scope": { "included": ["SouthGate Inc. (AT)", "warehouses Vienna and Linz"], "excluded": ["Hungarian subsidiary"] },
       "confirmers": ["CEO", "Head of Logistics"]
     },
     "occasion": "ai-adoption",
     "name": "SouthGate Enterprise Map",
     "language": "en",
     "catalogs": ["cross-industry", "wholesale-distribution"]
   }
   ```

5. **Read the playbook** for the occasion (call `mme_catalog` with `action: "playbook"`; without the MCP server read `catalogs/playbooks/<occasion>.md` in the toolkit; `baseline` has none). Tell the user in three bullets what the playbook emphasises.
   For organisations active in several countries, set `country` to the head office and list the others in `organisation.markets`. Leave out any engagement value you do not know (do not write "unknown"): `mme_init` rejects values that do not fit the schema, for example a deadline that is not an ISO date. Record the gap as an open question instead. `mme_init` leaves the init phase `in_progress`.
6. **Record progress.** Call `mme_progress` with `answered` (the question ids you covered), `engagement` for anything learned later (sponsor, decisions, deadline, scope, confirmers, interviewees), a `note` with the available documents, and, once sponsor, decisions and scope are recorded, `phase: "init"`, `phase_status: "done"`. If they stay unknown (for example in unattended desk research), set init to `ready_for_review`, list what is missing in the note and continue with research.
7. **Recommend Git.** If the folder is not a Git repository, suggest `git init` and a first commit, so every later change is reviewable. If the map contains client data, the repository must be private.

## Good results look like

- Occasion is one id, with the triggering decision in the log: "ERP contract ends 2028; decide by Q3 2027 whether to replace or upgrade."
- Scope is explicit: "SouthGate Inc. (AT), warehouse Vienna and Linz; Hungarian subsidiary out of scope."
- A list of documents to collect for phase 2.

## Done when

- `mme.yaml` exists and `mme_validate` reports no `E009`.
- Occasion, scope, sponsor role, deadline and catalogs are recorded.
- `progress.phases.init` is `done`.

## Hand-off

Next: **research** (`/mapmyenterprise research`, skill `mme-research`). Ask the user to share the documents named in step 2, or a website URL if there is nothing else. Tell them research runs without their time and ends with a first proposal batch.
