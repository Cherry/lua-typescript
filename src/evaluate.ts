/**
 * Expressions. The parser moves calls and new tables out into instructions of their own, so what is left has no
 * effects, and evaluating it can recurse without going deep.
 *
 * Every value is a string, and its first character says what it is:
 *
 * - integers are digits in base 100, lowest first, after an optional `-`
 * - strings start with `"`
 * - tables are `{` and functions `(`, with their number on the heap, and coroutines `@`
 * - builtin functions are `:` and their name
 * - `true`, `false` and `nil`
 * - errors start with `!`, and turn everything that uses them into an error
 */
import type {
	And,
	Complement,
	Or,
	ShiftLeft,
	ShiftRight,
	Xor,
} from './bits.ts';
import type {
	AddLong,
	Compare,
	DivideLong,
	ModuloLong,
	MultiplyLong,
	Negate,
	SubtractLong,
	ToText,
} from './integers.ts';
import type { Pure, ToNumber } from './library.ts';
import type {
	Pack,
	Read,
	ReadHeap,
	Unpack,
} from './memory.ts';
import type { HandlerOf } from './metamethods.ts';
import type { Length, TextCompare } from './strings.ts';
import type {
	Difference,
	Division,
	Order,
	PreviousDigit,
	Product,
	Sum,
	ToDecimal,
} from './tables.ts';

export type Falsy = 'nil' | 'false';

interface Kinds { '"': 'string'; '{': 'table'; '(': 'function'; ':': 'function'; '@': 'thread'; '!': 'error'; 'n': 'nil'; 't': 'boolean'; 'f': 'boolean'; }

export type TypeOf<Value> =
	Value extends `${infer First}${string}` ? First extends keyof Kinds ? Kinds[First] : 'number' : 'number';

/** What `tostring` gives. */
export type Text<Value> =
	ToDecimal[Value & string] extends infer Decimal extends string
		? string extends Decimal
			? Value extends `"${infer Content}` ? Content
				: TypeOf<Value> extends 'number' ? ToText<Value>
				: Value extends `{${infer Id}` ? `table: 0x${ToText<Id>}`
				: Value extends `(${infer Id}` ? `function: 0x${ToText<Id>}`
				: Value extends `:${infer Name}` ? `function: builtin: ${Name}`
				: Value extends `@${infer Id}` ? `thread: 0x${ToText<Id>}`
				: Value & string
			: Decimal
		: never;

/** Everything else that a value can be starts with one of these. */
export type NotANumber = 'nil' | 'true' | 'false' | `${'"' | '{' | '(' | ':' | '@' | '!'}${string}`;

type Attempt<Action extends string, Value> = Value extends `!${string}` ? Value : `!attempt to ${Action} a ${TypeOf<Value>} value`;

/** The error for the first operand that is not a number. */
type NotNumbers<A, B> =
	A extends `!${string}` ? A
		: TypeOf<A> extends 'number' ? Attempt<'perform arithmetic on', B> : Attempt<'perform arithmetic on', A>;

/** For numbers of more than one digit, and for everything that is not a number. */
type Arithmetic<Operator, A, B> =
	A extends NotANumber ? ArithmeticOnOthers<Operator, A, B>
		: B extends NotANumber ? ArithmeticOnOthers<Operator, A, B>
		: Operator extends '+' ? AddLong<A, B>
		: Operator extends '-' ? SubtractLong<A, B>
		: Operator extends '*' ? MultiplyLong<A, B>
		: Operator extends '%' ? ModuloLong<A, B>
		: DivideLong<A, B>;

type ArithmeticOnOthers<Operator, A, B> =
	[A, B] extends [`"${string}`, string] | [string, `"${string}`] ? ArithmeticOnText<Operator, A, ToNumber<A>, B, ToNumber<B>> : NotNumbers<A, B>;

type ArithmeticOnText<Operator, A, NumberA, B, NumberB> =
	NumberA extends 'nil' ? NotNumbers<A, B> : NumberB extends 'nil' ? NotNumbers<A, B> : Arithmetic<Operator, NumberA, NumberB>;

/** Keep these operators available to metamethods without silently rounding a floating-point result. */
type FloatOperation<Operator extends string, A, B> =
	A extends NotANumber ? NotNumbers<A, B> : B extends NotANumber ? NotNumbers<A, B>
	: `!'${Operator}' makes floats, which are not supported`;

type Plus<A, B> = Sum[A & string][B & string] extends infer Total ? string extends Total ? Arithmetic<'+', A, B> : Total : never;
type Minus<A, B> = Difference[A & string][B & string] extends infer Total ? string extends Total ? Arithmetic<'-', A, B> : Total : never;
type Times<A, B> = Product[A & string][B & string] extends infer Total ? string extends Total ? Arithmetic<'*', A, B> : Total : never;

type Over<A, B> =
	Division[A & string][B & string] extends infer Both
		? string extends Both ? Arithmetic<'//', A, B> : Both extends `${infer Quotient}${string}` ? Quotient : never
		: never;
type Modulo<A, B> =
	Division[A & string][B & string] extends infer Both
		? string extends Both ? Arithmetic<'%', A, B> : Both extends `${string}${infer Left}` ? Left : never
		: never;

type Equal<A, B, Heap> =
	A extends B ? A extends `!${string}` ? A : 'true'
		: A extends `!${string}` ? A
		: B extends `!${string}` ? B
		: A extends `{${string}` ? B extends `{${string}` ? Heap extends `${string}."__eq⟩${string}` ? EqualTables<A, B, Heap> : 'false' : 'false'
		: 'false';

type EqualTables<A extends string, B extends string, Heap> =
	HandlerOf<A, '__eq', Heap> | HandlerOf<B, '__eq', Heap> extends 'nil' ? 'false' : '!attempt to use __eq';

type Not<Value> = Value extends Falsy ? 'true' : Value extends `!${string}` ? Value : 'false';

type OrderOf<A, B> =
	A extends NotANumber ? OrderOfOthers<A, B> : B extends NotANumber ? OrderOfOthers<A, B> : Compare<A, B>;

type OrderOfOthers<A, B> =
	[A, B] extends [`"${infer TextA}`, `"${infer TextB}`] ? TextCompare<TextA, TextB>
		: A extends `!${string}` ? A
		: B extends `!${string}` ? B
		: TypeOf<A> extends TypeOf<B>
			? `!attempt to compare two ${TypeOf<A>} values`
			: `!attempt to compare ${TypeOf<A>} with ${TypeOf<B>}`;

type LessLong<A, B> = OrderOf<A, B> extends infer Found ? Found extends '<' ? 'true' : Found extends '=' | '>' ? 'false' : Found : never;
type LessOrEqualLong<A, B> = OrderOf<A, B> extends infer Found ? Found extends '<' | '=' ? 'true' : Found extends '>' ? 'false' : Found : never;

/** The table of differences only has the ones where A is not lower. */
export type Less<A, B> =
	Order extends `${string}<${A & string}>${string}<${B & string}>${string}` ? 'true'
		: string extends Difference[A & string][B & string] ? LessLong<A, B> : 'false';
type LessOrEqual<A, B> =
	Order extends `${string}<${B & string}>${string}<${A & string}>${string}` ? 'false'
		: string extends Difference[B & string][A & string] ? LessOrEqualLong<A, B> : 'true';

type Concatenate<A, B> =
	Joinable<A> extends infer TextA extends string
		? TextA extends `"${string}`
			? Joinable<B> extends infer TextB ? TextB extends `"${infer Content}` ? `${TextA}${Content}` : TextB : never
			: TextA
		: never;

type Joinable<Value> =
	Value extends NotANumber ? Value extends `"${string}` ? Value : Attempt<'concatenate', Value> : `"${ToText<Value>}`;

/** `Table[Key]`, going on to the metatable's `__index` when there is nothing there. */
export type Index<Table, Key, Heap> =
	Heap extends `${string}⟨${Table & string}.${Key & string}⟩${infer Value}⟨${string}` ? Value
		: Table extends `{${string}`
			? Key extends `!${string}` ? Key
				: Heap extends `${string}⟨${Table}^⟩${infer Metatable}⟨${string}`
					? Heap extends `${string}⟨${Metatable}."__index⟩${infer Fallback}⟨${string}`
						? Fallback extends `${'(' | ':'}${string}` ? '!attempt to use __index' : Index<Fallback, Key, Heap>
						: 'nil'
					: 'nil'
			: Table extends `"${string}`
				? Key extends `"${infer Name}` ? `:string.${Name}` : 'nil'
				: Table extends `!${string}` ? Table
				: Table extends ':string' | ':math' | ':table' | ':io' | ':coroutine' ? Key extends `"${infer Name}` ? `${Table}.${Name}` : 'nil'
				: `!attempt to index a ${TypeOf<Table>} value${Key extends `"${infer Name}` ? ` (field '${Name}')` : ''}`;

type LengthOf<Value, Heap> =
	Value extends `{${string}`
		? Heap extends `${string}."__len⟩${string}` ? HandlerOf<Value, '__len', Heap> extends 'nil' ? ReadHeap<Heap, `${Value}#`> : '!attempt to use __len'
			: ReadHeap<Heap, `${Value}#`>
		: Value extends `"${infer Content}` ? Length<Content>
		: Attempt<'get length of', Value>;

type Bitwise<Operator, A, B> =
	[ToInteger<A>, ToInteger<B>] extends [infer IntegerA, infer IntegerB]
		? [IntegerA, IntegerB] extends ['nil', unknown] | [unknown, 'nil']
			? A extends `!${string}` ? A : B extends `!${string}` ? B : `!attempt to perform bitwise operation on a ${TypeOf<IntegerA extends 'nil' ? A : B>} value`
			: Operator extends '&' ? And<IntegerA, IntegerB>
			: Operator extends '|' ? Or<IntegerA, IntegerB>
			: Operator extends '~' ? Xor<IntegerA, IntegerB>
			: Operator extends '<<' ? ShiftLeft<IntegerA, IntegerB>
			: Operator extends '>>' ? ShiftRight<IntegerA, IntegerB>
			: Complement<IntegerA>
		: never;

type ToInteger<Value> = Value extends NotANumber ? 'nil' : Value;

type NegateValue<Value> = TypeOf<Value> extends 'number' ? Negate<Value> : Arithmetic<'-', '0', Value>;

/**
 * An expression is a constant, which is a value itself, a variable, which is `‹name›`, a global, which is `⟨:name⟩`, or
 * else a tuple of an operator and two operands. Matching the three numbered properties saves instantiating a
 * tuple for each node. The arithmetic calls go through infer so the checker caches them by operand values.
 */
export type Evaluate<E, Variables, Heap> =
	E extends `‹${string}`
		? Variables extends `${string}${E}${infer Value}¦${string}`
			? Value extends `&${string}` ? ReadHeap<Heap, Value> : Value
			: 'nil'
		: E extends string
			? E extends `⟨${string}`
				? Heap extends `${string}${E}${infer Value}⟨${string}` ? Value : 'nil'
				: E
			: E extends { 0: infer Operator; 1: infer A; 2: infer B; } ? Operator extends '+' | '-' | '*' | '//' | '%'
				? Operator extends '+' ? Plus<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>> extends infer Result ? Result : never
					: Operator extends '-' ? Minus<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>> extends infer Result ? Result : never
					: Operator extends '*' ? Times<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>> extends infer Result ? Result : never
					: Operator extends '//' ? Over<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>> extends infer Result ? Result : never
					: Modulo<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>> extends infer Result ? Result : never
				: Operator extends '.' ? Index<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>, Heap>
				: Operator extends 'and' | 'or' | 'not' | 'memo'
					? Operator extends 'memo' ? Evaluate<A, Project<B, Variables>, ''> extends infer Value ? Value : never // not a tail call, because the compiler does not remember what those give
						: Evaluate<A, Variables, Heap> extends infer Left
							? Operator extends 'and' ? Left extends Falsy | `!${string}` ? Left : Evaluate<B, Variables, Heap>
								: Operator extends 'or' ? Left extends Falsy ? Evaluate<B, Variables, Heap> : Left
								: Not<Left>
							: never
					: Operator extends '==' | '~=' | '<' | '<='
						? Operator extends '==' ? Equal<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>, Heap>
							: Operator extends '<' ? Less<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>> extends infer Result ? Result : never
							: Operator extends '<=' ? LessOrEqual<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>> extends infer Result ? Result : never
							: Not<Equal<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>, Heap>>
						: Operator extends '..' ? Concatenate<Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>>
						: Operator extends 'pure' ? Pure<A, EvaluateList<B, Variables, Heap>, Heap>
						: Operator extends '#' ? LengthOf<Evaluate<A, Variables, Heap>, Heap>
						: Operator extends 'item' ? Item<Read<Variables, A & string>, B>
						: Operator extends 'negate' ? NegateValue<Evaluate<A, Variables, Heap>>
						: Operator extends 'only' ? Evaluate<A, Variables, Heap>
						: Operator extends '/' | '^' ? FloatOperation<Operator, Evaluate<A, Variables, Heap>, Evaluate<B, Variables, Heap>>
						: Bitwise<Operator, Evaluate<A, Variables, Heap>, Operator extends 'complement' ? '0' : Evaluate<B, Variables, Heap>>
			: never;

/** Only the variables with these names. */
type Project<Names, Variables> =
	Names extends { 0: infer A extends string; 1: infer B extends string; length: 2; }
		? Variables extends `${string}${A}${infer ValueA}¦${string}`
			? Variables extends `${string}${B}${infer ValueB}¦${string}` ? `${A}${ValueA}¦${B}${ValueB}¦` : never
			: never
		: Names extends { 0: infer A extends string; 1: infer B extends string; 2: infer C extends string; length: 3; }
			? Variables extends `${string}${A}${infer ValueA}¦${string}`
				? Variables extends `${string}${B}${infer ValueB}¦${string}`
					? Variables extends `${string}${C}${infer ValueC}¦${string}` ? `${A}${ValueA}¦${B}${ValueB}¦${C}${ValueC}¦` : never
					: never
				: never
			: Names extends { 0: infer A extends string; length: 1; }
				? Variables extends `${string}${A}${infer ValueA}¦${string}` ? `${A}${ValueA}¦` : never
				: Names extends { 0: infer A extends string; 1: infer B extends string; 2: infer C extends string; 3: infer D extends string; length: 4; }
					? Variables extends `${string}${A}${infer ValueA}¦${string}`
						? Variables extends `${string}${B}${infer ValueB}¦${string}`
							? Variables extends `${string}${C}${infer ValueC}¦${string}`
								? Variables extends `${string}${D}${infer ValueD}¦${string}` ? `${A}${ValueA}¦${B}${ValueB}¦${C}${ValueC}¦${D}${ValueD}¦` : never
								: never
							: never
						: never
					: '';

/** The value at a position of several in one cell, counting from 0. */
type Item<Packed, Position> =
	Packed extends `${infer Value}›${infer Rest}`
		? Position extends '0' ? Value : Item<Rest, PreviousDigit[Position & string]>
		: 'nil';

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
export type FindError<Values> =
	Values extends [infer Value] ? Value extends `!${string}` ? Value : ''
		: Pack<Values> extends infer Packed
			? Packed extends `!${infer Message}›${string}` ? `!${Message}`
				: Packed extends `${string}›!${infer Message}›${string}` ? `!${Message}` : ''
			: never;
