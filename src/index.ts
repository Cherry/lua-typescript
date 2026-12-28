import type {
	FromTypes,
	Input,
	IsWide,
	ToType,
} from './convert.ts';
import type { Text } from './evaluate.ts';
import type { LineOf, Tokens } from './lexer.ts';
import type { WrittenInLua } from './library.ts';
import type {
	Machine,
	Run,
	Slice,
	World,
} from './machine.ts';
import type { EmptyHeap, Pack, Reserved } from './memory.ts';
import type { Parse } from './parser.ts';

export type { Input } from './convert.ts';

/** A program that can be run a part at a time. */
export type Program = [state: unknown, source: unknown];

/** Puts what a program uses of the library that is written in Lua in front of it. */
type Prepare<Source extends string, Names extends string = keyof WrittenInLua> =
	Names extends keyof WrittenInLua ? Source extends `${string}${Names}${string}` ? `${WrittenInLua[Names]}${Source}` : Source : never;

type Load<Source extends string, Arguments> =
	Source extends `${string}${Reserved}${string}`
		? [['error', '"‹ › ⟨ ⟩ and ¦ cannot be used in a program', EmptyHeap, ''], Source]
		: Parse<Tokens<Source>> extends infer Parsed
			? Parsed extends [infer Blocks extends World[0], infer Scope]
				? FromTypes<Arguments, Builtins<Scope>> extends [infer Values, infer Heap extends string]
					? [Machine<Blocks['0'], `‹...›${Pack<Values>}¦`, Heap, [], [Blocks, '', [], []]>, Source]
					: never
				: Parsed extends ['!', infer Message extends string, infer Rest]
					? [['error', `"line ${LineOf<Source, Rest>}: ${Message}`, EmptyHeap, ''], Source]
					: never
			: never;

/** Builtins that the program replaces start out as globals with the builtin in it. */
type Builtins<Scope, Heap extends string = EmptyHeap> =
	Scope extends `${string}⟨${infer Name}⟩${infer Rest}` ? Builtins<Rest, `${Heap}${Name}⟩${Name}⟨`> : Heap;

/**
 * Starts a program without running it. The compiler allows 5 million instantiations for each statement, so a program
 * that needs more can go on in the next one:
 *
 * ```ts
 * type A = Resume<Start<'...'>>;
 * type B = Resume<A>;
 * type Result = Output<B>;
 * ```
 */
export type Start<Source extends string, Arguments extends readonly Input[] = []> =
	IsWide<[Source, Arguments]> extends true ? [['unknown'], Source] : Load<Prepare<Source>, Arguments>;

/** Runs up to 900 instructions for each element of `Slices`. */
export type Resume<Loaded, Slices extends unknown[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]> =
	Slices extends [unknown, ...infer Rest]
		? Loaded extends [infer State, infer Source]
			? Slice<State, Source> extends infer Next
				? Next extends ['finished' | 'error' | 'unknown', ...unknown[]] ? [Next, Source] : Resume<[Next, Source], Rest>
				: never
			: never
		: Loaded;

type Finish<Loaded> = Loaded extends [infer State, infer Source] ? Run<State, Source> : never;

type Trim<Printed> = Printed extends `${infer Lines}\n` ? Lines : Printed;

type OutputOf<State> =
	State extends ['finished', unknown, unknown, infer Printed] ? Trim<Printed>
		: State extends ['unknown'] ? string
		: State extends ['error', infer Value, unknown, infer Printed extends string] ? `${Printed}error: ${Text<Value>}`
		: State extends Machine<unknown, string, string, unknown, infer W extends World> ? `${W[1]}(still running)` : never;

type ValueOf<State> =
	State extends ['finished', infer Values, infer Heap, unknown]
		? Values extends [infer Value] ? ToType<Value, Heap>
			: Values extends [] ? undefined
			: { [Position in keyof Values]: ToType<Values[Position], Heap> }
		: State extends ['error', infer Value, unknown, unknown] ? { error: Text<Value>; }
		: State extends ['unknown'] ? unknown : { error: 'still running'; };

/** What a program that was started has printed so far. */
export type Output<Loaded> = Loaded extends [infer State, unknown] ? OutputOf<State> : never;

/** What a program that was started has returned. */
export type Result<Loaded> = Loaded extends [infer State, unknown] ? ValueOf<State> : never;

/**
 * Runs a Lua program and gives what it prints.
 *
 * ```ts
 * type Hello = Lua<'print("Hello from a type")'>;
 * ```
 */
export type Lua<Source extends string, Arguments extends readonly Input[] = []> = OutputOf<Finish<Start<Source, Arguments>>>;

/**
 * Runs a Lua program and gives what it returns, as a type. `Arguments` are what `...` is in the program.
 *
 * ```ts
 * type Five = Eval<'local a, b = ... return a + b', [2, 3]>;
 * ```
 */
export type Eval<Source extends string, Arguments extends readonly Input[] = []> = ValueOf<Finish<Start<Source, Arguments>>>;

/** Two digits, so that the lines below each other start at the same place. */
type LineNumber<Before extends unknown[]> = `${Before['length'] & number}` extends infer Name extends string ? Name extends `${string}${string}${infer _}` ? Name : `0${Name}` : never;

type Lines<Printed extends string, Before extends unknown[] = [0], Result = unknown> =
	Printed extends `${infer Line}\n${infer Rest}`
		? Lines<Rest, [...Before, 0], Result & Record<LineNumber<Before>, Line>>
		: Result & Record<LineNumber<Before>, Printed>;

/** One property for each line that a program printed, since editors show text with line breaks as one long line. */
export type Screen<Printed> = Printed extends string ? Lines<Printed> extends infer All ? { [Line in keyof All]: All[Line] } : never : never;
