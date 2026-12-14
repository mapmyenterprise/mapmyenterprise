---
name: mme-value-streams
description: Phase 8 of /mapmyenterprise. Captures the 3 to 7 most important value streams end to end (trigger, stages, value delivered), links each stage to the capabilities it uses, and optionally the top-level processes that belong to it. Stages, not BPMN. Use when the user wants to map value streams, customer journeys at business level, end-to-end flows such as order-to-cash or hire-to-retire, or wants to see which capabilities a flow depends on.
license: Apache-2.0
metadata:
  part-of: mapmyenterprise
  phase: "8"
---

# Phase 8: Value streams

## Purpose

Show how the capabilities come together to deliver value, so that weaknesses can be seen in context ("route planning is weak" becomes "the order-to-delivery stream breaks at the deliver stage"). Keep it to stages; process modelling is out of scope for an MVM.

Facet: **value-streams** (`value_stream`, `process`).

## Inputs

- Customer segments and products (phase 3), the capability map (phase 4).
- 45–60 minutes with process owners from sales and operations.

## Procedure

1. **Pick the streams.** Ask which end-to-end flows matter most to customers and to the business. Typical candidates: Order to Delivery (Order to Cash), Lead to Customer, Procure to Pay, Product Idea to Launch, Complaint to Resolution, Hire to Retire. Select 3–7; for depth `light`, 1–3.
2. **Define each stream** with trigger, value and 3–7 stages. Write with `mme_upsert`:

   ```json
   { "elements": [
     { "id": "vs-order-to-delivery", "type": "value_stream", "name": "Order to Delivery",
       "trigger": "A customer places an order", "value": "The right goods arrive fresh and on time",
       "stages": [
         { "name": "Order", "description": "Customer orders via webshop, app or phone", "capabilities": ["cap-order-management"], "bottleneck": "Phone orders are typed in by hand" },
         { "name": "Pick and pack", "description": "Goods picked, checked and packed; cold chain kept" },
         { "name": "Deliver", "description": "Route planned, goods delivered, proof of delivery captured" },
         { "name": "Invoice and collect", "description": "Invoice issued, payment received" } ],
       "provenance": { "status": "proposed", "confidence": "medium", "source": "Website /how-it-works; interview Head of Sales", "by": "agent" } }
   ] }
   ```

   Stage names are short nouns or verb-noun pairs from the customer's point of view.
3. **Link capabilities.** Name the capabilities of each stage in its `capabilities` list and where it gets stuck in `bottleneck`. For each stream, also link the capabilities its stages depend on with `uses` (and mention the stage in `description` of the relation):

   ```json
   { "relations": [
       { "source": "vs-order-to-delivery", "type": "uses", "target": "cap-order-management", "description": "Stage: Order" },
       { "source": "vs-order-to-delivery", "type": "uses", "target": "cap-route-planning", "description": "Stage: Deliver" }
   ] }
   ```

4. **Link value.** `vs-… contributes_to goal-…` for the goals the stream serves. Optionally `role-… responsible_for vs-…` for an end-to-end owner (often missing: a finding in itself).
5. **Processes (optional).** If the organisation thinks in processes, record only top-level processes as `process` with `part_of` the stream and `uses` capabilities. Do not model steps, gateways or swimlanes.
6. **Data (deep, or where the playbook asks for it).** Link the stream to key information objects with `accesses` where it matters for the occasion. For `ai-adoption`, do it for streams that carry an AI use-case candidate, so each candidate is tied to its stream and its data.
7. **Walk the stream with the heatmap.** Export the viewer (`mme_export` with `["html"]`) and walk each stream: which used capabilities are weak and important? `mme_get` on the stream lists each used capability with its importance and maturity. These are the stream's bottlenecks. Note them in the stream's `description`. If maturity is not assessed yet, rank by importance and by how many streams use the capability, and mark the bottlenecks as candidates.
8. **Check and record.** `mme_gaps` with `codes: ["G07"]`; `mme_confirm`; `mme_progress` with `phase: "value-streams"`, `phase_status: "done"` (unattended mode: `"ready_for_review"` when only confirmation by people is missing).

## Done when

- 3–7 streams (or fewer for light depth), each with trigger, value, stages and used capabilities.
- Each stream contributes to at least one goal.
- Bottlenecks named and confirmed by a process owner.

## Hand-off

Next: **review** (`/mapmyenterprise review`, skill `mme-review`). Ask the user to schedule 60 minutes with the sponsor and, if possible, the management team.
