// Shared workflow plumbing for the real-n8n end-to-end scripts.
export function startNode() {
	return {
		id: 'start',
		name: 'Start',
		type: 'n8n-nodes-base.manualTrigger',
		typeVersion: 1,
		position: [0, 0],
		parameters: {},
	};
}

export function anySearchNode(
	name,
	position,
	parameters,
	credential,
	onError = 'continueRegularOutput',
) {
	return {
		id: name,
		name,
		type: 'n8n-nodes-anysearch.anySearch',
		typeVersion: 1,
		position,
		parameters,
		onError,
		...(credential ? { credentials: { anySearchApi: { id: credential, name: credential } } } : {}),
	};
}

export function workflowNode(id, name, type, typeVersion, position, parameters, extra = {}) {
	return { id, name, type, typeVersion, position, parameters, ...extra };
}

export function buildWorkflow(id, name, nodes, connections) {
	return { id, name, active: false, nodes, connections, settings: { executionOrder: 'v1' } };
}
