/** Checks of the public types that the compiler makes by itself. `types.test.ts` runs every compiler on this project. */
import type {
	Eval,
	Lua,
	Output,
	Result,
	Resume,
	Screen,
	Start,
} from '../src/index.ts';

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<_ extends true> = never;

export type Values = [
	Expect<Same<Eval<'return 42'>, 42>>,
	Expect<Same<Eval<'local n = tonumber(("9"):rep(220)) return n // 37 * 37 + n % 37 == n'>, true>>,
	Expect<Same<Eval<'return -7'>, -7>>,
	Expect<Same<Eval<'return 1000000000000 * 1000000000000'>, 1_000_000_000_000_000_000_000_000n>>,
	Expect<Same<Eval<'return "text"'>, 'text'>>,
	Expect<Same<Eval<'return 1 < 2'>, true>>,
	Expect<Same<Eval<'return nil'>, undefined>>,
	Expect<Same<Eval<''>, undefined>>,
	Expect<Same<Eval<'return 1, "two", false'>, [1, 'two', false]>>,
	Expect<Same<Eval<'return { 1, 2, { 3 } }'>, [1, 2, [3]]>>,
	Expect<Same<Eval<'return { name = "Ada", tags = { "a", "b" } }'>, { name: 'Ada'; tags: ['a', 'b']; }>>,
	Expect<Same<keyof Eval<'return {}'>, never>>,
];

export type Arguments = [
	Expect<Same<Eval<'local a, b = ... return a + b', [2, 3]>, 5>>,
	Expect<Same<Eval<'return select("#", ...)', [null, undefined, true]>, 3>>,
	Expect<Same<Eval<'local list = ... return #list', [['a', 'b', 'c']]>, 3>>,
	Expect<Same<Eval<'local user = ... return user.address.city', [{ name: 'Ada'; address: { city: 'London'; }; }]>, 'London'>>,
	Expect<Same<Eval<'return ...', [{ list: [1, 2]; on: true; }]>, { list: [1, 2]; on: true; }>>,
	Expect<Same<Eval<'return ...', [-15]>, -15>>,
];

/** A program cannot run when its source or its arguments are not known. */
export type Unknown = [
	Expect<Same<Lua<'print(#...)', [string]>, string>>,
	Expect<Same<Eval<'return #...', [string]>, unknown>>,
	Expect<Same<Eval<'local user = ... return user.id', [{ id: number; }]>, unknown>>,
	Expect<Same<Eval<'return ...', [string[]]>, unknown>>,
	Expect<Same<Eval<'return ...', [`user-${string}`]>, unknown>>,
	Expect<Same<Lua<string>, string>>,
	Expect<Same<Eval<'return ...', ['a' | 'b']>, 'a' | 'b'>>,
];

export type Syntax = [
	Expect<Same<Lua<'return "\\u{}"'>, 'error: line 1: hexadecimal digit expected near \'"\\u{}\''>>,
	Expect<Same<Lua<'return "\\xGG"'>, 'error: line 1: hexadecimal digit expected near \'"\\xG\''>>,
	Expect<Same<Lua<'return [=====oops'>, 'error: line 1: invalid long string delimiter near \'[=====\''>>,
	Expect<Same<Lua<'return "a\nb\\t"'>, 'error: line 1: unfinished string near \'"a\''>>,
	Expect<Same<Lua<'print([======[a\rb\r\nc\n\rd]======])'>, 'a\nb\nc\nd'>>,
	Expect<Same<Lua<'print(1)\rprint(2)\r\nprint(3)\n\rgoto missing'>, 'error: line 4: no visible label \'missing\' for <goto> at line 4'>>,
	Expect<Same<Eval<'local\vx\f= 4 return x'>, 4>>,
	Expect<Same<Lua<'local function f(...t) t.n = nil return ... end f()'>, 'error: line 1: vararg table has no proper \'n\''>>,
	Expect<Same<Lua<'local function f(a b) end'>, 'error: line 1: \')\' expected near \'b\''>>,
	Expect<Same<Lua<'local function f(a,) end'>, 'error: line 1: <name> or \'...\' expected near \')\''>>,
	Expect<Same<Lua<'global x <close>'>, 'error: line 1: global variables cannot be to-be-closed'>>,
	Expect<Same<Lua<'global <close> *'>, 'error: line 1: global variables cannot be to-be-closed'>>,
	Expect<Same<Lua<'local a <close>, b <close> = nil, nil'>, 'error: line 1: multiple to-be-closed variables in local list'>>,
	Expect<Same<Lua<'print(2 ^ 3, 2 ^ 0.5)'>, '8.0\t1.4142135623730951'>>,
	Expect<Same<Lua<'goto one goto two'>, 'error: line 1: no visible label \'one\' for <goto> at line 1'>>,
	Expect<Same<Lua<'local function f() goto out end ::out::'>, 'error: line 1: no visible label \'out\' for <goto> at line 1'>>,
	Expect<Same<Lua<'if false then goto x else ::x:: end'>, 'error: line 1: no visible label \'x\' for <goto> at line 1'>>,
	Expect<Same<Lua<'do local x goto a end local x, y = 1, 2 ::a:: print(x)'>, 'error: line 1: <goto a> at line 1 jumps into the scope of \'x\''>>,
	Expect<Same<Lua<'repeat goto a local i = 1 ::a:: until true'>, 'error: line 1: <goto a> at line 1 jumps into the scope of \'i\''>>,
];

export type Errors = [
	Expect<Same<Lua<'print(1)\nprint(nothing.here)'>, '1\nerror: line 2: attempt to index a nil value (global \'nothing\')'>>,
	Expect<Same<Eval<'local x = nil\nx()'>, { error: 'line 2: attempt to call a nil value (local \'x\')'; }>>,
	Expect<Same<Lua<'local x = = 1'>, 'error: line 1: unexpected symbol near \'=\''>>,
	Expect<Same<Lua<'\n\nif true then'>, 'error: line 3: \'end\' expected near <eof>'>>,
	Expect<Same<Lua<'for i = 1, 3 do\ni = 5 end'>, 'error: line 2: attempt to assign to const variable \'i\''>>,
	Expect<Same<Lua<'for k, v in pairs({}) do v = 1 k = 1 end'>, 'error: line 1: attempt to assign to const variable \'k\''>>,
	Expect<Same<Lua<'local <const> a, b = 1, 2 a, b = b, a'>, 'error: line 1: attempt to assign to const variable \'a\''>>,
	Expect<Same<Lua<'local function f(...t) return function() t = 1 end end'>, 'error: line 1: attempt to assign to const variable \'t\''>>,
	Expect<Same<Lua<'local x <constant> = 1'>, 'error: line 1: unknown attribute \'constant\''>>,
	Expect<Same<Lua<'global x\nprint(x)'>, 'error: line 2: variable \'print\' not declared'>>,
	Expect<Same<Lua<'global x\nfunction y() end'>, 'error: line 2: variable \'y\' not declared'>>,
	Expect<Same<Lua<'global <const> *\nfunction y() end'>, 'error: line 2: attempt to assign to const variable \'y\''>>,
	Expect<Same<Lua<'global x = 1\nglobal x = 2'>, 'error: line 2: global \'x\' already defined'>>,
	Expect<Same<Lua<'print(1 / 2, 1 / 3)'>, '0.5\t0.33333333333333331'>>,
	Expect<Same<Lua<'::a::\n::a::'>, 'error: line 2: label \'a\' already defined on line 2'>>,
	Expect<Same<Lua<'print(1)\ngoto nowhere'>, 'error: line 2: no visible label \'nowhere\' for <goto> at line 2'>>,
	Expect<Same<Lua<'print("‹")'>, '‹'>>,
];

type Loaded = Start<'local n = 0 for i = 1, 600 do n = n + i end print(n) return n'>;
type Halfway = Resume<Loaded, [0]>;
type Done = Resume<Halfway, [0]>;
export type Parts = [
	Expect<Same<Output<Halfway>, '(still running)'>>,
	Expect<Same<Result<Halfway>, { error: 'still running'; }>>,
	Expect<Same<Output<Done>, '180300'>>,
	Expect<Same<Result<Done>, 180300>>,
	// a program that has ended stays as it is
	Expect<Same<Result<Resume<Done>>, 180300>>,
];

export type Lines = Expect<Same<Screen<Lua<'print("a") print("b")'>>, { '01': 'a'; '02': 'b'; }>>;
