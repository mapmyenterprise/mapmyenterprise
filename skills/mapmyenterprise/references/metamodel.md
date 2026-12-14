# mme-core metamodel cheat sheet (v0.1)

14 element types, 9 relation types. The capability is the anchor: goals, organisation, customers, applications and data connect through it.

## Element types

| Type | Prefix | Facet | Use for | Type-specific fields |
| --- | --- | --- | --- | --- |
| `goal` | `goal-` | identity | Purpose, goal or outcome | `kind`: purpose / goal / outcome; `kpi`; `horizon` |
| `capability` | `cap-` | capabilities | What the organisation is able to do (L1–L3) | `level` (1–3, required); `assessment`; `catalog_ref` |
| `value_stream` | `vs-` | value-streams | End-to-end value delivery | `stages` [{name, description}]; `trigger`; `value` |
| `process` | `proc-` | value-streams | Top-level process | `kind`: core / management / support |
| `customer_segment` | `seg-` | experience | Customer group or beneficiary | `kind`: b2b / b2c / public / internal |
| `product` | `prod-` | experience | Product or service offered | `kind`: product / service / digital |
| `channel` | `chan-` | experience | How customers interact | `kind`: digital / physical / personal / partner |
| `org_unit` | `org-` | organisation | Legal entity, division, department, team, location | `kind`; `headcount` |
| `role` | `role-` | organisation | Role or position (never a named person) | – |
| `partner` | `partner-` | organisation | External organisation | `kind`: supplier / service_provider / alliance / regulator / other |
| `information_object` | `info-` | information | Core business data | `classification`: public / internal / confidential / secret; `personal_data` |
| `application` | `app-` | applications | Application or SaaS | `vendor`; `product_name`; `hosting`; `disposition` (TIME); `users`; `annual_cost` |
| `technology` | `tech-` | applications | Platform, infrastructure, database, device | `kind`; `vendor`; `version` |
| `initiative` | `init-` | change | Project, programme, epic | `kind`; `state`; `start`; `end` |

Common fields on every element: `id`, `type`, `name` (required), `description`, `aliases`, `parent`, `owner`, `lifecycle` (planned / active / phasing_out / retired), `tags`, `links`, `extra`, `provenance` (required), `relations`.

### What is what (common confusions)

- **Capability vs process.** A capability is *what* (Order Management), stable over years. A process is *how* (Order-to-Cash), and changes with the operating model. Map capabilities in phase 4, processes only as top-level steps in phase 8.
- **Capability vs org unit.** Never name capabilities after departments ("Sales Department"). One department often owns several capabilities; one capability may be spread over departments.
- **Application vs technology.** An application is what users work with (webshop, ERP, CRM). Technology is what applications run on (database, cloud platform, network, scanners).
- **Product vs channel.** "Next-day delivery" is a product (service); "webshop" is a channel. The webshop *software* is an application.
- **Customer segment vs partner.** Segments are those you serve; partners are those who help you deliver.
- **Goal kinds.** `purpose`: why the organisation exists (one, maybe two). `goal`: what it wants to achieve in a horizon. `outcome`: a measurable result, usually with a `kpi`.

## Relation types

Relations are stored in the **source** element's `relations` list.

| Type | Read as | Allowed source → target |
| --- | --- | --- |
| `responsible_for` | is accountable for | org_unit, role, partner → capability, value_stream, process, application, information_object, product, channel, technology, initiative |
| `supports` | supports, automates | application, technology → capability, process, value_stream, channel |
| `uses` | uses, depends on | value_stream, process → capability; customer_segment → channel, product |
| `accesses` | creates / reads / updates / is master of (`mode`) | capability, process, value_stream, application, initiative (data needs) → information_object |
| `contributes_to` | contributes to | capability, value_stream, product, initiative → goal |
| `enables` | makes possible | capability → product, channel, customer_segment |
| `runs_on` | is deployed on | application, technology → technology |
| `changes` | changes | initiative → any type except initiative |
| `part_of` | belongs to (cross-type) | process → value_stream; role → org_unit |

Same-type hierarchy uses the `parent` field (capability, goal, process, org_unit, product, application, technology, information_object), not a relation. A capability's `level` must be its parent's level + 1; L1 capabilities have no parent.

`accesses` modes: `create`, `read` (default), `update`, `master`. The **master system** of an information object is the application with `mode: master`. There should be exactly one per information object; two masters is a finding worth raising.

## Typical patterns

```
role-head-of-logistics --responsible_for--> cap-warehouse-management
app-wms               --supports-------->  cap-warehouse-management
app-wms               --accesses(master)-> info-stock-level
app-wms               --runs_on--------->  tech-azure-sql
cap-warehouse-management --contributes_to-> goal-on-time-delivery
cap-route-planning    --enables--------->  prod-next-day-delivery
seg-restaurants       --uses------------>  chan-b2b-webshop
vs-order-to-delivery  --uses------------>  cap-order-management
proc-order-handling   --part_of--------->  vs-order-to-delivery
init-wms-replacement  --changes--------->  app-wms
```

## Provenance

```yaml
provenance:
  status: proposed      # proposed | confirmed | approved
  confidence: medium    # low | medium | high
  source: "Website, about page, read 2026-12-14"
  by: agent             # agent | human
  updated: 2026-12-14
```

Relations may carry their own `provenance`; otherwise they inherit the element's.

## Validation codes

Errors: E001 schema, E002 duplicate id, E003 id prefix or path does not match type, E004 unknown id, E005 relation not allowed for the type pair, E006 parent of another type, E007 parent cycle, E008 capability level wrong, E009 `mme.yaml` missing or invalid.

Warnings: W001 duplicate relation, W002 duplicate name within a type, W003 `mode` on a non-`accesses` relation, W004 `owner` refers to an unknown id.
