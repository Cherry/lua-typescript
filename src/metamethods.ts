/**
 * Finding out which metamethod an instruction needs, after it failed. An expression cannot call a function, so the
 * machine calls it, and then runs the instruction again with the result in the place of the part that needed it.
 */
import type { Evaluate, Falsy, TypeOf } from './evaluate.ts';
import type { ReadHeap } from './memory.ts';

interface Events {
	'+': '__add';
	'-': '__sub';
	'*': '__mul';
	'/': '__div';
	'^': '__pow';
	'//': '__idiv';
	'%': '__mod';
	'..': '__concat';
	'&': '__band';
	'|': '__bor';
	'~': '__bxor';
	'<<': '__shl';
	'>>': '__shr';
	'==': '__eq';
	'~=': '__eq';
	'<': '__lt';
	'<=': '__le';
	'negate': '__unm';
	'complement': '__bnot';
	'#': '__len';
}

/** A field of a table's metatable, or nil. */
export type HandlerOf<Value, Event extends string, Heap> =
	Value extends `{${string}`
		? Heap extends `${string}⟨${Value}^⟩${infer Metatable}⟨${string}` ? ReadHeap<Heap, `${Metatable}."${Event}`> : 'nil'
		: 'nil';

type IsError<Expression, Variables, Heap> = Evaluate<Expression, Variables, Heap> extends `!${string}` ? true : false;

/**
 * The innermost part of an expression that fails, or of a list or pairs of them, as `[part, function, arguments]`. That
 * is the first one that Lua would get to, since everything before it has a value.
 */
export type FindNode<Expression, Variables, Heap> =
	Expression extends [infer Operator extends string, infer A, infer B]
		? Operator extends 'memo' ? FindNode<A, Variables, Heap>
			: Operator extends 'pure' ? FindPure<A, B, Variables, Heap>
			: Operator extends keyof Events | '.' | 'and' | 'or' | 'not' | 'only'
				? IsError<A, Variables, Heap> extends true ? FindNode<A, Variables, Heap>
					: B extends 0 ? FindHere<Expression, Operator, Evaluate<A, Variables, Heap>, Evaluate<A, Variables, Heap>, Heap>
					: IsError<B, Variables, Heap> extends true
						? Operator extends 'and' | 'or'
							? (Evaluate<A, Variables, Heap> extends Falsy ? 'or' : 'and') extends Operator ? FindNode<B, Variables, Heap> : 'none'
							: FindNode<B, Variables, Heap>
						: FindHere<Expression, Operator, Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>, Heap>
				: FindInList<Expression, Variables, Heap>
		: FindInList<Expression, Variables, Heap>;

type FindInList<List, Variables, Heap> =
	List extends [infer First, ...infer Rest]
		? FindNode<First, Variables, Heap> extends infer Found ? Found extends unknown[] ? Found : FindInList<Rest, Variables, Heap> : never
		: 'none';

type FindHere<Expression, Operator, A, B, Heap> =
	Operator extends '.' ? FindIndex<Expression, A, B, Heap>
		: Operator extends keyof Events
			? HandlerOf<A, Events[Operator], Heap> extends infer Handler
				? Handler extends 'nil'
					? HandlerOf<B, Events[Operator], Heap> extends infer Handler2 ? Handler2 extends 'nil' ? 'none' : [Expression, Handler2, [A, B]] : never
					: [Expression, Handler, [A, B]]
				: never
			: 'none';

/** Goes through the tables that `__index` leads to, up to the one where it is a function. */
type FindIndex<Expression, Table, Key, Heap> =
	HandlerOf<Table, '__index', Heap> extends infer Handler
		? Handler extends 'nil' ? 'none'
			: TypeOf<Handler> extends 'function' ? [Expression, Handler, [Table, Key]]
			: FindIndex<Expression, Handler, Key, Heap>
		: never;

type FindPure<Name, Arguments, Variables, Heap> =
	FindInList<Arguments, Variables, Heap> extends infer Found
		? Found extends unknown[] ? Found
			: Name extends 'tostring' | 'string.format'
				? FindTextArgument<Arguments, Variables, Heap>
				: 'none'
		: never;

type FindTextArgument<Arguments, Variables, Heap> =
	Arguments extends [infer Argument, ...infer Rest]
		? Evaluate<Argument, Variables, Heap> extends infer Value
			? HandlerOf<Value, '__tostring', Heap> extends infer Handler
				? Handler extends 'nil' ? FindTextArgument<Rest, Variables, Heap> : [Argument, Handler, [Value]]
				: never
			: never
		: 'none';

type FindText<Values, Heap> =
	Values extends [infer Value, ...infer Rest]
		? HandlerOf<Value, '__tostring', Heap> extends infer Handler ? Handler extends 'nil' ? FindText<Rest, Heap> : [Value, Handler] : never
		: 'none';

/** For builtins that are called with values, gives a function to call first, and the instruction that goes on with its result. */
export type FindHandler<Name, Values, Heap> =
	Name extends 'print' | 'tostring' | 'string.format' | 'pairs'
		? Heap extends `${string}."${Name extends 'pairs' ? '__pairs' : '__tostring'}⟩${string}`
			? Name extends 'pairs'
				? Values extends [infer Table, ...unknown[]]
					? HandlerOf<Table, '__pairs', Heap> extends infer Handler ? Handler extends 'nil' ? 'none' : [Handler, [Table], ['return', '', '‹*›', 0, 0, 0]] : never
					: 'none'
				: FindText<Values, Heap> extends [infer Value, infer Handler]
					? [Handler, [Value], ['tail call', '', `:${Name}`, 0, ReplaceValue<Values, Value>, 0]]
					: 'none'
			: 'none'
		: 'none';

type ReplaceValue<Values, Value> = { [Position in keyof Values]: Values[Position] extends Value ? '‹*›' : Values[Position] };

/** The instruction with the result of a metamethod in the place of the part of it that needed one. */
export type Patch<Code extends unknown[], Node, Value> =
	Code extends [infer Operator, infer Key, infer A, infer Next, infer B, infer Position]
		? Replace<[Key, A, B], Node, ResultOf<Node, Value>> extends [infer Key2, infer A2, infer B2] ? [Operator, Key2, A2, Next, B2, Position] : never
		: never;

/** Comparisons only give true or false, whatever the metamethod does. */
type ResultOf<Node, Value> =
	Node extends ['==' | '<' | '<=', unknown, unknown] ? Value extends Falsy ? 'false' : 'true'
		: Node extends ['~=', unknown, unknown] ? Value extends Falsy ? 'true' : 'false'
		: Value;

/** Only replaces the first one, because the same expression after it can have another value. */
type Replace<Expression, Node, Value> =
	Expression extends Node ? Value
		: Expression extends [infer First, ...infer Rest]
			? Replace<First, Node, Value> extends infer Changed
				? First extends Changed ? [First, ...(Replace<Rest, Node, Value> extends infer Others extends unknown[] ? Others : never)] : [Changed, ...Rest]
				: never
			: Expression;
