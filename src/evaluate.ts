/**
 * Expressions. The parser moves calls and new tables out into instructions of their own, so what is left has no
 * effects, and evaluating it can recurse without going deep.
 *
 * Every value is a string, and its first character says what it is:
 *
 * - integers are digits in base 100, lowest first, after an optional `-`
 * - floats start with `.`, which `floats.ts` is about
 * - strings start with `"`
 * - tables are `{` and functions `(`, with their number on the heap, and coroutines `@`
 * - builtin functions are `:` and their name, and the standard files `$` and a number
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
	CompareNumbers,
	DivideFloats,
	FloatArithmetic,
	FloatToText,
	NegateFloat,
	ToFloat,
	ToInteger,
	ToKey,
} from './floats.ts';
import type { UnusualKey } from './heap.ts';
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
import type { BuiltinName, Pure, ToNumber } from './library.ts';
import type { Power } from './mathematics.ts';
import type {
	Pack,
	Read,
	ReadHeap,
	Unpack,
} from './memory.ts';
import type { HandlerOf } from './metamethods.ts';
import type { Glue, Length, TextCompare } from './strings.ts';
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

interface Kinds { '"': 'string'; '{': 'table'; '(': 'function'; ':': 'function'; '@': 'thread'; '!': 'error'; 'n': 'nil'; 't': 'boolean'; 'f': 'boolean'; '$': 'userdata'; }

export type TypeOf<Value> =
	Value extends `${infer First}${string}` ? First extends keyof Kinds ? Kinds[First] : 'number' : 'number';

/** The tables that are there from the start have a name and no number. These are above those of most programs. */
interface LibraryAddresses {
	'0': 'f0000';
	'package': 'f0001';
	'loaded': 'f0002';
	'preload': 'f0003';
	'searchers': 'f0004';
	'text': 'f0005';
	'string': 'f0010';
	'math': 'f0011';
	'table': 'f0012';
	'io': 'f0013';
	'coroutine': 'f0014';
	'utf8': 'f0015';
	'os': 'f0016';
	'debug': 'f0017';
}

/** What `tostring` gives without metamethods. */
export type Text<Value> =
	ToDecimal[Value & string] extends infer Decimal extends string
		? string extends Decimal
			? Value extends `"${infer Content}` ? Content
				: TypeOf<Value> extends 'number' ? NumberToText<Value>
				: Value extends `{${infer Id}` ? Glue<'table: 0x', Id extends keyof LibraryAddresses ? LibraryAddresses[Id] : ToText<Id>>
				: Value extends `(${infer Id}` ? Glue<'function: 0x', ToText<Id>>
				: Value extends `:${infer Name}` ? `function: builtin: ${Name}`
				: Value extends `@${infer Id}` ? Glue<'thread: 0x', ToText<Id>>
				: Value extends `$${infer Id}` ? `file (0x${Id})`
				: Value & string
			: Decimal
		: never;

export type NumberToText<Value> = Value extends `.${string}` ? FloatToText<Value> : ToText<Value>;

/** Everything else that a value can be starts with one of these. */
export type NotAnInteger = 'nil' | 'true' | 'false' | `${'.' | '"' | '{' | '(' | ':' | '@' | '$' | '!'}${string}`;

type Attempt<Action extends string, Value> = Value extends `!${string}` ? Value : `!attempt to ${Action} a ${TypeOf<Value>} value`;

/** The error for the first operand that is not a number. Both have to be worked out before that. */
type NotNumbers<A, B> =
	A extends `!${string}` ? A
		: B extends `!${string}` ? B
		: Attempt<'perform arithmetic on', TypeOf<A> extends 'number' ? B : A>;

/** For integers of more than one digit, and for everything that is not an integer. */
type Arithmetic<Operator, A, B> =
	A extends NotAnInteger ? ArithmeticOnOthers<Operator, A, B>
		: B extends NotAnInteger ? ArithmeticOnOthers<Operator, A, B>
		: Operator extends '+' ? AddLong<A, B>
		: Operator extends '-' ? SubtractLong<A, B>
		: Operator extends '*' ? MultiplyLong<A, B>
		: Operator extends '%' ? ModuloLong<A, B>
		: DivideLong<A, B>;

type ArithmeticOnOthers<Operator, A, B> =
	[TypeOf<A>, TypeOf<B>] extends ['number', 'number'] ? FloatArithmetic<Operator, ToFloat<A>, ToFloat<B>>
		: [A, B] extends [`"${string}`, string] | [string, `"${string}`] ? ArithmeticOnText<Operator, A, ToNumber<A>, B, ToNumber<B>> : NotNumbers<A, B>;

interface Verbs { '+': 'add'; '-': 'sub'; '*': 'mul'; '/': 'div'; '^': 'pow'; '//': 'idiv'; '%': 'mod'; 'negate': 'unm'; }

/** Strings have metamethods for arithmetic, which have an error of their own. */
type NotNumericText<Operator, A, B> =
	A extends `!${string}` ? A
		: B extends `!${string}` ? B
		: `!attempt to ${Verbs[Operator & keyof Verbs]} a '${TypeOf<A>}' with a '${TypeOf<B>}'`;

type ArithmeticOnText<Operator, A, NumberA, B, NumberB> =
	NumberA extends 'nil' ? NotNumericText<Operator, A, B>
		: NumberB extends 'nil' ? NotNumericText<Operator, A, B>
		: Operator extends '/' | '^' ? FloatOperation<Operator, NumberA, NumberB>
		: Operator extends '+' ? Plus<NumberA, NumberB>
		: Operator extends '-' ? Minus<NumberA, NumberB>
		: Operator extends '*' ? Times<NumberA, NumberB>
		: Operator extends '%' ? Modulo<NumberA, NumberB>
		: Over<NumberA, NumberB>;

/** The operators that give a float for integers too. */
type FloatOperation<Operator, A, B> =
	[TypeOf<A>, TypeOf<B>] extends ['number', 'number']
		? Operator extends '^' ? Power<A, B> : DivideFloats<ToFloat<A>, ToFloat<B>>
		: ArithmeticOnOthers<Operator, A, B>;

/** Any two numbers. */
export type AddNumbers<A, B> = Plus<A, B>;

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

/** Errors, and what is not equal to itself. */
type NeverEqual = `${'!' | '.nan' | '.-nan'}${string}` | never;

/** Errors, and what can be equal to something else. */
type SometimesEqual = `${'!' | '{' | '.'}${string}` | never;

export type Equal<A, B, Heap> =
	A extends B ? A extends NeverEqual ? A extends `!${string}` ? A : 'false' : 'true'
		: A extends SometimesEqual ? EqualOthers<A, B, Heap>
		: B extends SometimesEqual ? EqualOthers<A, B, Heap> : 'false';

type EqualOthers<A, B, Heap> =
	A extends `!${string}` ? A
		: B extends `!${string}` ? B
		: A extends `{${string}` ? B extends `{${string}` ? Heap extends `${string}."__eq⟩${string}` ? EqualTables<A, B, Heap> : 'false' : 'false'
		: A extends `.${string}` ? EqualFloats<A, B>
		: B extends `.${string}` ? EqualFloats<A, B> : 'false';

type EqualFloats<A, B> = [TypeOf<A>, TypeOf<B>] extends ['number', 'number'] ? CompareNumbers<A, B> extends '=' ? 'true' : 'false' : 'false';

type EqualTables<A extends string, B extends string, Heap> =
	HandlerOf<A, '__eq', Heap> | HandlerOf<B, '__eq', Heap> extends 'nil' ? 'false' : '!attempt to use __eq';

type Not<Value> = Value extends Falsy ? 'true' : Value extends `!${string}` ? Value : 'false';

export type OrderOf<A, B> =
	A extends NotAnInteger ? OrderOfOthers<A, B> : B extends NotAnInteger ? OrderOfOthers<A, B> : Compare<A, B>;

type OrderOfOthers<A, B> =
	[A, B] extends [`"${infer TextA}`, `"${infer TextB}`] ? TextCompare<TextA, TextB>
		: [TypeOf<A>, TypeOf<B>] extends ['number', 'number'] ? CompareNumbers<A, B>
		: A extends `!${string}` ? A
		: B extends `!${string}` ? B
		: TypeOf<A> extends TypeOf<B>
			? `!attempt to compare two ${TypeOf<A>} values`
			: `!attempt to compare ${TypeOf<A>} with ${TypeOf<B>}`;

type LessLong<A, B> = OrderOf<A, B> extends infer Found ? Found extends '<' ? 'true' : Found extends '=' | '>' | 'unordered' ? 'false' : Found : never;
type LessOrEqualLong<A, B> = OrderOf<A, B> extends infer Found ? Found extends '<' | '=' ? 'true' : Found extends '>' | 'unordered' ? 'false' : Found : never;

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
			: [A, B] extends [string, `!${string}`] ? A extends `!${string}` ? A : B
			: TextA
		: never;

type Joinable<Value> =
	Value extends `"${string}` ? Value
		: TypeOf<Value> extends 'number' ? NumberToText<Value> extends infer Digits extends string ? `"${Digits}` : never
		: Attempt<'concatenate', Value>;

/** `Table[Key]`, going on to the metatable's `__index` when there is nothing there. */
export type Index<Table extends string, Key extends string, Heap> =
	Heap extends `${string}⟨${Table}.${Key}⟩${infer Value}⟨${string}` ? Value
		: Table extends `{${string}`
			? Key extends UnusualKey ? Key extends `!${string}` ? Key : ToKey<Key> extends infer Same extends string ? Same extends Key ? MissingField<Table, Key, Heap> : Index<Table, Same, Heap> : never
				// asking for the metatable itself costs more, and most tables do not have one
				: Heap extends `${string}⟨${Table}^⟩${string}` ? MissingField<Table, Key, Heap> : 'nil'
			: Table extends `"${string}`
				? Heap extends `${string}⟨{string#⟩${string}`
					? Heap extends `${string}⟨{text."__index⟩${infer Fallback}⟨${string}`
						? Fallback extends `${'(' | ':'}${string}` ? '!attempt to use __index' : Index<Fallback & string, Key, Heap>
						: 'nil'
					: Key extends `"${infer Name}` ? `string.${Name}` extends BuiltinName ? `:string.${Name}` : 'nil' : 'nil'
				: Table extends `!${string}` ? Table
				: Table extends `$${string}` ? Key extends `"${infer Name}` ? `file.${Name}` extends BuiltinName ? `:file.${Name}` : 'nil' : 'nil'
				: MissingField<Table & string, Key, Heap, Key extends `!${string}` ? Key : `!attempt to index a ${TypeOf<Table>} value`>;

/** For keys that are fractions, which have no other way to write them, and for types with a metatable for all of their values. */
type MissingField<Table extends string, Key extends string, Heap, Otherwise = 'nil'> =
	HandlerOf<Table, '__index', Heap> extends infer Fallback
		? Fallback extends 'nil' ? Otherwise : Fallback extends `${'(' | ':'}${string}` ? '!attempt to use __index' : Index<Fallback & string, Key, Heap>
		: never;

type LengthOf<Value, Heap> =
	Value extends `{${string}`
		? Heap extends `${string}."__len⟩${string}` ? HandlerOf<Value, '__len', Heap> extends 'nil' ? ReadHeap<Heap, `${Value}#`> : '!attempt to use __len'
			: ReadHeap<Heap, `${Value}#`>
		: Value extends `"${infer Content}` ? Length<Content>
		: Attempt<'get length of', Value>;

type Bitwise<Operator, A, B> =
	[ToBits<A>, ToBits<B>] extends [infer IntegerA, infer IntegerB]
		? 'nil' extends IntegerA | IntegerB
			? A extends `!${string}` ? A
				: B extends `!${string}` ? B
				: [TypeOf<A>, TypeOf<B>] extends ['number', 'number'] ? '!number has no integer representation'
				: `!attempt to perform bitwise operation on a ${TypeOf<TypeOf<A> extends 'number' ? B : A>} value`
			: Operator extends '&' ? And<IntegerA, IntegerB>
			: Operator extends '|' ? Or<IntegerA, IntegerB>
			: Operator extends '~' ? Xor<IntegerA, IntegerB>
			: Operator extends '<<' ? ShiftLeft<IntegerA, IntegerB>
			: Operator extends '>>' ? ShiftRight<IntegerA, IntegerB>
			: Complement<IntegerA>
		: never;

type ToBits<Value> = Value extends NotAnInteger ? Value extends `.${string}` ? ToInteger<Value> : 'nil' : Value;

type NegateValue<Value> =
	TypeOf<Value> extends 'number' ? Value extends `.${string}` ? NegateFloat<Value> : Negate<Value>
		: Value extends `"${string}` ? ToNumber<Value> extends infer Number ? Number extends 'nil' ? NotNumericText<'negate', Value, Value> : NegateValue<Number> : never
		: Attempt<'perform arithmetic on', Value>;

type MissingGlobal<E, Heap> =
	Heap extends `${string}⟨{0^⟩${string}` ? E extends `⟨{0.${infer Key}⟩` ? Index<'{0', Key, Heap> : 'nil' : 'nil';

/**
 * An expression is a constant, which is a value itself, a variable, which is `‹name›`, a global, which is `⟨{0."name⟩`, or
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
				? Heap extends `${string}${E}${infer Value}⟨${string}` ? Value : MissingGlobal<E, Heap>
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
	Expressions extends ['...', unknown, unknown] ? EvaluateOpen<Expressions, Variables, Heap> : EvaluateEach<Expressions, Variables, Heap>;

/** The values, and then the ones of `...` or of a call. */
type EvaluateOpen<Expressions extends unknown[], Variables, Heap> =
	[EvaluateList<Expressions[1], Variables, Heap>, Unpack<Read<Variables, Expressions[2] & string>>] extends [infer Values extends unknown[], infer Others extends unknown[]]
		? [...Values, ...Others] : never;

/** Going through a tuple like this does not count as recursion, which the compiler stops after about 50 times. */
type EvaluateEach<Expressions, Variables, Heap> = { [Position in keyof Expressions]: Evaluate<Expressions[Position], Variables, Heap> };

/** The first error in a list of values, if there is one. */
export type FindError<Values> =
	Values extends [infer Value] ? Value extends `!${string}` ? Value : ''
		: Pack<Values> extends infer Packed
			? Packed extends `!${infer Message}›${string}` ? `!${Message}`
				: Packed extends `${string}›!${infer Message}›${string}` ? `!${Message}` : ''
			: never;
