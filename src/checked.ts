/** Builtins that say what arguments they take, so that those are checked and converted before they run. */
import type { FindError, NumberToText, TypeOf } from './evaluate.ts';
import type { Compare, Increment } from './integers.ts';
import type { AsInteger, BadArgument, ToNumber } from './library.ts';
import type { FloatFunctionName } from './mathematics.ts';
import type {
	FindPattern,
	MatchPattern,
	ScanPattern,
	Substitute,
} from './patterns.ts';
import type { Find, Length, Substring } from './strings.ts';
import type { CodeOf } from './tables.ts';
import type {
	BytePosition,
	CodesOfText,
	EncodeCodes,
	LengthOfText,
	NextCode,
	OffsetOf,
} from './utf8.ts';

/**
 * - `s` is a string, `i` an integer, `n` a number, `t` a table, `f` a function, `F` a file and `a` anything
 * - `r` is what `gsub` replaces matches with, `T` a metatable, `b` what `rawlen` takes and `c` a coroutine
 * - `?` is in front of what can be missing or nil, and `*` in front of any number of the same
 */
export interface Signatures extends Record<FloatFunctionName, ['n', '?n']> {
	'string.sub': ['s', 'i', '?i'];
	'string.rep': ['s', 'i', '?s'];
	'string.len': ['s'];
	'string.upper': ['s'];
	'string.lower': ['s'];
	'string.reverse': ['s'];
	'string.format': ['s', '*a'];
	'math.max': ['a', '*a'];
	'math.min': ['a', '*a'];
	'math.abs': ['n'];
	'math.floor': ['n'];
	'math.ceil': ['n'];
	'math.modf': ['n'];
	'math.fmod': ['n', 'n'];
	'math.ult': ['i', 'i'];
	'math.tointeger': ['a'];
	'math.type': ['a'];
	'table.concat': ['t', '?s', '?i', '?i'];
	'table.insert': ['t', 'i', 'a'];
	'table.remove': ['t', '?i'];
	'table.unpack': ['t', '?i', '?i'];
	'table.create': ['i', '?i'];
	'type': ['a'];
	'tostring': ['a'];
	'tonumber': ['a', '?i'];
	'getmetatable': ['a'];
	'setmetatable': ['t', 'T'];
	'rawequal': ['a', 'a'];
	'rawget': ['t', 'a'];
	'rawset': ['t', 'a', 'a'];
	'rawlen': ['b'];
	'next': ['t', '?a'];
	'pairs': ['a'];
	'ipairs': ['a'];
	'assert': ['a'];
	'select': ['i', '*a'];
	'pcall': ['a'];
	'xpcall': ['?a', 'f'];
	'coroutine.create': ['f'];
	'coroutine.wrap': ['f'];
	'coroutine.resume': ['c'];
	'coroutine.status': ['c'];
	'coroutine.close': ['c'];
	'string.byte': ['s', '?i', '?i'];
	'string.find': ['s', 's', '?i', '?a'];
	'string.match': ['s', 's', '?i'];
	'string.gmatch': ['s', 's', '?i'];
	'string.gsub': ['s', 's', 'r', '?i'];
	'table.sort': ['t', '?f'];
	'table.move': ['t', 'i', 'i', 'i', '?t'];
	'utf8.char': ['*i'];
	'utf8.len': ['s', '?i', '?i', '?a'];
	'utf8.codepoint': ['s', '?i', '?i', '?a'];
	'utf8.offset': ['s', 'i', '?i'];
	'utf8.codes': ['s', '?a'];
	'utf8.next': ['s', 'i'];
	'utf8.next lax': ['s', 'i'];
	'string.pack': ['s', '*a'];
	'string.packsize': ['s'];
	'string.unpack': ['s', 's', '?i'];
	'string.dump': ['f', '?a'];
	'math.random': ['*i'];
	'math.randomseed': ['?i', '?i'];
	'math.ldexp': ['n', 'i'];
	'math.frexp': ['n'];
	'os.time': ['?t'];
	'os.date': ['?s', '?i'];
	'os.clock': [];
	'os.getenv': ['s'];
	'os.remove': ['s'];
	'os.rename': ['s', 's'];
	'os.execute': ['?s'];
	'os.difftime': ['i', 'i'];
	'os.setlocale': ['?s', '?s'];
	'os.tmpname': [];
	'io.read': ['*a'];
	'io.open': ['s', '?s'];
	'io.lines': ['?s', '*a'];
	'io.close': ['?F'];
	'io.type': ['a'];
	'io.input': ['?a'];
	'io.output': ['?a'];
	'io.popen': ['*a'];
	'io.tmpfile': [];
	'io.flush': [];
	'file.write': ['F', '*s'];
	'file.read': ['F', '*a'];
	'file.lines': ['F', '*a'];
	'file.close': ['F'];
	'file.flush': ['F'];
	'file.seek': ['F', '?s', '?i'];
	'file.setvbuf': ['F', 's', '?i'];
	'file.nothing': ['*a'];
	'collectgarbage': ['?s', '*a'];
	'warn': ['s', '*s'];
	'loadfile': ['?s', '*a'];
	'dofile': ['?s'];
	'require': ['s'];
	'package.loadlib': ['s', 's'];
	'package.searchpath': ['s', 's', '?s', '?s'];
	'debug.getmetatable': ['a'];
	'debug.setmetatable': ['a', 'a'];
	'debug.gethook': ['*a'];
	'debug.sethook': ['*a'];
	'debug.getregistry': [];
	'debug.getuservalue': ['*a'];
	'debug.debug': [];
	'native.fail': ['a'];
	'native.scan': ['s', 's', 'i', 'i', '?a'];
	'native.captures': ['s', 's', 'i', 'i', '?a'];
	'native.check': ['s', 'i', 's', '?a'];
	'native.bits': ['n', 'i'];
	'native.float': ['i', 'i'];
	'native.option': ['*a'];
	'native.bytes': ['*a'];
	'native.days': ['*a'];
	'native.fields': ['*a'];
	'native.preload': ['s'];
	'native.search': ['s'];
	'native.searchc': ['s'];
	'native.searchroot': ['s'];
	'load': ['s', '?s', '?s', '*a'];
}

interface TypeNames {
	s: 'string';
	i: 'number';
	n: 'number';
	t: 'table';
	f: 'function';
	r: 'string/function/table';
	F: 'FILE*';
	a: 'value';
	T: 'nil or table';
	b: 'table or string';
	c: 'thread';
}

/** The error for arguments that a function could not use. */
export type Mismatch<Name, Values> =
	Name extends '' ? never
		: FindError<Values> extends `!${infer Message}` ? `!${Message}`
		: MismatchOf<Name, Checked<Name, Values, SignatureOf<Name>>>;

type MismatchOf<Name, Message> = Message extends string ? Message : `!${Name & string} is not supported`;

/** Going through every name to check this is work for each place that does, so there is only one. */
export type SignatureOf<Name> = Name extends keyof Signatures ? Signatures[Name] : never;

/** The arguments with the types that the function needs, or an error. 0 stands for one that is not there. */
export type Checked<Name, Values, Signature, Position extends unknown[] = [0], Result extends unknown[] = []> =
	Values extends never ? never
		: Signature extends [`*${infer Kind}`]
			? Values extends [infer Value, ...infer Rest]
				? CheckOne<Name, Position['length'], Value, Kind> extends infer Good
					? Good extends `!${string}` ? Good : Checked<Name, Rest, Signature, [...Position, 0], [...Result, Good]>
					: never
				: Result
			: Signature extends [infer Kind, ...infer Kinds]
				? (Values extends [infer Value, ...infer Rest] ? [Value, Rest] : [0, []]) extends [infer Value, infer Rest]
					? CheckOne<Name, Position['length'], Value, Kind> extends infer Good
						? Good extends `!${string}` ? Good : Checked<Name, Rest, Kinds, [...Position, 0], [...Result, Good]>
						: never
					: never
				: Result;

export type CheckOne<Name, Position, Value, Kind> =
	Kind extends `?${infer Needed}` ? Value extends 0 | 'nil' ? 'nil' : CheckOne<Name, Position, Value, Needed>
		: (Value extends 0 ? 0
			: Kind extends 's' | 'r'
				? Value extends `"${string}` ? Value
					: TypeOf<Value> extends 'number' ? NumberToText<Value> extends infer Digits extends string ? `"${Digits}` : never
					: Kind extends 'r' ? TypeOf<Value> extends 'table' | 'function' ? Value : 0 : 0
				: Kind extends 'i' ? AsInteger<Value> extends infer Whole ? Whole extends `.${string}` ? 0 : TypeOf<Whole> extends 'number' ? Whole : 0 : never
				: Kind extends 'n' ? ToNumber<Value> extends infer Number ? TypeOf<Number> extends 'number' ? Number : 0 : never
				: Kind extends 't' ? TypeOf<Value> extends 'table' ? Value : 0
				: Kind extends 'T' ? TypeOf<Value> extends 'table' | 'nil' ? Value : 0
				: Kind extends 'b' ? TypeOf<Value> extends 'table' | 'string' ? Value : 0
				: Kind extends 'c' ? TypeOf<Value> extends 'thread' ? Value : 0
				: Kind extends 'f' ? TypeOf<Value> extends 'function' ? Value : 0
				: Kind extends 'F' ? TypeOf<Value> extends 'userdata' ? Value : 0
				: Value) extends infer Good
			? Good extends 0 ? BadArgument<Name, Position, TypeNames[Kind & keyof TypeNames], Value> : Good
			: never;

type OrElse<Value, Default> = Value extends 'nil' ? Default : Value;
type IsTrue<Value> = Value extends 'nil' | 'false' ? 'false' : 'true';

/** Where searching starts, or 0 when that is after the end. */
type StartAt<Position, Size> =
	BytePosition<OrElse<Position, '1'>, Size> extends infer Start
		? Start extends '0' ? '1' : Compare<Start, Increment<Size>> extends '>' ? 0 : Start
		: never;

type EndAt<Position, Size> = BytePosition<OrElse<Position, '-1'>, Size>;

type Special = '^' | '$' | '*' | '+' | '?' | '.' | '(' | '[' | '%' | '-';

type Bytes<S, Codes extends unknown[] = []> =
	S extends `${infer Char}${infer Rest}`
		? string extends CodeOf[Char] ? `!the code of '${Char}' is not known` : Bytes<Rest, [...Codes, CodeOf[Char]]>
		: Codes;

type Plain<Value> = Value extends `"${infer Content}` ? Content : never;

/** Gives the results or an error, for arguments that went through `Checked`. */
export type CallChecked<Name, Values> =
	Values extends [`"${infer S}`, ...infer Rest]
		? Name extends `string.${string}` | `native.${string}` ? CallOnText<Name, S, Rest> : CallUtf8<Name, S, Rest>
		: Name extends 'utf8.char' ? EncodeCodes<Values> extends infer Encoded ? Encoded extends `!${string}` ? Encoded : [Encoded] : never
		: '!not supported';

type CallOnText<Name, S extends string, Values> =
	Name extends 'string.byte'
		? Values extends [infer From, infer To] ? Bytes<Substring<S, OrElse<From, '1'>, OrElse<To, OrElse<From, '1'>>>> : never
		: Name extends 'native.fail' ? `!^^${S}`
		: Values extends [`"${infer Pattern}`, ...infer Rest]
			? Name extends 'string.gsub' ? Rest extends [infer Replacement, infer Limit] ? Substitute<S, Pattern, Plain<Replacement>, Limit> : never
				: Name extends 'native.scan' | 'native.captures'
					? Rest extends [infer Position, infer Last, infer Anchors]
						? ScanPattern<S, Pattern, Position, Last, Anchors> extends infer Found
							? Name extends 'native.scan' ? Found : Found extends [unknown, unknown, ...infer Captures] ? Captures : Found
							: never
						: never
					: Rest extends [infer Init, ...infer Others]
						? StartAt<Init, Length<S>> extends infer Start
							? Start extends 0 ? ['nil']
								: Name extends 'string.match' ? MatchPattern<S, Pattern, Start>
								: [Pattern extends `${string}${Special}${string}` ? true : false, Others] extends [true, ['nil' | 'false']] ? FindPattern<S, Pattern, Start>
								: Find<S, Pattern, Start>
							: never
						: never
			: never;

type CallUtf8<Name, S extends string, Values> =
	Name extends 'utf8.codes' ? Values extends [infer Lax] ? [IsTrue<Lax> extends 'true' ? ':utf8.next lax' : ':utf8.next', `"${S}`, '0'] : never
		: Name extends 'utf8.next' | 'utf8.next lax' ? Values extends [infer Position] ? NextCode<S, Position, Name extends 'utf8.next' ? 'false' : 'true'> : never
		: Length<S> extends infer Len
			? Name extends 'utf8.offset'
				? Values extends [infer Count, infer Position]
					? BytePosition<OrElse<Position, Count extends `-${string}` ? Increment<Len> : '1'>, Len> extends infer Start
						? Start extends '0' ? '!bad argument #3 to \'utf8.offset\' (position out of bounds)'
							: Compare<Start, Increment<Len>> extends '>' ? '!bad argument #3 to \'utf8.offset\' (position out of bounds)' : OffsetOf<S, Count, Start>
						: never
					: never
				: Values extends [infer From, infer To, infer Lax]
					? Name extends 'utf8.len'
						? [StartAt<From, Len>, EndAt<To, Len>] extends [infer Start, infer End]
							? From extends '0' ? '!bad argument #2 to \'utf8.len\' (initial position out of bounds)'
								: Start extends 0 ? '!bad argument #2 to \'utf8.len\' (initial position out of bounds)'
								: Compare<End, Len> extends '>' ? '!bad argument #3 to \'utf8.len\' (final position out of bounds)'
								: LengthOfText<Substring<S, Start, '-1'>, Start, End, IsTrue<Lax>>
							: never
						: BytePosition<OrElse<From, '1'>, Len> extends infer Start
							? EndAt<OrElse<To, Start>, Len> extends infer End
								? Start extends '0' ? '!bad argument #2 to \'utf8.codepoint\' (out of bounds)'
									: Compare<End, Len> extends '>' ? '!bad argument #3 to \'utf8.codepoint\' (out of bounds)'
									: CodesOfText<Substring<S, Start, '-1'>, Start, End, IsTrue<Lax>>
								: never
							: never
					: never
			: never;
