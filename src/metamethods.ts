/**
 * Finding out which metamethod an instruction needs, after it failed. An expression cannot call a function, so the
 * machine calls it, and then runs the instruction again with the result in the place of the part that needed it.
 */
import type { Evaluate, Falsy, TypeOf } from './evaluate.ts';
import type { ReadHeap } from './memory.ts';
import type { FailingIn } from './names.ts';

export interface Events {
	'+': '__add';
	'-': '__sub';
	'*': '__mul';
	'sq': '__mul';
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

/** Where the metatable of a value is on the heap. All values of the same type have the same one, except for tables. */
export type MetatableCell<Value> = Value extends `{${string}` ? `${Value}^` : `${TypeOf<Value>}^`;

/** Strings have one from the start. */
export type ReadMetatable<Value, Heap> =
	ReadHeap<Heap, MetatableCell<Value>> extends infer Metatable ? [Metatable, Value] extends ['nil', `"${string}`] ? '{text' : Metatable : never;

/** A field of the metatable of a value, or nil. */
export type HandlerOf<Value, Event extends string, Heap> =
	Heap extends `${string}."${Event}⟩${string}`
		? Heap extends `${string}⟨${MetatableCell<Value>}⟩${infer Metatable}⟨${string}` ? ReadHeap<Heap, `${Metatable}."${Event}`>
			: Value extends `"${string}` ? ReadHeap<Heap, `{text."${Event}`> : 'nil'
		: 'nil';

/** What to call for the part of an instruction that fails, as `[part, function, arguments]`. */
export type FindNode<Code, Variables, Heap> =
	FailingIn<Code, Variables, Heap> extends infer Node
		? Node extends [infer Operator, infer A, infer B]
			? Operator extends 'pure' ? A extends 'tostring' | 'string.format' ? FindTextArgument<B, Variables, Heap> : 'none'
				: Evaluate<A, Variables, Heap> extends infer Left
					? FindHere<Node, Operator, Left, B extends 0 ? Left : Evaluate<B, Variables, Heap>, Heap> : never
			: Node extends `⟨{0.${infer Key}⟩` ? FindIndex<Node, '{0', Key, Heap> : 'none'
		: never;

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
					? HandlerOf<Table, '__pairs', Heap> extends infer Handler ? Handler extends 'nil' ? 'none' : [Handler, [Table], ['returns', '', [['item', '‹*›', '0'], ['item', '‹*›', '1'], ['item', '‹*›', '2'], ['item', '‹*›', '3']], 0, 0, 0]] : never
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
