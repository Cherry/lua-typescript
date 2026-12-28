import nodecraft from '@nodecraft/eslint-config';
import globals from 'globals';

const jsonIgnore = ['**/*.json'];
function withJsonIgnore(configs) {
	return configs.map((config) => {
		return { ...config, ignores: [...(config.ignores || []), ...jsonIgnore] };
	});
}

// the typescript config repeats base; keep only its TypeScript additions so they layer over the node config
const base = new Set(nodecraft.configs.base);
const typescript = nodecraft.configs.typescript
	.filter(config => !base.has(config))
	.map((config) => {
		return { ...config, files: config.files ?? ['**/*.ts'] };
	});

export default [
	{
		ignores: [
			'**/dist/**',
			'.cache/**',
			// generated
			'src/tables.ts',
			'site/generated/**',
			'.wrangler/**',
			'**/node_modules/**',
		],
	},

	...withJsonIgnore(nodecraft.configs.base),
	...withJsonIgnore(nodecraft.configs.node),
	...typescript,
	...nodecraft.configs.json,

	{
		files: ['site/*.js'],
		languageOptions: { globals: { ...globals.browser, ...globals.worker } },
		rules: {
			// these are about Node, and about windows, and the website only has a worker
			'n/no-unsupported-features/node-builtins': 'off',
			'unicorn/require-post-message-target-origin': 'off',
		},
	},
	{
		files: ['**/*.ts'],
		rules: {
			// `keyof` gives numbers for keys without quotes
			'@stylistic/quote-props': 'off',
			// `infer` has to name what it skips
			'@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }],
		},
	},
];
