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

export type Errors = [
	Expect<Same<Lua<'print(1)\nprint(nothing.here)'>, '1\nerror: line 2: attempt to index a nil value (field \'here\')'>>,
	Expect<Same<Eval<'local x = nil\nx()'>, { error: 'line 2: attempt to call a nil value (local \'x\')'; }>>,
	Expect<Same<Lua<'local x = = 1'>, 'error: line 1: unexpected symbol near \'=\''>>,
	Expect<Same<Lua<'\n\nif true then'>, 'error: line 3: \'end\' expected near <eof>'>>,
	Expect<Same<Lua<'print(1 / 2)'>, 'error: line 1: \'/\' makes floats, which are not supported'>>,
	Expect<Same<Lua<'print("‹")'>, 'error: ‹ › ⟨ ⟩ and ¦ cannot be used in a program'>>,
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
