import {
	cp,
	mkdir,
	rm,
	writeFile,
} from 'node:fs/promises';
import path from 'node:path';

import { expect, it } from 'vitest';

import { run } from '../scripts/compilers.ts';

const root = path.join(import.meta.dirname, '..');
const project = path.join(root, '.cache/content-mapper');
const installed = path.join(project, 'node_modules/lua-typescript');

const main = `
import type { Eval } from 'lua-typescript';
import type { ScriptReply } from 'lua-typescript/redis';
import release from './release.lua';
import attribute from './release.lua' with { type: 'text' };
import type text from './text.lua';

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
export const reply: Same<ScriptReply<typeof release>, number | null> = true;
export const attributed: Same<typeof attribute, typeof release> = true;
export const result: Same<Eval<typeof text>, '"é" 😀 $x'> = true;
`;

// other compilers do not have content mappers
it('imports Lua files with their source as the type, from the package as it is published', async () => {
	await rm(project, { recursive: true, force: true });
	await mkdir(installed, { recursive: true });
	await run('tsc 6', ['-p', 'tsconfig.build.json', '--outDir', path.join(installed, 'dist')]);
	await cp(path.join(root, 'package.json'), path.join(installed, 'package.json'));
	await writeFile(path.join(project, 'package.json'), '{ "type": "module" }');
	// git gives files these line endings on Windows
	await writeFile(path.join(project, 'release.lua'), 'if redis.call("GET", KEYS[1]) == ARGV[1] then\r\n\treturn redis.call("DEL", KEYS[1])\r\nend\r\nreturn false\r\n');
	await writeFile(path.join(project, 'text.lua'), 'return \'"é" 😀 $x\'');
	await writeFile(path.join(project, 'main.ts'), main);
	await writeFile(path.join(project, 'tsconfig.json'), JSON.stringify({
		compilerOptions: { target: 'es2025', module: 'nodenext', strict: true, noEmit: true, types: [] },
		include: ['main.ts'],
		contentMappers: [{ package: 'lua-typescript' }],
	}));
	expect(await run('tsc 7', ['-p', project, '--runExternalCode', '--pretty', 'false'])).toBe('');
});
