/** The standard library, or at least the parts of it that make sense in a type. */
import type { ToUnsigned, Wrap } from './bits.ts';
import type {
	Falsy,
	NotANumber,
	Text,
	TypeOf,
} from './evaluate.ts';
import type {
	NewTable,
	Next,
	SetIndex,
	SetRaw,
} from './heap.ts';
import type {
	Add,
	AddOne,
	Compare,
	FromText,
	Modulo,
	Multiply,
	Negate,
	Reverse,
	Subtract,
	SubtractOne,
	ToText,
} from './integers.ts';
import type { ReadHeap, WriteHeap } from './memory.ts';
import type { HandlerOf } from './metamethods.ts';
import type {
	Find,
	Format,
	Length,
	Repeat,
	Substring,
} from './strings.ts';
import type { CharOf, CodeOf } from './tables.ts';

/** Functions with one result and no effects, which expressions can call without leaving the expression. */
export type PureName =
	| 'type' | 'tostring' | 'tonumber' | 'rawequal' | 'rawget' | 'rawlen' | 'getmetatable'
	| 'math.max' | 'math.min' | 'math.abs' | 'math.floor' | 'math.ceil' | 'math.tointeger' | 'math.type' | 'math.ult' | 'math.fmod'
	| 'string.len' | 'string.sub' | 'string.rep' | 'string.reverse' | 'string.upper' | 'string.lower'
	| 'string.char' | 'string.format'
	| 'table.concat';

/** The ones that never need a metamethod. */
export type QuickName = Exclude<PureName, 'tostring' | 'string.format'>;

export type BuiltinName =
	| PureName
	| 'print' | 'io.write' | 'error' | 'assert' | 'pcall' | 'xpcall' | 'select' | 'next' | 'pairs' | 'ipairs' | 'setmetatable' | 'rawset'
	| 'coroutine.create' | 'coroutine.resume' | 'coroutine.yield' | 'coroutine.wrap' | 'coroutine.status' | 'coroutine.isyieldable'
	| 'coroutine.running' | 'coroutine.close'
	| 'string.byte' | 'string.find' | 'table.insert' | 'table.remove' | 'table.unpack' | 'table.pack' | 'table.create';

export type LibraryName = 'math' | 'string' | 'table' | 'io' | 'coroutine';

export interface Constants {
	'_VERSION': '"Lua 5.5';
	'math.maxinteger': '7zÒvÉ3ÍXM9';
	'math.mininteger': '-8zÒvÉ3ÍXM9';
}

type IsInteger<Value> = Value extends NotANumber ? false : true;

type BadArgument<Name, Position extends number, Expected extends string, Value> =
	Value extends `!${string}` ? Value
		: `!bad argument #${Position} to '${Name extends `${string}.${infer Short}` ? Short : Name & string}' (${Expected} expected, got ${Value extends string ? TypeOf<Value> : 'no value'})`;

type Largest<Name, Values, Best extends string, Wanted> =
	Values extends [infer Value extends string, ...infer Rest]
		? IsInteger<Value> extends true
			? Largest<Name, Rest, Compare<Value, Best> extends Wanted ? Value : Best, Wanted>
			: BadArgument<Name, 1, 'number', Value>
		: Best;

type Space = ' ' | '\t' | '\n';
type Trim<S> = S extends `${Space}${infer Rest}` ? Trim<Rest> : S extends `${infer Rest}${Space}` ? Trim<Rest> : S;

/** The first digit is the highest, as in the source. */
type FromBase<S, Base, Total = '0'> =
	S extends `${infer Char}${infer Rest}`
		? Char extends keyof CodeOf
			? Subtract<CodeOf[Char], Char extends '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' ? 'o' : 'Ý'> extends infer Value
				? Value extends `-${string}` ? 'nil'
					: Compare<Value, Base> extends '<' ? FromBase<Rest, Base, Add<Multiply<Total, Base>, Value>> : 'nil'
				: never
			: 'nil'
		: Total;

/** The `1` in front lets the compiler check for digits, because it does not accept leading zeros itself. */
type Numeral<S, Base> =
	S extends `-${infer Digits}` ? Numeral<Digits, Base> extends infer Value ? Value extends 'nil' ? 'nil' : Negate<Value> : never
		: S extends '' ? 'nil'
		: Base extends 'A'
			? `1${S & string}` extends `${bigint}` ? FromText<S>
				: Lowercase<S & string> extends `0x${infer Digits}` ? Digits extends '' ? 'nil' : FromBase<Digits, 'G'> extends infer Value ? Value extends 'nil' ? 'nil' : Wrap<Value> : never : 'nil'
			: FromBase<Lowercase<S & string>, Base>;

export type ToNumber<Value, Base = 'A'> =
	Value extends `!${string}` ? Value
		: Value extends `"${infer Content}` ? Numeral<Trim<Content>, Base>
		: TypeOf<Value> extends 'number' ? Value : 'nil';

type Characters<Values, Result extends string = '"'> =
	Values extends [infer Code, ...infer Rest]
		? Code extends keyof CharOf ? Characters<Rest, `${Result}${CharOf[Code]}`> : BadArgument<'char', 1, 'ASCII character', Code>
		: Result;

type Texts<Values, Heap, Result extends unknown[] = []> =
	Values extends [infer Value, ...infer Rest]
		? ToString<Value & string, Heap> extends infer Content
			? Content extends `"${infer Shown}` ? Texts<Rest, Heap, [...Result, Shown]> : Content
			: never
		: Result;

type Join<Table extends string, Separator extends string, From extends string, To, Heap, Result extends string = '"'> =
	Compare<From, To> extends '>' ? Result
		: ReadHeap<Heap, `${Table}.${From}`> extends infer Value
			? TypeOf<Value> extends 'string' | 'number'
				? Join<Table, Separator, AddOne<From> & string, To, Heap, `${Result}${Text<Value>}${From extends To ? '' : Separator}`>
				: `!invalid value (at index ${ToText<From> & string}) in table for 'concat'`
			: never;

type StringFunction<Name, Content extends string, A, B, Rest, Heap> =
	Name extends 'string.sub'
		? IsInteger<A> extends true
			? B extends 'nil' ? `"${Substring<Content, A, '-1'>}`
				: IsInteger<B> extends true ? `"${Substring<Content, A, B>}` : BadArgument<Name, 3, 'number', B>
			: BadArgument<Name, 2, 'number', A>
		: Name extends 'string.rep'
			? IsInteger<A> extends true
				? A extends `-${string}` ? '"'
					: B extends `"${infer Separator}`
						? A extends '0' ? '"' : Repeat<`${Content}${Separator}`, SubtractOne<A>> extends infer Repeated extends string ? `"${Repeated}${Content}` : never
						: Repeat<Content, A> extends infer Repeated extends string ? `"${Repeated}` : never
				: BadArgument<Name, 2, 'number', A>
			: Name extends 'string.len' ? Length<Content>
			: Name extends 'string.upper' ? `"${Uppercase<Content>}`
			: Name extends 'string.lower' ? `"${Lowercase<Content>}`
			: Name extends 'string.reverse' ? `"${Reverse<Content>}`
			: Texts<Rest, Heap> extends infer Values ? Values extends string ? Values : Format<Content, Values> : never;

type First<Values> = Values extends [infer Value, ...unknown[]] ? Value : 'nil';
type Second<Values> = Values extends [unknown, infer Value, ...unknown[]] ? Value : 'nil';
type Third<Values> = Values extends [unknown, unknown, infer Value, ...unknown[]] ? Value : 'nil';
type Fourth<Values> = Values extends [unknown, unknown, unknown, infer Value, ...unknown[]] ? Value : 'nil';
type Default<Value, Otherwise> = Value extends 'nil' ? Otherwise : Value;
type Tail<Values> = Values extends [unknown, ...infer Rest] ? Rest : [];

type TextOfString<Value> = Value extends `"${infer Content}` ? Content : Value extends `!${string}` ? never : TypeOf<Value> extends 'number' ? ToText<Value> : never;

type ToString<Value extends string, Heap> =
	Value extends `!${string}` ? Value
		: Value extends `{${string}` ? HandlerOf<Value, '__tostring', Heap> extends 'nil' ? `"${Text<Value>}` : '!attempt to use __tostring'
		: `"${Text<Value>}`;

export type Pure<Name, Arguments, Heap> =
	Name extends 'string.sub'
		? Arguments extends [`"${infer Content}`, infer A, infer B]
			? A extends NotANumber ? BadArgument<Name, 2, 'number', A> : B extends NotANumber ? BadArgument<Name, 3, 'number', B> : `"${Substring<Content, A, B>}`
			: PureOfAny<Name, Arguments, Heap>
		: PureOfAny<Name, Arguments, Heap>;

type PureOfAny<Name, Arguments, Heap> =
	Name extends 'string.char' ? Characters<Arguments>
		: Arguments extends [infer A extends string, ...unknown[]]
			? Name extends `string.${string}`
				? [TextOfString<A>] extends [never]
					? BadArgument<Name, 1, 'string', A>
					: StringFunction<Name, TextOfString<A>, Second<Arguments>, Third<Arguments>, Tail<Arguments>, Heap>
				: Name extends 'math.max' ? Largest<Name, Arguments, A, '>'>
				: Name extends 'math.min' ? Largest<Name, Arguments, A, '<'>
				: Name extends 'math.abs' | 'math.floor' | 'math.ceil' | 'math.tointeger'
					? IsInteger<A> extends true
						? Name extends 'math.abs' ? A extends `-${string}` ? Negate<A> : A : A
						: BadArgument<Name, 1, 'number', A>
					: Name extends 'math.type' ? A extends `!${string}` ? A : IsInteger<A> extends true ? '"integer' : 'nil'
					: Name extends 'math.ult' | 'math.fmod' ? OnTwo<Name, A, Second<Arguments>>
					: Name extends 'tostring' ? ToString<A, Heap>
					: Name extends 'type' ? A extends `!${string}` ? A : `"${TypeOf<A>}`
					: Name extends 'tonumber' ? ToNumber<A, Default<Second<Arguments>, 'A'>>
					: Name extends 'table.concat' ? Concatenated<A, Default<Second<Arguments>, '"'>, Default<Third<Arguments>, '1'>, Fourth<Arguments>, Heap>
					: Name extends 'getmetatable' ? A extends `{${string}` ? ReadHeap<Heap, `${A}^`> : 'nil'
					: Name extends 'rawequal' ? A extends Second<Arguments> ? 'true' : 'false'
					: Name extends 'rawget' ? ReadHeap<Heap, `${A}.${Second<Arguments> & string}`>
					: A extends `"${infer Content}` ? Length<Content> : ReadHeap<Heap, `${A}#`>
			: NoArguments<Name>;

type OnTwo<Name, A, B> =
	IsInteger<A> extends false ? BadArgument<Name, 1, 'number', A>
		: IsInteger<B> extends false ? BadArgument<Name, 2, 'number', B>
		: Name extends 'math.ult' ? Compare<ToUnsigned<A>, ToUnsigned<B>> extends '<' ? 'true' : 'false'
		: B extends '0' ? '!bad argument #2 to \'fmod\' (zero)'
		// unlike `%`, the result has the sign of the first one
		: A extends `-${infer Digits}` ? Negate<Modulo<Digits, WithoutSign<B>>> : Modulo<A, WithoutSign<B>>;

type WithoutSign<N> = N extends `-${infer Digits}` ? Digits : N;

type NoArguments<Name> = `!bad argument #1 to '${Name extends `${string}.${infer Short}` ? Short : Name & string}' (value expected)`;

type Concatenated<Table extends string, Separator, From, To, Heap> =
	Table extends `{${string}`
		? TextOfString<Separator> extends infer Content extends string ? [Content] extends [never] ? BadArgument<'concat', 2, 'string', Separator> : Join<Table, Content, From & string, Default<To, ReadHeap<Heap, `${Table}#`>>, Heap>
			: never
		: BadArgument<'concat', 1, 'table', Table>;

/** Values separated by tabs, as `print` writes them. */
export type Line<Values, Result extends string = ''> =
	Values extends [infer Value] ? `${Result}${Text<Value>}`
		: Values extends [infer Value, ...infer Rest] ? Line<Rest, `${Result}${Text<Value>}\t`>
		: Result;

type Written<Values, Result extends string = ''> =
	Values extends [infer Value, ...infer Rest]
		? TypeOf<Value> extends 'string' | 'number' ? Written<Rest, `${Result}${Text<Value>}`> : BadArgument<'write', 1, 'string', Value>
		: Result;

type ShiftUp<Heap, Table extends string, Position, At extends string> =
	Heap extends string
		? At extends Position ? Heap
			: SubtractOne<At> extends infer Below extends string
				? ShiftUp<SetIndex<Heap, Table, At, ReadHeap<Heap, `${Table}.${Below}`>>, Table, Position, Below>
				: never
		: never;

type ShiftDown<Heap, Table extends string, At extends string, Count> =
	Heap extends string
		? At extends Count ? SetIndex<Heap, Table, At, 'nil'>
			: AddOne<At> extends infer Above extends string
				? ShiftDown<SetIndex<Heap, Table, At, ReadHeap<Heap, `${Table}.${Above}`>>, Table, Above, Count>
				: never
		: never;

type InsertInto<Heap extends string, Arguments> =
	Arguments extends [infer Table extends string, infer Value extends string]
		? Heap extends `${string}⟨${Table}#⟩${infer Count}⟨${string}`
			? SetIndex<Heap, Table, AddOne<Count> & string, Value>
			: BadArgument<'insert', 1, 'table', Table>
		: Arguments extends [infer Table extends string, infer Position extends string, infer Value extends string]
			? Heap extends `${string}⟨${Table}#⟩${infer Count}⟨${string}`
				? IsWithin<Position, AddOne<Count>> extends false ? '!bad argument #2 to \'insert\' (position out of bounds)'
					: ShiftUp<Heap, Table, Position, AddOne<Count> & string> extends infer Shifted extends string ? SetIndex<Shifted, Table, Position, Value> : never
				: BadArgument<'insert', 1, 'table', Table>
			: '!wrong number of arguments to \'insert\'';

type IsWithin<Position, Last> = Position extends '0' | `-${string}` ? false : Compare<Position, Last> extends '>' ? false : true;

type RemoveFrom<Heap extends string, Table extends string, Position> =
	Heap extends `${string}⟨${Table}#⟩${infer Count}⟨${string}`
		? [Count, Position] extends ['0', 'nil' | '0'] ? [['nil'], Heap, '']
			: Position extends 'nil' | Count
				? [[ReadHeap<Heap, `${Table}.${Count}`>], SetIndex<Heap, Table, Count, 'nil'>, '']
				: IsWithin<Position, Count> extends true ? [[ReadHeap<Heap, `${Table}.${Position & string}`>], ShiftDown<Heap, Table, Position & string, Count>, '']
				: Position extends AddOne<Count> ? [[ReadHeap<Heap, `${Table}.${Position & string}`>], Heap, '']
				: '!bad argument #2 to \'remove\' (position out of bounds)'
		: BadArgument<'remove', 1, 'table', Table>;

type Unpacked<Table extends string, From extends string, To, Heap, Values extends unknown[] = []> =
	Compare<From, To> extends '>' ? Values
		: Unpacked<Table, AddOne<From> & string, To, Heap, [...Values, ReadHeap<Heap, `${Table}.${From}`>]>;

/** Read the current count and raw entries each time a named vararg is expanded. */
type Varargs<Table extends string, Heap, Count = ReadHeap<Heap, `${Table}."n`>> =
	Count extends NotANumber | `-${string}` ? '!vararg table has no proper \'n\''
		: [Unpacked<Table, '1', Count, Heap>, Heap, ''];

type Select<Values, Position> =
	Position extends '1' ? Values : Values extends [unknown, ...infer Rest] ? Select<Rest, SubtractOne<Position>> : [];

/** Negative positions count from the end. */
type Selected<Values, Position> =
	Position extends `-${string}`
		? Add<AddOne<CountOf<Values>>, Position> extends infer Start ? Start extends `-${string}` ? Selected<Values, '0'> : Selected<Values, Start> : never
		: Position extends '0' ? '!bad argument #1 to \'select\' (index out of range)' : Select<Values, Position>;

type Bytes<S, Codes extends unknown[] = []> =
	S extends `${infer Char}${infer Rest}`
		? Char extends keyof CodeOf ? Bytes<Rest, [...Codes, CodeOf[Char]]> : `!the code of '${Char}' is not known`
		: Codes;

type CountOf<Values, Count = '0'> = Values extends [unknown, ...infer Rest] ? CountOf<Rest, AddOne<Count>> : Count;

/** The error message keeps its value as it is after `!¦`, and gets the line it happened on otherwise. */
type Raise<Value extends string, Level> =
	Value extends 'nil' ? '!¦"<no error object>' : Level extends '0' ? `!¦${Value}` : Value extends `"${infer Message}` ? `!${Message}` : `!¦${Value}`;

type ValuesOrError<Heap, Values> = Values extends string ? Values : [Values, Heap, ''];
type HeapOrError<Heap, Values> = Heap extends `!${string}` ? Heap : [Values, Heap, ''];

/** Calls a builtin with arguments that are not errors. Gives its results, the new heap and what it printed. */
export type Call<Name, Arguments, Heap extends string> =
	Name extends PureName
		? Pure<Name, Arguments, Heap> extends infer Value ? Value extends `!${string}` ? Value : [[Value], Heap, ''] : never
		: Name extends 'print' ? [[], Heap, `${Line<Arguments>}\n`]
		: Name extends 'io.write'
			? Written<Arguments> extends infer Output ? Output extends `!${string}` ? Output : [[], Heap, Output] : never
			: Name extends 'table.pack'
				? NewTable<Heap, Arguments> extends [infer Table extends string, infer Changed extends string] ? [[Table], SetIndex<Changed, Table, '"n', CountOf<Arguments>>, ''] : never
				: Name extends 'error' ? Raise<First<Arguments> & string, Second<Arguments>>
				: Arguments extends [infer A extends string, ...unknown[]]
					? Name extends 'next' | 'pairs' | 'ipairs' | 'setmetatable' | 'rawset' | 'table.unpack' | 'table.insert' | 'table.remove'
						? A extends `{${string}` ? CallOnTable<Name, A, Arguments, Heap> : BadArgument<Name, 1, 'table', A>
						: Name extends '...' ? Varargs<A, Heap>
						: Name extends 'select'
							? A extends '"#' ? [[CountOf<Tail<Arguments>>], Heap, '']
								: IsInteger<A> extends true ? ValuesOrError<Heap, Selected<Tail<Arguments>, A>> : BadArgument<Name, 1, 'number', A>
							: Name extends 'string.byte'
								? ValuesOrError<Heap, Bytes<Substring<TextOfString<A>, Default<Second<Arguments>, '1'>, Default<Third<Arguments>, Default<Second<Arguments>, '1'>>>>>
								: Name extends 'assert'
									? A extends Falsy
										? Raise<Arguments extends [unknown, infer Message extends string, ...unknown[]] ? Message : '"assertion failed!', '0'>
										: [Arguments, Heap, '']
									: Name extends 'string.find'
										? Finding<A, Second<Arguments>, Third<Arguments>, Arguments, Heap>
										: Name extends 'table.create' ? Created<A, Heap>
										: `!${Name & string} is not supported`
					: NoArguments<Name>;

/** Lua makes room for that many elements, and there is nothing to make room in here. */
type Created<Size, Heap extends string> =
	IsInteger<Size> extends true
		? Size extends `-${string}` ? '!bad argument #1 to \'create\' (out of range)'
			: NewTable<Heap, []> extends [infer Table, infer Changed] ? [[Table], Changed, ''] : never
		: BadArgument<'create', 1, 'number', Size>;

type Finding<A, Pattern, From, Arguments, Heap> =
	[A, Pattern] extends [`"${infer Content}`, `"${infer Wanted}`]
		? Wanted extends `${string}${'%' | '^' | '$' | '*' | '+' | '?' | '[' | '-' | '.' | '('}${string}`
			? Arguments extends [unknown, unknown, unknown, 'true']
				? [Find<Content, Wanted, Default<From, '1'>>, Heap, '']
				: '!patterns are not supported, only plain text'
			: [Find<Content, Wanted, Default<From, '1'>>, Heap, '']
		: BadArgument<'find', 1, 'string', A>;

type CallOnTable<Name, Table extends string, Arguments, Heap extends string> =
	Name extends 'next' ? [Next<Heap, Table, Second<Arguments> & string>, Heap, '']
		: Name extends 'pairs' ? [[':next', Table, 'nil'], Heap, '']
		: Name extends 'ipairs' ? [[':ipairs.next', Table, '0'], Heap, '']
		: Name extends 'table.insert' ? HeapOrError<InsertInto<Heap, Arguments>, []>
		: Name extends 'table.remove' ? RemoveFrom<Heap, Table, Second<Arguments>>
		: Name extends 'table.unpack'
			? [Unpacked<Table, Default<Second<Arguments>, '1'> & string, Default<Third<Arguments>, ReadHeap<Heap, `${Table}#`>>, Heap>, Heap, '']
			: Name extends 'setmetatable'
				? Second<Arguments> extends infer Metatable extends string
					? Metatable extends `{${string}` ? [[Table], WriteHeap<Heap, `${Table}^`, Metatable>, '']
						: Metatable extends 'nil' ? [[Table], Heap extends `${infer Before}⟨${Table}^⟩${string}⟨${infer After}` ? `${Before}⟨${After}` : Heap, '']
						: BadArgument<Name, 2, 'nil or table', Metatable>
					: never
				: HeapOrError<SetRaw<Heap, Table, Second<Arguments> & string, Third<Arguments> & string>, [Table]>;

/** Parts of the library that call back into the program are written in Lua. They go on the first line, before the program. */
export interface WrittenInLua {
	'table.sort': 'function table_sort(t, before) for i = 2, #t do local v = t[i] local j = i - 1 if before then while j > 0 and before(v, t[j]) do t[j + 1] = t[j] j = j - 1 end else while j > 0 and v < t[j] do t[j + 1] = t[j] j = j - 1 end end t[j + 1] = v end end ';
}
