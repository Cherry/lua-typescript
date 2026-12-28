/**
 * Runs instructions. `Step` is one long loop of tail calls, which the compiler stops after 1,000, so it gives up its
 * state a little before that and `Run` starts it again from there.
 *
 * An argument of a tail call is only worked out when something needs it. Everything that changes goes through an
 * `infer` first, since a value that nothing reads would otherwise become a longer and longer chain of work to do.
 *
 * Asking for the same type twice is cheap, because the compiler remembers the first answer. That is why the branches
 * for errors work them out again, where keeping them would cost something each time there is no error.
 */
import type {
	Evaluate,
	EvaluateList,
	Falsy,
	FindError,
	TypeOf,
} from './evaluate.ts';
import type { Allocate, NewTable, SetIndex } from './heap.ts';
import type {
	Add,
	AddOne,
	Compare,
	Increment,
} from './integers.ts';
import type { Call } from './library.ts';
import type {
	Pack,
	Read,
	Write,
	WriteHeap,
} from './memory.ts';
import type { Unshared } from './parser.ts';
import type { Digit, NextDigit } from './tables.ts';

/**
 * - `Code` is the instruction to run, `[operator, a, b, next, position, extra]`
 * - `Loops` are the loops around it in this function, innermost first
 * - `Calls` are the calls to return to, as `[instruction, variables, loops, calls]`, or `['pcall', calls]`
 * - `World` is what few instructions need, `[output, functions]`
 */
export type Machine<
	Code = unknown,
	Variables extends string = string,
	Loops = unknown,
	Calls = unknown,
	Heap extends string = string,
	World = unknown,
> = [code: Code, variables: Variables, loops: Loops, calls: Calls, heap: Heap, world: World];

type Failed<Message, Code, Calls, Heap, World> = ['failed', Message, Code, Calls, Heap, World];

/** Variables always start with this, so anything else is an error. */
type Cells = `‹${string}`;

type Step<Code, Variables extends string, Loops, Calls, Heap extends string, World, Tank> =
	Tank extends [infer Fuel] ? Code extends [infer Operator, infer A, infer B, infer Next, unknown, unknown]
		? Operator extends 'set'
			? Evaluate<B, Variables, Heap> extends infer Value extends string
				? Value extends `!${string}` ? Failed<Value, Code, Calls, Heap, World>
					: Write<Variables, A & string, Value> extends infer Changed extends string
						? Step<Next, Changed, Loops, Calls, Heap, World, Fuel>
						: never
				: never
			: Operator extends 'if'
				? Evaluate<A, Variables, Heap> extends infer Value
					? Value extends Falsy ? Step<Unshared<B>, Variables, Loops, Calls, Heap, World, Fuel>
						: Value extends `!${string}` ? Failed<Value, Code, Calls, Heap, World>
						: Step<Next, Variables, Loops, Calls, Heap, World, Fuel>
					: never
				: Operator extends 'increment'
					? IncrementVariable<Variables, A> extends infer Changed extends Cells
						? Step<Next, Changed, Loops, Calls, Heap, World, Fuel>
						: Failed<IncrementVariable<Variables, A>, Code, Calls, Heap, World>
					: Operator extends 'repeat'
						? Loops extends [[infer Kind, infer C, infer D, infer After, unknown, infer Body], infer Outer]
							? Kind extends 'counting'
								? Variables extends `${infer Before}‹${C & string}›${infer Count}‹${infer Rest}`
									? Count extends D ? Step<After, Variables, Outer, Calls, Heap, World, Fuel>
										: `${Before}‹${C & string}›${AddOne<Count>}‹${Rest}` extends infer Changed extends string
											? Step<Body, Changed, Loops, Calls, Heap, World, Fuel>
											: never
									: never
								: Kind extends 'while'
									? Evaluate<C, Variables, Heap> extends Falsy
										? Step<After, Variables, Outer, Calls, Heap, World, Fuel>
										: Evaluate<C, Variables, Heap> extends `!${string}`
											? Failed<Evaluate<C, Variables, Heap>, First<Loops>, Calls, Heap, World>
											: Step<D, Variables, Loops, Calls, Heap, World, Fuel>
									: Step<First<Loops>, Variables, Outer, Calls, Heap, World, Fuel>
							: never
						: Operator extends 'while'
							? Evaluate<A, Variables, Heap> extends Falsy
								? Step<Next, Variables, Loops, Calls, Heap, World, Fuel>
								: Evaluate<A, Variables, Heap> extends `!${string}`
									? Failed<Evaluate<A, Variables, Heap>, Code, Calls, Heap, World>
									: Step<B, Variables, [Code, Loops], Calls, Heap, World, Fuel>
							: Operator extends 'index'
								? StoreAt<Code, Variables, Heap> extends infer Changed extends string
									? Changed extends `!${string}`
										? Failed<Changed, Code, Calls, Heap, World>
										: Step<Next, Variables, Loops, Calls, Changed, World, Fuel>
									: never
								: Operator extends 'call'
									? Enter<Evaluate<A, Variables, Heap>, EvaluateList<B, Variables, Heap>, Heap, World> extends [infer Body, infer Inner extends Cells]
										? Step<Body, Inner, [], [Code, Variables, Loops, Calls], Heap, World, Fuel>
										: EnterBuiltin<Evaluate<A, Variables, Heap>, EvaluateList<B, Variables, Heap>, Heap, World, A> extends [infer Body, infer Changed extends string, infer World]
											? Step<Body, '‹', [], Caller<Body, [Code, Variables, Loops, Calls]>, Changed, World, Fuel>
											: Failed<EnterBuiltin<Evaluate<A, Variables, Heap>, EvaluateList<B, Variables, Heap>, Heap, World, A>, Code, Calls, Heap, World>
									: Operator extends 'return'
										? Calls extends [infer From, infer Outer extends string, infer Loops, infer Calls]
											? Return<From, EvaluateList<A, Variables, Heap>, Outer> extends [infer Next, infer Changed extends Cells]
												? Step<Next, Changed, Loops, Calls, Heap, World, Fuel>
												: Failed<FindError<EvaluateList<A, Variables, Heap>>, Code, Calls, Heap, World>
											: Finish<EvaluateList<A, Variables, Heap>, Calls, Heap, World> extends [infer Body, infer Calls]
												? Step<Body, '‹', [], Calls, Heap, World, Fuel>
												: Finish<EvaluateList<A, Variables, Heap>, Calls, Heap, World> extends `!${string}`
													? Failed<Finish<EvaluateList<A, Variables, Heap>, Calls, Heap, World>, Code, Calls, Heap, World>
													: Finish<EvaluateList<A, Variables, Heap>, Calls, Heap, World>
										: Operator extends 'heap'
											? Evaluate<B, Variables, Heap> extends `!${string}`
												? Failed<Evaluate<B, Variables, Heap>, Code, Calls, Heap, World>
												: WriteHeap<Heap, A & string, Evaluate<B, Variables, Heap> & string> extends infer Changed extends string
													? Step<Next, Variables, Loops, Calls, Changed, World, Fuel>
													: never
											: Operator extends 'tail call'
												? Enter<Evaluate<A, Variables, Heap>, EvaluateList<B, Variables, Heap>, Heap, World> extends [infer Body, infer Inner extends Cells]
													? Step<Body, Inner, [], Calls, Heap, World, Fuel>
													: EnterBuiltin<Evaluate<A, Variables, Heap>, EvaluateList<B, Variables, Heap>, Heap, World, A> extends [infer Body, infer Changed extends string, infer World]
														? Step<Body, '‹', [], Caller<Body, Calls>, Changed, World, Fuel>
														: Failed<EnterBuiltin<Evaluate<A, Variables, Heap>, EvaluateList<B, Variables, Heap>, Heap, World, A>, Code, Calls, Heap, World>
												: Rare<Code, Variables, Loops, Heap> extends [infer Next, infer Changed extends string, infer Loops, infer Heap extends string]
													? Step<Next, Changed, Loops, Calls, Heap, World, Fuel>
													: Failed<Rare<Code, Variables, Loops, Heap>, Code, Calls, Heap, World>
		: never : Machine<Code, Variables, Loops, Calls, Heap, World>;

type First<List> = List extends [infer Head, unknown] ? Head : never;

/** Writes a variable, or gives the error when that is what the value is. */
type Put<Variables extends string, Name, Value> =
	Value extends `!${string}` ? Value
		: Variables extends `${infer Before}‹${Name & string}›${string}‹${infer After}`
			? `${Before}‹${Name & string}›${Value & string}‹${After}`
			: `${Variables}${Name & string}›${Value & string}‹`;

type IncrementVariable<Variables extends string, Name> =
	Variables extends `${infer Before}‹${Name & string}›${infer Low extends Digit}${infer High}‹${infer After}`
		? `${Before}‹${Name & string}›${Low extends '9' ? Increment<`9${High}`> : `${NextDigit[Low]}${High}`}‹${After}`
		: Put<Variables, Name, Evaluate<['++', [Name]], Variables, ''>>;

type StoreAt<Code, Variables, Heap extends string> =
	Code extends [unknown, infer Table, infer Key, unknown, unknown, infer Value]
		? SetIndex<Heap, Evaluate<Table, Variables, Heap> & string, Evaluate<Key, Variables, Heap> & string, Evaluate<Value, Variables, Heap> & string>
		: never;

/** The code and the variables of a function that is called, if that is what the callee is. */
type Enter<Callee, Values, Heap, World> =
	Heap extends `${string}⟨${Callee & string}⟩${infer Id}@${infer Captured}⟨${string}`
		? World extends [unknown, infer Functions]
			? Functions[Id & keyof Functions] extends [infer Body, infer Parameters] ? [Body, Bind<Parameters, Values, Captured>] : never
			: never
		: 'not a function';

/** Puts arguments in front of the variables that the function captured, where they are found first. */
type Bind<Parameters, Values, Variables extends string> =
	[Parameters, Values] extends [[infer Name extends string], [infer Value extends string]]
		? Value extends `!${string}` ? Value : Name extends '...' ? `‹...›${Value}¦${Variables}` : `‹${Name}›${Value}${Variables}`
		: FindError<Values> extends '' ? BindEach<Parameters, Values, Variables> : FindError<Values>;

type BindEach<Parameters, Values, Variables extends string> =
	Parameters extends [infer Name extends string, ...infer Rest]
		? Name extends '...' ? `‹...›${Pack<Values>}${Variables}`
			: Values extends [infer Value extends string, ...infer Others]
				? BindEach<Rest, Others, `‹${Name}›${Value}${Variables}`>
				: BindEach<Rest, [], `‹${Name}›nil${Variables}`>
		: Variables;

type FirstOf<Values> = Values extends [infer Value, ...unknown[]] ? Value : 'nil';

/** Calls a builtin right away, and continues with an instruction that returns its results. */
type EnterBuiltin<Callee, Values, Heap extends string, World, Expression> =
	FindError<Values> extends `!${string}` ? FindError<Values>
		: Callee extends `:${infer Name}`
			? Name extends 'pcall'
				? Values extends [infer Protected, ...infer Rest]
					? [['tail call', Protected, Rest, 0, 0, 0], Heap, World]
					: '!bad argument #1 to \'pcall\' (value expected)'
				: Call<Name, Values, Heap> extends infer Called
					? Called extends [infer Results, infer Changed, infer Printed extends string]
						? [['return', Results, 0, 0, 0, 0], Changed, Print<World, Printed>]
						: Called
					: never
			: Callee extends `!${string}` ? Callee : `!attempt to call a ${TypeOf<Callee>} value${NameOf<Expression>}`;

type Print<World, Printed extends string> =
	Printed extends '' ? World : World extends [infer Output extends string, infer Functions] ? [`${Output}${Printed}`, Functions] : never;

/** What `pcall` calls returns to a marker, which is where an error would go too. */
type Caller<Body, Calls> = Body extends ['tail call', ...unknown[]] ? ['pcall', Calls] : Calls;

/** The instruction after a call, and the caller's variables with the results stored. */
type Return<Call, Values, Variables extends string> =
	Call extends [unknown, unknown, unknown, infer Next, unknown, infer Into]
		? Into extends string ? [Next, Put<Variables, Into, FirstOf<Values>>]
			: FindError<Values> extends `!${string}` ? FindError<Values>
			: Into extends ['...', infer Name] ? [Next, Put<Variables, Name, Pack<Values>>] : [Next, Variables]
		: never;

/** Returning from `pcall` adds `true`, and returning from the main program ends it. */
type Finish<Values, Calls, Heap, World> =
	FindError<Values> extends `!${string}` ? FindError<Values>
		: Calls extends ['pcall', infer Outer]
			? Values extends unknown[] ? [['return', ['true', ...Values], 0, 0, 0, 0], Outer] : never
			: World extends [infer Output, unknown] ? ['finished', Values, Heap, Output] : never;

/** Instructions that do not run in every turn of a loop. Gives the next one, the variables, the loops and the heap. */
type Rare<Code, Variables extends string, Loops, Heap extends string> =
	Code extends [infer Operator, infer A, infer B, infer Next, infer Position, infer Extra]
		? Operator extends 'new table'
			? EvaluateList<B, Variables, Heap> extends infer Values
				? FindError<Values> extends `!${string}` ? FindError<Values>
					: NewTable<Heap, Values> extends [infer Table, infer Changed] ? [Next, Put<Variables, A, Table>, Loops, Changed] : never
				: never
			: Operator extends 'function'
				? Allocate<Heap> extends [infer Id extends string, infer Changed extends string]
					? Put<Variables, Extra, `(${Id}`> extends infer Captured extends string
						? [Next, Captured, Loops, `${Changed}(${Id}⟩${A & string}@${Captured}⟨`]
						: never
					: never
				: Operator extends 'for' ? StartFor<A, EvaluateList<B, Variables, Heap>, Extra, Next, Position, Variables, Loops, Heap>
				: Operator extends 'counting by'
					? B extends [infer Limit, infer By extends string]
						? Add<Read<Variables, A & string>, By> extends infer After
							? Compare<After, Limit> extends (By extends `-${string}` ? '<' : '>')
								? [Next, Variables, Loops, Heap]
								: [Extra, Put<Variables, A, After>, [Code, Loops], Heap]
							: never
						: never
					: Operator extends 'break' ? Loops extends [unknown, infer Outer] ? [Unshared<Next>, Variables, Outer, Heap] : never
					: Evaluate<B, Variables, Heap> extends infer Value extends string
						? Value extends `!${string}` ? Value
							: Operator extends 'new box'
								? Allocate<Heap> extends [infer Id extends string, infer Changed extends string]
									? [Next, Put<Variables, A, `&${Id}`>, Loops, `${Changed}&${Id}⟩${Value}⟨`]
									: never
								: [Next, Variables, Loops, WriteHeap<Heap, Read<Variables, A & string>, Value>]
						: never
		: never;

type StartFor<Name, Range, Body, Next, Position, Variables extends string, Loops, Heap> =
	Range extends [infer From, infer To, infer By]
		? FindError<Range> extends `!${string}` ? FindError<Range>
			: [TypeOf<From>, TypeOf<To>, TypeOf<By>] extends ['number', 'number', 'number']
				? By extends '0' ? '!\'for\' step is zero'
					: Compare<From, To> extends (By extends `-${string}` ? '<' : '>')
						? [Next, Variables, Loops, Heap]
						: [
							Body,
							Put<Variables, Name, From>,
							[By extends '1' ? ['counting', Name, To, Next, Position, Body] : ['counting by', Name, [To, By], Next, Position, Body], Loops],
							Heap,
						]
				: `!'for' ${TypeOf<From> extends 'number' ? TypeOf<To> extends 'number' ? 'step' : 'limit' : 'initial'} value must be a number`
		: never;

type NameOf<Expression> =
	Expression extends ['heap' | 'builtin', `:${infer Name}`] ? ` (global '${Name}')`
		: Expression extends ['.', unknown, `"${infer Name}`] ? ` (field '${Name}')`
		: Expression extends [infer Name extends string] ? Name extends `%${string}` ? '' : ` (local '${Name}')` : '';

type Ten<T> = [[[[[[[[[[T]]]]]]]]]];
type Hundred<T> = Ten<Ten<Ten<Ten<Ten<Ten<Ten<Ten<Ten<Ten<T>>>>>>>>>>;
/** Nested, not flat, because taking one off a flat tuple costs as much as the tuple is long. */
type FullTank = Hundred<Hundred<Hundred<Hundred<Hundred<Hundred<Hundred<Hundred<Hundred<[]>>>>>>>>>;

/** Runs up to 900 instructions. An error continues after the closest `pcall`, or ends the program. */
export type Slice<State, Source> =
	State extends Machine<infer Code, infer Variables, infer Loops, infer Calls, infer Heap, infer World>
		? Step<Code, Variables, Loops, Calls, Heap, World, FullTank> extends infer Result
			? Result extends ['failed', infer Message, infer Failing, infer Calls, infer Heap extends string, infer World]
				? Unwind<Calls> extends ['pcall', infer Outer]
					? Machine<['return', ['false', ErrorValue<Message, Failing, Source>], 0, 0, 0, 0], '‹', [], Outer, Heap, World>
					: ['error', ErrorValue<Message, Failing, Source>, Heap, World extends [infer Output, unknown] ? Output : never]
				: Result
			: never
		: State;

/** Runs until the program ends. */
export type Run<State, Source> =
	Slice<State, Source> extends infer Result
		? Result extends ['finished' | 'error' | 'unknown', ...unknown[]] ? Result : Run<Result, Source>
		: never;

type Unwind<Calls> = Calls extends [unknown, unknown, unknown, infer Outer] ? Unwind<Outer> : Calls;

/** Builtins that `pcall` calls directly have no position, and real Lua leaves the line out for those too. */
type ErrorValue<Message, Code, Source> =
	Message extends `!¦${infer Value}` ? Value
		: Message extends `!${infer Text}`
			? Code extends [unknown, unknown, unknown, unknown, infer Position, unknown]
				? Position extends 0 ? `"${Text}` : `"line ${LineOf<Source, Position>}: ${Text}`
				: never
			: never;

/** Positions are the source that was left, so the line comes from the part before it. */
export type LineOf<Source, Rest> =
	Source extends `${infer Before}${Rest & string}` ? LinesIn<Before>['length'] : '?';

type LinesIn<Text, Lines extends unknown[] = [0]> = Text extends `${string}\n${infer Rest}` ? LinesIn<Rest, [...Lines, 0]> : Lines;
