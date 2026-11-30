# n8n-nodes-anysearch

[![npm version](https://img.shields.io/npm/v/n8n-nodes-anysearch.svg)](https://www.npmjs.com/package/n8n-nodes-anysearch)
[![npm downloads](https://img.shields.io/npm/dm/n8n-nodes-anysearch.svg)](https://www.npmjs.com/package/n8n-nodes-anysearch)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE.md)
[![CI](https://github.com/MCapricorns/n8n-nodes-anysearch/actions/workflows/ci.yml/badge.svg)](https://github.com/MCapricorns/n8n-nodes-anysearch/actions/workflows/ci.yml)

[AnySearch](https://www.anysearch.com) community node for [n8n](https://n8n.io) — unified web search, vertical capability search across 17 domains, parallel batch search, capability discovery, and clean web content extraction. Also usable as a tool in n8n AI Agent workflows.

## Installation

### In n8n (Recommended)

1. Open **Settings → Community Nodes** in your self-hosted n8n instance.
2. Select **Install** and enter `n8n-nodes-anysearch`.
3. Restart n8n after installation. In queue mode, install the same version on every worker.

### Via npm

Install from [npm](https://www.npmjs.com/package/n8n-nodes-anysearch) inside your n8n community packages directory:

```bash
mkdir -p ~/.n8n/nodes
cd ~/.n8n/nodes
npm install n8n-nodes-anysearch
```

Restart n8n to load the node. On n8n Cloud, check the nodes panel for availability via the verified community nodes program. See the [n8n community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) for details.

## Credentials

The **AnySearch API** credential is optional:

- **Anonymous mode**: Leave the credential unset, or save it with a blank **API Key**, to use the free IP-based daily quota.
- **Authenticated mode**: Create a key in the [AnySearch Console](https://www.anysearch.com/console/api-keys) and save it in an **AnySearch API** credential. Requests send `Authorization: Bearer <API_KEY>`.

Invalid, expired, or disabled API keys are rejected by AnySearch (no silent fallback to anonymous access). The built-in credential test checks `GET /v1/domains` and consumes no search quota.

## Operations

| Resource & Operation              | REST Endpoint                        | Output                                                                                                           |
| --------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| **Search → Search**               | `POST /v1/search`                    | One item per result. Turn off **Simplify** for a single item containing `request_id`, `results`, and `metadata`. |
| **Search → Batch Search**         | 1–5 parallel `POST /v1/search` calls | One result or error per query in input order, preserving `query_index` and item pairing.                         |
| **Extract → Extract Content**     | `POST /v1/extract`                   | Submitted `url`, extracted `title`, cleaned `content`, and `request_id`.                                         |
| **Capability → List All Domains** | `GET /v1/domains`                    | One item per capability domain with its sub-domain count.                                                        |
| **Capability → Get Sub-Domains**  | `GET /v1/sub-domains?domain=...`     | One item per selected domain with tags and live parameter definitions.                                           |

## Search

### Parameters

| n8n Field       | REST Field    | Description                                                                                         |
| --------------- | ------------- | --------------------------------------------------------------------------------------------------- |
| Query           | `query`       | Required non-empty search query.                                                                    |
| Max Results     | `max_results` | Optional integer from `1` to `10` (API default: `10`).                                              |
| Capability Tag  | `tag`         | Optional full vertical tag (`domain.sub_domain`, e.g. `finance.quote`). Omit for general search.    |
| Tag Parameters  | `params`      | Optional JSON object containing parameters defined for the selected tag.                            |
| Zone            | `zone`        | Optional region preference: `cn` or `intl`. Leave unset for automatic routing.                      |
| Language        | `language`    | Optional language preference, such as `en` or `zh-CN`.                                              |
| Response Format | `format`      | Optional `json` or `markdown`. Markdown formats `results[].content`; the outer response stays JSON. |

### Batch Search

Provide a JSON array of 1–5 search objects using the REST field names:

```json
[
	{ "query": "n8n workflow automation", "max_results": 2 },
	{
		"query": "React useEffect cleanup",
		"tag": "code.doc",
		"params": { "library": "react" },
		"max_results": 2
	}
]
```

Quota is metered per query. Each query is validated independently, preserves input order, and isolates failures. Use **On Error → Continue (using error output)** to route failed queries to a dedicated error branch.

## Extract Content

Submit a public absolute `http://` or `https://` URL to extract its title and cleaned text:

- **Supported content**: HTML/XHTML, plain text, JSON, and Markdown. Binary files (PDF, images, audio, video) are not supported.
- **Limits**: Request body up to **16 KiB** (UTF-8); returned `content` up to **50,000 Unicode characters**; 30-second server processing budget.
- **Pre-flight validation**: Rejects malformed URLs, embedded credentials, non-public/local literal IP addresses, and oversized payloads before sending any HTTP request.

## Capability Catalog

Vertical searches validate `tag` and `params` locally against the bundled AnySearch capability catalog (topology version `32`: **17 domains**, **40 tags**, **206 parameters**, **26 required**):

- Unknown tags, unsupported fields, missing required fields, malformed values, and unmet parameter conditions are rejected locally before sending any request.
- Validated parameters are sent exactly as entered — no silent defaults or value rewriting.
- Use **Capability → Get Sub-Domains** (`GET /v1/sub-domains`) anytime to inspect live capability tags, required flags, and parameter descriptions without consuming search quota.

### Domains & Tags

| Domain         | Capability Tags                                               |
| -------------- | ------------------------------------------------------------- |
| `academic`     | `citation`, `dataset`, `paper`, `person`                      |
| `agriculture`  | `stats`                                                       |
| `business`     | `company`, `jobs`, `people`, `trade`                          |
| `code`         | `doc`, `snippet`                                              |
| `energy`       | `electricity`, `production`                                   |
| `environment`  | `aqi`                                                         |
| `film`         | `torrent`                                                     |
| `finance`      | `calendar`, `fundamental`, `macro`, `news`, `quote`, `screen` |
| `gaming`       | `esports`, `store`                                            |
| `general`      | `general`                                                     |
| `health`       | `drug`, `stats`, `trial`                                      |
| `ip`           | `global`                                                      |
| `legal`        | `enforcement`, `judicial`, `legislation`                      |
| `resource`     | `image`, `video`                                              |
| `security`     | `asset`, `malware`, `threat_intel`, `vuln`                    |
| `social_media` | `social_media`                                                |
| `travel`       | `flight`, `flight_status`                                     |

### Required Tag Parameters

Tags not listed below have no required fields (check descriptions via **Get Sub-Domains** for conditional requirements).

| Capability Tag          | Required Parameters            |
| ----------------------- | ------------------------------ |
| `agriculture.stats`     | `item`                         |
| `code.doc`              | `library`                      |
| `finance.calendar`      | `type`                         |
| `finance.fundamental`   | `market`, `symbol`, `type`     |
| `finance.macro`         | `market`, `type`               |
| `finance.news`          | `type`                         |
| `finance.quote`         | `market`, `type`               |
| `finance.screen`        | `market`, `type`               |
| `gaming.esports`        | `type`                         |
| `health.drug`           | `type`                         |
| `resource.image`        | `type`                         |
| `security.asset`        | `target`                       |
| `security.malware`      | `ioc`                          |
| `security.threat_intel` | `target`                       |
| `security.vuln`         | `type`, `value`                |
| `travel.flight`         | `arrival`, `date`, `departure` |
| `travel.flight_status`  | `departure`, `flight_number`   |

## Error Handling

- API and validation errors preserve `request_id`, `http_status`, `code`, and `error_code` in error details.
- **HTTP 402** responses redact sensitive payloads and retain only `http_status` and `request_id`.
- Supports n8n **Continue (using error output)** and **Continue** modes with full item pairing.

## Resources

- [npm Package](https://www.npmjs.com/package/n8n-nodes-anysearch)
- [AnySearch API Documentation](https://www.anysearch.com/docs/api-endpoints)
- [Changelog](CHANGELOG.md)
- [License (MIT)](LICENSE.md)
