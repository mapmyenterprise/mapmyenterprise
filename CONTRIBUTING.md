# Contributing to /mapmyenterprise

Thank you for helping. This project grows around **content** as much as code. Improving a question or contributing a capability catalog for your industry is as valuable as a pull request on the MCP server.

## Ways to contribute, from small to large

1. **Show your map.** Post an anonymised map, screenshot or story in [Show and tell](https://github.com/mapmyenterprise/mapmyenterprise/discussions/categories/show-and-tell).
2. **Improve words.** Fix a question, a capability description, a typo or an unclear sentence in the docs. Pull requests that touch only text are reviewed quickly.
3. **Contribute a catalog or playbook.** An industry capability catalog (`catalogs/capabilities/`), extra questions (`catalogs/questions/`) or a playbook for an occasion (`catalogs/playbooks/`). You are credited as author in the file header. Start with an issue using the *Catalog contribution* template so we can agree on scope first.
4. **Build an exporter or integration.** EDGY diagrams, Excel, LeanIX/Ardoq import mappings, other viewers. Open an issue first to agree on the format.
5. **Core contributions.** Skills, schema, MCP server, CLI. Changes to `mme-core` need a discussion and an update of [`docs/spec.md`](docs/spec.md) in the same pull request.

Look for issues labelled [`good first issue`](https://github.com/mapmyenterprise/mapmyenterprise/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) and [`help wanted`](https://github.com/mapmyenterprise/mapmyenterprise/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22).

## Development setup

Requirements: Node.js 22.18 or newer, Git.

```bash
git clone https://github.com/mapmyenterprise/mapmyenterprise.git
cd mapmyenterprise
npm ci
npm run check        # typecheck + tests + bundle + validate examples
```

Useful commands:

```bash
node src/cli/index.ts status --model examples/southgate     # run the CLI from source
node src/cli/index.ts mcp --model examples/southgate        # run the MCP server from source
npm run build                                                # refresh dist/mapmyenterprise.mjs
npm run docs                                                 # regenerate docs/reference/
```

`dist/mapmyenterprise.mjs` is committed so the Claude Code plugin works without an install step. CI fails if it is out of date: run `npm run build` and commit the result.

Try your skill changes locally in Claude Code with `claude --plugin-dir .`.

## Pull requests

- One topic per pull request. Describe *why*, not only *what*.
- Keep `docs/spec.md`, the JSON Schemas, the code and the generated reference in sync.
- Add or update tests for behaviour changes.
- Write in clear, plain English. Catalog content is original wording: do not copy text from APQC PCF, ArchiMate, TOGAF or other copyrighted frameworks.

## Developer Certificate of Origin (DCO)

We use the [Developer Certificate of Origin](https://developercertificate.org/) instead of a CLA. Sign off every commit to certify that you wrote it or have the right to submit it under the project licence:

```bash
git commit -s -m "Add capability catalog for logistics"
```

This adds a line `Signed-off-by: Your Name <you@example.com>`. A check on every pull request verifies the sign-off. Forgot it? `git rebase --signoff main` and force-push.

## Licences of contributions

By contributing you agree that your contribution is licensed under the licence of the folder you contribute to: Apache 2.0 for code and schemas, CC BY-SA 4.0 for `catalogs/`, CC BY 4.0 for `docs/` and `examples/`.

## Conduct

Everyone taking part follows our [Code of Conduct](CODE_OF_CONDUCT.md).
