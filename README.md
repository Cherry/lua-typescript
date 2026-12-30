# lua-typescript

A Lua interpreter written in TypeScript's type system. Your program runs while `tsc` checks types, and nothing is left of it at runtime.

**[Play snake and chess in the type checker at lua-typescript.jross.dev](https://lua-typescript.jross.dev)**

![Snake in an editor: each letter that is added to a string moves the snake in the tooltip of the type](site/snake.gif)

```sh
npm install --save-dev lua-typescript
```

```ts
import type { Lua } from 'lua-typescript';

type Greeting = Lua<`
	local names = { "types", "tables", "you" }
	for i, name in ipairs(names) do
		print(i .. ": hello, " .. name)
	end
`>;
// "1: hello, types\n2: hello, tables\n3: hello, you"
```

It has all of the syntax of Lua 5.5 and nearly all of its standard library: closures, metatables, coroutines, `goto`, `<close>`, floating-point numbers, string patterns, `string.format`, `load`, `require`, and the error messages of real Lua with their line numbers and variable names. Its output is tested against the official Lua 5.5, on `tsc` 6, `tsc` 7, `tsrs` and [`tsc-lua`](#full-meta).

Please do not use this in production, apart from the [types for Redis scripts](#redis-scripts). Those are useful.

## Redis scripts

Redis runs Lua, but its clients cannot say what a script gives back. This works it out from the source. With [ioredis](https://github.com/redis/ioredis), one import is enough:

```ts
import type {} from 'lua-typescript/ioredis';

const job = await redis.eval(`
	local id = redis.call('LMOVE', KEYS[1], KEYS[2], 'LEFT', 'RIGHT')
	if not id then
		return nil
	end
	local job = 'job:' .. id
	local attempts = redis.call('HINCRBY', job, 'attempts', 1)
	return { id, attempts, redis.call('HGET', job, 'data') }
`, 2, 'jobs:waiting', 'jobs:active');
// [string, number, string | null] | null

const [id] = job;
//    ~~~~ a type error, since the queue can be empty
```

Literals stay literal, so you can tell the results apart:

```ts
const [outcome, left] = await redis.eval(`
	local stock = tonumber(redis.call('GET', KEYS[1]) or 0)
	local wanted = tonumber(ARGV[1])
	if stock < wanted then
		return { 'sold out', stock }
	end
	return { 'reserved', redis.call('DECRBY', KEYS[1], wanted) }
`, 1, 'stock:lamp', 2);
// ['reserved', number] | ['sold out', number]
```

For everything else there is `ScriptReply`, which only needs the source:

```ts
import type { ScriptReply } from 'lua-typescript/redis';

type Reply = ScriptReply<`return redis.call('SET', KEYS[1], ARGV[1], 'NX', 'PX', ARGV[2])`>;
// 'OK' | null
```

[The example](examples/redis.ts) also has a rate limiter, and uses `ScriptReply` for your own commands in ioredis and for `defineScript` in node-redis. You can [try a script on the website](https://lua-typescript.jross.dev/#redis).

The script does not run for this, since what is in Redis is not known. Instead, the types of its variables are followed through every branch and loop until they stop changing. It knows what the commands reply, and what Redis does to a value on the way out: `true` becomes `1`, `3.7` becomes `3`, and a table ends at its first `nil`.

- What it cannot follow is `unknown`, and never a guess. That is the case for `cjson.decode`, recursive functions, metatables, `redis.setresp`, and commands with a name that is not in the script.
- The source has to be a literal type. A template with `${}` in it needs `as const`, and a script in a file needs [the content mapper](#lua-files).
- `KEYS` and `ARGV` are taken to have every element that the script reads.
- A script that does not parse gives the error, such as `{ error: "line 2: unexpected symbol near <eof>" }`.
- Most scripts take less than a second to check. One with several hundred lines can go over the limit of the compiler, which is an error and not a wrong type.

## Lua files

TypeScript 7.1 has [content mappers](https://www.typescriptlang.org/docs/handbook/content-mappers/introduction.html), and this package is one for `.lua` files. Their source becomes a literal type, so your scripts can stay in files of their own:

```jsonc
// tsconfig.json
{
	"contentMappers": [{ "package": "lua-typescript" }]
}
```

```ts
import type {} from 'lua-typescript/ioredis';
import claim from './claim.lua' with { type: 'text' };

const job = await redis.eval(claim, 2, 'jobs:waiting', 'jobs:active');
// [string, number, string | null] | null
```

It works for `Lua<typeof program>` and `Eval<typeof program>` too. A content mapper is a program that the compiler starts, so you have to allow it: with `tsc --runExternalCode`, and in the settings of your editor.

This is only about types, and something else has to load the file. Bun and esbuild do that with `type: 'text'` as above, and so does Node with `--experimental-import-text`. You can also read it yourself, and only import the type:

```ts
import type claim from './claim.lua';

const script = readFileSync(new URL('claim.lua', import.meta.url), 'utf8') as typeof claim;
```

## Things to try

Open these in your editor and hover over the types.

**[Play snake](examples/snake.ts).** Your moves are a string. Add `w`, `a`, `s` and `d` to the end of it, and hover to see the board:

```ts
type Game = Snake<'dsaawwdddd'>;
```

```
"01": "····················";
"02": "····················";
"03": "······🟩🟩🟩🟢🍎····";
"04": "····················";
"05": "····················";
"06": "····················";
"07": "····················";
"08": "····················";
"09": "Score: 1";
```

**[Play chess](examples/chess.ts).** It knows all of the rules, including pins, castling, en passant, promotion and mate. An illegal move is a type error:

```ts
publish('e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#');
publish('e4 e5 Nf3 Nc6 Bxf7');
//      ~~~~~~~~~~~~~~~~~~~~ not assignable to parameter of type '"Illegal: 3. Bxf7"'
```

**[Query a database](examples/sql.ts).** This one is almost useful. A SQL parser in Lua reads the schema and the query, and gives the type of the rows and of the parameters:

```ts
const posts = database.query(
	'select posts.id, title, users.name as author, bio from posts join users on users.id = posts.author where published = ?',
	true,
);
// { id: number; title: string; author: string; bio: string | null }[]

database.query('select titel from posts');
//             ~~~~~~~~~~~~~~~~~~~~~~~~~ not assignable to parameter of type '"there is no column titel"'
```

**[Play tic-tac-toe against the type checker](examples/tic-tac-toe.ts).** It blocks, and it takes the win when you let it.

**[Write your types in Lua](examples/types.ts)**, if conditional types are not your thing. `Eval` gives what a program returns, and tables become tuples and objects:

```ts
type Sorted<Values extends number[]> = Eval<`
	local values = ...
	table.sort(values)
	return values
`, [Values]>;

const sorted: Sorted<[31, 4, 15, 9]> = [4, 9, 15, 31];
```

The same file has route parameters, table columns from a string, and a function that only accepts card numbers with a correct check digit.

**Run Lua files.** There is a [Brainfuck interpreter](examples/brainfuck.lua) (an interpreter in an interpreter in a type checker), the [Game of Life](examples/life.lua), a [maze in 3D](examples/maze.lua), [eight queens](examples/queens.lua) and the [Mandelbrot set](examples/mandelbrot.lua):

```sh
npm ci
node --run start -- examples/mandelbrot.lua
node --run start -- examples/maze.lua --compiler "tsc 7"
node --run start -- 'print("any program")'
```

```
....:::--------===+%*+==--::::
...::--------===+*@@@@++==--::
...-------==++*@@@@@@@@@@%=---
..----==#***##@@@@@@@@@@@%+=--
..===++*%@@@@@@@@@@@@@@@@@+=--
.@@@@@@@@@@@@@@@@@@@@@@@@#+=--
..===++*%@@@@@@@@@@@@@@@@@+=--
..----==#***##@@@@@@@@@@@%+=--
...-------==++*@@@@@@@@@@%=---
...::--------===+*@@@@++==--::
....:::--------===+%*+==--::::
```

## Full meta

[tsc-lua](https://github.com/Cherry/tsc-lua) is the TypeScript compiler, running in Lua. So this is LuaJIT, running a type checker, running a Lua interpreter, running a Brainfuck interpreter, running a program:

```sh
node --run start -- examples/brainfuck.lua --compiler tsc-lua
```

```
Hello!
```

It takes about a second and a half. The tests run every program this way too.

## Types

| Type | Gives |
| --- | --- |
| `Lua<Source, Arguments>` | what the program prints |
| `Eval<Source, Arguments>` | what the program returns |
| `Screen<Text>` | an object with a property for each line, which editors show better than a long string |
| `Start<Source, Arguments>` | a program that has not run yet |
| `Resume<Program, Slices>` | the program after 900 more instructions for each element of `Slices`, or 9,000 without it |
| `Output<Program>`, `Result<Program>` | what it has printed or returned |
| `ScriptReply<Source>` | what a [Redis script](#redis-scripts) replies, from `lua-typescript/redis` |

`Arguments` is a tuple, and the program gets its elements as `...`.

The compiler stops at 5 million instantiations for each statement. `Resume` gets around that by [going on in the next statement](examples/resume.ts).

## How fast is it?

Fast for what it is. This is the check time, the best of three runs on one desktop computer:

| Program | Instantiations | tsc 6 | tsc 7 | tsrs | tsc-lua |
| --- | ---: | ---: | ---: | ---: | ---: |
| (nothing) | 47,174 | 0.77 s | 0.06 s | 0.03 s | 0.59 s |
| brainfuck | 283,974 | 1.25 s | 0.16 s | 0.06 s | 1.25 s |
| factorial | 118,161 | 0.92 s | 0.08 s | 0.04 s | 0.73 s |
| fizzbuzz | 74,440 | 0.85 s | 0.06 s | 0.03 s | 0.60 s |
| hanoi | 130,199 | 0.96 s | 0.09 s | 0.04 s | 0.75 s |
| life | 885,031 | 2.44 s | 0.49 s | 0.20 s | 3.39 s |
| mandelbrot | 1,848,988 | 3.78 s | 0.89 s | 0.34 s | 6.38 s |
| maze | 448,426 | 1.57 s | 0.25 s | 0.10 s | 1.85 s |
| primes | 193,750 | 1.05 s | 0.12 s | 0.05 s | 0.94 s |
| queens | 474,547 | 1.56 s | 0.26 s | 0.10 s | 1.77 s |

`node --run bench` measures it on yours.

## What is different from real Lua

- Integers have no size limit, so `factorial(50)` is exact. In real Lua they go around at 64 bits, which only bitwise operators and hexadecimal literals do here.
- There is nothing outside of the type checker. Files cannot be opened, there is no input, `os.time()` without a table gives a fixed time, and `math.random` gives the same numbers every time. They are not the ones that real Lua gives for the same seed.
- `require` finds what is in `package.preload` and `package.loaded`.
- `math.sin` and the functions like it can differ from your computer's in the last digit.
- Nothing is garbage collected, so `__gc` and `__mode` do nothing.
- `debug` has `traceback`, `getinfo`, `getmetatable` and `setmetatable`, but it cannot look at local variables or upvalues. Calls that a tail call replaced are not in a traceback.
- Characters above U+FFFF that are not emoji or mathematical letters print fine, but do not count as four bytes.
- Errors start with `line 1:`, since there is no file name.

The compiler has limits of its own. Functions can be nested about 15 deep and tables about 40, one list can have about 1,000 elements, and some string functions stop at a few thousand characters. Real Lua allows 200 levels.

## How it works

- **[Lexer](src/lexer.ts) and [parser](src/parser.ts).** Template literal types take the source apart, and the parser makes a list of instructions. Constants are folded, and every variable gets a name of its own.
- **[Memory](src/memory.ts) is a string.** `‹x›5¦‹y›7¦` is two variables. Reading one is a single template match, which the compiler does natively, so it costs the same with 5 variables or 1,000. A tuple would cost an instantiation for each element.
- **[Integers](src/integers.ts) are strings of digits in base 100, lowest first**, so arithmetic starts where the carry does and most numbers are a digit or two. 12 is `'C'` and 1,234 is `'YC'`. Everything comes from [generated tables](src/tables.ts) for single digits.
- **[Floating-point numbers](src/floats.ts) are a whole number times a power of two**, so `0.1` is what it is in real Lua, and so is `0.1 + 0.2`.
- **[Strings](src/bytes.ts) are bytes.** The ones that are not ASCII are braille characters on the inside, and become text again on the way out.
- **[The machine](src/machine.ts) is one tail recursive type.** The compiler allows 1,000 tail calls in a row, so it stops after 900 instructions, gives its whole state as a type, and starts again from there.
- **Some of the library is [written in Lua](src/natives.ts).** It is only parsed when a program calls it.
- **[Names in errors](src/names.ts) are found afterwards.** When something fails, the instruction is looked at again to find which part of it did, so programs without errors do not pay for `(local 'x')`.
- **[The optimizer](src/optimize.ts) looks for arithmetic on a few variables.** The compiler remembers what a type gave for the same arguments, so the second time it is only a lookup.

The surprises on the way were about what the compiler puts off. Arguments that nothing reads yet pile up until they are too deep, so everything that changes goes through an `infer` first. A tuple with a type alias inside is not worked out until something reads it, and then again for each reader, so 20 functions in a row used to take 11 million instantiations. Working out the alias before it goes in the tuple makes that 72 thousand.

## Development

```sh
npm test                  # lint, types, and every program in every compiler
node --run bench
node scripts/tables.ts    # writes src/tables.ts
```

A `.lua` file in `test/lua` or `examples` is a test by itself: its output has to be what real Lua prints.

## License

[MIT](LICENSE)
