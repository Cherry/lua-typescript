import { availableParallelism } from 'node:os';

import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['test/**/*.test.ts'],
		// tsc-lua takes a while
		testTimeout: 180000,
		hookTimeout: 180000,
		// every test starts a compiler, and they take too long when there are more of them than processors
		maxConcurrency: availableParallelism(),
		fileParallelism: false,
	},
});
