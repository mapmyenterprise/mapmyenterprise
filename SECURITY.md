# Security policy

## Supported versions

The latest released minor version receives security fixes. Before 1.0, that is the latest `0.x` release.

## Reporting a vulnerability

Please **do not** open a public issue. Use GitHub's private vulnerability reporting instead:
[Report a vulnerability](https://github.com/mapmyenterprise/mapmyenterprise/security/advisories/new).

We acknowledge reports within five working days and aim to publish a fix and an advisory within 30 days.

## Scope notes

- The MCP server and CLI work on local files only. They make no network requests and collect no telemetry.
- The MCP server reads and writes only inside the model folder it was started for. Path traversal outside that folder is a vulnerability: please report it.
- Enterprise maps can contain confidential information. Keep model repositories private unless you have anonymised them.
