/** Makes `.lua` files modules with their source as a literal type, for TypeScript 7.1. The compiler starts this and talks to it with JSON-RPC. */
import { Buffer } from 'node:buffer';
import process from 'node:process';

type Request = { id: number | string; method: string; params: { content: string; }; };

// without this, going to the definition of an import would not open the file
const NAME_TO_START_OF_FILE = ['declare const '.length, 'source'.length, 0, 0, 1];

function transform(content: string): object {
	return {
		text: `declare const source: ${JSON.stringify(content)};\nexport default source;\n`,
		extension: '.ts',
		mappings: [NAME_TO_START_OF_FILE],
	};
}

function answer({ method, params }: Request): object | null {
	switch (method) {
		case 'initialize': {
			return { positionEncoding: 'utf-16', diagnosticSource: 'lua-typescript' };
		}
		case 'openProject': {
			return {};
		}
		case 'transform': {
			return transform(params.content);
		}
		default: {
			return null;
		}
	}
}

const SEPARATOR = '\r\n\r\n';
let received = Buffer.alloc(0);

/** Takes one message out of what was received, when all of it is there. */
function nextRequest(): Request | undefined {
	const header = received.indexOf(SEPARATOR);
	if (header === -1) {
		return undefined;
	}
	const length = Number(/content-length: *(?<length>\d+)/i.exec(received.toString('latin1', 0, header))?.groups?.length);
	const start = header + SEPARATOR.length;
	if (received.length < start + length) {
		return undefined;
	}
	const request = JSON.parse(received.toString('utf8', start, start + length)) as Request;
	received = received.subarray(start + length);
	return request;
}

process.stdin.on('data', (chunk: Buffer) => {
	received = Buffer.concat([received, chunk]);
	for (let request = nextRequest(); request; request = nextRequest()) {
		const response = JSON.stringify({ jsonrpc: '2.0', id: request.id, result: answer(request) });
		process.stdout.write(`Content-Length: ${Buffer.byteLength(response)}${SEPARATOR}${response}`);
	}
});
