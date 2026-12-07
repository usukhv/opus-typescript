# Security

Report a vulnerability in this SDK or the Opus API privately, through this repository's **Security** tab
(**Report a vulnerability**). Please do not open a public issue.

Never paste an API key (`opus_live_...`, `opus_test_...`) or a webhook secret (`whsec_...`) into an issue or a pull
request. If one was exposed, revoke the key in the dashboard (or rotate the webhook secret with
`POST /v1/webhooks/endpoints/{id}/rotate-secret`) right away.

## Releases

Packages are published only by this repository's release workflow, with trusted publishing (GitHub OIDC, no
long-lived registry tokens):

- npm: the provenance shown on the package page (or `npm audit signatures`) ties a version to its workflow run and
  commit here.
- PyPI: each file carries a digital attestation from the same workflow.

Fixes go to the latest version (while it is 0.x, the latest minor).
