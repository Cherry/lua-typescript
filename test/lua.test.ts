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

const suites = compilerNames.flatMap(compiler => ['test/lua', 'examples'].map((directory) => {
	return {
		compiler,
		directory,
		// real Lua's integers overflow, and the ones here do not
		programs: programsIn(directory).filter(program => program.name !== 'factorial'),
	};
}));

describe.concurrent.each(suites)('$compiler runs $directory', ({ compiler, programs }) => {
	let result: Check;
	beforeAll(async () => {
		result = await check(compiler, programs.map(program => luaType(program.source)));
	});

	it.each(programs.map((program, index) => {
		return { ...program, index };
	}))('$name prints what real Lua prints', async ({ source, index }) => {
		expect(textOf(result.types[index])).toBe(await realLua(source));
	});

	it('has no other errors', () => {
		expect(result.errors).toEqual([]);
	});
});
