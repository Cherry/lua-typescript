/** Runs a Lua file, or a program given as an argument: `node --run start -- examples/life.lua [--compiler "tsc 7"]`. */
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';

import {
	check,
	compilerNames,
	evalType,
	luaType,
	readLua,
	textOf,
} from './compilers.ts';

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		compiler: { type: 'string', short: 'c', default: 'tsrs' },
		eval: { type: 'boolean', short: 'e', default: false },
	},
});
const compiler = compilerNames.find(name => name === values.compiler);
const [program] = positionals;
if (!program || !compiler) {
	throw new Error(`usage: run.ts <file or program> [--eval] [--compiler ${compilerNames.map(name => `"${name}"`).join(' | ')}]`);
}

const source = existsSync(program) ? readLua(program) : program;
const result = await check(compiler, [values.eval ? evalType(source) : luaType(source)]);
console.log(textOf(result.types[0]));
for (const error of result.errors) {
	console.error(error);
}
console.error(`\n${compiler}: ${result.seconds}s, ${result.instantiations.toLocaleString('en')} instantiations`);
