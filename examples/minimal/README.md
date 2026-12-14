# Minimal example: Morgenrot Bakery

> **Morgenrot Bakery is fictional.** A family bakery in Graz with one bakehouse, four shops and 28 employees.

The smallest map that still shows every core idea of `mme-core`, in 13 small files. Read them in this order:

| Idea | Where to look |
| --- | --- |
| **The manifest** names the organisation, the occasion and the progress of the phases | [`mme.yaml`](mme.yaml) |
| **Purpose and goals**, with a KPI | [`goal-fresh-bread-nearby`](elements/goal/goal-fresh-bread-nearby.yaml), [`goal-reduce-leftovers`](elements/goal/goal-reduce-leftovers.yaml) |
| **Customers, offering and channel**, linked with `uses` | [`seg-walk-in-customers`](elements/customer_segment/seg-walk-in-customers.yaml) |
| **Capabilities in a hierarchy** (`parent`, `level`) with an **assessment** | [`cap-production`](elements/capability/cap-production.yaml), [`cap-production-planning`](elements/capability/cap-production-planning.yaml) |
| **Ownership** with `responsible_for` and **membership** with `part_of` | [`role-head-baker`](elements/role/role-head-baker.yaml) |
| **An application** that `supports` a capability and is the **master system** of data | [`app-pos-system`](elements/application/app-pos-system.yaml) |
| **An information object** that capabilities create and read | [`info-daily-sales`](elements/information_object/info-daily-sales.yaml) |
| **An initiative** that `changes` a capability, still a **proposal** by the agent | [`init-demand-based-baking`](elements/initiative/init-demand-based-baking.yaml) |
| **Provenance** on every element: status, confidence, source | any file, block `provenance:` |

The map has three deliberate loose ends, which `gaps` reports:

- `G13`: Production Planning is far less mature (2) than it is important (5), and it is critical.
- `G01`: no application supports Production Planning; it is done from memory and a paper list.
- `G08`: the initiative *Demand-based Baking* is still a proposal by the agent; nobody has confirmed it.

Try it from the repository root:

```bash
npx -y mapmyenterprise validate --model examples/minimal
npx -y mapmyenterprise gaps     --model examples/minimal
npx -y mapmyenterprise export   --model examples/minimal --format markdown
```

Licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
