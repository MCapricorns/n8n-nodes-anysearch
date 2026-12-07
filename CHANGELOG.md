# Changelog

All notable changes to this project are documented in this file.

## 1.3.1 (2026-12-07)

### Internal

- Refactored `nodes/AnySearch/AnySearch.node.ts` without changing behavior (1095 → 947 lines). One session object now carries the n8n context, the node, and the item index. Shared helpers build the error diagnostics and check the response shape, and the node description is formatted more densely.
- Pass-through of `tag` and `params`, top-level REST validation, Extract URL and non-public address checks, credential handling, and error sanitization are unchanged. No vertical domain, tag, or parameter rule is hardcoded.
- Trimmed the offline contract tests (1287 → 1156 lines) and the end-to-end scripts (`scripts/e2e.mjs` 1112 → 993, `test/e2e/fault-workflows.mjs` 350 → 329). The node and workflow plumbing both scripts used now lives in `test/e2e/workflow.mjs`.

### Test harness

- `http-trace.cjs` read `Authorization` when the request object was created, before the node helper set its headers. It now reads the headers when the exchange ends, so the anonymous and authenticated assertions see what was really sent.
- `http-trace.cjs` reports node traffic to any other host as `foreign`, and the live runner fails when one appears. Such a request used to be silently unrecorded, so the REST-only assertion could not see it.
- `fault-proxy.cjs` also intercepts `http.request` and keeps the URL form, path, and headers when redirecting to the local fault server.
- Replaced the end-to-end `Server 400 Missing Departure` case. AnySearch now treats `travel.flight_status` `departure` as optional, so the case checks a missing `travel.flight` `date`, which still answers HTTP 400 `MISSING_REQUIRED_PARAMS`.
- Removed unused trace fields (`responseSummary`, `responseDigest`, `resultCount`, `contentLength`, `clientHeader`) and samples counter data no assertion read.

### Verification

- `npm run build`, `npm test` (82/82), and `npm run lint` (0 errors).
- Refactor equivalence: 3653 edge cases (parameters, responses, thrown errors, credentials, and error modes) produce the same output, error message, error context, and outgoing request on the previous and current builds.
- Contract test equivalence: 13 behavior mutations each fail the same set of tests on the previous and current suites.
- Real n8n 2.49.8 on Node.js 26.12.1:
  - Fault suite (`--faults`, no account or quota): 32/32 passed, privacy check passed.
  - Authenticated live suite: 30/30 workflow and wire assertions passed, 32/32 embedded fault checks passed, no node request reached another host, and every recorded request carried its status.
  - Anonymous smoke suite (`--capabilities --smoke-only`): 21/22 passed; the one failure is the known upstream HTTP 422 on public IPv6 Extract. A later run hit the upstream anonymous daily quota (HTTP 402) for the live checks while all wire assertions still passed.

## 1.3.0 (2026-12-01)

- Removed the bundled capability catalog and every local per-tag parameter rule. Vertical domains, tags, and parameters now come from `GET /v1/domains` and `GET /v1/sub-domains` at runtime.
- `tag` and `params` are sent to `POST /v1/search` exactly as entered, including empty strings such as `""`. The node validates only the top-level REST fields.
- HTTP 400 responses show the AnySearch message when it is safe, for example `Missing required params for tag '<tag>': <fields>.`, and a fixed message otherwise.
- Every documented HTTP status has a clear message. Errors keep `request_id`, `http_status`, `code`, and `error_code`; HTTP 402 keeps only the status and the request ID.
- Verification at release: 82 offline contract tests; real n8n 2.49.8 fault suite 32/32; authenticated live suite 30/30 with 32/32 embedded fault checks.

### Known upstream behavior

- Some vertical parameter problems come back as a generic `Parameter error. Follow the get_sub_domains parameter specification and retry with corrected parameters.` with no field names, for example `gaming.esports` without `region`. The node shows what AnySearch returns.
- `/v1/extract` answers HTTP 422 for the public IPv6 literal `https://[2606:4700:4700::1111]/help`, while `https://1.1.1.1/help` works.
- Upstream availability varies: several vertical tags intermittently return HTTP 503 `SERVICE_UNAVAILABLE`.

## 1.2.2 (2026-11-30)

- Last release with the bundled capability catalog, synced on 2026-11-30 (17 domains, 40 tags, 206 tag fields, 26 of them required).
- Rejected API keys with whitespace, control characters, or non-ASCII characters before any request.
- Blocked non-public IPv4 addresses inside NAT64 `64:ff9b::/96`, bare `local` hostnames, and port `0` in Extract URLs.
- Improved field descriptions for AI Agent tool use and upgraded the dev tooling.

## 1.2.1 (2026-11-30)

- Synced the bundled catalog and tightened several per-tag parameter checks.
- Upgraded the dev tooling and redesigned the README.

## 1.2.0 (2026-11-27)

- Replaced the transitional builds 1.1.3 to 1.1.11.
- Validated every vertical tag and parameter against the bundled catalog, while sending parameters as entered.
- Added parallel Batch Search, error routing with request ID and HTTP status, Extract checks for embedded credentials and non-public IP addresses, and capability discovery.

## 1.1.2 (2026-11-05)

- Verify REST-only requests and ensure saved Feedback steps cannot send requests in any n8n error mode.
- Rebuild before packing and consolidate REST request handling.
- Remove the duplicate smoke runner and catalog fixture tests; retain focused contracts and the live capability matrix.

## 1.1.1 (2026-11-04)

- Remove Feedback > Submit Score and the embedded MCP client to comply with n8n community node verification requirements; all remaining operations use the AnySearch REST API.
- Remove feedback from the live workflow runner and add regression coverage ensuring saved Feedback steps cannot send requests.
- Document migration to n8n's built-in MCP Client Tool for MCP-only operations.
- Stop tracking the docs directory and remove the README link to it.

## 1.1.0 (2026-11-04)

- Add parallel Batch Search and MCP score feedback with validated input and partial-failure output.
- Preserve request IDs and HTTP status while removing raw upstream error messages and credential-bearing bodies.
- Validate search, extraction, and capability responses; enforce search bounds, request timeouts, and redirect restrictions.
- Support n8n error-output routing with diagnostic fields and retain input pairing across searches and failures.
- Add a dark credential icon and document discovery, provider parameters, extraction limits, feedback, and Cloud availability.
- Add real n8n workflow, AI Agent, transport fault, and live capability acceptance coverage.
- Update development and release tooling.

## 1.0.0

- Reject malformed response envelopes and invalid result arrays instead of returning empty results.
- Surface selected credential read failures; allow blank keys and omit empty Bearer values.
- Assert smoke test outcomes, including authenticated routing, and run regression tests before publishing.
- Add offline regression coverage and exclude review assets from the npm package.

## 0.1.4 (2026-09-23)

- Use the fully-qualified Codex node identifier `n8n-nodes-anysearch.anySearch`.
- Replace the unsupported `AI` Codex category with `Utility`.

## 0.1.0 (2026-09-22)

- Initial release.
- AnySearch node with Search, Extract, and Capability resources.
- AnySearch API credential (optional — the API also allows anonymous access).
