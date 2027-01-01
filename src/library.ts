/** The standard library, or at least the parts of it that make sense in a type. */
import type { ToUnsigned, Wrap } from './bits.ts';
import type {
	CallChecked,
	Checked,
	Mismatch,
	SignatureOf,
	Signatures,
} from './checked.ts';
import type {
	Equal,
	Falsy,
	NotAnInteger,
	NumberToText,
	OrderOf,
	Text,
	TypeOf,
} from './evaluate.ts';
import type {
	FloatArithmetic,
	FloorInteger,
	NegateFloat,
	ParseDecimal,
	ParseHexadecimal,
	Remainder,
	ToFloat,
	ToInteger,
	ToKey,
	Truncate,
} from './floats.ts';
import type { Format } from './format.ts';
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
import type { FloatFunction, FloatFunctionName } from './mathematics.ts';
import type { ReadHeap, WriteHeap } from './memory.ts';
import type { HandlerOf, ReadMetatable } from './metamethods.ts';
import type {
	Glue,
	Length,
	Repeat,
	Substring,
} from './strings.ts';
import type { CallSystem, SystemName } from './system.ts';
import type { CharOf, CodeOf, Fixed } from './tables.ts';

/** Pure functions that never need a metamethod. */
export type QuickName =
	| FloatFunctionName
	| 'type' | 'tonumber' | 'rawequal' | 'rawget' | 'rawlen' | 'getmetatable'
	| 'math.max' | 'math.min' | 'math.abs' | 'math.floor' | 'math.ceil' | 'math.tointeger' | 'math.type' | 'math.ult' | 'math.fmod'
	| 'string.len' | 'string.sub' | 'string.rep' | 'string.reverse' | 'string.upper' | 'string.lower' | 'string.char'
	| 'table.concat';

/** Functions with one result and no effects, which expressions can call without leaving the expression. */
export type PureName = QuickName | 'tostring' | 'string.format';

export type BuiltinName =
	| PureName | keyof Signatures
	| 'print' | 'io.write' | 'error' | 'assert' | 'pcall' | 'xpcall' | 'select' | 'next' | 'pairs' | 'ipairs' | 'setmetatable' | 'rawset'
	| 'coroutine.create' | 'coroutine.resume' | 'coroutine.yield' | 'coroutine.wrap' | 'coroutine.status' | 'coroutine.isyieldable'
	| 'coroutine.running' | 'coroutine.close' | 'math.modf' | 'os.exit' | 'debug.traceback' | 'debug.getinfo' | 'native.load'
	| 'table.insert' | 'table.remove' | 'table.unpack' | 'table.pack' | 'table.create';

export type LibraryName = 'math' | 'string' | 'table' | 'io' | 'coroutine' | 'utf8' | 'os' | 'debug' | 'package';

/** Fields of each library, for programs that use one as a table. All of them are in `_G`, which also has a table of what is loaded. */
interface Fields {
	_G: [...GlobalNames, ...LibraryList];
	loaded: ['_G', ...LibraryList];
	string: ['len', 'sub', 'rep', 'reverse', 'upper', 'lower', 'char', 'format', 'byte', 'find', 'match', 'gmatch', 'gsub', 'pack', 'packsize', 'unpack', 'dump'];
	math: ['max', 'min', 'abs', 'floor', 'ceil', 'tointeger', 'type', 'ult', 'fmod', 'maxinteger', 'mininteger', 'pi', 'huge', 'modf', 'sqrt', 'exp', 'log', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'deg', 'rad', 'random', 'randomseed', 'ldexp', 'frexp'];
	table: ['concat', 'insert', 'remove', 'unpack', 'pack', 'create', 'sort', 'move'];
	utf8: ['char', 'charpattern', 'codepoint', 'codes', 'len', 'offset'];
	io: ['write', 'read', 'open', 'lines', 'close', 'type', 'input', 'output', 'popen', 'tmpfile', 'flush', 'stdin', 'stdout', 'stderr'];
	os: ['time', 'date', 'clock', 'getenv', 'remove', 'rename', 'execute', 'difftime', 'setlocale', 'tmpname', 'exit'];
	debug: ['traceback', 'getinfo', 'getmetatable', 'setmetatable', 'gethook', 'sethook', 'getregistry', 'getuservalue', 'debug'];
	package: ['path', 'cpath', 'config', 'loaded', 'preload', 'searchers', 'searchpath', 'loadlib'];
	coroutine: ['create', 'resume', 'yield', 'wrap', 'status', 'isyieldable', 'running', 'close'];
}

type GlobalNames = [
	'type',
	'tostring',
	'tonumber',
	'rawequal',
	'rawget',
	'rawlen',
	'getmetatable',
	'print',
	'error',
	'assert',
	'pcall',
	'xpcall',
	'select',
	'next',
	'pairs',
	'ipairs',
	'setmetatable',
	'rawset',
	'_VERSION',
	'_G',
	'load',
	'loadfile',
	'dofile',
	'require',
	'collectgarbage',
	'warn',
];

/** What a name of the library is before the program changes it. Its tables are `{string` and so on, and that of the globals is `{0`. */
export type BuiltinValue<Name extends string> =
	Constants[Name] extends infer Known extends string
		? string extends Known ? Name extends LibraryName ? `{${Name}` : Name extends '_G' ? '{0' : `:${Name}` : Known
		: never;

/** The cells of a table with a builtin for each name. */
type Cells<Table extends string, Prefix extends string, Names, Result extends string = `${Table}#⟩0⟨`> =
	Names extends [infer Name extends string, ...infer Rest]
		? `${Prefix}${Name}` extends infer Full extends string
			? BuiltinValue<Full> extends infer Value extends string ? Cells<Table, Prefix, Rest, `${Result}${Table}."${Name}⟩${Value}⟨`> : never
			: never
		: Result;

type LibraryList = ['string', 'math', 'table', 'io', 'coroutine', 'utf8', 'os', 'debug', 'package'];

/** The start of the globals and of the other tables that `package` has. */
type PackageCells = '{0#⟩0⟨{loaded#⟩0⟨{preload#⟩0⟨{searchers#⟩4⟨{searchers.1⟩:native.preload⟨{searchers.2⟩:native.search⟨{searchers.3⟩:native.searchc⟨{searchers.4⟩:native.searchroot⟨';

/** The metatable of strings is always there with one of the libraries, since that is what `getmetatable` finds. */
type LibraryCells<Names, Uses, Result extends string = '{text#⟩0⟨{text."__index⟩{string⟨'> =
	Names extends [infer Name extends keyof Fields, ...infer Rest]
		? Uses extends `${string}${'_G' | `+${Name}`}${string}`
			? Cells<`{${Name}`, `${Name}.`, Fields[Name]> extends infer Library extends string ? LibraryCells<Rest, Uses, `${Result}${Library}`> : never
			: LibraryCells<Rest, Uses, Result>
		: Result;

/** The cells of the libraries in `Uses`, which is what `LibraryUses` gives. */
export type LibraryHeap<Uses> =
	LibraryCells<LibraryList, Uses> extends infer Libraries extends string
		? Uses extends '_G' ? GlobalCells<`${Libraries}${PackageCells}`, Uses> : Libraries
		: never;

/** `Uses` is a parameter so that the compiler only works with these names for a program that needs them. */
type GlobalCells<Libraries extends string, Uses extends '_G'> =
	Cells<'{loaded', '', Fields[Uses extends '_G' ? 'loaded' : never], Libraries> extends infer Loaded extends string ? Cells<'{0', '', Fields[Uses], Loaded> : never;

type IsInLibrary<Name extends string> = Name extends BuiltinName ? true : string extends Constants[Name] ? false : true;

type LibraryUse<Tokens, Name extends string> =
	Tokens extends '' ? ''
		: Tokens extends `${infer Before}‹${Name}›¦${infer After}`
			? Before extends `${string}${'.' | ':'}¦` ? LibraryUse<After, Name>
				: After extends `.¦‹${infer Field}›¦${infer Then}`
					? IsInLibrary<`${Name}.${Field}`> extends true
						? Then extends `=¦${string}` ? `+${Name}` : Before extends `${string}function¦` ? `+${Name}` : LibraryUse<After, Name>
						: `+${Name}`
					: `+${Name}`
			: '';

/**
 * Which libraries a program needs as tables. Most programs only call their functions, and the parser finds those without
 * the heap. With `_G` or code that is loaded later anything can happen to the globals, so all of them are looked up as the
 * program runs.
 */
export type LibraryUses<Tokens> =
	Tokens extends `${string}‹${'_G' | '_ENV' | 'load' | 'require' | 'package'}›¦${string}` ? '_G'
		: Tokens extends AnyLibrary
			? Glue<
				Glue<LibraryUse<Tokens, 'string'>, LibraryUse<Tokens, 'math'>, LibraryUse<Tokens, 'table'>, LibraryUse<Tokens, 'io'>>,
				Glue<LibraryUse<Tokens, 'coroutine'>, LibraryUse<Tokens, 'utf8'>, LibraryUse<Tokens, 'os'>, LibraryUse<Tokens, 'debug'>>,
				Tokens extends `${string}‹getmetatable›¦${'' | '(¦'}"${string}` ? '+string' : ''
			>
			: '';

/** What a program without any of these does not have to look for one by one. */
type AnyLibrary = `${string}‹${'string' | 'math' | 'table' | 'io' | 'coroutine' | 'utf8' | 'os' | 'debug' | 'getmetatable'}›¦${string}` | never;

/** Everything else is not one of these, which costs less to find out by looking it up. */
export interface Constants {
	[name: string]: string;
	'_VERSION': '"Lua 5.5';
	'math.maxinteger': '7zÒvÉ3ÍXM9';
	'math.mininteger': '-8zÒvÉ3ÍXM9';
	'math.pi': Fixed['pi'];
	'math.huge': '.inf';
	'utf8.charpattern': '"[\0-\u{7F}⣂-⣽][⢀-⢿]*';
	'io.stdin': '$1';
	'io.stdout': '$2';
	'io.stderr': '$3';
	'package.path': '"/usr/local/share/lua/5.5/?.lua;/usr/local/share/lua/5.5/?/init.lua;/usr/local/lib/lua/5.5/?.lua;/usr/local/lib/lua/5.5/?/init.lua;./?.lua;./?/init.lua';
	'package.cpath': '"/usr/local/lib/lua/5.5/?.so;/usr/local/lib/lua/5.5/loadall.so;./?.so';
	'package.config': '"/\n;\n?\n!\n-\n';
	'package.loaded': '{loaded';
	'package.preload': '{preload';
	'package.searchers': '{searchers';
	'native.package': '{package';
	'native.loaded': '{loaded';
	'native.preloaded': '{preload';
}

type IsInteger<Value> = Value extends NotAnInteger ? false : true;

/** Floats and text count as integers when they have the same value as one. Everything else stays as it is, for the error. */
export type AsInteger<Value> =
	Value extends `${'.' | '"'}${string}`
		? (Value extends `"${string}` ? ToNumber<Value> : Value) extends infer Number
			? Number extends `.${string}` ? ToInteger<Number> extends infer Whole ? Whole extends 'nil' ? Value : Whole : never
				: Number extends 'nil' ? Value : Number
			: never
		: Value;

/** `Value` is not a string when there is no argument. */
export type BadArgument<Name, Position, Expected extends string, Value> =
	Value extends `!${string}` ? Value
		: `!bad argument #${Position & (number | string)} to '${Name & string}' (${
			Expected extends 'value' ? 'value expected'
				: [Expected, Value, TypeOf<Value>] extends ['number', string, 'number'] ? 'number has no integer representation'
				: `${Expected} expected, got ${Value extends string ? Got<Value> : 'no value'}`})`;

/** The type of a value, or the value itself when its metatable can have another name for it. */
export type Got<Value extends string> = Value extends `${'{' | '$'}${string}` ? `⟨${Value}⟩` : TypeOf<Value>;

/** Works for everything that can be compared. An error has no line, because it happens inside of a builtin. */
type Largest<Values, Best, Wanted> =
	Values extends [infer Value, ...infer Rest]
		? OrderOf<Best, Value> extends infer Found ? Found extends `!${infer Message}` ? `!¦"${Message}` : Largest<Rest, Found extends Wanted ? Value : Best, Wanted> : never
		: Best;

type Space = ' ' | '\t' | '\n';
type Trim<S> = S extends `${Space}${infer Rest}` ? Trim<Rest> : S extends `${infer Rest}${Space}` ? Trim<Rest> : S;

/** The first digit is the highest, as in the source. */
type FromBase<S, Base, Total = '0'> =
	S extends `${infer Char}${infer Rest}`
		? CodeOf[Char] extends infer Code
			? string extends Code ? 'nil'
				: Subtract<Code, Char extends '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' ? 'o' : 'Ý'> extends infer Value
					? Value extends `-${string}` ? 'nil'
						: Compare<Value, Base> extends '<' ? FromBase<Rest, Base, Add<Multiply<Total, Base>, Value>> : 'nil'
					: never
			: never
		: Total;

/** The `1` in front lets the compiler check for digits, because it does not accept leading zeros itself. */
type Numeral<S, Base> =
	S extends `-${infer Digits}`
		? Digits extends `${'-' | '+'}${string}` ? 'nil' : Numeral<Digits, Base> extends infer Value ? Value extends 'nil' ? 'nil' : Value extends `.${string}` ? NegateFloat<Value> : Negate<Value> : never
		: S extends '' ? 'nil'
		: Base extends 'A'
			? `1${S & string}` extends `${bigint}` ? FromText<S>
				: S extends `+${infer Digits}` ? Digits extends `${'-' | '+'}${string}` ? 'nil' : Numeral<Digits, Base> : ParseNumeral<Lowercase<S & string>>
			: FromBase<Lowercase<S & string>, Base>;

/** A numeral in lowercase that is more than only digits, or nil. */
export type ParseNumeral<S> =
	S extends `0x${infer Digits}`
		? Digits extends `${string}${'.' | 'p'}${string}` ? ParseHexadecimal<Digits>
			: Digits extends '' ? 'nil' : FromBase<Digits, 'G'> extends infer Value ? Value extends 'nil' ? 'nil' : Wrap<Value> : never
		: ParseDecimal<S>;

export type ToNumber<Value, Base = 'A'> =
	Value extends `!${string}` ? Value
		: Value extends `"${infer Content}` ? Numeral<Trim<Content>, Base>
		: TypeOf<Value> extends 'number' ? Value : 'nil';

type Characters<Values, Result extends string = '"', Position extends unknown[] = [0]> =
	Values extends [infer Value, ...infer Rest]
		? AsInteger<Value> extends infer Code extends string
			? CharOf[Code] extends infer Char extends string
				? string extends Char
					? IsInteger<Code> extends true ? `!bad argument #${Position['length'] & number} to 'string.char' (value out of range)` : BadArgument<'string.char', Position['length'] & number, 'number', Value>
					: Characters<Rest, `${Result}${Char}`, [...Position, 0]>
				: never
			: never
		: Result;

type Join<Table extends string, Separator extends string, From, To, Heap, Result extends string = '"'> =
	Compare<From, To> extends '>' ? Result
		: ReadHeap<Heap, `${Table}.${From & string}`> extends infer Value
			? TypeOf<Value> extends 'string' | 'number'
				? Join<Table, Separator, AddOne<From>, To, Heap, Glue<Result, Text<Value>, From extends To ? '' : Separator>>
				: `!invalid value (${TypeOf<Value>}) at index ${ToText<From>} in table for 'concat'`
			: never;

type StringFunction<Name, Content extends string, A, B, Arguments, Heap> =
	Name extends 'string.sub'
		? [IsInteger<A>, IsInteger<Default<B, '1'>>] extends [true, true]
			? Substring<Content, A, Default<B, '-1'>> extends infer Found extends string ? `"${Found}` : never
			: Mismatch<Name, Arguments>
		: Name extends 'string.rep'
			? IsInteger<A> extends true
				? A extends `-${string}` ? '"'
					: B extends 'nil' ? Repeat<Content, A> extends infer Repeated extends string ? `"${Repeated}` : never
					: [TextOfString<B>] extends [infer Separator extends string]
						? [Separator] extends [never] ? Mismatch<Name, Arguments>
							: A extends '0' ? '"' : Repeat<`${Content}${Separator}`, SubtractOne<A>> extends infer Repeated extends string ? `"${Repeated}${Content}` : never
						: never
				: Mismatch<Name, Arguments>
			: Name extends 'string.len' ? Length<Content>
			: Name extends 'string.upper' ? `"${Uppercase<Content>}`
			: Name extends 'string.lower' ? `"${Lowercase<Content>}`
			: Name extends 'string.reverse' ? `"${Reverse<Content>}`
			: Format<Content, Tail<Arguments>, Heap>;

type First<Values> = Values extends [infer Value, ...unknown[]] ? Value : 'nil';
type Second<Values> = Values extends [unknown, infer Value, ...unknown[]] ? Value : 'nil';
type Third<Values> = Values extends [unknown, unknown, infer Value, ...unknown[]] ? Value : 'nil';
type Default<Value, Otherwise> = Value extends 'nil' ? Otherwise : Value;
type Tail<Values> = Values extends [unknown, ...infer Rest] ? Rest : [];

type TextOfString<Value> = Value extends `"${infer Content}` ? Content : Value extends `!${string}` ? never : TypeOf<Value> extends 'number' ? NumberToText<Value> : never;

export type ToString<Value extends string, Heap> =
	Value extends `!${string}` ? Value
		: HandlerOf<Value, '__tostring', Heap> extends 'nil' ? NamedText<Value, Heap> extends infer Shown extends string ? `"${Shown}` : never
		: '!attempt to use __tostring';

/** A `__name` that is a string goes in the place of `table`. */
type NamedText<Value, Heap> =
	Heap extends `${string}."__name⟩"${string}`
		? HandlerOf<Value, '__name', Heap> extends `"${infer Name}` ? Text<Value> extends `${string}: ${infer Address}` ? `${Name}: ${Address}` : Text<Value> : Text<Value>
		: Text<Value>;

export type Pure<Name, Arguments, Heap> =
	Name extends 'string.sub'
		? Arguments extends [`"${infer Content}`, infer A, infer B]
			? A extends NotAnInteger ? PureOfAny<Name, Arguments, Heap> : B extends NotAnInteger ? PureOfAny<Name, Arguments, Heap>
			: Substring<Content, A, B> extends infer Found extends string ? `"${Found}` : never
			: PureOfAny<Name, Arguments, Heap>
		: PureOfAny<Name, Arguments, Heap>;

type PureOfAny<Name, Arguments, Heap> =
	Name extends 'string.char' ? Characters<Arguments>
		: (Arguments extends [infer A extends string, ...unknown[]]
			? Name extends `string.${string}`
				? [TextOfString<A>] extends [infer Content extends string]
					? [Content] extends [never] ? 0
						: StringFunction<Name, Content, AsInteger<Second<Arguments>>, Name extends 'string.rep' ? Third<Arguments> : AsInteger<Third<Arguments>>, Arguments, Heap>
					: never
				: Name extends 'math.max' | 'math.min' ? Largest<Tail<Arguments>, A, Name extends 'math.max' ? '<' : '>'>
				: Name extends 'math.abs' | 'math.floor' | 'math.ceil' | FloatFunctionName
					? ToNumber<A> extends infer Number
						? TypeOf<Number> extends 'number'
							? Name extends FloatFunctionName ? FloatFunctionOf<Name, Number, Second<Arguments>, Arguments>
								: Number extends `.${string}` ? Round<Name, Number>
								: Name extends 'math.abs' ? Number extends `-${string}` ? Negate<Number> : Number : Number
							: 0
						: never
					: Name extends 'math.tointeger' ? A extends `!${string}` ? A : AsInteger<A> extends infer Whole ? IsInteger<Whole> extends true ? Whole : 'nil' : never
					: Name extends 'math.type' ? A extends `!${string}` ? A : TypeOf<A> extends 'number' ? A extends `.${string}` ? '"float' : '"integer' : 'nil'
					: Name extends 'math.ult' | 'math.fmod' | 'table.concat'
						? Checked<Name, Arguments, SignatureOf<Name>> extends infer Good ? Name extends 'table.concat' ? Concatenated<Good, Heap> : OnTwo<Name, Good> : never
						: Name extends 'tostring' ? ToString<A, Heap>
						: Name extends 'type' ? A extends `!${string}` ? A : `"${TypeOf<A>}`
						: Name extends 'tonumber' ? Second<Arguments> extends infer Base ? Base extends 'nil' ? ToNumber<A> : ToNumberIn<A, AsInteger<Base>> : never
						: Name extends 'getmetatable'
							? ReadMetatable<A, Heap> extends infer Metatable extends string
								? ReadHeap<Heap, `${Metatable}."__metatable`> extends infer Protected ? Protected extends 'nil' ? Metatable : Protected : never
								: never
							: Name extends 'rawlen' ? A extends `"${infer Content}` ? Length<Content> : A extends `{${string}` ? ReadHeap<Heap, `${A}#`> : 0
							: Arguments extends [unknown, infer B, ...unknown[]]
								? Name extends 'rawequal' ? Equal<A, B, ''>
									: [A, KeyOf<B>] extends [`{${string}`, infer Key extends string] ? ReadHeap<Heap, `${A}.${Key}`> : 0
								: 0
			: 0
		) extends infer Result ? Result extends 0 ? Mismatch<Name, Arguments> : Result : never;

type ToNumberIn<Value, Base> =
	[Value, IsInteger<Base>] extends [`"${string}`, true]
		? [Compare<Base, '1'>, Compare<Base, 'b'>] extends ['>', '<'] ? ToNumber<Value, Base> : '!bad argument #2 to \'tonumber\' (base out of range)'
		// the base is the first that Lua checks
		: IsInteger<Base> extends true ? BadArgument<'tonumber', 1, 'string', Value> : BadArgument<'tonumber', 2, 'number', Base>;

type KeyOf<Key> = Key extends `.${string}` ? ToKey<Key> : Key;

type FloatFunctionOf<Name, A, B, Arguments> =
	B extends 'nil' ? FloatFunction<Name, ToFloat<A>, 'nil'>
		: ToNumber<B> extends infer Number ? TypeOf<Number> extends 'number' ? FloatFunction<Name, ToFloat<A>, ToFloat<Number>> : Mismatch<Name, Arguments> : never;

/** Results that are too large for an integer stay as they are. */
type Round<Name, F> =
	Name extends 'math.abs' ? F extends `.-${infer Rest}` ? `.${Rest}` : F
		: F extends `.${string}_-${string}` ? Name extends 'math.floor' ? FloorInteger<F> : Negate<FloorInteger<NegateFloat<F>>>
		: ToKey<F>;

/** The part before the point is an integer when there is room for that. */
type Parts<F> =
	F extends '.inf' | '.-inf' ? [F, '.0_0']
		: Truncate<F> extends infer Whole ? [ToKey<Whole>, FloatArithmetic<'-', F, Whole>] : never;

type OnTwo<Name, Values> =
	Values extends [infer A, infer B]
		? Name extends 'math.ult' ? Compare<ToUnsigned<A>, ToUnsigned<B>> extends '<' ? 'true' : 'false'
			: Values extends [`.${string}`, string] | [string, `.${string}`] ? Remainder<ToFloat<A>, ToFloat<B>>
			: B extends '0' ? '!bad argument #2 to \'math.fmod\' (zero)'
			// unlike `%`, the result has the sign of the first one
			: A extends `-${infer Digits}` ? Negate<Modulo<Digits, WithoutSign<B>>> : Modulo<A, WithoutSign<B>>
		: Values;

type WithoutSign<N> = N extends `-${infer Digits}` ? Digits : N;

type Concatenated<Values, Heap> =
	Values extends [infer Table extends string, infer Separator, infer From, infer To]
		? Join<Table, Separator extends `"${infer Content}` ? Content : '', Default<From, '1'>, Default<To, ReadHeap<Heap, `${Table}#`>>, Heap>
		: Values;

/** Values separated by tabs, as `print` writes them. */
type Line<Values, Heap, Result extends string = ''> =
	Values extends [infer Value, ...infer Rest]
		? NamedText<Value, Heap> extends infer Shown extends string ? Rest extends [] ? `${Result}${Shown}\n` : Line<Rest, Heap, `${Result}${Shown}\t`> : never
		: '\n';

type Written<Values, Result extends string = '', Position extends unknown[] = [0]> =
	Values extends [infer Value, ...infer Rest]
		? [TypeOf<Value>, Text<Value>] extends ['string' | 'number', infer Shown extends string] ? Written<Rest, `${Result}${Shown}`, [...Position, 0]> : BadArgument<'io.write', Position['length'], 'string', Value>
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
			? AddOne<Count> extends infer End extends string ? SetIndex<Heap, Table, End, Value> : never : never
		: Arguments extends [unknown, unknown, unknown]
			? Checked<'table.insert', Arguments, Signatures['table.insert']> extends infer Good
				? Good extends [infer Table extends string, infer Position extends string, infer Value extends string]
					? Heap extends `${string}⟨${Table}#⟩${infer Count}⟨${string}`
						? AddOne<Count> extends infer End extends string
							? IsWithin<Position, End> extends false ? '!bad argument #2 to \'table.insert\' (position out of bounds)'
								: ShiftUp<Heap, Table, Position, End> extends infer Shifted extends string ? SetIndex<Shifted, Table, Position, Value> : never
							: never
						: never
					: Good
				: never
			: '!wrong number of arguments to \'insert\'';

type IsWithin<Position, Last> = Position extends '0' | `-${string}` ? false : Compare<Position, Last> extends '>' ? false : true;

type RemoveFrom<Heap extends string, Table extends string, Position> =
	Heap extends `${string}⟨${Table}#⟩${infer Count}⟨${string}`
		? [Count, Position] extends ['0', 'nil' | '0'] ? [['nil'], Heap, '']
			: Position extends 'nil' | Count
				? [[ReadHeap<Heap, `${Table}.${Count}`>], SetIndex<Heap, Table, Count, 'nil'>, '']
				: IsWithin<Position, AddOne<Count>> extends false ? '!bad argument #2 to \'table.remove\' (position out of bounds)'
				: Position extends infer At extends string ? [[ReadHeap<Heap, `${Table}.${At}`>], IsWithin<At, Count> extends true ? ShiftDown<Heap, Table, At, Count> : Heap, '']
				: never
		: never;

type UnpackChecked<Values, Heap> =
	Values extends [infer Table extends string, infer From, infer To]
		? [Default<From, '1'>, Default<To, ReadHeap<Heap, `${Table}#`>>] extends [infer First, infer Last]
			? Compare<Subtract<Last, First>, 'ééé'> extends '>' ? '!too many results to unpack' : Unpacked<Table, First, Last, Heap>
			: never
		: Values;

type Unpacked<Table extends string, From, To, Heap, Values extends unknown[] = []> =
	Compare<From, To> extends '>' ? Values
		: Unpacked<Table, AddOne<From>, To, Heap, [...Values, ReadHeap<Heap, `${Table}.${From & string}`>]>;

/** Read the current count and raw entries each time a named vararg is expanded. */
type Varargs<Table extends string, Heap, Count = ReadHeap<Heap, `${Table}."n`>> =
	Count extends NotAnInteger | `-${string}` ? '!vararg table has no proper \'n\''
		: [Unpacked<Table, '1', Count, Heap>, Heap, ''];

type Select<Values, Position> =
	Position extends '1' ? Values : Values extends [unknown, ...infer Rest] ? Select<Rest, SubtractOne<Position>> : [];

/** Negative positions count from the end. */
type Selected<Values, Position> =
	Position extends `-${string}`
		? Add<AddOne<CountOf<Values>>, Position> extends infer Start ? Start extends `-${string}` ? Selected<Values, '0'> : Selected<Values, Start> : never
		: Position extends '0' ? '!bad argument #1 to \'select\' (index out of range)' : Select<Values, Position>;

export type CountOf<Values> = Values extends { length: infer Count extends number; } ? FromText<`${Count}`> : never;

/**
 * The error message keeps its value as it is after `!¦`, and gets the line of a call further out after `!^2^`. Otherwise it
 * gets the line it happened on.
 */
type Raise<Value, Level> =
	Value extends 'nil' ? '!¦"<no error object>'
		: Value extends `"${infer Message}`
			? AsInteger<Level> extends infer Whole
				? Whole extends 'nil' | '1' ? `!${Message}` : Whole extends '0' | `-${string}` ? `!¦${Value}` : `!^${Whole & string}^${Message}`
				: never
			: `!¦${Value & string}`;

type ValuesOrError<Heap, Values> = Values extends string ? Values : [Values, Heap, ''];
type HeapOrError<Heap, Values> = Heap extends `!${string}` ? Heap : [Values, Heap, ''];

/** These only look at their signature when something is wrong. */
type UncheckedName = 'next' | 'pairs' | 'ipairs' | 'setmetatable' | 'rawset' | 'table.unpack' | 'table.insert' | 'table.remove' | 'table.create' | 'select' | 'math.modf' | 'assert';

/** Calls a builtin with arguments that are not errors. Gives its results, the new heap and what it printed. */
export type Call<Name, Arguments, Heap extends string> =
	Name extends PureName
		? Pure<Name, Arguments, Heap> extends infer Value ? Value extends `!${string}` ? Value : [[Value], Heap, ''] : never
		: Name extends 'print' ? [[], Heap, Line<Arguments, Heap>]
		: Name extends UncheckedName ? CallUnchecked<Name, Arguments, Heap>
		: Name extends keyof Signatures
			? Checked<Name, Arguments, SignatureOf<Name>> extends infer Good ? Good extends string ? Good : Name extends SystemName ? CallSystem<Name, Good, Heap> : ValuesOrError<Heap, CallChecked<Name, Good>> : never
			: Name extends 'io.write'
				? Written<Arguments> extends infer Output ? Output extends `!${string}` ? Output : [['$2'], Heap, Output] : never
				: Name extends 'table.pack'
					? NewTable<Heap, Arguments> extends [infer Table extends string, infer Changed extends string] ? [[Table], SetIndex<Changed, Table, '"n', CountOf<Arguments>>, ''] : never
					: Name extends 'error' ? Raise<First<Arguments>, Second<Arguments>>
					: Name extends '...' ? Arguments extends [infer Table extends string, ...unknown[]] ? Varargs<Table, Heap> : never
					: `!${Name & string} is not supported`;

type CallUnchecked<Name, Arguments, Heap extends string> =
	Arguments extends [infer A extends string, ...unknown[]]
		? Name extends 'next' | 'pairs' | 'ipairs' | 'setmetatable' | 'rawset' | 'table.unpack' | 'table.insert' | 'table.remove'
			? A extends `{${string}` ? CallOnTable<Name, A, Arguments, Heap>
				: Name extends 'pairs' | 'ipairs' ? CallOnTable<Name, A, Arguments, Heap> : Mismatch<Name, Arguments>
			: Name extends 'select'
				? A extends '"#' ? [[CountOf<Tail<Arguments>>], Heap, '']
					: IsInteger<AsInteger<A>> extends true ? ValuesOrError<Heap, Selected<Tail<Arguments>, AsInteger<A>>> : Mismatch<Name, Arguments>
				: Name extends 'math.modf'
					? ToNumber<A> extends infer Number
						? TypeOf<Number> extends 'number' ? [Parts<ToFloat<Number>>, Heap, ''] : Mismatch<Name, Arguments>
						: never
					: Name extends 'assert'
						? A extends Falsy
							? Raise<Arguments extends [unknown, infer Message, ...unknown[]] ? Message : '"assertion failed!', '1'>
							: [Arguments, Heap, '']
						: Name extends 'table.create' ? Created<Checked<Name, Arguments, SignatureOf<Name>>, Heap> : never
		: Mismatch<Name, Arguments>;

/** Lua makes room for that many elements, and there is nothing to make room in here. */
type Created<Sizes, Heap extends string> =
	Sizes extends [infer Size, infer Others]
		? Size extends `-${string}` ? '!bad argument #1 to \'table.create\' (out of range)'
			: Others extends `-${string}` ? '!bad argument #2 to \'table.create\' (out of range)'
			: NewTable<Heap, []> extends [infer Table, infer Changed] ? [[Table], Changed, ''] : never
		: Sizes;

type CallOnTable<Name, Table extends string, Arguments, Heap extends string> =
	Name extends 'next' ? ValuesOrError<Heap, Next<Heap, Table, KeyOf<Second<Arguments>> & string>>
		: Name extends 'pairs' ? [[':next', Table, 'nil', 'nil'], Heap, '']
		: Name extends 'ipairs' ? [[':ipairs.next', Table, '0'], Heap, '']
		: Name extends 'table.insert' ? HeapOrError<InsertInto<Heap, Arguments>, []>
		: Name extends 'table.remove'
			? (Second<Arguments> extends 'nil' ? ['nil'] : Checked<Name, Arguments, SignatureOf<Name>> extends infer Good ? Good extends [unknown, infer Position] ? [Position] : Good : never) extends infer Pos
				? Pos extends [infer P] ? RemoveFrom<Heap, Table, P> : Pos
				: never
			: Name extends 'table.unpack' ? ValuesOrError<Heap, UnpackChecked<Checked<Name, Arguments, SignatureOf<Name>>, Heap>>
			: Name extends 'setmetatable'
				? Arguments extends [unknown, infer Metatable extends string, ...unknown[]]
					? (Heap extends `${string}."__metatable⟩${string}` ? HandlerOf<Table, '__metatable', Heap> : 'nil') extends 'nil'
						? SetMetatable<Heap, Table, Metatable>
						: '!cannot change a protected metatable'
					: Mismatch<Name, Arguments>
				: Arguments extends [unknown, infer Key extends string, infer Val extends string, ...unknown[]]
					? SetRaw<Heap, Table, Key, Val> extends infer Changed ? Changed extends `!${infer Message}` ? `!¦"${Message}` : [[Table], Changed, ''] : never
					: Mismatch<Name, Arguments>;

type SetMetatable<Heap extends string, Table extends string, Metatable extends string> =
	Metatable extends `{${string}` ? [[Table], WriteHeap<Heap, `${Table}^`, Metatable>, '']
		: Metatable extends 'nil' ? [[Table], Heap extends `${infer Before}⟨${Table}^⟩${string}⟨${infer After}` ? `${Before}⟨${After}` : Heap, '']
		: Mismatch<'setmetatable', [Table, Metatable]>;
