# /mapmyenterprise catalogs

Open reference content for mapping organisations: capability catalogs, question catalogs, occasions and playbooks. The `/mapmyenterprise` skill and the `mapmyenterprise` MCP server read these files; you can also use them on their own.

**Licence: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)** (see `LICENSE` in this folder). You may use, adapt and share them, also commercially, if you give credit to "mapmyenterprise contributors" and share adaptations under the same licence. The code of the toolkit is licensed separately under Apache 2.0.

## What is in here

| Path | Content | Format |
| --- | --- | --- |
| `capabilities/cross-industry.yaml` | Capabilities almost every organisation has (15 L1, L2 for all, L3 for finance, people, sales, procurement, IT and more) | Capability catalog |
| `capabilities/wholesale-distribution.yaml` | B2B wholesale and distribution, incl. food: assortment, B2B e-commerce, cold chain, route planning, traceability | Extends `cross-industry` |
| `capabilities/manufacturing.yaml` | Discrete and process manufacturing: engineering, production, plant maintenance, after-sales | Extends `cross-industry` |
| `capabilities/professional-services.yaml` | Consultancies, agencies, law, tax and engineering firms: engagement delivery, knowledge, proposals | Extends `cross-industry` |
| `questions/<phase>.yaml` | Interview and research questions for the nine phases | Question catalog |
| `occasions.yaml` | Why an organisation is mapped (baseline, NIS2/DORA, AI adoption, ERP replacement, M&A, reorganisation) and how deep each facet goes | Occasions |
| `playbooks/<occasion>.md` | What to emphasise, ask, analyse and deliver for an occasion | Markdown with front matter |

The formats are specified in [`docs/spec.md`](../docs/spec.md), section 8.

## Capability catalog format

```yaml
# <Name> capability catalog for /mapmyenterprise
# Licence: CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)
# Authors: mapmyenterprise contributors; Jane Example (Example Consulting)
id: logistics-services
name: Logistics services capability catalog
version: 0.1.0
license: CC-BY-SA-4.0
description: For third-party logistics providers. Apply after cross-industry.
extends: cross-industry
capabilities:
  - id: cap-contract-logistics            # new L2 attached to an existing capability
    parent: cap-supply-chain-and-logistics
    name: Contract Logistics
    description: Run warehousing and value-added services on behalf of customers.
    children:
      - id: cap-value-added-services      # L3
        name: Value-Added Services
        description: Label, kit, assemble and repack goods for customers.
  - id: cap-freight-forwarding            # new L1 (no parent)
    name: Freight Forwarding
    description: Organise transport across carriers, modes and borders for customers.
```

Rules:

- Ids start with `cap-`, use lowercase words joined by hyphens, and are **unique across all catalogs**. Ids are stable: once published, never rename an id (change the `name` instead).
- Levels follow nesting: a top-level entry without `parent` is L1; with `parent` it is one level below the parent. The maximum is L3, so entries attached under an L2 cannot have children.
- An industry catalog `extends: cross-industry` and only adds what is specific to the industry. Do not repeat cross-industry capabilities under other names.

## How to contribute an industry catalog

We welcome catalogs for further industries (public sector, healthcare, retail, logistics, construction, energy, financial services, software, …) and improvements to existing ones.

1. **Open an issue first** using the "Catalog contribution" template: industry, scope, your background, and the L1/L2 outline. A maintainer replies within a week, mainly to avoid overlap with other contributions.
2. **Write the catalog** in `capabilities/<industry-id>.yaml` following the format above. Put yourself into the `Authors:` header line (name and, if you like, organisation); you will be credited on the website.
3. **Quality bar:**
   - Business language a managing director understands; no system names, no department names.
   - Noun-phrase names ("Claims Handling", not "Handle claims"), one-sentence descriptions that say what the capability achieves.
   - 3–10 new L1 or attached L2 capabilities is typical; depth where the industry really differs.
   - **Original wording.** Do not copy text from proprietary frameworks, standards or vendor material. You may name sources of inspiration in the header.
   - Tested: apply it to at least one real or realistic organisation (`mapmyenterprise catalog apply <id>`) and check that the result makes sense.
4. **Validate** with `npx -y mapmyenterprise validate` on a model that uses the catalog, or at least check that the YAML parses and ids are unique.
5. **Open a pull request** with a short description and, if possible, an anonymised example map. Sign off your commits (`git commit -s`, Developer Certificate of Origin).
6. **Review.** One maintainer reviews structure and wording; for a new industry, we ask one further practitioner from that industry to review. Expect one or two rounds of comments.

Question catalogs and playbooks follow the same process. New questions need a `why` that explains what the answer is used for.

## Relation to other frameworks

- The catalogs are **original work**. Common business-architecture practice, including the APQC Process Classification Framework, served as a point of reference. No text is copied from it or from any other framework.
- The identity and experience questions are **EDGY-compatible**: they follow the Identity and Experience facets of EDGY (Enterprise Design with EDGY by Intersection Group, licensed CC BY-SA 4.0). They are not an official EDGY product. Content derived from EDGY must stay under CC BY-SA 4.0.
- ArchiMate® is a registered trademark of The Open Group. The toolkit exports to the Open Group Exchange Format; the catalogs do not depend on it.

## Versioning

Each catalog carries a semantic `version`. Patch: wording fixes. Minor: new capabilities. Major: removed or moved capabilities (avoid). Models record which catalog and version a capability came from in `catalog_ref`.
