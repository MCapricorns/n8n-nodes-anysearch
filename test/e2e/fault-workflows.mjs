import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const expectedStatusMessages = {
	400: 'AnySearch rejected the parameters. Check the query, URL, and capability definitions.',
	401: 'AnySearch authentication was rejected. Check the selected API key.',
	402: 'AnySearch quota exhausted. Check your account quota or configure an API key at https://www.anysearch.com.',
	403: 'AnySearch access was denied. Check the account status and API key permissions.',
	404: 'AnySearch endpoint or resource was not found.',
	408: 'AnySearch request timed out. Retry later.',
	413: 'AnySearch rejected the request because the payload is too large.',
	415: 'AnySearch requires a JSON request body.',
	422: 'AnySearch could not extract this page. Check that the URL contains publicly accessible supported text.',
	429: 'AnySearch rate limit exceeded. Wait before retrying or reduce concurrent requests.',
	500: 'AnySearch encountered an internal server error. Retry later.',
	502: 'AnySearch is temporarily unavailable. Retry later.',
	503: 'AnySearch is temporarily unavailable. Retry later.',
	504: 'AnySearch gateway timed out. Retry later.',
	302: 'AnySearch returned HTTP 302.',
};

const structuredScenarios = {
	'http-400-missing': {
		status: 400,
		error_code: 'MISSING_REQUIRED_PARAMS',
		message: "Missing required params for tag 'future.cap': flight_number, date.",
		expected: "Missing required params for tag 'future.cap': flight_number, date.",
	},
	'http-400-invalid': {
		status: 400,
		error_code: 'INVALID_REQUEST',
		message:
			'Parameter error. Follow the get_sub_domains parameter specification and retry with corrected parameters.',
		expected:
			'Parameter error. Follow the get_sub_domains parameter specification and retry with corrected parameters.',
	},
	'http-400-tag': {
		status: 400,
		error_code: 'INVALID_TAG',
		message: 'Invalid tag: SYNTHETIC_SECRET_TAG.',
		expected: 'Invalid capability tag.',
	},
	'http-403-restricted': {
		status: 403,
		error_code: 'access_temporarily_restricted',
		message: 'Access is temporarily restricted. Please retry after the restriction expires.',
		expected: 'AnySearch access is temporarily restricted. Retry after the restriction expires.',
	},
	'http-503-search': {
		status: 503,
		error_code: 'SERVICE_UNAVAILABLE',
		message: 'Search is temporarily unavailable. Retry, or retry as a general search.',
		expected: 'Search is temporarily unavailable. Retry, or retry as a general search.',
	},
};

export async function runFaultWorkflows({
	invoke,
	executionFrom,
	root,
	work,
	output,
	redact,
	apiKey,
}) {
	const privateValues = [
		'PRIVATE_UPSTREAM_KEY',
		'PRIVATE_UPSTREAM_PASSWORD',
		'SYNTHETIC_SECRET_TAG',
		apiKey,
	].filter(Boolean);
	const requests = [];
	const server = createServer(async (request, response) => {
		const chunks = [];
		for await (const chunk of request) chunks.push(chunk);
		const body = JSON.parse(Buffer.concat(chunks).toString());
		const scenario =
			body.query || (body.url ? new URL(body.url).pathname.slice(1) : 'unexpected-request');
		requests.push(
			scenario === 'http-402'
				? { status: 402, request_id: 'fault-http-402' }
				: {
						scenario,
						path: request.url,
						authorizationPresent: Boolean(request.headers.authorization),
					},
		);
		if (scenario === 'timeout') return;
		const structured = structuredScenarios[scenario];
		const statusMatch = /^http-(\d{3})$/.exec(scenario);
		const status = structured ? structured.status : statusMatch ? Number(statusMatch[1]) : 200;
		response.writeHead(status, {
			'content-type': 'application/json',
			'x-request-id': 'fault-' + scenario,
			...(status === 302 ? { location: 'https://example.com/never-follow' } : {}),
		});
		if (scenario === 'invalid-json') return response.end('invalid JSON');
		const envelope = {
			code: 0,
			request_id: 'fault-' + scenario,
			data: { results: [{ title: 'Fixture', url: 'https://example.com' }] },
		};
		if (structured) {
			Object.assign(envelope, {
				code: -1,
				error_code: structured.error_code,
				message: structured.message,
			});
		} else if (status !== 200 || scenario === 'business') {
			Object.assign(envelope, {
				code: -1,
				error_code: 'fixture_failure',
				message: 'api_key=PRIVATE_UPSTREAM_KEY password=PRIVATE_UPSTREAM_PASSWORD',
			});
		}
		if (scenario === 'business')
			envelope.message = 'Your new password is PRIVATE_UPSTREAM_PASSWORD';
		if (scenario === 'invalid-results') envelope.data.results = [{}];
		if (scenario === 'empty-results') envelope.data.results = [];
		if (scenario === 'invalid-content') envelope.data = { url: body.url, title: '', content: null };
		response.end(JSON.stringify(envelope));
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	const extraEnv = {
		NODE_OPTIONS: '--require=' + path.join(root, 'test/e2e/fault-proxy.cjs'),
		ANYSEARCH_E2E_FAULT_PORT: String(server.address().port),
		HTTP_PROXY: undefined,
		HTTPS_PROXY: undefined,
		http_proxy: undefined,
		https_proxy: undefined,
	};
	const tests = [];
	const nodes = [
		{
			id: 'start',
			name: 'Start',
			type: 'n8n-nodes-base.manualTrigger',
			typeVersion: 1,
			position: [0, 0],
			parameters: {},
		},
	];
	const connections = { Start: { main: [[]] } };
	const statusCodes = [400, 401, 402, 403, 404, 408, 413, 415, 422, 429, 500, 502, 503, 504, 302];
	const cases = [
		...statusCodes.map((status) => 'http-' + status),
		...Object.keys(structuredScenarios),
		'business',
		'invalid-results',
		'invalid-content',
		'invalid-json',
		'timeout',
		'unreadable',
		'empty-results',
	];
	for (const [index, scenario] of cases.entries()) {
		const errorOutput = scenario === 'http-429';
		nodes.push({
			id: scenario,
			name: scenario,
			type: 'n8n-nodes-anysearch.anySearch',
			typeVersion: 1,
			position: [400, index * 100],
			parameters:
				scenario === 'invalid-content'
					? {
							resource: 'extract',
							operation: 'extract',
							url: 'https://example.com/invalid-content',
						}
					: {
							resource: 'search',
							operation: 'search',
							query: scenario,
							options: { maxResults: 1, simplify: scenario !== 'empty-results' },
						},
			credentials: {
				anySearchApi: {
					id: scenario === 'unreadable' ? 'unreadable' : 'invalid',
					name: scenario === 'unreadable' ? 'unreadable' : 'invalid',
				},
			},
			onError: errorOutput ? 'continueErrorOutput' : 'continueRegularOutput',
		});
		connections.Start.main[0].push({ node: scenario, type: 'main', index: 0 });
	}
	nodes.push({
		id: 'batch-errors',
		name: 'Batch Error Output',
		type: 'n8n-nodes-anysearch.anySearch',
		typeVersion: 1,
		position: [800, 0],
		parameters: {
			resource: 'search',
			operation: 'batchSearch',
			queries: JSON.stringify([{ query: 'empty-results' }, { query: 'http-429' }]),
		},
		credentials: { anySearchApi: { id: 'invalid', name: 'invalid' } },
		onError: 'continueErrorOutput',
	});
	connections.Start.main[0].push({ node: 'Batch Error Output', type: 'main', index: 0 });
	const workflow = {
		id: 'AnySearchFaults01',
		name: 'AnySearch transport faults',
		active: false,
		nodes,
		connections,
		settings: { executionOrder: 'v1' },
	};
	async function executeWorkflow(workflow) {
		const filename = path.join(work, workflow.id + '.json');
		await fs.writeFile(filename, JSON.stringify(workflow));
		await fs.writeFile(path.join(output, workflow.id + '.json'), JSON.stringify(workflow, null, 2));
		const imported = await invoke(['import:workflow', '--input=' + filename]);
		assert.equal(imported.code, 0, 'Fault workflow import failed');
		const execution = await invoke(['execute', '--id=' + workflow.id, '--rawOutput'], extraEnv);
		const data = executionFrom(execution.stdout);
		const serialized = JSON.stringify(data);
		assert(
			privateValues.every((value) => !serialized.includes(value)),
			'Secret appeared in n8n execution data',
		);
		return data;
	}
	try {
		const data = await executeWorkflow(workflow);
		assert.equal(data.status, 'success');
		for (const scenario of cases) {
			const record = { name: scenario };
			try {
				const run = data.data.resultData.runData[scenario]?.at(-1);
				const channel = scenario === 'http-429' ? 1 : 0;
				const item = run?.data?.main[channel]?.[0];
				const structured = structuredScenarios[scenario];
				const statusMatch = /^http-(\d{3})$/.exec(scenario);
				if (scenario === 'empty-results') {
					assert.deepEqual(item?.json.results, []);
					assert.equal(item.json.request_id, 'fault-empty-results');
				} else assert(item?.json.error, 'Missing error output');
				if (structured) {
					assert.equal(item.json.error, structured.expected);
					assert.equal(item.json.details.http_status, structured.status);
					assert.equal(item.json.details.request_id, 'fault-' + scenario);
					assert.equal(item.json.details.code, -1);
					assert.equal(item.json.details.error_code, structured.error_code);
				} else if (statusMatch) {
					const status = Number(statusMatch[1]);
					assert.equal(item.json.error, expectedStatusMessages[status]);
					assert.equal(item.json.details.http_status, status);
					assert.equal(item.json.details.request_id, 'fault-' + scenario);
					if (status === 402) {
						assert(
							Object.keys(item.json.details).length === 2,
							'Extra fields in HTTP 402 diagnostics',
						);
					} else {
						assert.equal(item.json.details.code, -1);
						assert.equal(item.json.details.error_code, 'fixture_failure');
					}
				} else if (scenario === 'business') {
					assert.equal(item.json.details.code, -1);
					assert.equal(item.json.details.error_code, 'fixture_failure');
				}
				if (scenario === 'http-429') assert.equal(run.data.main[0].length, 0);
				if (scenario === 'timeout') assert.match(item.json.error, /timeout|timed out|aborted/i);
				if (scenario === 'unreadable')
					assert(!requests.some((request) => request.scenario === scenario));
				record.passed = true;
				if (scenario === 'http-402')
					record.details = { http_status: 402, request_id: item.json.details.request_id };
				else {
					record.error = item.json.error;
					if (item.json.details?.http_status) record.details = item.json.details;
				}
			} catch (error) {
				record.passed = false;
				record.failure = redact(error.message);
			}
			tests.push(record);
		}
		const batch = data.data.resultData.runData['Batch Error Output'].at(-1).data.main;
		assert.equal(batch[0].length, 1);
		assert.deepEqual(batch[0][0].json.results, []);
		assert.equal(batch[0][0].json.query_index, 0);
		assert.equal(batch[1].length, 1);
		assert.equal(batch[1][0].json.details.http_status, 429);
		assert.equal(batch[1][0].json.details.code, -1);
		assert.equal(batch[1][0].json.details.error_code, 'fixture_failure');
		assert.equal(batch[1][0].json.details.request_id, 'fault-http-429');
		assert.equal(batch[1][0].json.details.query_index, 1);
		tests.push({ name: 'batch-error-output', passed: true });
		const failing = {
			...workflow,
			id: 'AnySearchStops001',
			name: 'AnySearch stop on failure',
			nodes: [
				nodes[0],
				{ ...nodes.find((node) => node.name === 'http-402'), onError: 'stopWorkflow' },
			],
			connections: { Start: { main: [[{ node: 'http-402', type: 'main', index: 0 }]] } },
		};
		const stopped = await executeWorkflow(failing);
		assert.equal(stopped.status, 'error');
		assert.equal(stopped.data.resultData.error.context.http_status, 402);
		assert.equal(stopped.data.resultData.error.context.request_id, 'fault-http-402');
		assert(!Object.hasOwn(stopped.data.resultData.error.context, 'code'));
		assert(!Object.hasOwn(stopped.data.resultData.error.context, 'error_code'));
		tests.push({ name: 'stop-on-failure', passed: true });
		for (const onError of ['continueRegularOutput', 'continueErrorOutput', 'stopWorkflow']) {
			const feedback = {
				id: 'feedback',
				name: 'Removed Feedback',
				type: 'n8n-nodes-anysearch.anySearch',
				typeVersion: 1,
				position: [400, 0],
				parameters: {
					resource: 'feedback',
					operation: 'score',
					feedbacks: [{ request_id: 'reviewed-id', score: 4 }],
				},
				credentials: { anySearchApi: { id: 'invalid', name: 'invalid' } },
				onError,
			};
			const before = requests.length;
			const result = await executeWorkflow({
				...workflow,
				id: 'Feedback' + onError,
				name: 'Removed Feedback ' + onError,
				nodes: [nodes[0], feedback],
				connections: { Start: { main: [[{ node: feedback.name, type: 'main', index: 0 }]] } },
			});
			assert.equal(requests.length, before, 'Removed Feedback sent an HTTP request');
			if (onError === 'stopWorkflow') {
				assert.equal(result.status, 'error');
				assert.equal(result.data.resultData.error.node.name, feedback.name);
			} else {
				assert.equal(result.status, 'success');
				const channel = onError === 'continueErrorOutput' ? 1 : 0;
				const run = result.data.resultData.runData[feedback.name].at(-1);
				assert(run.data.main[channel][0].json.error);
			}
			tests.push({ name: 'removed-feedback-' + onError, passed: true, requestCount: 0 });
		}
		assert.equal(requests.filter((request) => request.status === 402).length, 2);
		assert.equal(requests.filter((request) => request.scenario === 'http-429').length, 2);
		return { passed: tests.every((test) => test.passed), tests, requests, privacyPassed: true };
	} finally {
		server.closeAllConnections();
		await new Promise((resolve) => server.close(resolve));
	}
}
