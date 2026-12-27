/** Measures the examples in every compiler: `node --run bench -- [compiler] [example]`. */
import {
	check,
	compilerNames,
	luaType,
	programsIn,
} from './compilers.ts';

const filters = process.argv.slice(2);

function chosen<Name extends string>(names: Name[]): Name[] {
	const matching = names.filter(name => filters.includes(name));
	return matching.length > 0 ? matching : names;
}

const compilers = chosen(compilerNames);
const examples = programsIn('examples');
const names = new Set(chosen(examples.map(example => example.name)));
// what it costs to load the interpreter and run nothing
const programs = [{ name: '(nothing)', source: '' }, ...examples.filter(example => names.has(example.name))];

console.log(`| Program | Instantiations | ${compilers.join(' | ')} |`);
console.log(`| --- | ---: | ${compilers.map(() => '---:').join(' | ')} |`);
for (const { name, source } of programs) {
	const cells: string[] = [];
	let instantiations = 0;
	for (const compiler of compilers) {
		let best = Infinity;
		// one at a time, so that they do not slow each other down
		for (let run = 0; run < 3; run++) {
			const result = await check(compiler, [luaType(source)]);
			if (result.errors.length > 0) {
				throw new Error(`${name} failed in ${compiler}: ${result.errors.join('\n')}`);
			}
			best = Math.min(best, result.seconds);
			({ instantiations } = result);
		}
		cells.push(`${best.toFixed(2)} s`);
	}
	console.log(`| ${name} | ${instantiations.toLocaleString('en')} | ${cells.join(' | ')} |`);
}
