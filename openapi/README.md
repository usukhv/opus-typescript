# OpenAPI document and tool catalogue

Generated; do not edit. Each sync from Opus's main repository writes both files.

| File | What |
|---|---|
| `openapi.json` | The Opus API's OpenAPI 3.1 document, bundled into one file: the same document the API serves at `GET /v1/openapi.json` |
| `tools.json` | The agent tool catalogue of the Opus MCP server, derived from the operations that carry `x-opus-tool` |

The SDK's generators read them (`scripts/`), and its tests fail when a generated file differs from what they
produce. CI compares the part of `openapi.json` this SDK covers (its tags, cut by the `openapi-subset` script) with
the previous sync using [oasdiff](https://github.com/oasdiff/oasdiff): a pull request with a breaking change fails
unless it has the `breaking-change` label, and such a change needs a major release (minor while 0.x).
