import {
	beforeAll,
	describe,
	expect,
	it,
} from 'vitest';

import {
	type Check,
	check,
	compilerNames,
	luaType,
	programsIn,
	textOf,
} from '../scripts/compilers.ts';
import { realLua } from './real-lua.ts';

// all of the tests at once are too much for tsc-lua
const directories = { 'test/lua': 5, 'examples': 1 };

const suites = compilerNames.flatMap(compiler => Object.entries(directories).flatMap(([directory, parts]) => {
	// real Lua's integers overflow, and the ones here do not
	const programs = programsIn(directory).filter(program => program.name !== 'factorial');
	return Array.from({ length: parts }, (_, part) => {
		return { compiler, directory, part: part + 1, programs: programs.filter((__, index) => index % parts === part) };
	});
}));

/** Whether real Lua prints `nan` or `-nan` depends on the processor. */
function withoutNanSign(text: string): string {
	return text.replaceAll('-nan', 'nan');
}

describe.concurrent.each(suites)('$compiler runs $directory, part $part', ({ compiler, programs }) => {
	let result: Check;
	beforeAll(async () => {
		result = await check(compiler, programs.map(program => luaType(program.source)));
	});

	it.each(programs.map((program, index) => {
		return { ...program, index };
	}))('$name prints what real Lua prints', ({ source, index }) => {
		expect(withoutNanSign(textOf(result.types[index]))).toBe(withoutNanSign(realLua(source)));
	});

	it('has no other errors', () => {
		expect(result.errors).toEqual([]);
	});
});
