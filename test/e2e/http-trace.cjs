// Records only test request parameters, header presence, and response diagnostics.
const fs = require('node:fs');
const zlib = require('node:zlib');

const CLIENT_HEADER = 'n8n-nodes-anysearch';
const ANYSEARCH_HOST = /^api\.anysearch\.com(?::443)?$/;
const maxBodyBytes = 4 * 1024 * 1024;

function safeRequestId(value) {
	return typeof value === 'string' && /^(?!as_sk_)[a-zA-Z0-9_-]{1,64}$/i.test(value)
		? value
		: undefined;
}

function readResponse(chunks, encoding) {
	let bytes = Buffer.concat(chunks);
	const options = { maxOutputLength: maxBodyBytes };
	if (encoding === 'gzip' || encoding === 'deflate') bytes = zlib.unzipSync(bytes, options);
	else if (encoding === 'br') bytes = zlib.brotliDecompressSync(bytes, options);
	return JSON.parse(bytes.toString());
}

function emit(evidence, wire = evidence) {
	fs.appendFileSync(process.env.ANYSEARCH_E2E_TRACE, JSON.stringify(evidence) + '\n');
	// The parent verifies the actual outgoing body in memory, including quota refusals.
	if (process.env.ANYSEARCH_E2E_TRACE_PIPE === '1')
		fs.writeFileSync(3, JSON.stringify(wire) + '\n');
}

for (const protocol of ['http', 'https']) {
	const transport = require('node:' + protocol);
	const original = transport.request;
	transport.request = function (...args) {
		const request = original.apply(this, args);
		const chunks = [];
		for (const method of ['write', 'end']) {
			const send = request[method];
			request[method] = function (chunk, ...rest) {
				if (typeof chunk === 'string' || Buffer.isBuffer(chunk)) chunks.push(Buffer.from(chunk));
				return send.call(this, chunk, ...rest);
			};
		}
		const record = {
			method: request.method,
			path: request.path.replace(/^https:\/\/api\.anysearch\.com(?::443)?(?=\/)/, ''),
			startedAt: Date.now(),
		};
		let written = false;
		// Headers can be set after the request object exists, so read them once the exchange is over.
		function write(response, bodyChunks = [], encoding) {
			if (written) return;
			written = true;
			const host = String(request.getHeader('host') || '');
			if (!ANYSEARCH_HOST.test(host)) {
				// Other n8n traffic is not recorded, but a node request to another host is a bug.
				if (request.getHeader('x-anysearch-client') === CLIENT_HEADER)
					emit({ foreign: true, method: request.method, host });
				return;
			}
			const authorization = request.getHeader('authorization');
			Object.assign(record, {
				authorizationPresent: Boolean(authorization),
				bearerPresent: /^Bearer\s+\S+$/i.test(String(authorization || '')),
				emptyBearer: /^Bearer\s*$/i.test(String(authorization || '')),
				fixtureBearer: authorization === 'Bearer synthetic_invalid_key',
				finishedAt: Date.now(),
			});
			try {
				record.body = JSON.parse(Buffer.concat(chunks).toString());
			} catch {}
			if (response) {
				record.status = response.statusCode;
				record.request_id = safeRequestId(response.headers['x-request-id']);
				try {
					const body = readResponse(bodyChunks, encoding);
					record.request_id = safeRequestId(body.request_id) ?? record.request_id;
					if (record.status !== 402) {
						if (Number.isInteger(body.code)) record.code = body.code;
						if (
							typeof body.error_code === 'string' &&
							/^(?!as_sk_)[a-z][a-z\d_-]{0,63}$/i.test(body.error_code)
						)
							record.error_code = body.error_code;
					}
				} catch {}
			}
			const { bearerPresent, emptyBearer, fixtureBearer, ...withoutAuthDetails } = record;
			emit(
				record.status === 402 ? { status: 402, request_id: record.request_id } : withoutAuthDetails,
				record,
			);
		}
		// Capture the encoding before the HTTP client decodes the stream and removes the header.
		request.prependListener('response', (response) => {
			const bodyChunks = [];
			let size = 0;
			response.on('data', (chunk) => {
				size += chunk.length;
				if (size <= maxBodyBytes) bodyChunks.push(chunk);
			});
			response.on('end', () => write(response, bodyChunks, response.headers['content-encoding']));
		});
		request.on('close', () => write());
		return request;
	};
}
