import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

// @ts-expect-error -- a plain JavaScript module that semantic-release loads
import { analyzeCommits } from '../scripts/release-commits.js';

const directory = path.join(import.meta.dirname, '../.cache/release-commits');

function git(...args: string[]): string {
	// a throwaway repository, so its commits are not signed with the user's key
	return execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd: directory, encoding: 'utf8' }).trim();
}

function commit(message: string, ...files: string[]): { hash: string; message: string; } {
	for (const file of files) {
		fs.mkdirSync(path.dirname(path.join(directory, file)), { recursive: true });
		fs.writeFileSync(path.join(directory, file), message);
	}
	git('add', '-A');
	git('commit', '-q', '-m', message);
	return { hash: git('rev-parse', 'HEAD'), message };
}

describe('release commits', () => {
	it('releases for changes to the package, not for ones only to the site or examples', async () => {
		fs.rmSync(directory, { recursive: true, force: true });
		fs.mkdirSync(directory, { recursive: true });
		git('init', '-q');
		const site = commit('feat: a new page', 'site/index.html', 'examples/chess.ts');
		const fix = commit('fix: a bug', 'src/machine.ts', 'site/index.html');
		const logger = { log() {} };

		expect(await analyzeCommits({}, { commits: [site], cwd: directory, logger })).toBeNull();
		expect(await analyzeCommits({}, { commits: [site, fix], cwd: directory, logger })).toBe('patch');
	});
});
