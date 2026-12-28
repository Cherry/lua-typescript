/**
 * Runs instructions. `Step` is one long loop of tail calls, which the compiler stops after 1,000, so it gives up its
 * state a little before that and `Run` starts it again from there.
 *
 * An argument of a tail call is only worked out when something needs it. Everything that changes goes through an
 * `infer` first, since a value that nothing reads would otherwise become a longer and longer chain of work to do.
 *
 * What the compiler counts is every type inside of a type that it fills in, so the instructions that programs run the
 * most come first, and match what they need in one pattern.
 */
import type {
	Evaluate,
	EvaluateList,
	Falsy,
	FindError,
	Index,
	Less,
	NotANumber,
	TypeOf,
} from './evaluate.ts';
import type { Empty, Fuel, FullTank } from './fuel.ts';
import type {
	Allocate,
	Append,
	NewTable,
	Next,
	SetIndex,
	SetKeys,
} from './heap.ts';
import type {
	Add,
	AddOne,
	Compare,
	Increment,
} from './integers.ts';
import type { LineOf } from './lexer.ts';
import type { Call, Pure, QuickName } from './library.ts';
import type {
	Pack,
	Read,
	Unpack,
	Write,
	WriteHeap,
} from './memory.ts';
import type {
	FindHandler,
	FindNode,
	HandlerOf,
	Patch,
} from './metamethods.ts';
import type { NextDigit } from './tables.ts';
import type { FindThread, SetThread } from './threads.ts';

/**
 * What few instructions need:
 *
 * - `blocks` are the program's instructions by label. With `any`, the compiler does not work out all of them to check them
 * - `output` is what was printed
 * - `threads` are the coroutines
 * - `resumed` are the coroutines that are running, innermost first, as `[id, call that resumed it, builtin, outer]`
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see above
export type World = [blocks: Record<string, any>, output: string, threads: unknown, resumed: unknown];

/**
 * - `Code` is the instruction to run, `[operator, key, a, next, b, position]`, or the label of one
 * - `Calls` are the calls to return to, as `[key, next, variables, calls]`. The key says where the results go: `‹name›`
 *   is a new variable, `=‹name›` one that is there already, `…‹name›` gets all of the results and '' none of them. For
 *   `pcall` it is 'pcall'
 */
export type Machine<
	Code = unknown,
	Variables extends string = string,
	Heap extends string = string,
	Calls = unknown,
	W extends World = World,
> = ['running', Code, Variables, Heap, Calls, W];

type Failed<Message, Code, Variables, Heap, Calls, W> = ['failed', Message, Code, Variables, Heap, Calls, W];

/** One that is a label goes on to the block with it. The next ones can be anything, since they are only looked at as they run. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- `Step` reads the parts by index, which costs less than a pattern
type Instruction = string | readonly [operator: string, key: any, a: any, next: any, b: any, position: any];

type Step<Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	F extends Empty ? Machine<Code, Variables, Heap, Calls, W>
		: Code[0] extends 'let' | 'set' | 'if' | 'loop' | 'return'
			? Evaluate<Code[2], Variables, Heap> extends infer Value extends string
				? Value extends `!${string}` ? Failed<Value, Code, Variables, Heap, Calls, W>
					: Code[0] extends 'let' ? Step<Code[3], `${Code[1]}${Value}¦${Variables}`, Heap, Calls, W, F['n']>
					: Code[0] extends 'if' ? Value extends Falsy ? Step<W[0][Code[1]], Variables, Heap, Calls, W, F['n']> : Step<Code[3], Variables, Heap, Calls, W, F['n']>
					: Code[0] extends 'set'
						? Variables extends `${infer Before}${Code[1]}${string}¦${infer After}`
							? Step<Code[3], `${Before}${Code[1]}${Value}¦${After}`, Heap, Calls, W, F['n']>
							: Step<Code[3], `${Code[1]}${Value}¦${Variables}`, Heap, Calls, W, F['n']>
						: Code[0] extends 'loop'
							? Value extends Falsy ? Step<Code[3], Variables, Heap, Calls, W, F['n']>
								// everything in front of the mark was made in the loop, and the next time around makes its own
								: Variables extends `${string}${Code[1]}¦${infer Outer}` ? Step<W[0][Code[4]], `${Code[1]}¦${Outer}`, Heap, Calls, W, F['n']>
								: never
							: Calls extends [infer Into extends string, infer After extends Instruction, infer Outer extends string, infer Rest]
								? Into extends `‹${string}` ? Step<After, `${Into}${Value}¦${Outer}`, Heap, Rest, W, F['n']>
									: Step<After, Deliver<Into, [Value], Outer>, Heap, Rest, W, F['n']>
								: Return<[Value], Heap, Calls, W, F['n']['n']>
				: never
			: Code[0] extends 'next' | 'increment' | 'index' | 'append' | 'global' | 'set box'
				? Code[0] extends 'next'
					? Variables extends `${string}${Code[1]}${infer Count}¦${infer Limit}¦${infer Outer}`
						? Count extends Limit ? Step<W[0][Code[3]], Outer, Heap, Calls, W, F['n']>
							: AddOne<Count> extends infer Counted extends string
								? Step<W[0][Code[2]], `${Code[1]}${Counted}¦${Limit}¦${Outer}`, Heap, Calls, W, F['n']>
								: never
						: never
					: Code[0] extends 'increment'
						? Variables extends `${infer Before}${Code[1]}${infer Count}¦${infer After}`
							? NextDigit[Count] extends infer Digit extends string
								? string extends Digit ? Step<['set', Code[1], Code[2], Code[3], 0, 0], Variables, Heap, Calls, W, F['n']>
									: Step<Code[3], `${Before}${Code[1]}${Digit}¦${After}`, Heap, Calls, W, F['n']>
								: never
							: never
						: (Code[0] extends 'global' ? Store<Heap, Code[1], Evaluate<Code[2], Variables, Heap>>
							: Code[0] extends 'set box' ? Store<Heap, Read<Variables, Code[1]>, Evaluate<Code[2], Variables, Heap>>
							: Code[0] extends 'append' ? Append<Heap, Evaluate<Code[1], Variables, Heap>, Evaluate<Code[2], Variables, Heap>>
							: SetIndex<Heap, Evaluate<Code[1], Variables, Heap>, Evaluate<Code[2], Variables, Heap>, Evaluate<Code[4], Variables, Heap>>) extends infer Changed extends string
							? Changed extends `!${string}` ? Failed<Changed, Code, Variables, Heap, Calls, W>
								: Step<Code[3], Variables, Changed, Calls, W, F['n']>
							: never
				: Code[0] extends 'call'
					? Evaluate<Code[2], Variables, Heap> extends infer Callee extends string
						? Heap extends `${string}⟨${Callee}⟩#${infer Label}@${infer Captured}⟨${string}`
							? W[0][Label] extends infer Start extends Instruction
								? Bind<Start[1], Code[4], Variables, Heap, Captured> extends infer Inner extends string
									? Inner extends `${string}›!${string}` ? Failed<Inner, Code, Variables, Heap, Calls, W>
										: Step<Start[3], Inner, Heap, [Code[1], Code[3], Variables, Calls], W, F['n']>
									: never
								: never
							: Callee extends `:${infer Name extends QuickName}`
								? Pure<Name, EvaluateList<Code[4], Variables, Heap>, Heap> extends infer Value extends string
									? Value extends `!${string}` ? Failed<Value, Code, Variables, Heap, Calls, W>
										: Step<Code[3], Deliver<Code[1], [Value], Variables>, Heap, Calls, W, F['n']>
									: never
								: Inserted<Callee, Code[4], Variables, Heap> extends infer Changed extends `${string}⟨` ? Step<Code[3], Deliver<Code[1], [], Variables>, Changed, Calls, W, F['n']>
								: Callee extends `!${string}` ? Failed<Callee, Code, Variables, Heap, Calls, W>
								: EvaluateList<Code[4], Variables, Heap> extends infer Values
									? FindError<Values> extends '' ? Enter<Callee, Values, Heap, [Code[1], Code[3], Variables, Calls], W, F['n']['n'], Code>
										: Failed<FindError<Values>, Code, Variables, Heap, Calls, W>
									: never
						: never
					: Code[0] extends 'end'
						? Calls extends [infer Into extends string, infer After extends Instruction, infer Outer extends string, infer Rest]
							? Step<After, Into extends '' ? Outer : Deliver<Into, [], Outer>, Heap, Rest, W, F['n']>
							: Return<[], Heap, Calls, W, F['n']['n']>
						: Code[0] extends 'mark' ? Step<Code[3], `${Code[1]}¦${Variables}`, Heap, Calls, W, F['n']>
						: Code[0] extends 'range' ? Step<W[0][Code[3]], `${Code[1]}${Variables}`, Heap, Calls, W, F['n']>
						: Code[0] extends 'for'
							? Evaluate<Code[2][0], Variables, Heap> extends infer From extends string
								? Evaluate<Code[2][1], Variables, Heap> extends infer To extends string
									? IsAfter<From, To> extends infer Skipped
										? Skipped extends 'nil' ? Failed<StartFor<[From, To, '1'], Code, Variables, Heap>, Code, Variables, Heap, Calls, W>
											: Skipped extends 'true' ? Step<W[0][Code[4]], Variables, Heap, Calls, W, F['n']>
											: Step<W[0][Code[3]], `${Code[1]}${From}¦${To}¦${Variables}`, Heap, Calls, W, F['n']>
										: never
									: never
								: never
							: Code[0] extends 'next by'
								? Variables extends `${string}${Code[1]}${infer Count}¦${infer Limit}¦${infer By}¦${infer Outer}`
									? Add<Count, By> extends infer After extends string
										? IsPast<After, Limit, By> extends true ? Step<W[0][Code[3]], Outer, Heap, Calls, W, F['n']>
											: Step<W[0][Code[2]], `${Code[1]}${After}¦${Limit}¦${By}¦${Outer}`, Heap, Calls, W, F['n']>
										: never
									: never
								: Code extends string ? Step<W[0][Code], Variables, Heap, Calls, W, F['n']>
								: Code[0] extends 'returns'
									? EvaluateList<Code[2], Variables, Heap> extends infer Values
										? FindError<Values> extends '' ? Return<Values, Heap, Calls, W, F['n']['n']>
											: Failed<FindError<Values>, Code, Variables, Heap, Calls, W>
										: never
									: Code[0] extends 'tail call'
										? [Evaluate<Code[2], Variables, Heap>, ...EvaluateList<Code[4], Variables, Heap>] extends [infer Callee, ...infer Values]
											? FindError<[Callee, ...Values]> extends '' ? Enter<Callee, Values, Heap, Calls, W, F['n']['n'], Code>
												: Failed<FindError<[Callee, ...Values]>, Code, Variables, Heap, Calls, W>
											: never
										: Code[0] extends 'each' ? Each<Code, Variables, Heap, Calls, W, F['n']['n']>
										: Rare<Code, Variables, Heap> extends infer Result
											? Result extends ['ok', infer After extends Instruction, infer Changed extends string, infer Heap2 extends string]
												? Step<After, Changed, Heap2, Calls, W, F['n']>
												: Failed<Result, Code, Variables, Heap, Calls, W>
											: never;

/** Puts arguments in front of the variables that the function captured, where they are found first. */
type Bind<Names, Arguments, Variables, Heap, Captured extends string> =
	Names extends [infer Name extends `‹${string}`]
		? Arguments extends [infer A] ? `${Name}${Evaluate<A, Variables, Heap> & string}¦${Captured}`
			: BindEach<Names, EvaluateList<Arguments, Variables, Heap>, Captured>
		: Names extends [infer Name extends `‹${string}`, infer Name2 extends `‹${string}`]
			? Arguments extends [infer A, infer B]
				? `${Name}${Evaluate<A, Variables, Heap> & string}¦${Name2}${Evaluate<B, Variables, Heap> & string}¦${Captured}`
				: BindEach<Names, EvaluateList<Arguments, Variables, Heap>, Captured>
			: BindEach<Names, EvaluateList<Arguments, Variables, Heap>, Captured>;

type BindEach<Names, Values, Variables extends string> =
	Names extends [infer Name extends string, ...infer Rest]
		? Name extends '...' ? FindError<Values> extends `!${string}` ? `‹%›${FindError<Values>}¦` : `‹...›${Pack<Values>}¦${Variables}`
			: Values extends [infer Value extends string, ...infer Others] ? BindEach<Rest, Others, `${Name}${Value}¦${Variables}`>
			: BindEach<Rest, [], `${Name}nil¦${Variables}`>
		: Values extends [] ? Variables
		// arguments without a parameter can still be errors
		: FindError<Values> extends `!${string}` ? `‹%›${FindError<Values>}¦` : Variables;

type FirstOf<Values> = Values extends [infer Value, ...unknown[]] ? Value : 'nil';

/** Calls anything with values that are known. `Calls` has the call itself in front, unless it is a tail call. */
type Enter<Callee, Values, Heap extends string, Calls, W extends World, F extends Fuel, Code> =
	Callee extends `(${string}`
		? Heap extends `${string}⟨${Callee}⟩#${infer Label}@${infer Captured}⟨${string}`
			? W[0][Label] extends [unknown, infer Names, unknown, infer Body extends Instruction, unknown, unknown]
				? BindEach<Names, Values, Captured> extends infer Inner extends string ? Step<Body, Inner, Heap, Calls, W, F['n']> : never
				: never
			: never
		: Callee extends `:${infer Name}`
			? Name extends 'pcall' | 'xpcall'
				? Values extends [infer Protected, ...infer Rest]
					? Name extends 'pcall' ? Enter<Protected, Rest, Heap, ['pcall', 0, '', Calls], W, F['n'], 0>
						: Rest extends [infer Handler, ...infer Rest2] ? Enter<Protected, Rest2, Heap, ['pcall', Handler, '', Calls], W, F['n'], 0>
						: Failed<'!bad argument #2 to \'xpcall\' (value expected)', Code, '', Heap, Calls, W>
					: Failed<`!bad argument #1 to '${Name}' (value expected)`, Code, '', Heap, Calls, W>
				: Name extends `coroutine.${string}` | `wrap ${string}` ? EnterCoroutine<Name, Values, Heap, Calls, W, F['n'], Code>
				: FindHandler<Name, Values, Heap> extends [infer Handler, infer Arguments, infer After]
				// the builtin needs a metamethod first, and is called again with its result
					? Enter<Handler, Arguments, Heap, ['‹*›', After, '', Calls], W, F['n'], Code>
					: Call<Name, Values, Heap> extends infer Called
						? Called extends [infer Results, infer Changed extends string, infer Printed extends string]
							? Return<Results, Changed, Calls, Printed extends '' ? W : [W[0], `${W[1]}${Printed}`, W[2], W[3]], F['n']>
							: Failed<Called, Code, '', Heap, Calls, W>
						: never
			: HandlerOf<Callee, '__call', Heap> extends infer Handler
				? Handler extends 'nil' ? Failed<`!attempt to call a ${TypeOf<Callee>} value${NameOf<Code>}`, Code, '', Heap, Calls, W>
					: Values extends unknown[] ? Enter<Handler, [Callee, ...Values], Heap, Calls, W, F['n'], Code> : never
				: never;

/** `table.insert` at the end of a table is common enough to have a shorter way. It gives nothing when that does not work. */
type Inserted<Callee, Values, Variables, Heap extends string> =
	Callee extends ':table.insert'
		? Values extends [infer Table, infer Value] ? Append<Heap, Evaluate<Table, Variables, Heap> & string, Evaluate<Value, Variables, Heap> & string> : 0
		: 0;

type Store<Heap extends string, Name extends string, Value extends string> = Value extends `!${string}` ? Value : WriteHeap<Heap, Name, Value>;

/** Stores results where the call wants them. */
type Deliver<Key, Values, Variables extends string> =
	Key extends `‹${string}` ? `${Key}${FirstOf<Values> & string}¦${Variables}`
		: Key extends `…${infer Name}` ? `${Name}${Pack<Values>}¦${Variables}`
		: Key extends `=${infer Name}` ? Write<Variables, Name, FirstOf<Values> & string>
		: Variables;

/** Returns values to the last call. Returning from the main program ends it. */
type Return<Values, Heap extends string, Calls, W extends World, F extends Fuel> =
	Calls extends [infer Key, infer Next extends Instruction | 0, infer Outer extends string, infer Rest]
		? Key extends 'pcall' ? Values extends unknown[] ? Return<['true', ...Values], Heap, Rest, W, F['n']> : never
			: Deliver<Key, Values, Outer> extends infer Changed extends string ? Next extends Instruction ? Step<Next, Changed, Heap, Rest, W, F['n']> : never : never
		: W[3] extends [infer Id, infer Resumer, infer Builtin, infer Outer]
			? SetThread<W[2], Id, 'dead'> extends infer Threads
				? Return<Builtin extends 'resume' ? Values extends unknown[] ? ['true', ...Values] : never : Values, Heap, Resumer, [W[0], W[1], Threads, Outer], F['n']>
				: never
			: ['finished', Values, Heap, W[1]];

type EnterCoroutine<Name, Values, Heap extends string, Calls, W extends World, F extends Fuel, Code> =
	Name extends 'coroutine.create' | 'coroutine.wrap'
		? Allocate<Heap> extends [infer Id extends string, infer Changed extends string]
			? TypeOf<FirstOf<Values>> extends 'function'
				? Return<[Name extends 'coroutine.wrap' ? `:wrap ${Id}` : `@${Id}`], Changed, Calls, [W[0], W[1], [Id, ['start', FirstOf<Values>], W[2]], W[3]], F['n']>
				: Failed<`!bad argument #1 to '${Name extends 'coroutine.wrap' ? 'wrap' : 'create'}' (function expected)`, Code, '', Heap, Calls, W>
			: never
		: Name extends 'coroutine.yield'
			? W[3] extends [infer Id, infer Resumer, infer Builtin, infer Outer]
				? SetThread<W[2], Id, ['suspended', Calls]> extends infer Threads
					? Return<Builtin extends 'resume' ? Values extends unknown[] ? ['true', ...Values] : never : Values, Heap, Resumer, [W[0], W[1], Threads, Outer], F['n']>
					: never
				: Failed<'!attempt to yield from outside a coroutine', Code, '', Heap, Calls, W>
			: Name extends 'coroutine.isyieldable' ? Return<[W[3] extends [] ? 'false' : 'true'], Heap, Calls, W, F['n']>
			: Name extends 'coroutine.running' ? Return<W[3] extends [infer Id extends string, ...unknown[]] ? [`@${Id}`, 'false'] : ['@0', 'true'], Heap, Calls, W, F['n']>
			: Name extends `wrap ${infer Id}` ? Resume<Id, 'wrap', Values, Heap, Calls, W, F['n'], Code>
			: Values extends [`@${infer Id}`, ...infer Rest]
				? Name extends 'coroutine.resume' ? Resume<Id, 'resume', Rest, Heap, Calls, W, F['n'], Code>
					: FindThread<W[2], Id> extends infer State
						? Name extends 'coroutine.status'
							? Return<[State extends 'dead' ? '"dead' : State extends 'running' ? W[3] extends [Id, ...unknown[]] ? '"running' : '"normal' : '"suspended'], Heap, Calls, W, F['n']>
							: State extends 'running' ? Failed<'!cannot close a running coroutine', Code, '', Heap, Calls, W>
							: SetThread<W[2], Id, 'dead'> extends infer Threads ? Return<['true'], Heap, Calls, [W[0], W[1], Threads, W[3]], F['n']> : never
						: never
				: Failed<`!bad argument #1 to '${Name extends `coroutine.${infer Short}` ? Short : ''}' (coroutine expected)`, Code, '', Heap, Calls, W>;

type Resume<Id, Builtin, Values, Heap extends string, Calls, W extends World, F extends Fuel, Code> =
	FindThread<W[2], Id> extends infer State
		? State extends [infer Kind, infer Saved]
			? SetThread<W[2], Id, 'running'> extends infer Threads
				? Kind extends 'start' ? Enter<Saved, Values, Heap, [], [W[0], W[1], Threads, [Id, Calls, Builtin, W[3]]], F['n'], Code>
					: Return<Values, Heap, Saved, [W[0], W[1], Threads, [Id, Calls, Builtin, W[3]]], F['n']>
				: never
			: `cannot resume ${State extends 'dead' ? 'dead' : 'non-suspended'} coroutine` extends infer Message extends string
				? Builtin extends 'resume' ? Return<['false', `"${Message}`], Heap, Calls, W, F['n']> : Failed<`!${Message}`, Code, '', Heap, Calls, W>
				: never
		: never;

/** The next time around a `for ... in`. What `pairs` and `ipairs` use does not need to be called. */
type Each<Code, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Code extends [unknown, infer Key extends string, infer Names, infer Next extends Instruction, infer B extends string, infer Position]
		? Variables extends `${string}${Key}${infer Iterator}›${infer Table}¦${infer Cells}`
			? Iterator extends ':next' | ':ipairs.next'
				? NextItem<Iterator, Table, Names, Cells, Heap> extends infer Found extends string
					? Found extends `‹${string}` ? Step<W[0][B], `${Key}${Iterator}›${Table}¦${Found}`, Heap, Calls, W, F['n']>
						: Found extends `!${string}` ? Failed<Found, Code, Variables, Heap, Calls, W>
						: Step<Next, Variables, Heap, Calls, W, F['n']>
					: never
				: Names extends [infer Name extends string, ...unknown[]]
					? Enter<Iterator, [Table, Read<Cells, Name>], Heap, ['…‹%›', ['bind', Key, Names, Next, B, Position], `${Key}${Iterator}›${Table}¦${Cells}`, Calls], W, F['n'], Code>
					: never
			: never
		: never;

/** The cells of the variables with the next key and value in them, or '' at the end. */
type NextItem<Iterator, Table extends string, Names, Cells, Heap> =
	Names extends [infer Name extends string, infer Name2 extends string]
		? Cells extends `${Name}${infer Key}¦${Name2}${string}¦${infer Outer}`
			? Iterator extends ':next'
				? Next<Heap, Table, Key> extends [infer After extends string, infer Value extends string] ? `${Name}${After}¦${Name2}${Value}¦${Outer}` : ''
				: Increment<Key> extends infer After extends string
					? Index<Table, After, Heap> extends infer Value extends string
						? Value extends 'nil' ? '' : Value extends `!${string}` ? Value : `${Name}${After}¦${Name2}${Value}¦${Outer}`
						: never
					: never
			: never
		: Names extends [infer Name extends string, ...infer Rest]
			? Cells extends `${Name}${infer Key}¦${infer Outer}`
				? (Iterator extends ':next' ? Next<Heap, Table, Key> : [Increment<Key>, Index<Table, Increment<Key>, Heap>]) extends [infer After extends string, infer Value extends string]
					? Value extends 'nil' ? '' : Value extends `!${string}` ? Value : BindNames<Rest, [Value], `${Name}${After}¦${Outer}`>
					: ''
				: never
			: never;

type BindNames<Names, Values, Variables extends string> =
	Names extends [infer Name extends string, ...infer Rest]
		? Values extends [infer Value extends string, ...infer Others] ? BindNames<Rest, Others, Write<Variables, Name, Value>>
			: BindNames<Rest, [], Write<Variables, Name, 'nil'>>
		: Variables;

type Ok<Next, Variables, Heap> = ['ok', Next, Variables, Heap];

/** Instructions that do not run every time around a loop. Gives the next one, the variables and the heap, or an error. */
type Rare<Code, Variables extends string, Heap extends string> =
	Code extends [infer Operator, infer Key extends string, infer A, infer Next, infer B, unknown]
		? Operator extends 'table'
			? EvaluateList<A, Variables, Heap> extends infer Values
				? FindError<Values> extends `!${string}` ? FindError<Values>
					: NewTable<Heap, Values> extends [infer Table extends string, infer Heap2 extends string]
						? B extends [] ? Ok<Next, Deliver<Key, [Table], Variables>, Heap2>
							: SetKeys<Heap2, Table, B, Variables, Heap, Heap2> extends infer Heap3
								? Heap3 extends `!${string}` ? Heap3 : Ok<Next, Deliver<Key, [Table], Variables>, Heap3>
								: never
						: never
				: never
			: Operator extends 'function'
				? Allocate<Heap> extends [infer Id extends string, infer Heap2 extends string]
					? Ok<Next, `${Key}(${Id}¦${Variables}`, `${Heap2}(${Id}⟩#${A & string}@${Key}(${Id}¦${Variables}⟨`>
					: never
				: Operator extends 'for by' ? StartFor<EvaluateList<A, Variables, Heap>, Code, Variables, Heap>
				: Operator extends 'pairs' | 'ipairs'
					? Evaluate<A, Variables, Heap> extends infer Table extends string
						? Table extends `!${string}` ? Table
							: Table extends `{${string}`
								? Ok<Next, StartEach<B, Operator extends 'pairs' ? 'nil' : '0', `${Key}:${Operator extends 'pairs' ? 'next' : 'ipairs.next'}›${Table}¦`, Variables>, Heap>
								: `!bad argument #1 to '${Operator}' (table expected, got ${TypeOf<Table>})`
						: never
					: Operator extends 'in'
						? EvaluateList<A, Variables, Heap> extends infer Values
							? FindError<Values> extends `!${string}` ? FindError<Values>
								: Values extends [infer Iterator extends string, infer State extends string, infer First extends string, ...unknown[]]
									? Ok<Next, StartEach<B, First, `${Key}${Iterator}›${State}¦`, Variables>, Heap>
									: Values extends [infer Iterator extends string, infer State extends string] ? Ok<Next, StartEach<B, 'nil', `${Key}${Iterator}›${State}¦`, Variables>, Heap>
									: Ok<Next, StartEach<B, 'nil', `${Key}${FirstOf<Values> & string}›nil¦`, Variables>, Heap>
							: never
						: Operator extends 'bind'
							? Unpack<Read<Variables, '‹%›'>> extends infer Values
								? FirstOf<Values> extends 'nil' ? Ok<Next, Variables, Heap> : Ok<B, BindNames<A, Values, Variables>, Heap>
								: never
							: Operator extends 'box' ? BoxEach<A, Variables, Heap> extends [infer Boxed, infer Heap2] ? Ok<Next, Boxed, Heap2> : never
							: Operator extends 'undefined' ? Evaluate<A, Variables, Heap> extends 'nil' ? Ok<Next, Variables, Heap> : `!global '${B & string}' already defined`
							: Operator extends 'patch'
								? A extends unknown[] ? Ok<Patch<A, B, Read<Variables, '‹*›'>>, Variables, Heap> : never
								: Evaluate<A, Variables, Heap> extends infer Value extends string
									? Value extends `!${string}` ? Value
										: Operator extends 'new box'
											? Allocate<Heap> extends [infer Id extends string, infer Heap2 extends string] ? Ok<Next, `${Key}&${Id}¦${Variables}`, `${Heap2}&${Id}⟩${Value}⟨`> : never
											: Operator extends 'merge' ? Ok<Exclude<Next, 0>, `${Key}${Value}¦${Variables}`, Heap>
											: Ok<(Value extends Falsy ? 'or' : 'and') extends Operator ? B : Next, `${Key}${Value}¦${Variables}`, Heap>
									: never
		: never;

type BoxEach<Names, Variables extends string, Heap extends string> =
	Names extends [infer Name extends string, ...infer Rest]
		? Allocate<Heap> extends [infer Id extends string, infer Heap2 extends string]
			? BoxEach<Rest, Write<Variables, Name, `&${Id}`>, `${Heap2}&${Id}⟩${Read<Variables, Name>}⟨`>
			: never
		: [Variables, Heap];

/** The cell of the iterator, and the variables right after it. */
type StartEach<Names, First extends string, Cells extends string, Variables extends string> =
	Names extends [infer Name extends string, ...infer Rest] ? StartEach<Rest, 'nil', `${Cells}${Name}${First}¦`, Variables> : `${Cells}${Variables}`;

/** The limit is right after the variable of the loop. */
type StartFor<Range, Code, Variables extends string, Heap> =
	Range extends [infer From extends string, infer To extends string, infer By extends string]
		? Code extends [unknown, infer Key extends string, infer A, infer Next, infer Exit, unknown]
			? FindError<Range> extends `!${string}` ? FindError<Range>
				: [TypeOf<From>, TypeOf<To>, TypeOf<By>] extends ['number', 'number', 'number']
					? By extends '0' ? '!\'for\' step is zero'
						: IsPast<From, To, By> extends true ? Ok<Exit, Variables, Heap>
						: Ok<Next, A extends [unknown, unknown, '1'] ? `${Key}${From}¦${To}¦${Variables}` : `${Key}${From}¦${To}¦${By}¦${Variables}`, Heap>
					: `!'for' ${TypeOf<From> extends 'number' ? TypeOf<To> extends 'number' ? 'step' : 'limit' : 'initial'} value must be a number`
			: never
		: never;

/** Nil when one of them is not a number. */
type IsAfter<From, To> = From extends NotANumber ? 'nil' : To extends NotANumber ? 'nil' : Less<To, From>;

type IsPast<Count, Limit, By> = Compare<Count, Limit> extends (By extends `-${string}` ? '<' : '>') ? true : false;

type NameOf<Code> =
	Code extends [unknown, unknown, infer Callee, ...unknown[]]
		? Callee extends `⟨:${infer Name}⟩` ? ` (global '${Name}')`
			: Callee extends ['.', unknown, `"${infer Name}`] ? ` (field '${Name}')`
			: Callee extends `‹${infer Name}›` ? Name extends `%${string}` ? '' : ` (local '${Plain<Name>}')`
			: ''
		: '';

/** Variables have something after their name to tell them apart from others with the same one. */
type Plain<Name extends string> = Name extends `${infer Start}${'.' | '#' | '\''}${string}` ? Plain<Start> : Name;

/** Runs up to 900 instructions. */
export type Slice<State, Source> =
	State extends Machine<infer Code extends Instruction, infer Variables, infer Heap, infer Calls, infer W>
		? Step<Code, Variables, Heap, Calls, W, FullTank> extends infer Result
			? Result extends ['failed', infer Message, infer Failing, infer Variables2 extends string, infer Heap2 extends string, infer Calls2, infer W2 extends World]
				? Rescue<Message, Failing, Variables2, Heap2, Calls2, W2> extends infer Rescued
					? Rescued extends Machine ? Rescued : Unwind<ErrorValue<Message, Failing, Source>, Heap2, Calls2, W2>
					: never
				: Result
			: never
		: State;

/** Runs until the program ends. */
export type Run<State, Source> =
	Slice<State, Source> extends infer Result
		? Result extends ['finished' | 'error' | 'unknown', ...unknown[]] ? Result : Run<Result, Source>
		: never;

/**
 * An instruction that failed because of a metamethod runs again after calling it, with its result in the place of the
 * expression that needed it. Looking for metamethods only then means that programs without them do not pay for it.
 */
type Rescue<Message, Code, Variables extends string, Heap extends string, Calls, W extends World> =
	Heap extends `${string}^⟩${string}`
		? Code extends ['append', infer Table, infer Value, infer Next, unknown, infer Position]
			? Machine<['index', Table, ['+', ['#', Table, 0], '1'], Next, Value, Position], Variables, Heap, Calls, W>
			: Message extends '!attempt to use __newindex'
				? Code extends ['index', infer Table, infer A, infer Next, infer B, infer Position]
					? Evaluate<Table, Variables, Heap> extends infer Target
						? [Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>] extends [infer Key, infer Value]
							? HandlerOf<Target, '__newindex', Heap> extends infer Handler
								? Handler extends `{${string}` ? Machine<['index', Handler, Key, Next, Value, Position], Variables, Heap, Calls, W>
									: Machine<['call', '', Handler, Next, [Target, Key, Value], Position], Variables, Heap, Calls, W>
								: never
							: never
						: never
					: 'no'
				: Code extends [unknown, infer Key, infer A, unknown, infer B, infer Position]
					? FindNode<[Key, A, B], Variables, Heap> extends [infer Node, infer Handler, infer Arguments]
						? Machine<['call', '‹*›', Handler, ['patch', '', Code, 0, Node, Position], Arguments, Position], Variables, Heap, Calls, W>
						: 'no'
					: 'no'
		: 'no';

/** An error continues after the closest `pcall`, or ends the coroutine, or the program. */
type Unwind<Value, Heap extends string, Calls, W extends World> =
	Calls extends [infer Key, infer Handler, unknown, infer Outer]
		? Key extends 'pcall'
			? Handler extends string ? Machine<['call', '…‹%›', Handler, ['returns', '', ['...', ['false'], '‹%›'], 0, 0, 0], [Value], 0], '', Heap, Outer, W>
				: Machine<['returns', '', ['false', Value], 0, 0, 0], '', Heap, Outer, W>
			: Unwind<Value, Heap, Outer, W>
		: W[3] extends [infer Id, infer Resumer, infer Builtin, infer Outer]
			? SetThread<W[2], Id, 'dead'> extends infer Threads
				? Builtin extends 'resume' ? Machine<['returns', '', ['false', Value], 0, 0, 0], '', Heap, Resumer, [W[0], W[1], Threads, Outer]>
					: Unwind<Value, Heap, Resumer, [W[0], W[1], Threads, Outer]>
				: never
			: ['error', Value, Heap, W[1]];

/** Builtins that `pcall` calls directly have no position, and real Lua leaves the line out for those too. */
type ErrorValue<Message, Code, Source> =
	Message extends `!¦${infer Value}` ? Value
		// the variables of a call, one of which is an error
		: Message extends `‹${string}›!${infer Text}¦${string}` ? WithLine<Text, Code, Source>
		: Message extends `!${infer Text}` ? WithLine<Text, Code, Source> : never;

type WithLine<Text extends string, Code, Source> =
	Code extends [unknown, unknown, unknown, unknown, unknown, infer Position]
		? Position extends 0 ? `"${Text}` : `"line ${LineOf<Source, Position>}: ${Text}`
		: `"${Text}`;
