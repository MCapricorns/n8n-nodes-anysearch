# Agent guide

This repository publishes `n8n-nodes-anysearch`. Vertical capabilities are integrated purely through AnySearch's live REST APIs (`GET /v1/domains`, `GET /v1/sub-domains`, and `POST /v1/search`). Do not hardcode vertical domains, tags, parameter catalogs, default values, or per-tag validation rules into the node.

## Source of truth

Live AnySearch REST API docs and endpoints are the specification:

| What                                | Where                                                                                                                                                            |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domains directory                   | `GET https://api.anysearch.com/v1/domains`                                                                                                                       |
| Live tags and parameter definitions | `GET https://api.anysearch.com/v1/sub-domains?domain=<d1>&domain=<d2>…` (repeat `domain=`; never use comma-separated values in REST)                             |
| Docs index & full REST API spec     | `https://www.anysearch.com/llms.txt`, `https://anysearch.com/llms-full.txt`, `https://anysearch.com/docs/api-endpoints.md`, `https://anysearch.com/docs/auth.md` |
| Endpoint references                 | `https://www.anysearch.com/docs/api-endpoints/v1-search.md`, `v1-sub-domains.md`, `v1-extract.md`                                                                |

## Rules that never change

1. **Never hardcode vertical capabilities or tag parameter rules.** No bundled `catalog.json`, no per-tag whitelists, no hardcoded enums or conditional checks, and no provider-specific output patches.
2. **Send `tag` and `params` verbatim as entered.** No defaults, no silent empty-string injection, no normalization, and no stripping of intentional `""` values inside `params`. Callers follow `GET /v1/sub-domains` and AnySearch validates vertical parameters server-side.
3. **Validate only top-level REST protocol invariants locally:**
   - `query`: non-empty string (trimmed).
   - `max_results`: integer `1..10`.
   - `zone`: `cn` or `intl` (omitted when empty).
   - `format`: `json` or `markdown` (omitted when empty).
   - `tag`: complete `domain.sub_domain` syntax (`/^[^.\s]+\.[^.\s]+$/`, omitted when empty).
   - `params`: plain JSON object (`[object Object]`); non-empty `params` requires a `tag`; empty `{}` is omitted.
   - `Extract`: absolute public `http(s)` URL, no embedded credentials, no port `0`, no non-public/local/NAT64-private literal IP addresses, UTF-8 JSON body `<= 16 KiB`.
   - `AnySearchApi`: blank key uses anonymous access; non-blank keys must be visible ASCII without spaces or control characters.
4. **Keep secrets and private bodies out of the repository and logs.** HTTP 402 bodies can contain generated credentials: retain ONLY `http_status: 402` and `request_id`. Pass API keys only through environment variables and write E2E evidence outside the repository.
5. **Do not add `overrides` or `resolutions` to `package.json`.** `@n8n/community-nodes/no-overrides-field` rejects them in `n8n-node lint` and community node verification, and forcing `zod` to v4 breaks `n8n-workflow`. Address vulnerabilities via compatible direct dependency upgrades and keep `package-lock.json` resolved against `https://registry.npmjs.org/`.
6. **Keep `README.md` strictly user-facing.** Do not add static domain/tag tables, local test counts, or release history to `README.md`. Record release changes and verification results in `CHANGELOG.md`.

## Error contract

Local validation stops before HTTP only for top-level REST protocol errors (missing/invalid `query`, invalid `max_results`/`zone`/`format`, malformed `tag` syntax, non-object `params`, `params` without `tag`, invalid `Extract` URL/size, invalid `domains` array, invalid API key characters).

Requests that pass top-level checks are sent as entered. AnySearch responses map as follows:

| Response                                                                                    | n8n output                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP 400 `MISSING_REQUIRED_PARAMS` / `Missing required params for tag '<tag>': <fields>.`   | Exact missing-parameter message for any valid `<tag>` and `<fields>` (catalog-free syntax check, rejecting `as_sk_`).                                                                                                                    |
| HTTP 400 `INVALID_TAG`                                                                      | `Invalid capability tag.` (never echoes raw input).                                                                                                                                                                                      |
| HTTP 400 `Invalid zone: ...` / `Invalid request body: ...`                                  | Sanitized `Invalid zone. Valid values: cn, intl.` or `Invalid request body[ field: <field>].`.                                                                                                                                           |
| HTTP 400 `INVALID_REQUEST` / `PARAM_INVALID` / `INVALID_PARAMS` / `MISSING_REQUIRED_PARAMS` | Safe single-line upstream validation message (<= 300 chars, no control chars or secret keywords) from `message` or `error_message`; otherwise generic 400 fallback.                                                                      |
| HTTP 401                                                                                    | `Invalid API key.` (allowlisted) or `AnySearch authentication was rejected. Check the selected API key.`                                                                                                                                 |
| HTTP 402                                                                                    | Quota message. ONLY `http_status: 402` and `request_id` are kept.                                                                                                                                                                        |
| HTTP 403 `access_temporarily_restricted`                                                    | Retry guidance. Other 403s map to fixed access-denied message.                                                                                                                                                                           |
| HTTP 404, 408, 413, 415, 422, 429, 500, 502, 503, 504                                       | Allowlisted public message (e.g. `Content-Type must be application/json.`, `Capabilities temporarily unavailable.`, `Search is temporarily unavailable. Retry, or retry as a general search.`) or a clear fixed message for each status. |
| Any other status                                                                            | `AnySearch returned HTTP <status>.`                                                                                                                                                                                                      |
| HTTP 200 with non-zero business `code` or malformed data                                    | Safe error retaining `http_status`, `code`, `error_code`, and `request_id` without exposing raw upstream text.                                                                                                                           |

Errors carry `request_id`, `http_status`, business `code`, and `error_code` in `details` / `error.context` (HTTP 402 retains only `http_status` and `request_id`). Batch Search adds `query_index` and routes each failed query to the error output.

## Verify

```sh
npm run build
npm test            # offline contract tests
npm run lint
```

Then run the node in a real n8n instance (`N8N_E2E_PACKAGE` pointing to the installed `n8n` package, `N8N_E2E_OUTPUT` outside the repository):

```sh
npm run test:e2e -- --faults                              # no account, no quota
ANYSEARCH_API_KEY=… npm run test:e2e                      # authenticated suite: discovery, pass-through, server 400s, Batch, Extract, AI Agent, faults
env -u ANYSEARCH_API_KEY npm run test:e2e -- --capabilities --smoke-only  # anonymous smoke
```

## Release

1. Check `git ls-remote --tags origin` and `npm view n8n-nodes-anysearch versions dist-tags --registry https://registry.npmjs.org/`. Bump with `npm version <version> --no-git-tag-version` if `package.json` is already published.
2. Describe the release in `CHANGELOG.md`, and update `README.md` if user-facing behavior changed.
3. Run `npm ci` (or clean `dist/`), `npm run build`, `npm test`, `npm run lint`, and real-n8n E2E checks.
4. Commit to `main`, push, and push the annotated tag `<version>` (no `v` prefix). GitHub Actions publishes to npm with provenance. Never push a tag without intending to publish.
5. Verify the GitHub Actions CI and Publish logs confirm `+ n8n-nodes-anysearch@<version>` and a Sigstore provenance URL.

## File map

| Path                                           | Purpose                                                                                                                                                |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `nodes/AnySearch/AnySearch.node.ts`            | Operations, REST requests, top-level validation, response envelope validation, and HTTP error mapping.                                                 |
| `credentials/AnySearchApi.credentials.ts`      | Optional API key credential and Bearer authentication.                                                                                                 |
| `test/contract.test.mjs`                       | Offline contract tests for pass-through, top-level validation, all HTTP error statuses, SSRF, Batch, credentials, and discovery.                       |
| `scripts/e2e.mjs`                              | Real-n8n end-to-end runner.                                                                                                                            |
| `test/e2e/workflow.mjs`                        | Node and workflow builders shared by both end-to-end scripts.                                                                                          |
| `test/e2e/fault-workflows.mjs`                 | Local fault server covering all HTTP status codes, structured 400/403/503 errors, timeouts, malformed responses, and privacy redaction.                |
| `test/e2e/fault-proxy.cjs`, `model-server.mjs` | Fault redirection for `api.anysearch.com` and the local AI Agent model stub.                                                                           |
| `test/e2e/http-trace.cjs`                      | HTTP wire tracer. It reads headers after the exchange, so late `Authorization` writes are seen, and reports node traffic to another host as `foreign`. |
