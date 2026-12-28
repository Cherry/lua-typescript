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

It has closures, metatables, varargs, multiple results, proper tail calls, `pcall`, `table.sort` with your own comparison and errors with line numbers. Its output is tested against the official Lua 5.5, on `tsc` 6, `tsc` 7, `tsrs` and [`tsc-lua`](#full-meta).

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
| (nothing) | 41,105 | 0.52 s | 0.05 s | 0.02 s | 0.41 s |
| brainfuck | 389,030 | 1.26 s | 0.19 s | 0.07 s | 1.54 s |
| factorial | 1,006,751 | 1.42 s | 0.29 s | 0.12 s | 2.49 s |
| fizzbuzz | 98,565 | 0.67 s | 0.06 s | 0.02 s | 0.50 s |
| hanoi | 157,580 | 0.75 s | 0.08 s | 0.03 s | 0.68 s |
| life | 2,158,955 | 3.61 s | 0.90 s | 0.40 s | 7.54 s |
| mandelbrot | 3,555,009 | 4.57 s | 1.26 s | 0.56 s | 11.23 s |
| maze | 888,816 | 1.67 s | 0.38 s | 0.17 s | 3.23 s |
| primes | 275,808 | 0.93 s | 0.14 s | 0.05 s | 1.08 s |
| queens | 681,014 | 1.66 s | 0.31 s | 0.14 s | 2.32 s |

`node --run bench` measures it on yours.

## What is different from real Lua

- Numbers are integers, without a size limit, so `factorial(50)` is exact. There are no floats, and no `/` or `^`.
- `string.find` only looks for plain text, and there are no other functions that take patterns.
- `__index` has to be a table, and there are no other metamethods.
- There is no `goto`, no bitwise operators, no hexadecimal literals, no coroutines and no `require`.
- `...` keeps the values from the call when a function changes the table of a named vararg (`...t`).
- `<close>` is the same as `<const>`, since there is no `__close`.
- `string.format` knows `%d`, `%i`, `%s` and `%%`, with widths.
- `#` counts characters where Lua counts bytes.
- The characters `‹ › ⟨ ⟩ ¦` cannot be in a program, because the interpreter uses them for its memory.
- Programs can have a few hundred statements, nested about 20 deep.

Most of what is missing gives an error that says so.

## How it works

- **[Lexer](src/lexer.ts) and [parser](src/parser.ts).** Template literal types take the source apart, and the parser makes a list of instructions. Constants are folded, and every variable gets a name of its own.
- **[Memory](src/memory.ts) is a string.** `‹x›5‹y›7‹` is two variables. Reading one is a single template match, which the compiler does natively, so it costs the same with 5 variables or 1,000. A tuple would cost an instantiation for each element.
- **[Integers](src/integers.ts) are strings of digits, lowest first**, so arithmetic starts where the carry does. Twelve is `'21'`. Everything comes from [generated tables](src/tables.ts) for single digits.
- **[The machine](src/machine.ts) is one tail recursive type.** The compiler allows 1,000 tail calls in a row, so it stops after 900 instructions, gives its whole state as a type, and starts again from there.

Two surprises on the way were about what the compiler puts off. Arguments that nothing reads yet pile up until they are too deep, so everything that changes goes through an `infer` first. And tuples that share a part are followed along every path to it, so 20 `if`s in a row used to be over a million paths. A union in the right place stops that.

## Development

```sh
npm test                  # lint, types, and every program in every compiler
node --run bench
node scripts/tables.ts    # writes src/tables.ts
```

A `.lua` file in `test/lua` or `examples` is a test by itself: its output has to be what real Lua prints.

## License

[MIT](LICENSE)
