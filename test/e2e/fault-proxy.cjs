// Redirect only the isolated fault workflow's AnySearch transport to a local HTTP server.
const http = require('node:http');
const https = require('node:https');
const port = Number(process.env.ANYSEARCH_E2E_FAULT_PORT);

function redirect(original) {
	return function (input, ...rest) {
		const isUrl = typeof input === 'string' || input instanceof URL;
		const target = isUrl ? new URL(input) : input;
		if (target.hostname !== 'api.anysearch.com') return original.apply(this, [input, ...rest]);
		const options = isUrl && typeof rest[0] === 'object' ? rest[0] : isUrl ? {} : input;
		return http.request(
			{
				...options,
				...(isUrl ? { path: target.pathname + target.search } : {}),
				protocol: 'http:',
				hostname: '127.0.0.1',
				port,
				agent: false,
			},
			rest.find((argument) => typeof argument === 'function'),
		);
	};
}

https.request = redirect(https.request);
http.request = redirect(http.request);
