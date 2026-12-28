import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['test/**/*.test.ts'],
		// tsc-lua takes a while
		testTimeout: 180000,
		hookTimeout: 180000,
	},
});
