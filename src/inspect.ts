/**
 * `debug.traceback` and `debug.getinfo`, which look at the calls that are running. A function is at the place of the call
 * that it made, and what it is and what it is called are in the call that it was made by, which is one further out.
 */
import type {
	LineIn,
	PlaceOf,
	SourceKey,
	SourceOf,
} from './chunks.ts';
import type {
	Evaluate,
	EvaluateList,
	Text,
	TypeOf,
} from './evaluate.ts';
import type { ToInteger } from './floats.ts';
import type { Allocate } from './heap.ts';
import type { FromText, SubtractOne } from './integers.ts';
import type { CountOf } from './library.ts';
import type { World } from './machine.ts';
import type { Read } from './memory.ts';
import type { HandlerOf } from './metamethods.ts';
import type { CalleeOrigin } from './names.ts';
import type { NativeEnd } from './natives.ts';
import type { EndOfFunction } from './syntax.ts';
import type { FindThread } from './threads.ts';

/** Without the variables that wait to be closed. */
type Above<Calls> = Calls extends ['close', unknown, infer Outer] ? Above<Outer> : Calls;

type OuterOf<Calls> = Calls extends [unknown, unknown, infer Outer] ? Above<Outer> : 0;

/** The calls from a level on, or 0 when there are fewer. */
type AtLevel<Calls, Level> = Calls extends 0 ? 0 : Level extends '0' ? Calls : AtLevel<OuterOf<Calls>, SubtractOne<Level>>;

type PositionIn<Calls> = Calls extends [[unknown, unknown, unknown, unknown, unknown, infer Position], unknown, unknown] ? Position : 0;

type IsNative<Calls> = PositionIn<Calls> extends `${string}${NativeEnd}` ? true : false;

/** What a call called, or 'main' for the whole program. `Id` is the coroutine that it is in. */
type CalledBy<Calls, Heap, Id> =
	Calls extends ['pcall', unknown, infer Outer]
		? Above<Outer> extends [[unknown, unknown, unknown, unknown, infer Values, unknown], infer Variables, unknown]
			? EvaluateList<Values, Variables, Heap> extends [infer Protected, ...unknown[]] ? Protected : 'nil'
			: 'nil'
		: Calls extends [[infer Kind, infer Key extends string, infer Callee, ...unknown[]], infer Variables, unknown]
			? (Kind extends 'each' ? Read<Variables, Key> extends `${infer Iterator}›${string}` ? Iterator : 'nil' : Kind extends 'close' | '' ? 'nil' : Evaluate<Callee, Variables, Heap>) extends infer Value
				? Value extends `{${string}` ? HandlerOf<Value, '__call', Heap> : Value
				: never
			: Heap extends `${string}⟨@${Id & string}⟩${infer Body}⟨${string}` ? Body : 'main';

/** What the code calls the function, as `[kind, name]`. The names in library functions are not for programs. */
type NameIn<Calls> =
	Calls extends [infer Code, infer Variables, unknown] ? IsNative<Calls> extends true ? 0 : CalleeOrigin<Code, Variables> : 0;

/** Where a function starts, which is 0 when it is not written in Lua, 'main' for the program and `['chunk', id]` for loaded code. */
type StartOf<Callee, Heap, Blocks> =
	Callee extends 'main' ? 'main'
		: Heap extends `${string}⟨${Callee & string}⟩#${infer Label}@${string}`
			? Label extends `=${infer Id}` ? ['chunk', Id]
				: Blocks extends Record<Label, [unknown, unknown, unknown, unknown, unknown, infer Position]> ? Position extends `${string}${NativeEnd}` ? 0 : Position : 0
			: 0;

/** The global variable that has a function. */
type GlobalWith<Cells, Callee> =
	Cells extends `${string}⟨{0."${infer Name}⟩${infer Value}⟨${infer Rest}` ? Value extends Callee ? Name : GlobalWith<`⟨${Rest}`, Callee> : '';

type Shown<Origin, Callee, Heap, Blocks, Source> =
	Origin extends [infer Kind extends string, infer Name extends string] ? `${Kind} '${Name}'`
		: Callee extends `:${infer Name}` ? `function '${Name}'`
		: [StartOf<Callee, Heap, Blocks>, GlobalWith<Heap, Callee>] extends [infer Start, infer Global extends string]
			? Start extends 'main' | unknown[] ? 'main chunk'
				: Global extends '' ? PlaceOf<Start, Source, Blocks> extends infer Place extends string ? Place extends '' ? '?' : `function <${Place}>` : never
				: `function '${Global}'`
			: never;

type Lines<Calls, Heap, Id, Blocks, Source, Result extends string> =
	Calls extends [unknown, unknown, unknown]
		? OuterOf<Calls> extends infer Outer
			// a library function can have several calls of its own
			? [IsNative<Calls>, IsNative<Outer>] extends [true, true] ? Lines<Outer, Heap, Id, Blocks, Source, Result>
				: [PlaceOf<PositionIn<Calls>, Source, Blocks>, Shown<NameIn<Outer>, CalledBy<Outer, Heap, Id>, Heap, Blocks, Source>] extends [infer Place extends string, infer Name extends string]
					? Lines<Outer, Heap, Id, Blocks, Source, `${Result}\n\t${Place extends '' ? '[C]' : Place}: in ${Name}`>
					: never
			: never
		: `${Result}${Id extends 0 ? '\n\t[C]: in ?' : ''}`;

type Traceback<Heading extends string, Level, Calls, Heap, Id, Blocks, Source> =
	Calls extends [unknown, unknown, unknown]
		? Level extends '0'
			? Shown<NameIn<Calls>, CalledBy<Calls, Heap, Id>, Heap, Blocks, Source> extends infer Name extends string
				? Lines<Calls, Heap, Id, Blocks, Source, `${Heading}\n\t[C]: in ${Name}`> : never
			: Lines<AtLevel<Calls, SubtractOne<Level>>, Heap, Id, Blocks, Source, Heading>
		: Heading;

type Heading<Message> = Message extends 'nil' ? '"stack traceback:' : Text<Message> extends infer Shown extends string ? `"${Shown}\nstack traceback:` : never;

/** The calls to look at, the coroutine that they are in, the arguments after that one, and the level to start from. */
type Target<Values, Calls, W extends World> =
	Values extends never ? never
		: (W[3] extends [infer Id, ...unknown[]] ? Id : 0) extends infer Running
			? Values extends [`@${infer Id}`, ...infer Rest]
				? Running extends Id ? [Calls, Running, Rest, '1']
					: [FindThread<W[2], Id> extends ['suspended', infer Saved] | ['failed', [unknown, infer Saved]] ? Saved : 0, Id, Rest, '0']
				: [Calls, Running, Values, '1']
			: never;

type VariablesOf<Captured, Result extends unknown[] = []> = Captured extends `${string}¦${infer Rest}` ? VariablesOf<Rest, [...Result, 0]> : Result;

/** The name of a chunk can have the same characters as what comes before the line. */
type LineOnly<Place> = Place extends `${string}${':' | ' '}${infer Rest}` ? LineOnly<Rest> : FromText<Place>;

type LineAt<Position, Source, Blocks> = Position extends 0 ? '-1' : PlaceOf<Position, Source, Blocks> extends infer Place ? Place extends '' ? '-1' : LineOnly<Place> : never;

type SourceFields<Start, Source, Blocks> =
	Start extends 0 ? ['"=[C]', '"[C]', '"C', '-1', '-1']
		: (Start extends [unknown, infer Id] ? Blocks extends Record<SourceKey<Id>, infer Found> ? Found : never : SourceOf<Start, Source, Blocks>) extends [infer Short extends string, infer Code, infer Name extends string]
			? Start extends 'main' | unknown[] ? [`"${Name}`, `"${Short}`, '"main', '0', '0']
				: [`"${Name}`, `"${Short}`, '"Lua', LineAt<Start, Source, Blocks>, FromText<LineIn<Code, EndOfFunction<Code, Start>>>]
			: never;

type ParameterFields<Callee, Start, Heap, Blocks> =
	Start extends 'main' ? ['1', '0', 'true']
		: Heap extends `${string}⟨${Callee & string}⟩#${infer Label}@⟩¦${infer Captured}⟨${string}`
			? Start extends unknown[] ? [CountOf<VariablesOf<Captured>>, '0', 'true']
				: Blocks extends Record<Label, [unknown, infer Names, ...unknown[]]>
					? [CountOf<VariablesOf<Captured>>, ...(Names extends [...infer Named, '...'] ? [CountOf<Named>, 'true'] : [CountOf<Names>, 'false'])]
					: ['0', '0', 'true']
			: ['0', '0', 'true'];

/** What each option adds. */
interface FieldNames {
	S: ['source', 'short_src', 'what', 'linedefined', 'lastlinedefined'];
	l: ['currentline'];
	n: ['namewhat', 'name'];
	u: ['nups', 'nparams', 'isvararg'];
	t: ['istailcall', 'extraargs'];
	r: ['ftransfer', 'ntransfer'];
	f: ['func'];
	L: [];
}

type FieldsOf<Option, Callee, Origin, Position, Start, Heap, Blocks, Source> =
	Option extends 'S' ? SourceFields<Start, Source, Blocks>
		: Option extends 'l' ? [LineAt<Position, Source, Blocks>]
		: Option extends 'n' ? Origin extends [infer Kind extends string, infer Name extends string] ? [`"${Kind}`, `"${Name}`] : ['"']
		: Option extends 'u' ? ParameterFields<Callee, Start, Heap, Blocks>
		: Option extends 't' ? ['false', '0']
		: Option extends 'r' ? ['0', '0']
		: Callee extends 'main' ? [] : [Callee];

type AddFields<Heap extends string, Table extends string, Names, Values> =
	[Names, Values] extends [[infer Name extends string, ...infer Names2], [infer Value extends string, ...infer Values2]]
		? AddFields<`${Heap}${Table}."${Name}⟩${Value}⟨`, Table, Names2, Values2> : Heap;

type Describe<Options, Heap, Table extends string, Callee, Origin, Position, Start, Blocks, Source> =
	Options extends `${infer Option}${infer Rest}`
		? Option extends keyof FieldNames
			? AddFields<Heap & string, Table, FieldNames[Option], FieldsOf<Option, Callee, Origin, Position, Start, Heap, Blocks, Source>> extends infer Changed
				? Describe<Rest, Changed, Table, Callee, Origin, Position, Start, Blocks, Source> : never
			: `!bad argument #2 to 'debug.getinfo' (invalid option${Option extends '>' ? ' \'>\'' : ''})`
		: [[Table], Heap];

/** The function, what the code calls it, and where it is. */
type Level<Calls, Inner, Heap, Id> = Calls extends 0 ? 0 : [CalledBy<Calls, Heap, Id>, NameIn<Calls>, PositionIn<Inner>];

/** Levels can be floats without a fraction. */
type ToLevel<Value> = Value extends `.${string}` ? ToInteger<Value> : Value;

type AtInteger<Wanted, Calls, Heap, Id> =
	Wanted extends `-${string}` ? 0
		: Wanted extends '0' ? Level<Calls, 0, Heap, Id>
		: AtLevel<Calls, SubtractOne<Wanted>> extends infer Inner ? Level<OuterOf<Inner>, Inner, Heap, Id> : never;

type GetInfo<Wanted, Options, Calls, Heap, Id, Blocks, Source> =
	Wanted extends '' ? never
		: (Wanted extends `${'(' | ':'}${string}` ? [Wanted, 0, 0] : AtInteger<ToLevel<Wanted>, Calls, Heap, Id>) extends [infer Callee, infer Origin, infer Position]
			? Allocate<Heap> extends [infer Table extends string, infer Changed extends string]
				? Describe<Options, `${Changed}{${Table}#⟩0⟨`, `{${Table}`, Callee, Origin, Position, StartOf<Callee, Heap, Blocks>, Blocks, Source>
				: never
			: [['nil'], Heap];

/** Gives the results and the heap after them, or an error. */
export type Inspect<Name, Values, Heap extends string, Calls, W extends World, Source> =
	Name extends '' ? never
		: Target<Values, Above<Calls>, W> extends [infer There, infer Id, infer Given, infer Start]
			? [Given extends [infer First, ...unknown[]] ? First : 'none', Given extends [unknown, infer Second, ...unknown[]] ? Second : 'nil'] extends [infer First, infer Second]
				? Name extends 'debug.traceback'
					? First extends 'none' ? [[Traceback<Heading<'nil'>, Start, There, Heap, Id, W[0], Source>], Heap]
						: TypeOf<First> extends 'string' | 'number' | 'nil'
							? [[Traceback<Heading<First>, Second extends 'nil' ? Start : ToLevel<Second>, There, Heap, Id, W[0], Source>], Heap]
							: [[First], Heap]
					: First extends 'none' ? '!bad argument #1 to \'debug.getinfo\' (number expected, got no value)'
					: TypeOf<First> extends 'number' | 'function'
						? GetInfo<First, Second extends `"${infer Options}` ? Options : 'Slnrutf', There, Heap, Id, W[0], Source>
						: `!bad argument #1 to 'debug.getinfo' (number expected, got ${TypeOf<First>})`
				: never
			: never;
