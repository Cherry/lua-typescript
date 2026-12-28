/**
 * Expressions. The parser moves calls and new tables out into instructions of their own, so what is left has no
 * effects, and evaluating it can recurse without going deep.
 *
 * Every value is a string, and its first character says what it is:
 *
 * - integers are digits, lowest first, after an optional `-`
 * - strings start with `"`
 * - tables are `{` and functions `(`, with their number on the heap
 * - builtin functions are `:` and their name
 * - `true`, `false` and `nil`
 * - errors start with `!`, and turn everything that uses them into an error
 */
import type {
	Add,
	AddNatural,
	AddOne,
	Compare,
	CompareNatural,
	Divide,
	FlipInteger,
	Modulo,
	Multiply,
	Negate,
	Subtract,
	SubtractNatural,
	SubtractOne,
} from './integers.ts';
import type { Pure, ToNumber } from './library.ts';
import type {
	Pack,
	Read,
	ReadHeap,
	Unpack,
} from './memory.ts';
import type { Length, TextCompare } from './strings.ts';
import type { Digit } from './tables.ts';

export type Falsy = 'nil' | 'false';

export type TypeOf<Value> =
	Value extends `"${string}` ? 'string'
		: Value extends `{${string}` ? 'table'
		: Value extends `(${string}` | `:${string}` ? 'function'
		: Value extends 'nil' ? 'nil'
		: Value extends 'true' | 'false' ? 'boolean'
		: 'number';

/** What `tostring` gives. */
export type Text<Value> =
	Value extends `"${infer Content}` ? Content
		: Value extends `${Digit}${string}` | `-${string}` ? FlipInteger<Value>
		: Value extends `{${infer Id}` ? `table: 0x${FlipInteger<Id>}`
		: Value extends `(${infer Id}` ? `function: 0x${FlipInteger<Id>}`
		: Value extends `:${infer Name}` ? `function: builtin: ${Name}`
		: Value & string;

type Attempt<Action extends string, Value> = Value extends `!${string}` ? Value : `!attempt to ${Action} a ${TypeOf<Value>} value`;

/** The error for the first operand that is not a number. */
type NotNumbers<A, B> =
	A extends `!${string}` ? A
		: TypeOf<A> extends 'number' ? Attempt<'perform arithmetic on', B> : Attempt<'perform arithmetic on', A>;

type Arithmetic<Operator, A, B> =
	A extends `${infer FirstA}${string}`
		? B extends `${infer FirstB}${string}`
			? [FirstA, FirstB] extends [Digit | '-', Digit | '-']
				? Operator extends '+' ? Add<A, B>
					: Operator extends '-' ? Subtract<A, B>
					: Operator extends '*' ? Multiply<A, B>
					: Operator extends '%' ? Modulo<A, B>
					: Divide<A, B>
				: [A, B] extends [`"${string}`, string] | [string, `"${string}`] ? ArithmeticOnText<Operator, A, ToNumber<A>, B, ToNumber<B>> : NotNumbers<A, B>
			: never
		: never;

type ArithmeticOnText<Operator, A, NumberA, B, NumberB> =
	NumberA extends 'nil' ? NotNumbers<A, B> : NumberB extends 'nil' ? NotNumbers<A, B> : Arithmetic<Operator, NumberA, NumberB>;

type Equal<A, B> = A extends B ? 'true' : A extends `!${string}` ? A : B extends `!${string}` ? B : 'false';

export type Not<Value> = Value extends Falsy ? 'true' : Value extends `!${string}` ? Value : 'false';

type OrderOf<A, B> =
	A extends `"${infer TextA}`
		? B extends `"${infer TextB}` ? TextCompare<TextA, TextB> : NotComparable<A, B>
		: [TypeOf<A>, TypeOf<B>] extends ['number', 'number']
			? A extends `!${string}` ? A : B extends `!${string}` ? B : Compare<A, B>
			: NotComparable<A, B>;

type NotComparable<A, B> =
	A extends `!${string}` ? A
		: B extends `!${string}` ? B
		: TypeOf<A> extends TypeOf<B>
			? `!attempt to compare two ${TypeOf<A>} values`
			: `!attempt to compare ${TypeOf<A>} with ${TypeOf<B>}`;

type Less<A, B> =
	CompareNatural<A, B> extends '<' ? 'true' : CompareNatural<A, B> extends 'not natural' ? LessOther<A, B> : 'false';
type LessOrEqual<A, B> =
	CompareNatural<A, B> extends '>' ? 'false' : CompareNatural<A, B> extends 'not natural' ? LessOrEqualOther<A, B> : 'true';

type LessOther<A, B> = OrderOf<A, B> extends infer Order ? Order extends '<' ? 'true' : Order extends '=' | '>' ? 'false' : Order : never;
type LessOrEqualOther<A, B> = OrderOf<A, B> extends infer Order ? Order extends '<' | '=' ? 'true' : Order extends '>' ? 'false' : Order : never;

type Concatenate<A, B> =
	Joinable<A> extends infer TextA
		? TextA extends `"${string}`
			? Joinable<B> extends infer TextB ? TextB extends `"${infer Content}` ? `${TextA}${Content}` : TextB : never
			: TextA
		: never;

type Joinable<Value> =
	Value extends `"${string}` ? Value
		: TypeOf<Value> extends 'number' ? Value extends `!${string}` ? Value : `"${FlipInteger<Value>}`
		: Attempt<'concatenate', Value>;

/** Both of an operator's values are known, either from memory or from the source. */
export type Operate<Operator, A, B> =
	Operator extends '+' ? AddNatural<A, B> extends infer Sum ? Sum extends 'not natural' ? Arithmetic<'+', A, B> : Sum : never
		: Operator extends '-' ? SubtractNatural<A, B> extends infer Difference ? Difference extends 'not natural' ? Arithmetic<'-', A, B> : Difference : never
		: Operator extends '*' | '%' | '//' ? Arithmetic<Operator, A, B>
		: Operator extends '==' ? Equal<A, B>
		: Operator extends '~=' ? Not<Equal<A, B>>
		: Operator extends '<' ? Less<A, B>
		: Operator extends '<=' ? LessOrEqual<A, B>
		: Concatenate<A, B>;

/** `Table[Key]`, going on to the metatable's `__index` when there is nothing there. */
export type Index<Table extends string, Key extends string, Heap> =
	Heap extends `${string}⟨${Table}.${Key}⟩${infer Value}⟨${string}` ? Value
		: Table extends `{${string}`
			? Key extends `!${string}` ? Key
				: Heap extends `${string}⟨${Table}^⟩${infer Metatable extends string}⟨${string}`
					? Index<Metatable, '"__index', Heap> extends infer Fallback extends string
						? Fallback extends 'nil' ? 'nil' : Index<Fallback, Key, Heap>
						: never
					: 'nil'
			: Table extends `"${string}`
				? Key extends `"${infer Name}` ? `:string.${Name}` : 'nil'
				: Table extends `!${string}` ? Table
				: `!attempt to index a ${TypeOf<Table>} value${Key extends `"${infer Name}` ? ` (field '${Name}')` : ''}`;

type LengthOf<Value, Heap> =
	Value extends `{${string}` ? ReadHeap<Heap, `${Value}#`>
		: Value extends `"${infer Content}` ? Length<Content>
		: Attempt<'get length of', Value>;

type NegateValue<Value> = Value extends `${Digit}${string}` ? Negate<Value> : Arithmetic<'-', '0', Value>;

type AddOneTo<Value> = Value extends `${Digit}${string}` ? AddOne<Value> : Arithmetic<'+', Value, '1'>;
type SubtractOneFrom<Value> = Value extends `${Digit}${string}` ? SubtractOne<Value> : Arithmetic<'-', Value, '1'>;

/**
 * An expression is a constant, which is a value itself, or a tuple. Of those, `[name]` reads a variable, and the
 * others start with what to do.
 */
export type Evaluate<Expression, Variables, Heap> =
	Expression extends string ? Expression
		: Expression extends [infer Name extends string] ? Variables extends `${string}‹${Name}›${infer Value}‹${string}` ? Value : 'nil'
		: Expression extends [infer Operator, infer A, infer B]
			? Operator extends '.'
				? Index<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>, Heap>
				: Operator extends 'and'
					? Evaluate<A, Variables, Heap> extends infer Left ? Left extends Falsy | `!${string}` ? Left : Evaluate<B, Variables, Heap> : never
					: Operator extends 'or'
						? Evaluate<A, Variables, Heap> extends infer Left ? Left extends Falsy ? Evaluate<B, Variables, Heap> : Left : never
						: Operator extends 'item'
							? Item<Unpack<Read<Variables, A & string>>, B>
							: Operator extends 'pure'
								? Pure<A, EvaluateList<B, Variables, Heap>, Heap>
								: Operate<Operator, Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>>
			: Expression extends [infer Operator, infer A]
				? Operator extends '++' ? AddOneTo<Evaluate<A, Variables, Heap>>
					: Operator extends '--' ? SubtractOneFrom<Evaluate<A, Variables, Heap>>
					: Operator extends 'heap' ? ReadHeap<Heap, A & string>
					: Operator extends 'box' ? ReadHeap<Heap, Read<Variables, A & string>>
					: Operator extends 'not' ? Not<Evaluate<A, Variables, Heap>>
					: Operator extends '#' ? LengthOf<Evaluate<A, Variables, Heap>, Heap>
					: Operator extends 'negate' ? NegateValue<Evaluate<A, Variables, Heap>>
					// a builtin that the program replaces is itself until then
					: Operator extends 'builtin' ? Heap extends `${string}⟨:${A & string}⟩${infer Value}⟨${string}` ? Value : A
					: Evaluate<A, Variables, Heap>
				: never;

type Item<Values, Position> = Position extends keyof Values ? Values[Position] : 'nil';

/** `['...', expressions, name]` is a list that ends with all of the values that were packed into a variable. */
export type EvaluateList<Expressions, Variables, Heap> =
	Expressions extends [] ? []
		: Expressions extends [infer A] ? [Evaluate<A, Variables, Heap>]
		: Expressions extends [infer A, infer B] ? [Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>]
		: Expressions extends ['...', infer First, infer Name extends string]
			? [...EvaluateList<First, Variables, Heap>, ...Unpack<Read<Variables, Name>>]
			: Expressions extends [infer A, infer B, ...infer Rest]
				? [Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>, ...EvaluateList<Rest, Variables, Heap>]
				: never;

/** The first error in a list of values, if there is one. */
export type FindError<Values> = Pack<Values> extends infer Packed
	? Packed extends `!${infer Message}¦${string}` ? `!${Message}`
		: Packed extends `${string}¦!${infer Message}¦${string}` ? `!${Message}` : ''
	: never;
