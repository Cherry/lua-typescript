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
	Checked,
	Mismatch,
	SignatureOf,
	Signatures,
} from './checked.ts';
import type { LoadChunk, PlaceOf } from './chunks.ts';
import type {
	AddNumbers,
	Evaluate,
	EvaluateList,
	Falsy,
	FindError,
	HeapPure,
	Index,
	Less,
	NotAnInteger,
	OrderOf,
	Project,
	Text,
	TypeOf,
} from './evaluate.ts';
import type {
	FloatArithmetic,
	FloorFloat,
	FloorInteger,
	NegateFloat,
	ToFloat,
} from './floats.ts';
import type { Empty, Fuel, HalfTank } from './fuel.ts';
import type {
	Allocate,
	Append,
	NewTable,
	Next,
	SetIndex,
	SetKeys,
} from './heap.ts';
import type { Inspect } from './inspect.ts';
import type {
	AddOne,
	Compare,
	Increment,
	Negate,
	SubtractOne,
} from './integers.ts';
import type {
	Call,
	Got,
	Pure,
	QuickName,
	ToNumber,
} from './library.ts';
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
import type {
	ArgumentError,
	BuiltinCall,
	CalleeOrigin,
	Explain,
	NotCallable,
} from './names.ts';
import type {
	NativeBlocks,
	NativeEnd,
	NativeLabels,
	NativeSource,
} from './natives.ts';
import type { NextDigit, Sum } from './tables.ts';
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
export interface World { 0: any; 1: string; 2: unknown; 3: unknown; }

/**
 * - `Code` is the instruction to run, `[operator, key, a, next, b, position]`, or the label of one
 * - `Calls` are the calls to return to, as `[instruction, variables, calls]`. The key of the instruction says where the
 *   results go: `‹name›` is a new variable, `=‹name›` one that is there already, `…‹name›` gets all of the results and ''
 *   none of them. For `pcall` it is `['pcall', handler, calls]`. A variable to close is `['close', [value, variable],
 *   calls]`, so that everything that goes back to earlier calls finds it on the way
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
interface CallInstruction { 0: string; 1: any; 2: any; 3: any; 4: any; 5: any; }
type Instruction = string | CallInstruction;

/** An instruction that only says where results go, for calls that the program did not make itself. */
type Continue<Key, Next> = ['', Key, 0, Next, 0, 0];

/** These start with working out the expression in `Code[2]`. */
type Valued = 'if' | 'if ret' | 'if not' | 'return' | 'if inc3t' | 'if inc' | 'switch' | 'loop';

/**
 * Runs an instruction and goes on with the next. The cost of taking a true branch doubles with each that is around it, so
 * these are at most four deep and the rest goes on in another type. That is a tail call too: a unit of fuel is for two.
 */
type Step<Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	F extends Empty ? Machine<Code, Variables, Heap, Calls, W>
		: Code[0] extends 'set'
			? Evaluate<Code[2], Variables, Heap> extends infer Value extends string
				? Value extends `!${string}` ? Failed<Value, Code, Variables, Heap, Calls, W>
					: Variables extends `${infer Before}${Code[1]}${string}¦${infer After}` ? Step<Code[3], `${Before}${Code[1]}${Value}¦${After}`, Heap, Calls, W, F['n']>
					: Step<Code[3], `${Code[1]}${Value}¦${Variables}`, Heap, Calls, W, F['n']>
				: never
			: Code[0] extends 'let'
				? Evaluate<Code[2], Variables, Heap> extends infer Value extends string
					? Value extends `!${string}` ? Failed<Value, Code, Variables, Heap, Calls, W> : Step<Code[3], `${Code[1]}${Value}¦${Variables}`, Heap, Calls, W, F['n']>
					: never
				: Code[0] extends Valued
					? Evaluate<Code[2], Variables, Heap> extends infer Value extends string
						? Value extends `!${string}` ? Failed<Value, Unfused<Code[0], Code>, Variables, Heap, Calls, W>
							: Code[0] extends 'if' ? Value extends Falsy ? Step<W[0][Code[1]], Variables, Heap, Calls, W, F['n']> : Step<Code[3], Variables, Heap, Calls, W, F['n']>
							: Code[0] extends 'return' ? ReturnValue<Value, Heap, Calls, W, F['n']['n']>
							: Code[0] extends 'loop'
								? Value extends Falsy ? Step<Code[3], Variables, Heap, Calls, W, F['n']>
								// everything in front of the mark was made in the loop, and the next time around makes its own
									: Variables extends `${string}${Code[1]}¦${infer Outer}` ? Step<W[0][Code[4]], `${Code[1]}¦${Outer}`, Heap, Calls, W, F['n']> : never
								: Code[0] extends 'if not' ? Value extends Falsy ? Step<Code[3], Variables, Heap, Calls, W, F['n']> : Step<W[0][Code[1]], Variables, Heap, Calls, W, F['n']>
								: Code[0] extends 'if ret' ? Value extends Falsy ? Step<Code[3], Variables, Heap, Calls, W, F['n']> : Step<['return', '', Code[1], 0, 0, Code[5]], Variables, Heap, Calls, W, F['n']>
								: Code[0] extends 'if inc'
									? Value extends Falsy ? Step<Code[3], Variables, Heap, Calls, W, F['n']>
									// the same as the one that only increments, apart from the error when it cannot
										: StepIncrement<['increment', Code[1], Code[4], Code[3], 0, Code[5]], Variables, Heap, Calls, W, F['n']['n']>
									: Code[0] extends 'if inc3t' ? StepInc3<Inc3Delta<Value, Code[4][0], Variables, Heap>, Code, Variables, Heap, Calls, W, F['n']['n']>
									: Code[4][Value] extends infer Target extends Instruction ? Step<Target, Variables, Heap, Calls, W, F['n']>
									: Step<W[0][Code[1]], Variables, Heap, Calls, W, F['n']>
						: never
					: Code[0] extends 'call' ? StepCall<Evaluate<Code[2], Variables, Heap>, Code, Variables, Heap, Calls, W, F['n']['n']>
					: Code[0] extends 'let2' | 'set2' ? StepTwo<Evaluate<Code[2], Variables, Heap>, Evaluate<Code[4][1], Variables, Heap>, Code, Variables, Heap, Calls, W, F['n']>
					: Code[0] extends 'next'
						? Variables extends `${string}${Code[1]}${infer Count}¦${infer Limit}¦${infer Outer}`
							? Count extends Limit ? Step<W[0][Code[3]], Outer, Heap, Calls, W, F['n']>
								: Step<W[0][Code[2]], `${Code[1]}${AddOne<Count> & string}¦${Limit}¦${Outer}`, Heap, Calls, W, F['n']>
							: never
						: Code extends string ? Step<W[0][Code], Variables, Heap, Calls, W, F['n']>
						: Code[0] extends 'index'
							? SetIndexTo<Heap, Evaluate<Code[1], Variables, Heap>, Evaluate<Code[2], Variables, Heap>, Evaluate<Code[4], Variables, Heap>> extends infer Changed extends string
								? Changed extends `!${string}` ? Failed<Changed, Code, Variables, Heap, Calls, W> : Step<Code[3], Variables, Changed, Calls, W, F['n']>
								: never
							: Code[0] extends 'increment' ? StepIncrement<Code, Variables, Heap, Calls, W, F['n']>
							: Code[0] extends 'next by'
								? Variables extends `${string}${Code[1]}${infer Count}¦${infer Limit}¦${infer By}¦${infer Outer}`
									? StepBy<AddNumbers<Count, By>, Limit, By, Outer, Code, Heap, Calls, W, F['n']> : never
								: Code[0] extends 'append'
									? AppendTo<Heap, Evaluate<Code[1], Variables, Heap>, Evaluate<Code[2], Variables, Heap>> extends infer Changed extends string
										? Changed extends `!${string}` ? Failed<Changed, Code, Variables, Heap, Calls, W> : Step<Code[3], Variables, Changed, Calls, W, F['n']>
										: never
									: Code[0] extends 'index2'
										? StepStore2<SetIndexTo<Heap, Evaluate<Code[1], Variables, Heap>, Evaluate<Code[2], Variables, Heap>, Evaluate<Code[4][0], Variables, Heap>>, Code, Variables, Heap, Calls, W, F['n']['n']>
										: Code[0] extends 'global'
											? StoreGlobal<Heap, Code[1], Evaluate<Code[2], Variables, Heap>> extends infer Changed extends string
												? Changed extends `!${string}` ? Failed<Changed, Code, Variables, Heap, Calls, W> : Step<Code[3], Variables, Changed, Calls, W, F['n']>
												: never
											: Code[0] extends 'set box'
												? Store<Heap, Read<Variables, Code[1]>, Evaluate<Code[2], Variables, Heap>> extends infer Changed extends string
													? Changed extends `!${string}` ? Failed<Changed, Code, Variables, Heap, Calls, W> : Step<Code[3], Variables, Changed, Calls, W, F['n']>
													: never
												: Code[0] extends 'each' ? Each<Code, Variables, Heap, Calls, W, F['n']['n']>
												: Code[0] extends 'mark' ? Step<Code[3], `${Code[1]}¦${Variables}`, Heap, Calls, W, F['n']>
												: Code[0] extends 'range' ? Step<W[0][Code[3]], `${Code[1]}${Variables}`, Heap, Calls, W, F['n']>
												: StepOther<Code[0], Code, Variables, Heap, Calls, W, F['n']['n']>;

/** The instructions that two of them were made into one for, when the first part of it fails. */
type Unfused<Operator, Code extends Instruction> =
	Operator extends 'let2' ? ['let', Code[1], Code[2], ['let', Code[4][0], Code[4][1], Code[3], 0, Code[4][2]], 0, Code[5]]
		: Operator extends 'set2' ? ['set', Code[1], Code[2], ['set', Code[4][0], Code[4][1], Code[3], 0, Code[4][2]], 0, Code[5]]
		: Operator extends 'if inc3t' ? UnfuseInc3<Code[1], Code[3], Code[4][1]>
		: Code;

/** Changes two variables with one instruction. */
type StepTwo<Value, Value2, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Value extends `!${string}` ? Failed<Value, Unfused<Code[0], Code>, Variables, Heap, Calls, W>
		: Code[0] extends 'let2'
			? Value2 extends `!${string}` ? Failed<Value2, ['let', Code[4][0], Code[4][1], Code[3], 0, Code[4][2]], `${Code[1]}${Value & string}¦${Variables}`, Heap, Calls, W>
				: Step<Code[3], `${Code[4][0]}${Value2 & string}¦${Code[1]}${Value & string}¦${Variables}`, Heap, Calls, W, F>
			: Value2 extends `!${string}` ? Failed<Value2, ['set', Code[4][0], Code[4][1], Code[3], 0, Code[4][2]], Write<Variables, Code[1], Value & string>, Heap, Calls, W>
			: Step<Code[3], SetTwo<Variables, Code[1], Value & string, Code[4][0], Value2 & string>, Heap, Calls, W, F>;

type StepInc3<Delta, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Delta extends '0' ? Step<Code[3], Variables, Heap, Calls, W, F>
		: Delta extends '!' ? Step<UnfuseInc3<Code[1], Code[3], Code[4][1]>, Variables, Heap, Calls, W, F>
		: Variables extends `${infer Before}${Code[1]}${infer Count}¦${infer After}`
			? Sum[Delta & string] extends `${string}|${Count}:${infer Total}|${string}`
				? Step<Code[3], `${Before}${Code[1]}${Total}¦${After}`, Heap, Calls, W, F>
				: Step<UnfuseInc3<Code[1], Code[3], Code[4][1]>, Variables, Heap, Calls, W, F>
			: never;

type StepIncrement<Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Variables extends `${infer Before}${Code[1]}${infer Count}¦${infer After}`
		? string extends NextDigit[Count] ? Step<[Count extends `&${string}` ? 'set box' : 'set', Code[1], Code[2], Code[3], 0, Code[5]], Variables, Heap, Calls, W, F>
			: Step<Code[3], `${Before}${Code[1]}${NextDigit[Count]}¦${After}`, Heap, Calls, W, F>
		: never;

type StepStore2<Heap1, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Heap1 extends `!${string}` ? Failed<Heap1, ['index', Code[1], Code[2], ['index', Code[4][1], Code[4][2], Code[3], Code[4][3], Code[4][4]], Code[4][0], Code[5]], Variables, Heap, Calls, W>
		: StepStored2<SetIndexTo<Heap1 & string, Evaluate<Code[4][1], Variables, Heap1>, Evaluate<Code[4][2], Variables, Heap1>, Evaluate<Code[4][3], Variables, Heap1>>, Heap1, Code, Variables, Calls, W, F>;

type StepStored2<Changed, Heap1, Code extends Instruction, Variables extends string, Calls, W extends World, F extends Fuel> =
	Changed extends `!${string}` ? Failed<Changed, ['index', Code[4][1], Code[4][2], Code[3], Code[4][3], Code[4][4]], Variables, Heap1, Calls, W> : Step<Code[3], Variables, Changed & string, Calls, W, F>;

type StepCall<Callee, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Heap extends `${string}⟨${Callee & string}⟩#${infer Label}@${infer Captured}⟨${string}`
		? StepInto<W[0][Label], Callee, Label, Captured, Code, Variables, Heap, Calls, W, F>
		: Callee extends ':print'
			? Code[4]['length'] extends 1 ? StepPrinted<Evaluate<Code[4][0], Variables, Heap>, Code, Variables, Heap, Calls, W, F>
				: EnterCall<Callee, EvaluateList<Code[4], Variables, Heap>, Code, Variables, Heap, Calls, W, F['n']>
			: Callee extends `:${infer Name extends QuickName}` ? StepQuick<Pure<Name, EvaluateList<Code[4], Variables, Heap>, Name extends HeapPure ? Heap : ''>, Code, Variables, Heap, Calls, W, F>
			: Callee extends `!${string}` ? Failed<Callee, Code, Variables, Heap, Calls, W>
			: Inserted<Callee, Code[4], Variables, Heap> extends infer Changed extends `${string}⟨` ? StepWith<Code[3], Deliver<Code[1], [], Variables>, Changed, Calls, W, F>
			: EnterCall<Callee, EvaluateList<Code[4], Variables, Heap>, Code, Variables, Heap, Calls, W, F['n']>;

/** Goes into a function of the program. One that only calls itself can run alone, with nothing but its own cell on the heap. */
type StepInto<Start extends CallInstruction, Callee, Label extends string, Captured extends string, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Start[2] extends 'self'
		? StepAlone<Start, Bind<Start[1], Code[4], Variables, Heap, Captured>, `⟨${Callee & string}⟩#${Label}@${Captured}⟨`, Code, Variables, Heap, Calls, W, F['n']>
		: StepBody<Start[3], Bind<Start[1], Code[4], Variables, Heap, Captured>, Code, Variables, Heap, Calls, W, F>;

type StepBody<Body extends Instruction, Inner, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Inner extends `${string}›!${string}` ? Failed<Inner, Code, Variables, Heap, Calls, W> : Step<Body, Inner & string, Heap, [Code, Variables, Calls], W, F>;

/** When the function could not finish by itself, goes into it like any other. */
type StepAlone<Start extends CallInstruction, Inner, Cell extends string, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Inner extends `${string}›!${string}` ? Failed<Inner, Code, Variables, Heap, Calls, W>
		: ((W[2] extends 'pure' ? NineFrames<Calls> : true) extends true ? RunPure<Start[3], Inner & string, Cell, W[0]> : 0) extends ['finished', infer Values, Cell, '']
			? StepWith<Code[3], Deliver<Code[1], Values, Variables>, Heap, Calls, W, F>
			: Step<Start[3], Inner & string, Heap, [Code, Variables, Calls], W, F>;

type StepQuick<Value, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Value extends `!${string}` ? Failed<Value, Code, Variables, Heap, Calls, W>
		: Code[1] extends `‹${string}` ? Step<Code[3], `${Code[1]}${Value & string}¦${Variables}`, Heap, Calls, W, F>
		: StepWith<Code[3], Deliver<Code[1], [Value], Variables>, Heap, Calls, W, F>;

/** `print` with one argument is common enough to have a shorter way, unless there is a `__tostring` that it could need. */
type StepPrinted<Value, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Value extends `!${string}` ? Failed<Value, Code, Variables, Heap, Calls, W>
		: Heap extends `${string}."__tostring⟩${string}` ? EnterCall<':print', [Value], Code, Variables, Heap, Calls, W, F['n']>
		: Code[1] extends '' ? Step<Code[3], Variables, Heap, Calls, [W[0], `${W[1]}${Text<Value> & string}\n`, W[2], W[3]], F>
		: StepWith<Code[3], Deliver<Code[1], [], Variables>, Heap, Calls, [W[0], `${W[1]}${Text<Value> & string}\n`, W[2], W[3]], F>;

/** Calls a builtin, or anything that only its metatable says how to call. */
type EnterCall<Callee, Values, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	FindError<Values> extends `!${string}` ? Failed<FindError<Values>, Code, Variables, Heap, Calls, W>
		: Enter<Callee, Values, Heap, [Code, Variables, Calls], W, F, WithOrigin<Callee, Code, Variables>>;

/** Instructions that do not run every time around a loop. */
type StepOther<Operator, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Operator extends 'end' ? ReturnNothing<Heap, Calls, W, F>
		: Operator extends 'for' ? StepFor<Evaluate<Code[2][0], Variables, Heap>, Evaluate<Code[2][1], Variables, Heap>, Code, Variables, Heap, Calls, W, F>
		: Operator extends 'returns' ? StepReturns<EvaluateList<Code[2], Variables, Heap>, Code, Variables, Heap, Calls, W, F['n']>
		: Operator extends 'tail call' ? StepTail<Evaluate<Code[2], Variables, Heap>, EvaluateList<Code[4], Variables, Heap>, Code, Variables, Heap, Calls, W, F['n']>
		: Operator extends 'to close' | 'close' | 'raise' ? Closing<Code, Variables, Heap, Calls, W, F['n']>
		: StepRare<Rare<Code, Variables, Heap>, Code, Variables, Heap, Calls, W, F>;

type StepFor<From, To, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	IsAfter<From, To> extends infer Skipped
		? Skipped extends 'nil' ? Step<['for by', Code[1], Code[2], Code[3], Code[4], Code[5]], Variables, Heap, Calls, W, F>
			: Skipped extends 'true' ? Step<W[0][Code[4]], Variables, Heap, Calls, W, F>
			: Step<W[0][Code[3]], `${Code[1]}${From & string}¦${To & string}¦${Variables}`, Heap, Calls, W, F>
		: never;

type StepBy<After, Limit extends string, By extends string, Outer extends string, Code extends Instruction, Heap extends string, Calls, W extends World, F extends Fuel> =
	IsPast<After, Limit, By> extends true ? Step<W[0][Code[3]], Outer, Heap, Calls, W, F>
		: Step<W[0][Code[2]], `${Code[1]}${After & string}¦${Limit}¦${By}¦${Outer}`, Heap, Calls, W, F>;

type StepReturns<Values, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	FindError<Values> extends `!${string}` ? Failed<FindError<Values>, Code, Variables, Heap, Calls, W> : Return<Values, Heap, Calls, W, F>;

type StepTail<Callee, Values, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Callee extends `!${string}` ? Failed<Callee, Code, Variables, Heap, Calls, W>
		: FindError<Values> extends `!${string}` ? Failed<FindError<Values>, Code, Variables, Heap, Calls, W>
		: Enter<Callee, Values, Heap, Calls, W, F, WithOrigin<Callee, Code, Variables>>;

type StepRare<Outcome, Code extends Instruction, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Outcome extends ['ok', infer After extends Instruction, infer Changed extends string, infer Heap2 extends string] ? Step<After, Changed, Heap2, Calls, W, F>
		: Failed<Outcome, Code, Variables, Heap, Calls, W>;

/** Returning one value or none to a call of the program is what most functions do. `Return` is for everything else. */
type ReturnValue<Value, Heap extends string, Calls, W extends World, F extends Fuel> =
	Calls extends [infer Code extends CallInstruction, infer Variables extends string, infer Outer]
		? Code[1] extends `‹${string}` ? Step<Code[3], `${Code[1]}${Value & string}¦${Variables}`, Heap, Outer, W, F>
			: Code[1] extends `=${infer Name}` ? Step<Code[3], Write<Variables, Name, Value & string>, Heap, Outer, W, F>
			: Code[1] extends '' ? Step<Code[3], Variables, Heap, Outer, W, F>
			: StepWith<Code[3], Deliver<Code[1], [Value], Variables>, Heap, Outer, W, F>
		: Return<[Value], Heap, Calls, W, F>;

type ReturnNothing<Heap extends string, Calls, W extends World, F extends Fuel> =
	Calls extends [infer Code extends CallInstruction, infer Variables extends string, infer Outer] ? StepWith<Code[3], Deliver<Code[1], [], Variables>, Heap, Outer, W, F>
		: Return<[], Heap, Calls, W, F>;

/** The values of three table keys that only depend on the same variables, which the compiler remembers together. */
type Inc3Keys<E1, E2, E3, Projected> = Inc3Join<Evaluate<E1, Projected, ''>, Evaluate<E2, Projected, ''>, Evaluate<E3, Projected, ''>> & string;
type Inc3Join<A, B, C> = `${A & string}¦${B & string}¦${C & string}`;

/** Counts one more when a field is there, unless the condition on it can never be true. */
type Inc3Add<Count, Value, Never> =
	Value extends `!${string}` ? '!'
		: Count extends '!' ? '!'
		: Never extends 1 ? Count
		: Value extends Falsy ? Count
		: NextDigit[Count & string];

type Inc3Count<Table extends string, Keys, F1, F2, F3, Heap> =
	Keys extends `${infer K1}¦${infer K2}¦${infer K3}`
		? Inc3Add<Inc3Add<Inc3Add<'0', Index<Table, K1, Heap>, F1>, Index<Table, K2, Heap>, F2>, Index<Table, K3, Heap>, F3>
		: never;

/** Counts how many of three table-indexed conditions on the same table are truthy, or '!' if any errors. */
type Inc3Delta<Table extends string, Spec, Variables, Heap> =
	Spec extends [infer E1, infer F1, infer E2, infer F2, infer E3, infer F3, infer Vars]
		? Inc3Count<Table, Inc3Keys<E1, E2, E3, Project<Vars & string[], Variables>>, F1, F2, F3, Heap>
		: Spec extends [infer K1, infer F1, infer K2, infer F2, infer K3, infer F3]
			? Inc3Count<Table, Inc3Join<Evaluate<K1, Variables, Heap>, Evaluate<K2, Variables, Heap>, Evaluate<K3, Variables, Heap>>, F1, F2, F3, Heap>
			: '!';

type UnfuseInc3<Var, Next, Orig> =
	Orig extends [infer C1, infer E1, infer P1, infer C2, infer E2, infer P2, infer C3, infer E3, infer P3]
		? ['if inc', Var, C1, ['if inc', Var, C2, ['if inc', Var, C3, Next, E3, P3], E2, P2], E1, P1]
		: never;

/** Updates two adjacent or arbitrary local variables in one step. */
type SetTwo<Variables extends string, K1 extends string, V1 extends string, K2 extends string, V2 extends string> =
	Variables extends `${infer Before}${K1}${infer Old1}¦${K2}${string}¦${infer After}`
		? Old1 extends `${string}¦${string}`
			? Write<Write<Variables, K1, V1>, K2, V2>
			: `${Before}${K1}${V1}¦${K2}${V2}¦${After}`
		: Write<Write<Variables, K1, V1>, K2, V2>;

/** Runs a pure self-recursive function without caller state so the compiler caches its result by arguments. */
type RunPure<Code extends Instruction, Variables extends string, Heap extends string, Blocks> =
	Step<Code, Variables, Heap, [], [Blocks, '', 'pure', []], HalfTank> extends infer State ? RunOn<State> extends infer Result ? Result : never : never;

/** Goes on with a program that ran out of fuel, for as many instructions again. */
type RunOn<State> = State extends Running ? Step<State[1], State[2], State[3], State[4], State[5], HalfTank> : State;

/** True when a self-recursive pure call is 9 frames deep inside `RunPure`, capping non-tail nesting while caching every 10th call. */
type NineFrames<Calls> =
	Calls extends [unknown, unknown, [unknown, unknown, [unknown, unknown, [unknown, unknown, [unknown, unknown, [unknown, unknown, [unknown, unknown, [unknown, unknown, [unknown, unknown, []]]]]]]]]] ? true : false;

/** Puts arguments in front of the variables that the function captured, where they are found first. */
type Bind<Names extends string[], Arguments extends unknown[], Variables, Heap, Captured extends string> =
	Names extends [infer Name extends `‹${string}`]
		? Arguments extends [infer Argument]
			? Evaluate<Argument, Variables, Heap> extends infer Value extends string ? `${Name}${Value}¦${Captured}` : never
			: BindEach<Names, EvaluateList<Arguments, Variables, Heap>, Captured>
		: Names['length'] extends 2
			? Arguments['length'] extends 2 ? '...' extends Names[1] ? BindEach<Names, EvaluateList<Arguments, Variables, Heap>, Captured> : Cell<Names[0], Evaluate<Arguments[0], Variables, Heap>, Cell<Names[1], Evaluate<Arguments[1], Variables, Heap>, Captured>> : BindEach<Names, EvaluateList<Arguments, Variables, Heap>, Captured>
			: Names['length'] extends 3
				? Arguments['length'] extends 3 ? '...' extends Names[2] | Arguments[0] ? BindEach<Names, EvaluateList<Arguments, Variables, Heap>, Captured> : Cell<Names[0], Evaluate<Arguments[0], Variables, Heap>, Cell<Names[1], Evaluate<Arguments[1], Variables, Heap>, Cell<Names[2], Evaluate<Arguments[2], Variables, Heap>, Captured>>> : BindEach<Names, EvaluateList<Arguments, Variables, Heap>, Captured>
				: Names['length'] extends 4
					? Arguments['length'] extends 4 ? '...' extends Names[3] ? BindEach<Names, EvaluateList<Arguments, Variables, Heap>, Captured> : Cell<Names[0], Evaluate<Arguments[0], Variables, Heap>, Cell<Names[1], Evaluate<Arguments[1], Variables, Heap>, Cell<Names[2], Evaluate<Arguments[2], Variables, Heap>, Cell<Names[3], Evaluate<Arguments[3], Variables, Heap>, Captured>>>> : BindEach<Names, EvaluateList<Arguments, Variables, Heap>, Captured>
					: BindEach<Names, EvaluateList<Arguments, Variables, Heap>, Captured>;

type Cell<Name extends string, Value, Variables> = `${Name}${Value & string}¦${Variables & string}`;

type BindEach<Names, Values, Variables extends string> =
	Names extends [infer Name extends string, ...infer Rest]
		? Name extends '...' ? FindError<Values> extends `!${string}` ? `‹%›${FindError<Values>}¦` : `‹...›${Pack<Values>}¦${Variables}`
			: Values extends [infer Value extends string, ...infer Others] ? BindEach<Rest, Others, `${Name}${Value}¦${Variables}`>
			: BindEach<Rest, [], `${Name}nil¦${Variables}`>
		: Values extends [] ? Variables
		// arguments without a parameter can still be errors
		: FindError<Values> extends `!${string}` ? `‹%›${FindError<Values>}¦` : Variables;

type FirstOf<Values> = Values extends [infer Value, ...unknown[]] ? Value : 'nil';

type Callable = `${'(' | ':'}${string}` | never;

/** The instruction, with the name of what it calls when that is not a function, which needs the variables. */
type WithOrigin<Callee, Code, Variables> =
	Callee extends Callable ? Code : ['not callable', CalleeOrigin<Code, Variables>, 0, 0, 0, PositionOf<Code>];

/** Calls anything with values that are known. `Calls` has the call itself in front, unless it is a tail call. */
type Enter<Callee, Values, Heap extends string, Calls, W extends World, F extends Fuel, Code> =
	Callee extends `(${string}`
		? Heap extends `${string}⟨${Callee}⟩#${infer Label}@${infer Captured}⟨${string}`
			? W[0][Label] extends [unknown, infer Names, unknown, infer Body extends Instruction, unknown, unknown]
				? BindEach<Names, Values, Captured> extends infer Inner extends string ? Step<Body, Inner, Heap, Calls, W, F['n']> : never
				: never
			: never
		: Callee extends `:${infer Name}`
			? Name extends SpecialName ? EnterSpecial<Name, Values, Heap, Calls, W, F['n'], Code>
				: FindHandler<Name, Values, Heap> extends [infer Handler, infer Arguments, infer After]
				// the builtin needs a metamethod first, and is called again with its result
					? Enter<Handler, Arguments, Heap, [Continue<Name extends 'pairs' ? '…‹*›' : '‹*›', After>, '', Calls], W, F['n'], 0>
					: Call<Name, Values, Heap> extends infer Called
						? Called extends [infer Results, infer Changed extends string, infer Printed extends string]
							? Return<Results, Changed, Calls, Printed extends '' ? W : [W[0], `${W[1]}${Printed}`, W[2], W[3]], F['n']>
							: Failed<Called, Code, '', Heap, Calls, W>
						: never
			: HandlerOf<Callee, '__call', Heap> extends infer Handler
				? Handler extends 'nil' ? Failed<NotCallable<Callee, Code, '', Heap>, Code, '', Heap, Calls, W>
					: Values extends unknown[] ? Enter<Handler, [Callee, ...Values], Heap, Calls, W, F['n'], Code> : never
				: never;

/** Builtins that do more than give results. Together they are one question for the others, which are called more often. */
type SpecialName = 'pcall' | 'xpcall' | 'load' | 'native.load' | 'os.exit' | 'debug.traceback' | 'debug.getinfo' | `coroutine.${string}` | `wrap ${string}` | keyof NativeSource;

type EnterSpecial<Name, Values, Heap extends string, Calls, W extends World, F extends Fuel, Code> =
	Name extends 'pcall' | 'xpcall'
		? Values extends [infer Protected, ...infer Rest]
			? Name extends 'pcall' ? Enter<Protected, Rest, Heap, ['pcall', 0, Calls], W, F['n'], 0>
				: Rest extends [infer Handler extends `${'(' | ':'}${string}`, ...infer Rest2] ? Enter<Protected, Rest2, Heap, ['pcall', Handler, Calls], W, F['n'], 0>
				: Failed<Mismatch<Name, Values>, Code, '', Heap, Calls, W>
			: Failed<Mismatch<Name, Values>, Code, '', Heap, Calls, W>
		: Name extends 'load' | 'native.load' | 'os.exit' | 'debug.traceback' | 'debug.getinfo' ? EnterOutside<Name, Values, Heap, Calls, W, F['n'], Code>
		: Name extends keyof NativeSource ? EnterNative<Name, Checked<Name, Values, SignatureOf<Name>>, Heap, Calls, W, F['n'], Code>
		: EnterCoroutine<Name, Values, Heap, Calls, W, F['n'], Code>;

/** Calls a function that is written in Lua, after adding its code to that of the program if it is not there yet. */
type EnterNative<Name extends keyof NativeSource, Values, Heap extends string, Calls, W extends World, F extends Fuel, Code> =
	Values extends string ? Failed<Values, Code, '', Heap, Calls, W>
		// replacing with text does not call anything, and there is no clock
		: [Name, Values] extends ['string.gsub', [unknown, unknown, `"${string}`, unknown]] | ['os.time', ['nil']]
			? Call<Name, Values, Heap> extends infer Called ? Called extends [infer Results, unknown, unknown] ? Return<Results, Heap, Calls, W, F['n']> : Failed<Called, Code, '', Heap, Calls, W> : never
			: (W[0] extends Record<NativeLabels[Name], unknown> ? W : [W[0] & NativeBlocks<Name>, W[1], W[2], W[3]]) extends infer W2 extends World
				? W2[0][NativeLabels[Name]] extends [unknown, infer Names, unknown, infer Body extends Instruction, unknown, unknown]
					? BindEach<Names, Values, ''> extends infer Inner extends string ? Step<Body, Inner, Heap, WithTailCall<Code, Calls>, W2, F['n']> : never
					: never
				: never;

/** What needs to know more about the machine than its heap. */
type EnterOutside<Name, Values, Heap extends string, Calls, W extends World, F extends Fuel, Code> =
	W[2] extends 'pure' ? ['impure']
		: Name extends 'os.exit' ? ['finished', [], Heap, W[1]]
		: Name extends 'load' | 'native.load'
			? Values extends [`(${string}` | `:${string}`, ...unknown[]] ? EnterNative<Extract<Name, 'load'>, Values, Heap, Calls, W, F['n'], Code>
				: Checked<'load', Values, Signatures['load']> extends infer Good
					? Good extends [`"${infer Text}`, infer ChunkName, infer Mode, ...infer Environment]
						? LoadChunk<Text, ChunkName, Mode, Environment, Heap, W[0]> extends [infer Results, infer Changed extends string, infer Blocks]
							? Return<Results, Changed, Calls, [Blocks, W[1], W[2], W[3]], F['n']> : never
						: Failed<Good extends `!bad argument #1 to 'load' (string${infer Rest}` ? `!bad argument #1 to 'load' (function${Rest}` : Good, Code, '', Heap, Calls, W>
					: never
		// only the outside knows the source, which lines need
			: Failed<[Name, Values], Code, '', Heap, WithTailCall<Code, Calls>, W>;

/** Real Lua keeps the function that makes a tail call to a builtin, which errors need the line of. */
type WithTailCall<Code, Calls> =
	Code extends ['tail call', unknown, infer Callee, unknown, infer Values, infer Position]
		? [['call', '…‹%›', Callee, ['returns', '', ['...', [], '‹%›'], 0, 0, 0], Values, Position], '', Calls] : Calls;

/** `table.insert` at the end of a table is common enough to have a shorter way. It gives nothing when that does not work. */
type Inserted<Callee, Values, Variables, Heap extends string> =
	Callee extends ':table.insert'
		? Values extends [infer Table, infer Value] ? AppendTo<Heap, Evaluate<Table, Variables, Heap>, Evaluate<Value, Variables, Heap>> : 0
		: 0;

/** These let the compiler believe that values are text, instead of working out what they can be. */
type StepWith<Code extends Instruction, Variables, Heap extends string, Calls, W extends World, F extends Fuel> = Step<Code, Variables & string, Heap, Calls, W, F>;
type AppendTo<Heap extends string, Table, Value> = Append<Heap, Table & string, Value & string>;
type SetIndexTo<Heap extends string, Table, Key, Value> = SetIndex<Heap, Table & string, Key & string, Value & string>;
type Store<Heap extends string, Name, Value> = Value extends `!${string}` ? Value : WriteHeap<Heap, Name & string, Value & string>;

/** A metatable for the globals makes this work like storing in any other table. */
type StoreGlobal<Heap extends string, Name extends string, Value> =
	Value extends `!${string}` ? Value
		: Heap extends `${infer Before}⟨${Name}⟩${string}⟨${infer After}` ? `${Before}⟨${Name}⟩${Value & string}⟨${After}`
		: Heap extends `${string}⟨{0^⟩${string}` ? Name extends `{0.${infer Key}` ? SetIndex<Heap, '{0', Key, Value & string> : never
		: `${Heap}${Name}⟩${Value & string}⟨`;

/** Stores results where the call wants them. */
type Deliver<Key, Values, Variables extends string> =
	Key extends `‹${string}` ? `${Key}${FirstOf<Values> & string}¦${Variables}`
		: Key extends `…${infer Name}` ? `${Name}${Pack<Values>}¦${Variables}`
		: Key extends `=${infer Name}` ? Write<Variables, Name, FirstOf<Values> & string>
		: Variables;

/** Returns values to the last call. Returning from the main program ends it. */
type Return<Values, Heap extends string, Calls, W extends World, F extends Fuel> =
	Calls extends [infer Caller, infer Outer, infer Rest]
		? Caller extends CallInstruction
			? Deliver<Caller[1], Values, Outer & string> extends infer Changed extends string ? Step<Caller[3], Changed, Heap, Rest, W, F['n']> : never
			: Caller extends 'pcall' ? Values extends unknown[] ? Return<['true', ...Values], Heap, Rest, W, F['n']> : never
			: Outer extends [infer Value, unknown]
				? Value extends Falsy ? Return<Values, Heap, Rest, W, F['n']>
					: Enter<HandlerOf<Value, '__close', Heap>, [Value], Heap, [Continue<'', ['returns', '', Values, 0, 0, 0]>, '', Rest], W, F['n'], 0>
				: never
		: W[3] extends [infer Id, infer Resumer, infer Builtin, infer Outer]
			? SetThread<W[2], Id, 'dead'> extends infer Threads
				? Return<Builtin extends 'resume' | 'close' ? Values extends unknown[] ? ['true', ...Values] : never : Values, Heap, Resumer, [W[0], W[1], Threads, Outer], F['n']>
				: never
			: ['finished', Values, Heap, W[1]];

/** The start and the end of a variable to close, and going on with an error after closing one. */
type Closing<Code, Variables extends string, Heap extends string, Calls, W extends World, F extends Fuel> =
	Code extends [infer Operator, infer Key, infer A, infer Next extends Instruction | 0, infer B, unknown]
		? Operator extends 'raise' ? Unwind<Evaluate<A, Variables, Heap>, Heap, Calls, W>
			: Operator extends 'close'
				? Next extends Instruction
					? Calls extends ['close', [infer Value, Key], infer Rest]
						? Value extends Falsy ? Step<Next, Variables, Heap, Rest, W, F['n']>
							: Enter<HandlerOf<Value, '__close', Heap>, [Value], Heap, [Code, Variables, Rest], W, F['n'], Code>
						// a jump can go past the start of it
						: Step<Next, Variables, Heap, Calls, W, F['n']>
					: never
				: Evaluate<B, Variables, Heap> extends infer Value
					? (Value extends Falsy ? 'true' : HandlerOf<Value, '__close', Heap>) extends 'nil'
						? Failed<`!variable '${A & string}' got a non-closable value`, Code, Variables, Heap, Calls, W>
						: Next extends Instruction ? Step<Next, Variables, Heap, ['close', [Value, Key], Calls], W, F['n']> : never
					: never
		: never;

/** The variables that a coroutine still has to close. */
type OnlyClosing<Calls> =
	Calls extends [infer Kind, infer Value, infer Rest]
		? Kind extends 'close' ? [Kind, Value, OnlyClosing<Rest>] : OnlyClosing<Rest>
		: [];

type EnterCoroutine<Name, Values, Heap extends string, Calls, W extends World, F extends Fuel, Code> =
	Name extends `wrap ${infer Id}` ? Resume<Id, 'wrap', Values, Heap, Calls, W, F['n'], Code>
		: [Name, Values] extends ['coroutine.resume', [`@${infer Id}`, ...infer Rest]] ? Resume<Id, 'resume', Rest, Heap, Calls, W, F['n'], Code>
		: (Name extends 'coroutine.create' | 'coroutine.wrap'
			? Allocate<Heap> extends [infer Id extends string, infer Changed extends string]
				? TypeOf<FirstOf<Values>> extends 'function'
					? [[Name extends 'coroutine.wrap' ? `:wrap ${Id}` : `@${Id}`], `${Changed}@${Id}⟩${FirstOf<Values> & string}⟨`, Calls, [W[0], W[1], [Id, ['start', FirstOf<Values>], W[2]], W[3]]]
					: Mismatch<Name, Values>
				: never
			: Name extends 'coroutine.yield'
				? W[3] extends [infer Id, infer Resumer, infer Builtin, infer Outer]
					? SetThread<W[2], Id, ['suspended', Calls]> extends infer Threads
						? [Builtin extends 'resume' ? Values extends unknown[] ? ['true', ...Values] : never : Values, Heap, Resumer, [W[0], W[1], Threads, Outer]]
						: never
					: '!attempt to yield from outside a coroutine'
				: Name extends 'coroutine.isyieldable' ? [[W[3] extends [] ? 'false' : 'true'], Heap, Calls, W]
				: Name extends 'coroutine.running' ? [W[3] extends [infer Id extends string, ...unknown[]] ? [`@${Id}`, 'false'] : ['@0', 'true'], Heap, Calls, W]
				: Values extends [`@${infer Id}`, ...unknown[]]
					? FindThread<W[2], Id> extends infer State
						? Name extends 'coroutine.status'
							? [[State extends 'dead' | ['failed', unknown] ? '"dead' : State extends 'running' ? W[3] extends [Id, ...unknown[]] ? '"running' : '"normal' : '"suspended'], Heap, Calls, W]
							: State extends 'running'
								? W[3] extends [Id, ...unknown[]] ? [[], Heap, OnlyClosing<Calls>, W] : '!cannot close a normal coroutine'
								: SetThread<W[2], Id, 'running'> extends infer Threads
									? [W[0], W[1], Threads, [Id, Calls, 'close', W[3]]] extends infer W2 extends World
										? State extends ['failed', [infer Value, infer Saved]] ? ['unwind', Value, OnlyClosing<Saved>, W2]
											: [[], Heap, State extends ['suspended', infer Saved] ? OnlyClosing<Saved> : [], W2]
										: never
									: never
						: never
					: Mismatch<Name, Values>
		) extends infer Outcome
			? Outcome extends ['unwind', infer Value, infer SavedCalls, infer W2 extends World] ? Unwind<Value, Heap, SavedCalls, W2>
				: Outcome extends [infer Res, infer Heap2 extends string, infer Calls2, infer W2 extends World] ? Return<Res, Heap2, Calls2, W2, F['n']>
				: Failed<Outcome, Code, '', Heap, Calls, W>
			: never;

type Resume<Id, Builtin, Values, Heap extends string, Calls, W extends World, F extends Fuel, Code> =
	FindThread<W[2], Id> extends infer State
		? State extends [infer Kind extends 'start' | 'suspended', infer Saved]
			? SetThread<W[2], Id, 'running'> extends infer Threads
				? Kind extends 'start' ? Enter<Saved, Values, Heap, [], [W[0], W[1], Threads, [Id, Calls, Builtin, W[3]]], F['n'], Code>
					: Return<Values, Heap, Saved, [W[0], W[1], Threads, [Id, Calls, Builtin, W[3]]], F['n']>
				: never
			: `cannot resume ${State extends 'running' ? 'non-suspended' : 'dead'} coroutine` extends infer Message extends string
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
						: Table extends `{${string}` ? Step<Next, Variables, Heap, Calls, W, F['n']>
						: Failed<Mismatch<'next', [Table]>, Code, '', Heap, Calls, W>
					: never
				: Names extends [infer Name extends string, ...unknown[]]
					? Enter<Iterator, [Table, Read<Cells, Name>], Heap, [['each', '…‹%›', 0, ['bind', Key, Names, Next, B, Position], 0, Position], `${Key}${Iterator}›${Table}¦${Cells}`, Calls], W, F['n'], Code>
					: never
			: never
		: never;

/** The cells of the variables with the next key and value in them, or '' at the end. */
type NextItem<Iterator, Table extends string, Names, Cells, Heap> =
	Names extends [infer Name extends string, infer Name2 extends string]
		? Cells extends `${Name}${infer Key}¦${Name2}${string}¦${infer Outer}`
			? Iterator extends ':next'
				? Next<Heap, Table, Key> extends infer Found
					? Found extends [infer After extends string, infer Value extends string] ? `${Name}${After}¦${Name2}${Value}¦${Outer}` : Found extends string ? InvalidKey : ''
					: never
				: AddOne<Key> extends infer After extends string
					? Index<Table, After, Heap> extends infer Value extends string
						? Value extends 'nil' ? '' : Value extends `!${string}` ? WithoutLine<Value> : `${Name}${After}¦${Name2}${Value}¦${Outer}`
						: never
					: never
			: never
		: Names extends [infer Name extends string, ...infer Rest]
			? Cells extends `${Name}${infer Key}¦${infer Outer}`
				? (Iterator extends ':next' ? Next<Heap, Table, Key> : [Increment<Key>, Index<Table, Increment<Key>, Heap>]) extends [infer After extends string, infer Value extends string]
					? Value extends 'nil' ? '' : Value extends `!${string}` ? WithoutLine<Value> : BindNames<Rest, [Value], `${Name}${After}¦${Outer}`>
					: Iterator extends ':next' ? Next<Heap, Table, Key> extends string ? InvalidKey : '' : ''
				: never
			: never;

/** Unlike the one of a call to `next`, this has a line. */
type InvalidKey = '!invalid key to \'next\'';

/** Errors that happen inside of a builtin have no line. The ones about metamethods still need the machine. */
type WithoutLine<Message> = Message extends `!${infer Text}` ? Text extends `attempt to use ${string}` ? Message : `!¦"${Text}` : never;

type BindNames<Names, Values, Variables extends string> =
	Names extends [infer Name extends string, ...infer Rest]
		? Values extends [infer Value extends string, ...infer Others] ? BindNames<Rest, Others, Write<Variables, Name, Value>>
			: BindNames<Rest, [], Write<Variables, Name, 'nil'>>
		: Variables;

type Ok<Next, Variables, Heap> = ['ok', Next, Variables, Heap];

/** Instructions that do not run every time around a loop. Gives the next one, the variables and the heap, or an error. */
type Rare<Code, Variables extends string, Heap extends string> =
	Code extends [infer Operator, infer Key extends string, infer A, infer Next, infer B, infer Position]
		? Operator extends 'table'
			? EvaluateList<A, Variables, Heap> extends infer Values
				? FindError<Values> extends infer Err
					? Err extends `!${string}` ? Err
						: NewTable<Heap, Values> extends [infer Table extends string, infer Heap2 extends string]
							? B extends [] ? Ok<Next, Deliver<Key, [Table], Variables>, Heap2>
								: SetKeys<Heap2, Table, B, Variables, Heap, Heap2> extends infer Heap3
									? Heap3 extends `!${string}` ? Heap3 : Ok<Next, Deliver<Key, [Table], Variables>, Heap3>
									: never
							: never
					: never
				: never
			: Operator extends 'function'
				? Allocate<Heap> extends [infer Id extends string, infer Heap2 extends string]
					? Ok<Next, `${Key}(${Id}¦${Variables}`, `${Heap2}(${Id}⟩#${A & string}@⟩¦${Key}(${Id}¦${Variables}⟨`>
					: never
				: Operator extends 'for by' ? StartFor<EvaluateList<A, Variables, Heap>, Code, Variables, Heap>
				: Operator extends 'in'
					? EvaluateList<A, Variables, Heap> extends infer Values
						? FindError<Values> extends infer Err
							? Err extends `!${string}` ? Err
								: Values extends [infer Iterator extends string, infer State extends string, infer First extends string, ...infer More]
									? Ok<More extends [] | ['nil', ...unknown[]] ? Next : ['to close', Key, '(for state)', Next, FirstOf<More>, Position], StartEach<B, First, `${Key}${Iterator}›${State}¦`, Variables>, Heap>
									: Values extends [infer Iterator extends string, infer State extends string] ? Ok<Next, StartEach<B, 'nil', `${Key}${Iterator}›${State}¦`, Variables>, Heap>
									: Ok<Next, StartEach<B, 'nil', `${Key}${FirstOf<Values> & string}›nil¦`, Variables>, Heap>
							: never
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
			? By extends '0' | '.0_0' | '.-0_0' ? FindError<Range> extends `!${string}` ? FindError<Range> : '!\'for\' step is zero'
				: From extends NotAnInteger ? StartOther<From, To, By, Code, Variables, Heap>
				: To extends NotAnInteger ? StartOther<From, To, By, Code, Variables, Heap>
				: By extends NotAnInteger ? StartOther<From, To, By, Code, Variables, Heap>
				: IsPast<From, To, By> extends true ? Ok<Exit, Variables, Heap>
				: Ok<Next, A extends [unknown, unknown, '1'] ? `${Key}${From}¦${To}¦${Variables}` : `${Key}${From}¦${To}¦${By}¦${Variables}`, Heap>
			: never
		: never;

/** The same for anything other than three integers. */
type StartOther<From extends string, To extends string, By extends string, Code extends unknown[], Variables extends string, Heap> =
	From extends `!${string}` ? From
		: To extends `!${string}` ? To
		: By extends `!${string}` ? By
		: [TypeOf<From>, TypeOf<To>, TypeOf<By>] extends ['number', 'number', 'number']
			? ForNumbers<From, To, By> extends [infer From extends string, infer To extends string, infer By extends string]
				? IsPast<From, To, By> extends true ? Ok<Code[4], Variables, Heap>
					: (Code[2] extends [unknown, unknown, '1'] ? LastCount<From, To> : `${To}¦${By}`) extends infer Limit extends string ? Ok<Code[3], `${Code[1] & string}${From}¦${Limit}¦${Variables}`, Heap> : never
				: Ok<Code[4], Variables, Heap>
			: StartFor<NumbersOf<From, To, By>, Code, Variables, Heap>;

/** Lua takes text that is a number too, and counts in floats when the first number or the step is. */
type NumbersOf<From extends string, To extends string, By extends string> =
	[ToNumber<From>, ToNumber<To>, ToNumber<By>] extends [infer Start, infer Limit, infer Step]
		? Limit extends 'nil' ? [NotANumber<'limit', To>, '', '']
			: Step extends 'nil' ? [NotANumber<'step', By>, '', '']
			: Start extends 'nil' ? [NotANumber<'initial value', From>, '', '']
			: [`${From}${By}` extends `${string}"${string}` ? ToFloat<Start> : Start, Limit, Step]
		: never;

type NotANumber<What extends string, Value extends string> = `!bad 'for' ${What} (number expected, got ${Got<Value>})`;

/** A loop counts in integers when it starts and steps with those, and the limit is rounded to one. */
type ForNumbers<From, To, By> =
	From extends `.${string}` ? [From, ToFloat<To>, ToFloat<By>]
		: By extends `.${string}` ? [ToFloat<From>, ToFloat<To>, By]
		: To extends `.${string}`
			? To extends '.nan' | '.-nan' ? 'never'
				: To extends '.inf' ? [From, '7zÒvÉ3ÍXM9', By]
				: To extends '.-inf' ? [From, '-8zÒvÉ3ÍXM9', By]
				: [From, By extends `-${string}` ? Negate<FloorInteger<NegateFloat<To>>> : FloorInteger<To>, By]
			: [From, To, By];

/** Loops that count by one end when the variable is the same as the limit, which a fraction would skip. */
type LastCount<From, To> =
	From extends `.${string}`
		? To extends '.inf' ? To : FloatArithmetic<'+', From, FloorFloat<FloatArithmetic<'-', To, From>>> extends infer Last extends string ? Last : never
		: To & string;

/** Nil when one of them is not an integer. */
type IsAfter<From, To> = From extends NotAnInteger ? 'nil' : To extends NotAnInteger ? 'nil' : Less<To, From>;

/** All three are integers, or all three are floats. */
type IsPast<Count, Limit, By> =
	By extends `.${infer Digits}`
		? OrderOf<Count, Limit> extends (Digits extends `-${string}` ? '<' : '>') | 'unordered' ? true : false
		: Compare<Count, Limit> extends (By extends `-${string}` ? '<' : '>') ? true : false;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the machine is read by index, which costs less than a pattern
type Running = ['running', any, any, any, any, any];

/** Runs up to 900 instructions. */
export type Slice<State, Source> =
	State extends Running
		? Step<State[1], State[2], State[3], State[4], State[5], HalfTank> extends infer Half ? Settle<RunOn<Half>, Source> : never
		: State;

/** When the program failed, answers what it asked about itself, or goes on with what catches the error. */
type Settle<Result, Source> =
	Result extends ['failed', ...unknown[]] ? Result extends ['failed', infer Message, infer Failing, infer Variables2 extends string, infer Heap2 extends string, infer Calls2, infer W2 extends World]
		? Message extends [infer Name, infer Values]
			? Inspect<Name, Values, Heap2, Calls2, W2, Source> extends infer Found
				? Found extends [infer Results, infer Changed extends string] ? Machine<['returns', '', Results, 0, 0, 0], '', Changed, Calls2, W2>
					: Raise<ErrorValue<Explain<Found, Failing, Variables2, Heap2>, Failing, Calls2, Source, W2[0]>, Failing, Variables2, Heap2, Calls2, W2>
				: never
			: Rescue<Message, Failing, Variables2, Heap2, Calls2, W2> extends infer Rescued
				? Rescued extends Machine ? Rescued
					: Raise<ErrorValue<Explain<Message, Failing, Variables2, Heap2>, Failing, Calls2, Source, W2[0]>, Failing, Variables2, Heap2, Calls2, W2>
				: never
		: never
		: Result;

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
	Heap extends `${string}${'^' | '{text#'}⟩${string}`
		? Code extends ['append', infer Table, infer Value, infer Next, unknown, infer Position]
			? Machine<['index', Table, ['+', ['#', Table, 0], '1'], Next, Value, Position], Variables, Heap, Calls, W>
			: Code extends ['global', `{0.${infer Key}`, infer Value, infer Next, unknown, infer Position]
				? Message extends '!attempt to use __newindex' ? Machine<['index', '{0', Key, Next, Value, Position], Variables, Heap, Calls, W> : 'no'
				: Message extends '!attempt to use __newindex'
					? Code extends ['index', infer Table, infer A, infer Next, infer B, infer Position]
						? Evaluate<Table, Variables, Heap> extends infer Target
							? [Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>] extends [infer Key, infer Value]
								? HandlerOf<Target, '__newindex', Heap> extends infer Handler
									? Handler extends `${'(' | ':'}${string}` ? Machine<['call', '', Handler, Next, [Target, Key, Value], Position], Variables, Heap, Calls, W>
										: Machine<['index', Handler, Key, Next, Value, Position], Variables, Heap, Calls, W>
									: never
								: never
							: never
						: 'no'
					: FindNode<Code, Variables, Heap> extends [infer Node, infer Handler, infer Arguments]
						? Machine<['call', '‹*›', Handler, ['patch', '', Code, 0, Node, PositionOf<Code>], Arguments, PositionOf<Code>], Variables, Heap, Calls, W>
						: 'no'
		: 'no';

/**
 * The handler of `xpcall` gets an error where it happened, with all of the calls still there. When the handler fails it gets
 * that error as well, until there are too many of them.
 */
type Raise<Value, Code, Variables, Heap extends string, Calls, W extends World> =
	HandlerAbove<Calls> extends infer Handler
		? Handler extends 'too many' ? Unwind<'"error in error handling', Heap, Calls, W>
			: Handler extends string
				? CallsWith<Code, Variables, Heap, Calls> extends [infer Position, infer All]
					? Machine<['call', '‹%›', Handler, ['raise', '', '‹%›', 0, 0, 0], [Value], Position], '', Heap, All, W> : never
				: Unwind<Value, Heap, Calls, W>
		: never;

/** Where something failed, and the calls with that of the builtin that did, which most of them do not need to have there. */
type CallsWith<Code, Variables, Heap, Calls> =
	Calls extends [[unknown, unknown, unknown, unknown, unknown, PositionOf<Code>], unknown, unknown] ? [0, Calls]
		: BuiltinCall<Code, Variables, Heap> extends infer Called ? Called extends 0 ? [PositionOf<Code>, Calls] : [0, [Called, Variables, Calls]] : never;

/** An error continues after the closest `pcall`, or ends the coroutine, or the program. On the way it closes variables. */
type Unwind<Value, Heap extends string, Calls, W extends World> =
	Calls extends [infer Key, infer ToClose, infer Outer]
		? Key extends 'pcall' ? Machine<['returns', '', ['false', Value], 0, 0, 0], '', Heap, Outer, W>
			: Key extends 'close'
				? [HandlerAbove<Outer>, W[3]] extends [[], [infer Id, infer Resumer, 'resume', infer Outer2]]
					// a coroutine that fails keeps what it had to close until `coroutine.close`
					? SetThread<W[2], Id, ['failed', [Value, Calls]]> extends infer Threads
						? Machine<['returns', '', ['false', Value], 0, 0, 0], '', Heap, Resumer, [W[0], W[1], Threads, Outer2]>
						: never
					: ToClose extends [infer Closed, unknown]
						? Closed extends Falsy ? Unwind<Value, Heap, Outer, W>
							: Machine<['call', '', HandlerOf<Closed, '__close', Heap>, ['raise', '', Value, 0, 0, 0], [Closed, Value], 0], '', Heap, Outer, W>
						: never
				: Unwind<Value, Heap, Outer, W>
		: W[3] extends [infer Id, infer Resumer, infer Builtin, infer Outer]
			? SetThread<W[2], Id, Builtin extends 'resume' ? ['failed', [Value, []]] : 'dead'> extends infer Threads
				? Builtin extends 'resume' | 'close' ? Machine<['returns', '', ['false', Value], 0, 0, 0], '', Heap, Resumer, [W[0], W[1], Threads, Outer]>
					: Raise<Value, 0, '', Heap, Resumer, [W[0], W[1], Threads, Outer]>
				: never
			: ['error', Value, Heap, W[1]];

/** The message handler of the closest protected call, which is 0 for `pcall`, or nothing when there is no such call. */
type HandlerAbove<Calls, Handling extends unknown[] = []> =
	Calls extends [infer Key, infer Handler, infer Outer]
		? Key extends 'pcall' ? Handling['length'] extends 10 ? Handler extends 0 ? 0 : 'too many' : Handler
			: HandlerAbove<Outer, Key extends ['call', '‹%›', unknown, ['raise', ...unknown[]], unknown, unknown] ? [...Handling, 0] : Handling>
		: [];

type ErrorValue<Message, Code, Calls, Source, Blocks> =
	Message extends `!¦${infer Value}` ? Value
		: (Message extends `!^^${infer Text}`
			? ProgramCall<Calls> extends infer Caller ? [PositionOf<Caller>, WithName<Text, Caller>] : never
			: Message extends `!^${infer Level}^${infer Text}` ? [CallerPosition<Calls, Code extends ['tail call', ...unknown[]] ? SubtractOne<Level> : Level>, Text]
			: Message extends `!${infer Text}` ? [PositionOf<Code>, Text] : never
		) extends [infer Pos, infer Text extends string]
			? `"${LinePrefix<Pos, Source, Blocks>}${Text}`
			: never;

type WithName<Text, Code> = Text extends `bad argument #${infer Position} to '${infer Name}' (${infer Reason}` ? ArgumentError<Position, Name, Reason, Code> : Text & string;

/** The call of the program that the library's own code runs for. */
type ProgramCall<Calls> =
	Calls extends [infer Caller, unknown, infer Outer]
		? Caller extends 'close' ? ProgramCall<Outer>
			: (Caller extends 'pcall' ? Outer extends [infer Protected, ...unknown[]] ? PositionOf<Protected> : 0 : PositionOf<Caller>) extends `${string}${NativeEnd}` ? ProgramCall<Outer>
			: Caller
		: 0;

type PositionOf<Code> = Code extends [unknown, unknown, unknown, unknown, unknown, infer Position] ? Position : 0;

/** Builtins that `pcall` calls directly have no position, and real Lua leaves the line out for those and for its own functions. */
type LinePrefix<Position, Source, Blocks> = PlaceOf<Position, Source, Blocks> extends infer Place extends string ? Place extends '' ? '' : `${Place}: ` : never;

/** Where a function further out is in its code. `pcall` counts as one of them, but is not at any line. */
type CallerPosition<Calls, Level> =
	Calls extends [infer Caller, unknown, infer Outer]
		? Caller extends 'close' ? CallerPosition<Outer, Level>
			: Level extends '1' ? PositionOf<Caller>
			: CallerPosition<Outer, SubtractOne<Level>>
		: 0;
