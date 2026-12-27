import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
	beforeAll,
	describe,
	expect,
	it,
} from 'vitest';

import { type Check, check, textOf } from '../scripts/compilers.ts';
import { realLua } from './real-lua.ts';

const file = readFileSync(path.join(import.meta.dirname, '../examples/chess.ts'), 'utf8').replaceAll('\r\n', '\n');
const program = /<Lua<`(?<program>[^`]*)`/.exec(file)?.groups?.program ?? '';

const games = [
	{ moves: '', status: 'White to move' },
	{ moves: 'f3 e5 g4 Qh4#', status: 'Checkmate, Black wins' },
	{ moves: 'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6', status: 'Stalemate' },
	{ moves: 'e4 a6 e5 d5 exd6', status: 'Black to move' },
	{ moves: 'e4 d5 e5 a6 a3 f5 a4 h6 exd6', status: 'Illegal: 5. exd6' },
	{ moves: 'a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6 bxa8=N', status: 'Black to move' },
	{ moves: 'a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6 bxa8', status: 'Illegal: 5. bxa8' },
	{ moves: 'e4 e5 Qh5 a6 Qxe5+ Be7 h3 Bd6', status: 'Illegal: 4... Bd6' },
	{ moves: 'Nf3 a6 d3 a5 Nd2', status: 'Illegal: 3. Nd2' },
	{ moves: 'Nf3 a6 d3 a5 Nfd2', status: 'Black to move' },
	{ moves: 'e4 e5 Nf3 b6 Bc4 Ba6 d3 Bxc4 dxc4 a5 O-O', status: 'Black to move' },
	{ moves: 'e4 b6 Nf3 Ba6 g3 Nc6 Bh3 Nf6 O-O', status: 'Illegal: 5. O-O' },
	{ moves: 'e4+', status: 'e4+ does not give check' },
];

describe('chess', () => {
	let result: Check;
	beforeAll(async () => {
		result = await check('tsrs', games.map(({ moves }) => `Lua<\`${program}\`, ['${moves}']>`));
	});

	it.each(games.map((game, index) => {
		return { ...game, index };
	}))('"$moves" is "$status"', async ({ moves, status, index }) => {
		const output = textOf(result.types[index]);
		expect(output.split('\n', 1)[0]).toBe(status);
		expect(output).toBe(await realLua(`local function main(...)\n${program}\nend\nmain("${moves}")`));
	});
});
