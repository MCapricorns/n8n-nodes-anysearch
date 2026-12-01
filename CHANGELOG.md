# Changelog

All notable changes to this project will be documented in this file.

## 1.3.0 (2026-12-01)

### Pure API pass-through for vertical capabilities

- Remove the bundled static capability catalog (`nodes/AnySearch/catalog.json`) and all hardcoded vertical parameter validators (`capabilityParameters.ts`, `parameterRules.ts`, `domainParameterRules.ts`, `marketParameterRules.ts`, `researchParameterRules.ts`, `technicalParameterRules.ts`). Vertical domains, tags, and parameter definitions are now consumed purely via AnySearch's live discovery APIs (`GET /v1/domains` and `GET /v1/sub-domains`).
- Forward `tag` and `params` verbatim to `POST /v1/search` in both Search and Batch Search without hardcoded defaults, silent empty-string injection, or local blocking of newly added tags, fields, or parameter values (while preserving intentional empty strings such as `""` and enforcing top-level REST protocol validation).
- Remove the hardcoded Reddit origin URL patch in `AnySearch.node.ts`, the `travel.flight_status` hint from the `Tag Parameters` field description, static vertical catalog tables from `README.md`, and obsolete catalog-sync scripts/tests.

### Complete HTTP error handling

- Surface AnySearch HTTP `400` parameter validation errors dynamically without relying on a bundled catalog:
  - Render `MISSING_REQUIRED_PARAMS` (`Missing required params for tag '<tag>': <fields>.`) for any valid tag and field list while rejecting credential-like tokens.
  - Surface safe single-line server validation messages for `INVALID_REQUEST`, `PARAM_INVALID`, `INVALID_PARAMS`, and `MISSING_REQUIRED_PARAMS` (reading `message` with fallback to `error_message`), including `"Parameter error. Follow the get_sub_domains parameter specification and retry with corrected parameters."`.
  - Continue sanitizing reflected input on `INVALID_TAG`, `Invalid zone`, and `Invalid request body` responses.
- Add clear status messages and allowlisted public messages across all documented and standard HTTP error codes (`400`, `401`, `402`, `403`, `404`, `408`, `413`, `415`, `422`, `429`, `500`, `502`, `503`, `504`), including `Content-Type must be application/json.` (`415`), `Capabilities temporarily unavailable.` (`502`), and `Search is temporarily unavailable. Retry, or retry as a general search.` (`503`).
- Preserve `request_id`, `http_status`, business `code`, and `error_code` on all non-402 errors while strictly redacting HTTP `402` responses to `http_status` and `request_id` only.

### Verification

- Offline checks: Prettier, `npm run build` (clean `dist/nodes/AnySearch/` with no bundled catalog or rule files), `npm test` (82/82 passing), and `npm run lint` (0 errors).
- Real n8n 2.49.8 on Node.js 26.12.1 (zero node-side errors, zero secret leaks):
  - Fault suite (`--faults`, no account/quota): 32/32 passed, covering HTTP `400`, `401`, `402`, `403`, `404`, `408`, `413`, `415`, `422`, `429`, `500`, `502`, `503`, `504`, `302`, structured `400` (`MISSING_REQUIRED_PARAMS`, `INVALID_REQUEST`, `INVALID_TAG`), `403` (`access_temporarily_restricted`), `503` (`SERVICE_UNAVAILABLE`), business errors, malformed payloads, timeouts, unreadable credentials, Batch error routing, stop-on-failure, and removed Feedback handling.
  - Authenticated live suite (`npm run test:e2e`): 30/30 workflow and wire assertions plus 32/32 embedded fault checks passed (29 live REST requests), verifying dynamic `GET /v1/domains` and `GET /v1/sub-domains` discovery across all 17 live domains, verbatim pass-through of `tag` and `params` (including `departure: ""`), accurate server-side HTTP `400` reporting (`MISSING_REQUIRED_PARAMS`, `INVALID_REQUEST`, `INVALID_TAG`) in both Search and Batch Search, Extract formats/truncation/422, AI Agent tool execution, and item pairing.

## 1.2.2 (2026-11-30)

### Capability catalog

- Sync the bundled capability catalog with `GET /v1/sub-domains`, reviewed on 2026-11-30 (topology version 32, up from 30). The counts are unchanged: 17 domains, 40 capability tags, and 206 tag-specific fields, 26 of them required.
- Calibrate parameter validation against live endpoint behavior without adding defaults or rewriting inputs:
  - Allow empty string `""` for `travel.flight_status` `departure` (when the departure airport is unknown; omitting `departure` still fails the required check) and `environment.aqi` `location`.
  - Restrict numeric-only `environment.aqi` `location` inputs to a single ASCII-comma `lat,lng` pair, rejecting multi-coordinate lists, full-width comma coordinates, and trailing separators while preserving place names.
  - Remove the `security.vuln` check requiring `query` to match `params.value`.
  - Tighten `business.jobs` `salary_min` to non-negative integers and reject `finance.screen` `sort` when `type` is not `stock`.
  - Align `finance.calendar` (`date_type` scoped by market and `event_type`, US closed `date_range` capped at 90 inclusive days, case-insensitive `currency`), `finance.quote` (exempt CN market-wide `trading_activity`, `margin`, and `moneyflow` from required `symbol`), `finance.macro` (`period` accepts lookbacks such as `1y`, `2y`, `5y`, and `730d`), and `finance.news` (`date_range` accepts fractional seconds).
  - Allow spaces around commas in `finance.fundamental` `metric_ids`, `agriculture.stats` `year`, and `academic.citation` `filter`; allow 4-digit integer JSON numbers for single-year fields (`academic.citation`, `academic.dataset`, `academic.paper`, `agriculture.stats`, `business.trade`, `energy.*`, `ip.global`) and non-negative integer JSON numbers for `academic.paper` `min_citations`.
  - Align `gaming.esports` (case-insensitive `region`, `tier`, and `division`, Riot platform IDs `na1`/`euw1`/`eun1`/`jp1`/`br1`/`oc1`/`tr1`/`sg2`, and required `game_name` for `player`/`ranked`/`mastery`/`live_game` and `match_id` for `match_detail`), `gaming.store` (case-insensitive `language`), `resource.image` (case-insensitive `type`), `travel.flight` (allow `.` and Unicode combining marks in city names and case-insensitive `cabin_class`), `academic.citation` (case-insensitive `asc`/`desc` sort direction while retaining uppercase `X` ORCID check digit), `academic.paper` (`dx.doi.org` prefix and case-insensitive `sort`), and `academic.person` (accept lowercase `x` ORCID check digit).
  - Prioritize selector fields (`type`, `op`, `operation`, `market`, `event_type`) during validation so selector errors are reported before dependent field errors.

### Security and authentication

- Reject API keys containing whitespace, control characters, or non-ASCII characters in `AnySearchApi` before sending any HTTP request.
- Harden Extract pre-flight URL checks to block non-public IPv4 addresses embedded in NAT64 `64:ff9b::/96`, bare `local` hostnames, and explicit port `0`.
- Remove the doc-illustrative `'Extraction failed.'` entry from `publicErrorMessages` so HTTP 422 responses consistently map to the fixed extraction error message while retaining `http_status: 422`, `code`, `error_code`, and `request_id`.

### Tooling and cleanup

- Improve Search, Batch Search, Capability Tag, Tag Parameters, and Extract descriptions for n8n AI Agent tool use (general vs vertical routing, `Capability → Get Sub-Domains` discovery, REST field names, Extract format/50,000-character limits, and untrusted external content warning).
- Remove dead code (`scripts/sync-catalog.mjs`, `test/e2e/catalog-checks.mjs`, `test/acceptance.test.mjs`, and unused validation helpers), fix multi-year, single-year upper-bound, kebab/PascalCase, `dx.doi.org`, and case-insensitive esports/paper checks in `test/e2e/result-checks.mjs`, update stale raw GitHub smoke test URLs in `scripts/e2e.mjs` (`1.1.9` → `1.2.1`), and align `AGENTS.md` and GitHub workflow comments.

### Verification

- Offline checks: Prettier, strict TypeScript unused/unreachable checks, `npm run build`, `npm test` (151/151 passing), `npm run lint` (0 errors), and `npm run test:catalog` (17 domains, 40 tags, 206 fields, 26 required, 0 diffs at topology version 32).
- Real n8n 2.49.8 on Node.js 26.12.1 (zero node-side errors; every outgoing body matched the entered request, all 89 local rejections stopped before HTTP, and zero secret leaks):
  - Fault suite (`--faults`, no account/quota): 19/19 passed.
  - Anonymous smoke suite (`--capabilities --smoke-only`, no API key): 9/10 live requests returned HTTP 200 and 12/12 wire/auth/diagnostics assertions passed (sole failure: upstream HTTP 422 on public IPv6 Extract target).
  - Authenticated standard + AI Agent + focused suite: 44/45 workflows and 19/19 embedded faults passed (sole failure: transient upstream web fallback on focused `MU5137`, which passed in the catalog run).
  - Authenticated 200-case catalog matrix plus 40-case HTTP 503 replay: 150/200 passed (148 initial plus 2 recovered on replay), 37 persistent upstream HTTP 503, 10 upstream content mismatches, and 3 upstream HTTP 400 on verbatim catalog examples.

### Known upstream behavior

- Under topology version 32, `business.company` (`ChineseEnterprise`), `business.people` (`PeopleSearch`), and `business.trade` (`GlobalBilateralTrade`) returned HTTP 400 `INVALID_REQUEST` even with verbatim catalog examples, while `GlobalLEI`, `USFilings`, and `EmailLookup` returned HTTP 200.
- `/v1/extract` returned HTTP 422 `extract_failed` (`"Unable to extract content from the URL."`) on public IPv6 literal `https://[2606:4700:4700::1111]/help` (both anonymous and authenticated), while IPv4 `https://1.1.1.1/help` returned HTTP 200.
- `finance.macro` sub-domain and `period` parameter descriptions disagree; live endpoints accept lookbacks such as `1y`, `2y`, `5y`, and `730d`. `travel.flight` `return_date: ""` and `adults: 0` returned HTTP 503; `academic.citation` lowercase `x` ORCID returned HTTP 503 while uppercase `X` returned HTTP 200; and `/v1/sub-domains` returns HTTP 502 for unknown, empty, or comma-separated `domain` values.
- Ongoing upstream HTTP 503 `SERVICE_UNAVAILABLE` affected `academic.paper`, `academic.person`, `business.trade` (`USImportExport`), `finance.news` long-form sources, `finance.screen`, `legal.enforcement`, `legal.judicial`, `legal.legislation`, and parts of `social_media.social_media`, alongside ongoing content mismatches (`ip.global` applicant, LinkedIn, `x_media`, `legal.legislation` collections) and intermittent `travel.flight_status` fallback/503.

## 1.2.1 (2026-11-30)

### Capability catalog

- Sync the bundled capability catalog with `GET /v1/sub-domains`, reviewed on 2026-11-30 (topology version 30). The counts are unchanged: 17 domains, 40 capability tags, and 206 tag-specific fields, 26 of them required. Two descriptions changed.
- `environment.aqi` `location`: reject input over 120 characters or with control characters, which the description now states return `PARAM_INVALID`. Accept `、` and `和` as separators, and drop the three-location limit because extra names are now ignored instead of rejected. Invalid coordinates (including empty coordinate segments, out of range, elevation, a lone number, or a numeric-only list) are rejected.
- `resource.image` `type`: the values stay `asset` and `discover`. The description now states that `asset` searches stock libraries only and `discover` the open web only, without falling back to each other. No validation change.
- Tighten catalog parameter checks: enforce CN-only `market` for `finance.fundamental` `type=holder`, align `academic.citation` `op=metadata` identifier support with the catalog by excluding ORCID, validate exact DataCite labels and kebab-case forms for `academic.dataset` `resource_type`, and bound clock/offset values in datetime `date_range` inputs.

### Tooling and documentation

- Upgrade dev tooling (`@n8n/node-cli` 0.58.8, `release-it` 21.1.3, `prettier` 3.10.1, `eslint` 9.39.5), resolving the `basic-ftp` Dependabot alert via `proxy-agent` 8.0.3.
- Redesign `README.md` as a concise user-facing guide with npm installation instructions and package badges.

### Search, extract, and discovery contract

- Re-checked the request fields, authentication, and error statuses against the current `/v1/search`, `/v1/sub-domains`, `/v1/extract`, and authentication references. They match the node: no change.

### Verification

- Real n8n 2.49.8 on Node.js 26.12.1: the fault suite (19 cases), the authenticated suite with an AI Agent (42 workflows), and the capability matrix of 200 catalog requests plus the focused live and local rejection cases. All outgoing requests equaled the entered parameters, no local rejection reached HTTP, and every status was mapped as documented.
- Matrix results: 158 requests passed their checks, 42 returned HTTP 503, and 9 returned content that did not match the request. A replay of the 503 requests still returned 503 for 38 of them, and direct API calls without n8n returned the same 503 for `academic.paper`, `legal.judicial`, `finance.news`, and `finance.screen`.

### Known upstream behavior

- On 2026-11-30, `academic.paper`, `academic.person`, `business.trade`, `finance.news` long-form sources, `finance.screen`, `legal.enforcement`, `legal.judicial`, and part of `social_media.social_media` answered HTTP 503 `SERVICE_UNAVAILABLE` for most requests, also outside n8n.
- The `x_media`, `x_people`, and `x_lists` types of `social_media.social_media` returned results without the requested X media, profile, or list links. The LinkedIn types, `legal.legislation` collections, and the `ip.global` applicant filter still behave as recorded for 1.2.0.

## 1.2.0 (2026-11-27)

This release replaces the transitional builds 1.1.3 to 1.1.11.

### Capability catalog

- Sync the bundled capability catalog with `GET /v1/sub-domains`, reviewed on 2026-11-27: 17 domains, 40 capability tags, and 206 tag-specific fields, 26 of them required. `agriculture.fao` becomes `agriculture.stats` with a required `item`. `security.intel`, `security.noise`, and `security.scan` become `security.asset`, `security.malware`, and `security.threat_intel`. The catalog gains the tag `resource.video`, and `resource.image` gains a required `type`. `code.snippet` gains `regex`, `gaming.esports` gains `count`, and `gaming.store` gains `language` and `region`.
- Read required flags and descriptions together. `market` is now required by `finance.quote`, `finance.fundamental`, `finance.macro`, and `finance.screen`, and `type` by `resource.image`. `academic.citation` needs `id` for every operation except a metadata keyword search, and `academic.paper` accepts a DOI lookup as a bare DOI, a `doi:` prefix, or an `http(s)://doi.org/` URL. A request that misses a required field stops in n8n with the field name instead of reaching AnySearch.
- Reject fields and types that the catalog no longer defines: `cn_code`, `country`, the earlier citation and dataset fields, the flight `origin`, `destination`, and `type` fields, `type` in `travel.flight_status` and `environment.aqi`, and the `finance.news` types `flash` and `announcement`.
- Validate the current definitions: finance news types and long-form sources; calendar types, date types, event types, and exchanges; fundamental report bases, selections, metric IDs, and filing types; macro periods, measures, and tenors; quote operations, frequencies, adjustments, and NAV types; screen ranges, sorts, and snapshot dates; citation operations with the identifier that each one supports; DataCite resource types; agriculture domains and years; air quality locations; esports regions, tiers, divisions, queues, and Riot IDs; and threat-intel subject types.
- Enforce the conditions stated in field descriptions: market and type support, symbols for stock news, transcripts, and security-level quotes, report periods for report-end statements and transcripts, event types and exchanges for corporate actions and trading calendars, and the flight return date.
- Follow the documented DOI, ORCID, ISBN, ISSN, and OMID identifier standards, including check digits.
- Send parameters exactly as entered. The node adds no defaults and no longer supplies an empty flight status `departure`, an empty unused fundamental ticker, or the 90-day earnings calendar period.
- Drop limits that the catalog does not state: the CFR title range, publication year order, and effective date order.
- Compare the bundled catalog with the live directory on every push.

### Search and Batch Search

- Apply the same catalog validation in Search and Batch Search, and keep a single node version, `typeVersion: 1`.
- Require a Batch Search list of 1 to 5 query objects and validate each REST request before sending it. Reject unsupported `zone` and `format` values, and omit empty tag parameters.
- Repair the duplicated Reddit origin in comment URLs, and correct the finance quote parameter example in the node editor.

### Errors

- Route errors with their request ID, HTTP status, and batch index to the dedicated error output.
- Preserve the HTTP status, request ID, business code, and error code in n8n error output, also when a successful envelope contains malformed data. HTTP 402 keeps only the status and request ID.
- Show retry guidance for a temporary HTTP 403 access restriction, and name a missing catalog field that AnySearch reports with HTTP 400.

### Extract and discovery

- Reject embedded credentials and non-public IPv4 and IPv6 literal addresses in Extract before sending a request. Keep globally reachable addresses available.
- Reject a comma-separated domain value inside a Get Sub-Domains array, and continue to support saved workflows that use a single comma-separated string.

### Verification

- Run lint, unit tests, and the live catalog comparison on every push.
- Check the node in a real n8n instance: transport faults without an account, the authenticated workflow with an AI Agent, and a capability matrix of 200 requests that covers every catalog field and tag. The matrix compares each outgoing HTTP body with the entered request and checks returned records against the requested filters. 68 further requests with missing, malformed, or removed values are rejected by the node before any HTTP request. Evidence records request IDs, outgoing bodies, returned URLs and fields, and short response summaries; HTTP 402 keeps only the status and request ID.
- Known upstream behavior observed on 2026-11-27 with n8n 2.49.8 and Node.js 26.13.1:
  - Availability varies by provider and between runs. In the last matrix run, 32 of 199 requests returned HTTP 503 and two responses were cut off. HTTP 502 occurs for unknown discovery domains and HTTP 422 for some public Extract targets.
  - `agriculture.stats` returns HTTP 400 for a `partner` with an `element` when the FAOSTAT detailed trade matrix has no row for the combination, for example `partner: China`. `China, mainland` returns a record.
  - `gaming.esports` returns HTTP 400 when `player` has no `game_name` or `match_detail` has no `match_id`, although the catalog does not require them. The example match ID `KR_7482819248` does not exist and is answered with a `no_data` record.
  - `finance.news` type `long_form` returns the provider text without a URL. A source without articles answers with a coverage status.
  - `environment.aqi` returned HTTP 400 for two `lat,lng` pairs that a semicolon separates, while the same pairs separated by `and` are accepted.
  - The `linkedin_people`, `linkedin_jobs`, `linkedin_company`, and `linkedin_posts` types of `social_media.social_media` returned general web pages instead of LinkedIn pages.
  - `legal.legislation` returned congress.gov bills for the `CFR`, `FR`, and `USCODE` collections and for Canadian rules, and `ip.global` returned patents of other assignees for an `applicant` filter.
  - An `academic.person` lookup can return `AMBIGUOUS_IDENTITY`, and `reddit_comment` can return a parent thread instead of a comment link.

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
