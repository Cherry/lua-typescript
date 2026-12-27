/** Runs Lua programs in the type checkers that are installed, and reads the results out of their error messages. */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');

export const compilers = {
	'tsc 6': 'node_modules/typescript/bin/tsc',
	'tsc 7': 'node_modules/typescript-7/bin/tsc',
	'tsrs': 'node_modules/tsrs/bin/tsrs',
	// the TypeScript compiler in Lua, for running Lua in TypeScript in Lua
	'tsc-lua': 'node_modules/tsc-lua/dist/bin.js',
} as const;

export type Compiler = keyof typeof compilers;
export const compilerNames = Object.keys(compilers) as Compiler[];

export interface Check {
	/** The type of each expression, as the compiler writes it. */
	types: string[];
	/** Errors other than the ones that are there to read the types from. */
	errors: string[];
	seconds: number;
	instantiations: number;
}

/** Reads a program with the line endings that a template literal has. */
export function readLua(file: string): string {
	return readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
}

export function programsIn(directory: string): { name: string; source: string; }[] {
	return readdirSync(path.join(root, directory))
		.filter(file => file.endsWith('.lua'))
		.map((file) => {
			return { name: path.basename(file, '.lua'), source: readLua(path.join(root, directory, file)) };
		});
}

function literal(text: string): string {
	return `\`${text.replaceAll(/[\\`]|\$\{/g, String.raw`\$&`)}\``;
}

/** The type that runs a program and gives what it prints. */
export function luaType(source: string): string {
	return `Lua<${literal(source)}>`;
}

/** The type that runs a program and gives what it returns. */
export function evalType(source: string, input = '[]'): string {
	return `Eval<${literal(source)}, ${input}>`;
}

export function run(compiler: Compiler, args: string[]): Promise<string> {
	return new Promise((resolve, reject) => {
		const options = { cwd: root, maxBuffer: 1024 * 1024 * 64, timeout: 120000 };
		execFile(process.execPath, ['--max-old-space-size=8192', compilers[compiler], ...args], options, (error, stdout, stderr) => {
			// finding type errors makes the exit code 1 or 2, and they are how the results get out
			if (error && (error.killed || ![1, 2].includes(Number(error.code)))) {
				reject(new Error(`${compiler} failed: ${error.message.slice(0, 200)}\n${stdout.slice(-2000)}${stderr.slice(-2000)}`));
				return;
			}
			resolve(stdout);
		});
	});
}

/** Checks a list of types in one go. `prelude` is for types that they share. */
export async function check(compiler: Compiler, types: string[], prelude = ''): Promise<Check> {
	const lines = [
		'import type { Eval, Lua, Output, Result, Resume, Start } from \'../../src/index.ts\';',
		'export type Imports = [Eval<\'\'>, Lua<\'\'>, Output<0>, Result<0>, Resume<0>, Start<\'\'>];',
		prelude,
		...types.map((type, index) => `declare const value${index}: { result: ${type} };\nexport const show${index}: { result: { not: 'this' } } = value${index};`),
	];
	const source = lines.join('\n');
	const directory = path.join(root, '.cache', createHash('sha256').update(compiler + source).digest('hex')
		.slice(0, 16));
	await mkdir(directory, { recursive: true });
	await writeFile(path.join(directory, 'main.ts'), source);
	await writeFile(path.join(directory, 'tsconfig.json'), JSON.stringify({ extends: '../../tsconfig.json', compilerOptions: { types: [] }, include: ['main.ts'] }));

	const output = await run(compiler, ['-p', path.join(directory, 'tsconfig.json'), '--noErrorTruncation', '--extendedDiagnostics', '--pretty', 'false']);
	const results: string[] = [];
	const errors: string[] = [];
	for (const line of output.split(/\r?\n/)) {
		const shown = /error TS2322: Type '\{ result: (?<type>.*); \}' is not assignable to type '\{ result: \{ not: "this"; \}; \}'/.exec(line);
		const nested = /^\S*main\.ts\((?<line>\d+),/.exec(line);
		if (shown?.groups && nested?.groups) {
			const statement = source.split('\n')[Number(nested.groups.line) - 1] ?? '';
			results[Number(/show(?<index>\d+)/.exec(statement)?.groups?.index)] = shown.groups.type ?? '';
		} else if (/^\S.*error TS/.test(line)) {
			errors.push(line);
		}
	}
	const read = (name: string): number => Number(new RegExp(String.raw`^${name}:\s+(?<value>[\d.]+)`, 'm').exec(output)?.groups?.value);
	return {
		types: types.map((_, index) => results[index] ?? 'no result'),
		errors,
		seconds: read('Check time'),
		instantiations: read('Instantiations'),
	};
}

/** The text of a string literal type. */
export function textOf(type = 'no result'): string {
	return type.startsWith('"') ? JSON.parse(type) as string : type;
}
