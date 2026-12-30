// Every result on this page comes from the type checker in worker.js, apart from the ones that are there at the start.
const get = id => document.querySelector(`#${id}`);

let worker;
let lastId = 0;
const waiting = new Map();

function evaluate(source) {
	if (!worker) {
		worker = new Worker('/worker.js', { type: 'module' });
		worker.addEventListener('message', ({ data }) => {
			waiting.get(data.id)(data);
			waiting.delete(data.id);
		});
	}
	lastId += 1;
	const id = lastId;
	return new Promise((resolve) => {
		waiting.set(id, resolve);
		worker.postMessage({ id, source });
	});
}

/** Checks one type at a time. While one is busy, only the newest request waits, so that fast typing cannot pile up. */
function latest(show) {
	let busy = false;
	let next;
	return async function request(source) {
		next = source;
		if (busy) {
			return;
		}
		busy = true;
		while (next !== undefined) {
			const current = next;
			next = undefined;
			show(await evaluate(current));
		}
		busy = false;
	};
}

const describe = ({ milliseconds, instantiations }) => `Checked in ${(milliseconds / 1000).toFixed(2)} s, ${instantiations.toLocaleString('en')} type instantiations.`;

/** Waits until the typing stops. */
function whenIdle(run) {
	let timer;
	return () => {
		clearTimeout(timer);
		timer = setTimeout(run, 300);
	};
}

function fill(board, cells) {
	board.replaceChildren(...cells.map(({ text, className = '' }) => {
		const cell = document.createElement('span');
		cell.textContent = text;
		cell.className = className;
		return cell;
	}));
}

// ---------------------------------------------------------------------------------------------------------------------
// Snake

const snake = get('snake');
let moves = get('moves').textContent;
let over = false;

const PIXELS = { '🟩': 'body', '🟢': 'head', '🍎': 'food', '💥': 'crash' };

function drawSnake(lines) {
	// an empty cell is two dots, which is as wide as an emoji
	fill(get('snake-board'), lines.slice(0, 8).flatMap(line => line.replaceAll('··', '.').match(/./gu)).map((cell) => {
		return { text: '', className: PIXELS[cell] };
	}));
	get('snake-score').textContent = lines[8];
	get('snake-board').setAttribute('aria-label', `The board. ${lines[8]}`);
}

const checkSnake = latest((result) => {
	snake.classList.remove('busy');
	if (result.lines.length < 9) {
		get('snake-stats').textContent = result.lines[0];
		return;
	}
	drawSnake(result.lines);
	over = result.lines[8].startsWith('Game over');
	get('snake-stats').textContent = `${(result.milliseconds / 1000).toFixed(2)} s`;
});

function play(newMoves) {
	if (!worker) {
		get('snake-stats').textContent = 'Loading...';
	}
	moves = newMoves;
	get('moves').textContent = moves;
	const recent = get('moves').parentElement;
	recent.classList.toggle('long', get('moves').offsetWidth > recent.clientWidth);
	snake.classList.add('busy');
	checkSnake(`import type { Snake } from './examples/snake.ts';\nexport type Result = Snake<'${moves}'>;`);
}

function steer(move) {
	if (!over) {
		play(moves + move);
	}
}

get('undo').addEventListener('click', () => play(moves.slice(0, -1)));
get('new').addEventListener('click', () => {
	over = false;
	play('');
	snake.focus({ preventScroll: true });
});
for (const button of document.querySelectorAll('[data-move]')) {
	button.addEventListener('click', () => steer(button.dataset.move));
}
const keys = { ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd', w: 'w', a: 'a', s: 's', d: 'd' };
snake.addEventListener('keydown', (event) => {
	const move = keys[event.key];
	if (move && !event.ctrlKey && !event.metaKey && !event.altKey) {
		event.preventDefault();
		steer(move);
	}
});

// ---------------------------------------------------------------------------------------------------------------------
// Lua

const output = get('output');

const checkLua = latest((result) => {
	const text = result.lines.join('\n');
	output.textContent = text;
	output.classList.toggle('error', result.lines.at(-1).startsWith('error'));
	output.classList.toggle('picture', /\P{ASCII}/u.test(text));
	get('lua-stats').textContent = describe(result);
});

function runLua() {
	get('lua-stats').textContent = 'Checking...';
	checkLua(`import type { Lua } from './src/index.ts';\nexport type Result = Lua<${JSON.stringify(get('source').value)}>;`);
}

get('run').addEventListener('click', runLua);
get('source').addEventListener('keydown', (event) => {
	if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
		runLua();
	}
});
let files;
for (const button of document.querySelectorAll('[data-program]')) {
	button.addEventListener('click', async () => {
		files ??= fetch('/generated/files.json').then(response => response.json());
		const contents = await files;
		get('source').value = contents[`/examples/${button.dataset.program}.lua`];
		runLua();
	});
}

// ---------------------------------------------------------------------------------------------------------------------
// Redis

const SCRIPTS = {
	jobs: `local id = redis.call('LMOVE', KEYS[1], KEYS[2], 'LEFT', 'RIGHT')
if not id then
	return nil
end
local job = 'job:' .. id
local attempts = redis.call('HINCRBY', job, 'attempts', 1)
return { id, attempts, redis.call('HGET', job, 'data') }`,
	limit: `local used = redis.call('INCR', KEYS[1])
if used == 1 then
	redis.call('EXPIRE', KEYS[1], ARGV[2])
end
local limit = tonumber(ARGV[1])
if used > limit then
	return { 0, redis.call('TTL', KEYS[1]) }
end
return { 1, limit - used }`,
	stock: `local stock = tonumber(redis.call('GET', KEYS[1]) or 0)
local wanted = tonumber(ARGV[1])
if stock < wanted then
	return { 'sold out', stock }
end
return { 'reserved', redis.call('DECRBY', KEYS[1], wanted) }`,
	lock: `if redis.call('GET', KEYS[1]) == ARGV[1] then
	return redis.call('DEL', KEYS[1])
end
return false`,
	names: `local names = {}
for i, id in ipairs(ARGV) do
	names[i] = redis.call('HGET', 'user:' .. id, 'name')
end
return names`,
};

const checkScript = latest((result) => {
	// it is in an object because `never` can be assigned to everything, so it would not give an error to read it from
	const reply = /^\{ reply: (?<type>.*); \}$/s.exec(result.lines[0])?.groups.type ?? result.lines[0];
	get('reply').textContent = reply === 'never' ? 'never, since it always fails' : reply;
	get('reply').classList.toggle('error', /^(?:never$|error|\{ error: )/.test(reply));
	get('redis-stats').textContent = describe(result);
});

function runScript() {
	get('redis-stats').textContent = 'Checking...';
	checkScript(`import type { ScriptReply } from './src/redis.ts';\ntype Named = ScriptReply<${JSON.stringify(get('script').value)}>;\nexport type Result = [Named] extends [infer Reply] ? { reply: Reply } : never;`);
}

get('script').value = SCRIPTS.jobs;
get('script').addEventListener('input', whenIdle(runScript));
for (const button of get('scripts').querySelectorAll('button')) {
	button.addEventListener('click', () => {
		get('script').value = SCRIPTS[button.dataset.script];
		runScript();
	});
}

// ---------------------------------------------------------------------------------------------------------------------
// Chess

const OPERA = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#';

function drawChess(lines) {
	const isProblem = lines[0].startsWith('Illegal') || lines[0].endsWith('does not give check');
	get('chess-status').textContent = lines[0];
	get('chess-status').classList.toggle('error', isProblem);
	fill(get('chess-board'), lines.slice(1).flatMap((line, rank) => line.trimStart().split(' ').map((text, file) => {
		if (rank === 8 || file === 0) {
			return { text, className: 'label' };
		}
		return { text: text === '·' ? '' : text, className: (rank + file) % 2 === 1 ? 'light' : 'shade' };
	})));
	get('chess-board').setAttribute('aria-label', lines.slice(1).join(', '));
}

const checkChess = latest((result) => {
	get('chess').classList.remove('busy');
	if (result.lines.length < 10) {
		get('chess-stats').textContent = result.lines[0];
		return;
	}
	drawChess(result.lines);
	get('chess-stats').textContent = describe(result);
});

function runChess(game = get('game').value) {
	get('game').value = game;
	get('chess').classList.add('busy');
	get('chess-stats').textContent = 'Checking...';
	checkChess(`import type { Chess } from './examples/chess.ts';\nexport type Result = Chess<${JSON.stringify(game.replaceAll(/\d+\.+|\s+/g, ' ').trim())}>;`);
}

get('check').addEventListener('click', () => runChess());
get('opera').addEventListener('click', () => runChess(OPERA));
get('illegal').addEventListener('click', () => runChess('e4 e5 Nf3 Nc6 Bxf7'));

// ---------------------------------------------------------------------------------------------------------------------
// SQL

const checkQuery = latest(({ lines }) => {
	get('rows').textContent = lines.join('\n');
	get('rows').classList.toggle('error', !lines[0].startsWith('{'));
});

function runQuery() {
	checkQuery(`import type { Blog, Rows } from './examples/sql.ts';\nexport type Result = Rows<Blog, ${JSON.stringify(get('query').value)}>;`);
}

get('query').addEventListener('input', whenIdle(runQuery));
for (const button of get('queries').querySelectorAll('button')) {
	button.addEventListener('click', () => {
		get('query').value = button.dataset.query;
		runQuery();
	});
}

// ---------------------------------------------------------------------------------------------------------------------
// What is there before the compiler has loaded

drawSnake([
	'····················',
	'····················',
	'······🟩🟩🟩🟢🍎····',
	'····················',
	'····················',
	'····················',
	'····················',
	'····················',
	'Score: 1',
]);
drawChess([
	'Checkmate, White wins',
	'8 ♜ · ♝ ♛ ♚ ♝ · ♜',
	'7 ♟ ♟ ♟ ♟ · ♕ ♟ ♟',
	'6 · · ♞ · · ♞ · ·',
	'5 · · · · ♟ · · ·',
	'4 · · ♗ · ♙ · · ·',
	'3 · · · · · · · ·',
	'2 ♙ ♙ ♙ ♙ · ♙ ♙ ♙',
	'1 ♖ ♘ ♗ · ♔ · ♘ ♖',
	'  a b c d e f g h',
]);
