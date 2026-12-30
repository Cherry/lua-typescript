// The type checker, away from the page so that a long program does not freeze it.
// eslint-disable-next-line n/no-missing-import -- build-site.ts puts it there
import { tsc } from '/generated/tsrs/browser.js';

// the interpreter needs very little of the standard library, and the whole of it takes longer to load than a game
const LIBRARY = `
interface Array<T> { length: number; [index: number]: T }
interface ReadonlyArray<T> { readonly length: number; readonly [index: number]: T }
interface Boolean {} interface CallableFunction {} interface Error { message: string } interface Function {} interface IArguments {}
interface NewableFunction {} interface Number {} interface Object {} interface RegExp {} interface String {}
type Exclude<T, U> = T extends U ? never : T;
type Extract<T, U> = T extends U ? T : never;
type Record<Keys extends keyof any, T> = { [Key in Keys]: T };
type Uppercase<S extends string> = intrinsic;
type Lowercase<S extends string> = intrinsic;
`;
// the compiler only writes a type in an error, so this makes one
const SHOW = `
declare const value: { result: Result };
export const show: { result: { not: 'this' } } = value;
`;
const ARGUMENTS = [
	'--noLib',
	'--noEmit',
	'--strict',
	'--allowImportingTsExtensions',
	'--noErrorTruncation',
	'--extendedDiagnostics',
	'--module',
	'esnext',
	'--moduleResolution',
	'bundler',
	'--target',
	'esnext',
	'/lib.d.ts',
	'/main.ts',
];

const files = fetch('/generated/files.json').then(response => response.json());

function linesOf(diagnostics) {
	for (const { code, text } of diagnostics) {
		const type = /^Type '\{ result: (?<type>.*); \}' is not assignable to type '\{ result: \{ not: "this"; \}; \}'/s.exec(text)?.groups.type;
		if (type?.startsWith('"')) {
			return JSON.parse(type).split('\n');
		}
		if (type?.startsWith('{ "01": "')) {
			return Array.from(type.matchAll(/\d+"?: (?<line>"(?:[^"\\]|\\.)*")/g), ({ groups }) => JSON.parse(groups.line));
		}
		if (type) {
			return [type];
		}
		if (code === 2589) {
			return [`error TS${code}: ${text}`];
		}
	}
	return ['error: no result'];
}

async function evaluate(source) {
	const contents = { ...(await files), '/lib.d.ts': LIBRARY, '/main.ts': source + SHOW };
	const { stdout, diagnostics } = await tsc(ARGUMENTS, { files: contents, diagnostics: 'json' });
	const read = name => Number(new RegExp(String.raw`^${name}:\s+(?<value>[\d.]+)`, 'm').exec(stdout)?.groups.value);
	return {
		lines: linesOf(diagnostics),
		milliseconds: read('Total time') * 1000,
		instantiations: read('Instantiations'),
	};
}

addEventListener('message', async ({ data: { id, source } }) => {
	try {
		postMessage({ id, ...(await evaluate(source)) });
	} catch (error) {
		postMessage({ id, lines: [`error: ${error.message}`], milliseconds: 0, instantiations: 0 });
	}
});
