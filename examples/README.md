# Examples

Practical examples of maps built with `/mapmyenterprise`. Every example is a complete model folder: an
`mme.yaml` manifest and one YAML file per element in `elements/`, valid against
[mme-core v0.1](../docs/spec.md). The organisations are fictional.

| Example | Size | Occasion | What it demonstrates |
| --- | --- | --- | --- |
| [`minimal/`](minimal/) | 13 elements, 14 relations | `baseline` | Every core idea of mme-core in a few files: manifest, purpose and goals, capability hierarchy with assessment, ownership, master system, provenance, a proposal by the agent, three gaps. Start here. |
| [`southgate/`](southgate/) | 163 elements, 305 relations, all 14 types and 9 relation types | `ai-adoption` | A full Minimal Valuable Map of a B2B food wholesaler built in five days: day-by-day walkthrough with agent and human exchanges, catalog tailoring, a messy application list for the import, realistic open gaps, and the decisions the map supported. |

## Use an example

Validate, check gaps or export any example from the repository root:

```bash
npx -y mapmyenterprise validate --model examples/southgate
npx -y mapmyenterprise gaps     --model examples/southgate
npx -y mapmyenterprise export   --model examples/southgate --format all   # writes examples/southgate/exports/
```

In a clone of this repository you can run the same commands without npm: replace `npx -y mapmyenterprise` with
`node dist/mapmyenterprise.mjs`.

Or point the MCP server at it and ask your agent questions about the map:

```bash
claude mcp add southgate -- npx -y mapmyenterprise mcp --model ./examples/southgate
```

To start your own map, run `/mapmyenterprise init` in an empty folder or Git repository. You do not need to copy an example.

## Contribute an example

Anonymised real maps are the most valuable contribution to the community. To add one:

1. Remove or replace everything that identifies the organisation, its people and its customers.
2. Make sure `npx -y mapmyenterprise validate --model examples/<name>` passes.
3. Add a `README.md` that says what the occasion was, how long it took and what the map helped decide.
4. Open a pull request. Examples are licensed CC BY 4.0.

## Licence

Examples are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Capability entries taken
from the catalogs keep the catalogs' licence, CC BY-SA 4.0.
