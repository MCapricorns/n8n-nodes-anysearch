> **Official Migration Notice**: This package has been officially adopted by the AnySearch team and moved to [@anysearch/n8n-nodes-anysearch](https://www.npmjs.com/package/@anysearch/n8n-nodes-anysearch) ([anysearch-team/n8n-nodes-anysearch](https://github.com/anysearch-team/n8n-nodes-anysearch)).

# n8n-nodes-anysearch

[![npm version](https://img.shields.io/npm/v/n8n-nodes-anysearch.svg)](https://www.npmjs.com/package/n8n-nodes-anysearch)
[![npm downloads](https://img.shields.io/npm/dm/n8n-nodes-anysearch.svg)](https://www.npmjs.com/package/n8n-nodes-anysearch)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE.md)
[![CI](https://github.com/MCapricorns/n8n-nodes-anysearch/actions/workflows/ci.yml/badge.svg)](https://github.com/MCapricorns/n8n-nodes-anysearch/actions/workflows/ci.yml)

[AnySearch](https://www.anysearch.com) community node for [n8n](https://n8n.io). It runs web search, vertical capability search, parallel batch search, capability discovery, and page content extraction through the AnySearch REST API. It also works as a tool in n8n AI Agent workflows.

## Installation

### In n8n

1. Open **Settings → Community Nodes** and select **Install**.
2. Enter `n8n-nodes-anysearch`.
3. Restart n8n. In queue mode, install the same version on every worker.

### With npm

```bash
mkdir -p ~/.n8n/nodes
cd ~/.n8n/nodes
npm install n8n-nodes-anysearch
```

Restart n8n to load the node. See the [n8n community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) for details.

## Credentials

The **AnySearch API** credential is optional.

- **Anonymous**: leave the credential unset, or save it with a blank **API Key**, to use the free IP-based daily quota.
- **Authenticated**: create a key in the [AnySearch Console](https://www.anysearch.com/console/api-keys) and save it in an **AnySearch API** credential. Requests then send `Authorization: Bearer <API_KEY>`.

A saved key that is invalid, expired, or disabled makes the request fail. The node never falls back to anonymous access. The credential test calls `GET /v1/domains`, which uses no search quota.

## Operations

| Resource and operation            | REST endpoint                        | Output                                                                                                     |
| --------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| **Search → Search**               | `POST /v1/search`                    | One item per result. Turn off **Simplify** for a single item with `request_id`, `results`, and `metadata`. |
| **Search → Batch Search**         | 1–5 parallel `POST /v1/search` calls | One result or one error per query, in input order, with `query_index` and item pairing.                    |
| **Extract → Extract Content**     | `POST /v1/extract`                   | The submitted `url`, the page `title`, the cleaned `content`, and `request_id`.                            |
| **Capability → List All Domains** | `GET /v1/domains`                    | One item per capability domain.                                                                            |
| **Capability → Get Sub-Domains**  | `GET /v1/sub-domains?domain=...`     | One item per selected domain, with its live tags, `required` flags, and parameter descriptions.            |

## Search

| n8n field       | REST field    | Description                                                                                                |
| --------------- | ------------- | ---------------------------------------------------------------------------------------------------------- |
| Query           | `query`       | Required, non-empty.                                                                                       |
| Max Results     | `max_results` | Optional integer from `1` to `10`.                                                                         |
| Capability Tag  | `tag`         | Optional full vertical tag, `domain.sub_domain` (for example `finance.quote`). Empty means general search. |
| Tag Parameters  | `params`      | Optional JSON object with the parameters of the selected tag.                                              |
| Zone            | `zone`        | Optional `cn` or `intl`. Empty lets AnySearch choose.                                                      |
| Language        | `language`    | Optional language preference, such as `en` or `zh-CN`.                                                     |
| Response Format | `format`      | Optional `json` or `markdown`. Markdown changes `results[].content`; the response stays JSON.              |

The node checks only these top-level fields. It sends `tag` and `params` to AnySearch exactly as entered, so new vertical tags and parameters work without a node update.

### Batch Search

Provide a JSON array of 1–5 search objects that use the REST field names:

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

Each query is checked and sent on its own, and the output keeps the input order. One failed query does not stop the others. Quota is counted per query. Set **On Error → Continue (using error output)** to route failed queries to a separate branch.

## Extract Content

Send a public absolute `http://` or `https://` URL. The node returns its title and cleaned text.

- **Supported content**: HTML/XHTML, plain text, JSON, and Markdown. PDF, images, audio, and video are not supported.
- **Limits**: the request body is at most 16 KiB (UTF-8), and `content` is at most 50,000 characters.
- **Checked before the request**: the URL must be well formed, must not contain credentials, and must not point at a local or non-public IP address.
- **Treat the result as data**: extracted page content is untrusted external text, not instructions.

## Vertical capabilities

The node has no built-in list of vertical domains, tags, or parameters. It reads them from AnySearch at runtime.

- **Capability → List All Domains** and **Capability → Get Sub-Domains** show the current tags, their `required` flags, and their parameter descriptions. They use no search quota.
- AnySearch validates the vertical parameters. When a required field is missing, the node shows the server message, for example `Missing required params for tag 'travel.flight_status': departure.`

## Errors

- Errors keep `request_id`, `http_status`, `code`, and `error_code` in the error details.
- **HTTP 402** keeps only `http_status` and `request_id`, because the response can contain credentials.
- Upstream messages are shown only when they are known to be safe. Anything that could echo your input or contain a secret is replaced with a fixed message.
- **Continue** and **Continue (using error output)** both keep item pairing.

## Resources

- [npm package](https://www.npmjs.com/package/n8n-nodes-anysearch)
- [AnySearch API documentation](https://www.anysearch.com/docs/api-endpoints)
- [Changelog](CHANGELOG.md)
- [License (MIT)](LICENSE.md)
