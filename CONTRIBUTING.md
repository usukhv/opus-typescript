# Contributing

Thank you for helping with the Opus TypeScript SDK.

## How this repository works

The SDK is developed next to the Opus API in Opus's main repository, so that a change to the API and the SDK change
it needs are tested together. This repository receives a copy of the SDK, its starters and the bundled OpenAPI
document from there; each sync is one commit. Versions and release notes (`CHANGELOG.md`) are written there too
and arrive with the sync; releases are built and published here, by GitHub Actions.

- **Issues** are welcome here: bugs, missing operations, documentation, ideas.
- **Pull requests** are welcome too. A maintainer reviews it here, applies the change in the main repository with
  you as co-author (`Co-authored-by`), and the next sync brings it back; your pull request is then closed with a
  link to the sync commit.
- `src/generated/` is generated from `openapi/`: change the generator (`scripts/`) or the hand-written code instead.

## Develop

Node.js 22 or later and pnpm 10:

```sh
pnpm install
pnpm typecheck && pnpm lint && pnpm build && pnpm test
pnpm generate   # regenerate src/generated/ from openapi/openapi.json and openapi/tools.json
```

The tests fail when a generated file differs from what the generators produce. The starters in `examples/` use the
SDK of this repository through the pnpm workspace: `pnpm -C examples/express test`.

## Releases

A maintainer bumps the version and dates the notes in the main repository; after the sync is merged here, pushing
the tag `v<version>` starts `.github/workflows/release.yml`, which tests, builds and publishes to npm with
provenance, and creates the GitHub release from `CHANGELOG.md`.

## Security

Do not open an issue for a vulnerability; see [SECURITY.md](SECURITY.md).
