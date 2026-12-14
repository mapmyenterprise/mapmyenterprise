---
name: mme-information
description: Phase 7 of /mapmyenterprise. Captures the core business information objects (customer, order, article, price, stock, invoice, employee and so on), their classification and personal-data flag, the master system for each, and which capabilities and applications create, read or update them. Use when the user asks about data ownership, master data, single source of truth, data flows, personal data for GDPR, or data readiness for AI.
license: Apache-2.0
metadata:
  part-of: mapmyenterprise
  phase: "7"
---

# Phase 7: Information objects

## Purpose

Answer "where is the truth?" for the 10–25 kinds of data the business runs on. This is the facet most maps skip and most AI, ERP and compliance decisions depend on.

Facet: **information** (`information_object`).

## Inputs

- Capabilities (phase 4) and applications (phase 6).
- 45 minutes with the IT lead, plus a process owner for disputed objects.

## Procedure

In desk research (no IT lead available), record a master only when a source names the system for that data (job ads, vendor case studies, annual reports); otherwise leave the object without master, keep G03 open and add an open question for the IT lead. A franchisor or partner that governs data (for example the range) can be its data owner with `responsible_for`.

In desk research (no IT lead available), record a master only when a source names the system for that data (job ads, vendor case studies, annual reports); otherwise leave the object without master, keep G03 open and add an open question for the IT lead.

1. **Propose objects per capability.** For each important L2 capability, ask which business data it cannot work without. Typical set for a trading company: Customer, Supplier, Article, Price, Customer Order, Purchase Order, Stock Level, Delivery, Invoice, Payment, Employee, Contract. Keep them at business level ("Customer Order", not table names). Create with `mme_upsert`, `classification` and `personal_data`:

   ```json
   { "elements": [
       { "id": "info-customer", "type": "information_object", "name": "Customer", "classification": "confidential", "personal_data": true,
         "description": "Business customers with contacts, delivery addresses, conditions and credit limits.",
         "provenance": { "status": "proposed", "confidence": "medium", "source": "Derived from capability map", "by": "agent" } }
   ] }
   ```

   Use `parent` only for clear specialisations (Article → Fresh Article with batch data) and only when it matters.
2. **Master system.** For each object ask: "If two systems disagree about X, which one is right?" Link that application with `accesses`, `mode: master`. Other systems that change it get `mode: update`, systems that only read it get `mode: read` (record readers only when they matter for the occasion).

   ```json
   { "relations": [
       { "source": "app-erp", "type": "accesses", "target": "info-customer", "mode": "master" },
       { "source": "app-crm", "type": "accesses", "target": "info-customer", "mode": "update" }
   ] }
   ```

   Two masters for one object, or "it depends", is a finding: record it, set `confidence: low`, and raise it in the review.
3. **Capabilities and data.** Link the capabilities that create the object (`accesses`, `mode: create`), e.g. `cap-order-management` creates `info-customer-order`. This shows data lineage at business level.
4. **Key flows (optional, deep only).** For occasions with depth `deep` on information (NIS2/DORA, AI adoption, ERP replacement), ask which objects flow between which applications and note the important flows in the object's `description` ("Orders flow from webshop to ERP every 5 minutes; prices from ERP to webshop nightly").
5. **Classify.** Confirm `classification` and `personal_data` with the IT lead or data protection officer. These drive NIS2 and AI readiness analyses.
6. **Check.** `mme_gaps` with `codes: ["G03"]`: objects without master system.
7. **Confirm and record.** `mme_confirm`; `mme_progress` with `phase: "information"`, `phase_status: "done"` (unattended mode: `"ready_for_review"` when only confirmation by people is missing).

## Done when

- The 10–25 core objects exist with classification and personal-data flag.
- Each has exactly one master application, or a documented conflict.
- Important capabilities show which objects they create.

## Hand-off

Next: **value streams** (`/mapmyenterprise value-streams`, skill `mme-value-streams`). Ask the user which two or three end-to-end flows matter most to customers.
