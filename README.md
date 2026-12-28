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

It has closures, metatables with metamethods, coroutines, `goto`, bitwise operators, varargs, multiple results, proper tail calls, `pcall`, `table.sort` with your own comparison and errors with line numbers. Its output is tested against the official Lua 5.5, on `tsc` 6, `tsc` 7, `tsrs` and [`tsc-lua`](#full-meta).

Please do not use this in production.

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

`Arguments` is a tuple, and the program gets its elements as `...`.

The compiler stops at 5 million instantiations for each statement. `Resume` gets around that by [going on in the next statement](examples/resume.ts).

## How fast is it?

Fast for what it is. This is the check time, the best of three runs on one desktop computer:

| Program | Instantiations | tsc 6 | tsc 7 | tsrs | tsc-lua |
| --- | ---: | ---: | ---: | ---: | ---: |
| (nothing) | 47,434 | 0.63 s | 0.05 s | 0.02 s | 0.47 s |
| brainfuck | 297,002 | 1.06 s | 0.17 s | 0.06 s | 1.38 s |
| factorial | 118,298 | 0.79 s | 0.08 s | 0.03 s | 0.78 s |
| fizzbuzz | 74,164 | 0.69 s | 0.05 s | 0.02 s | 0.62 s |
| hanoi | 135,136 | 0.80 s | 0.08 s | 0.03 s | 0.84 s |
| life | 1,069,508 | 2.19 s | 0.52 s | 0.21 s | 3.50 s |
| mandelbrot | 2,608,726 | 4.02 s | 1.11 s | 0.43 s | 8.47 s |
| maze | 525,592 | 1.42 s | 0.27 s | 0.10 s | 2.05 s |
| primes | 216,368 | 0.93 s | 0.12 s | 0.04 s | 1.07 s |
| queens | 572,905 | 1.45 s | 0.27 s | 0.10 s | 1.98 s |

`node --run bench` measures it on yours.

## What is different from real Lua

- Numbers are integers, without a size limit, so `factorial(50)` is exact. Floating-point numbers are unsupported. The `/` and `^` operators work through `__div` and `__pow` metamethods, but numeric division and powers that produce floats raise an error. Use `//` for floor division.
- `string.find` only looks for plain text, and there are no other functions that take patterns.
- Bitwise operators and hexadecimal literals work on 64 bits, like in Lua. All other arithmetic goes on past that.
- There is no `require`, `load`, `os` or `utf8`, and no `__close`, `__gc` or `__mode`.
- `<close>` is the same as `<const>`, since there is no `__close`.
- `string.format` knows `%d`, `%i`, `%s` and `%%`, with widths.
- `#` counts characters where Lua counts bytes. Numeric string escapes, `string.byte` and `string.char` support ASCII codes 0 through 127.
- The characters `‹ › ⟨ ⟩ ¦` cannot be in a program, because the interpreter uses them for its memory.
- Functions can be nested about 12 deep.

Most of what is missing gives an error that says so.

## How it works

- **[Lexer](src/lexer.ts) and [parser](src/parser.ts).** Template literal types take the source apart, and the parser makes a list of instructions. Constants are folded, and every variable gets a name of its own.
- **[Memory](src/memory.ts) is a string.** `‹x›5¦‹y›7¦` is two variables. Reading one is a single template match, which the compiler does natively, so it costs the same with 5 variables or 1,000. A tuple would cost an instantiation for each element.
- **[Integers](src/integers.ts) are strings of digits in base 100, lowest first**, so arithmetic starts where the carry does and most numbers are a digit or two. 12 is `'C'` and 1,234 is `'YC'`. Everything comes from [generated tables](src/tables.ts) for single digits.
- **[The machine](src/machine.ts) is one tail recursive type.** The compiler allows 1,000 tail calls in a row, so it stops after 900 instructions, gives its whole state as a type, and starts again from there.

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
