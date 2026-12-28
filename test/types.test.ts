import { describe, expect, it } from 'vitest';

import { compilerNames, run } from '../scripts/compilers.ts';

describe.concurrent.each(compilerNames)('%s', (compiler) => {
	it('accepts the project, with the types in types.ts and the TypeScript examples', async () => {
		expect(await run(compiler, ['-p', 'tsconfig.json', '--pretty', 'false'])).toBe('');
	});
});
