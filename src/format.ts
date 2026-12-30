/** `string.format`. The values are Lua's, since `%x` and `%5.2f` need more than the text of a number. */
import type { ToUnsigned } from './bits.ts';
import type { ByteOf } from './bytes.ts';
import type { NumberToText, TypeOf } from './evaluate.ts';
import type {
	BitLength,
	Expand,
	ExponentText,
	General,
	RoundDigits,
	SignOf,
	Significant,
	Special,
	ToFloat,
	TrimEnd,
	TwoToThe,
	WithoutSign,
} from './floats.ts';
import type {
	Add,
	Compare,
	DivideNatural,
	FromText,
	Increment,
	Modulo,
	Multiply,
	Negate,
	Subtract,
	SubtractOne,
	ToText,
} from './integers.ts';
import type {
	AsInteger,
	BadArgument,
	ToNumber,
	ToString,
} from './library.ts';
import type {
	Length,
	PadEnd,
	PadStart,
	Take,
} from './strings.ts';
import type { CodeOf, ToHexadecimal } from './tables.ts';

type Decimal = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
type FlagCharacter = '-' | '+' | ' ' | '#' | '0';

/** The flags that each kind can have. All but `c` and `p` can have a precision too. */
interface Flags {
	d: '-' | '+' | '0' | ' ';
	i: '-' | '+' | '0' | ' ';
	u: '-' | '0';
	c: '-';
	s: '-';
	p: '-';
	x: '-' | '#' | '0';
	X: '-' | '#' | '0';
	o: '-' | '#' | '0';
	a: FlagCharacter;
	A: FlagCharacter;
	f: FlagCharacter;
	e: FlagCharacter;
	E: FlagCharacter;
	g: FlagCharacter;
	G: FlagCharacter;
	q: never;
}

/** What is between the `%` and the kind of conversion, the kind, and the rest. */
type Specification<S, Text extends string = ''> =
	S extends `${infer Char}${infer Rest}`
		? Char extends FlagCharacter | Decimal | '.' ? Specification<Rest, `${Text}${Char}`> : [Text, Char, Rest]
		: [Text, '', ''];

/** `[flags, width, precision]`, where the numbers are '' when they are not there, or 0 when it is not valid. */
type Modifiers<S, Allowed, HasPrecision, Found extends string = ''> =
	S extends `${infer Char extends FlagCharacter}${infer Rest}`
		? Char extends Allowed ? Modifiers<Rest, Allowed, HasPrecision, `${Found}${Char}`> : 0
		: TwoDigits<S> extends [infer Width, infer Rest]
			? Rest extends '' ? [Found, Width, '']
				: [Rest, HasPrecision] extends [`.${infer Digits}`, true] ? TwoDigits<Digits> extends [infer Precision, ''] ? [Found, Width, Precision extends '' ? '0' : Precision] : 0
				: 0
			: never;

type TwoDigits<S, Digits extends string = ''> =
	S extends `${infer Char extends Decimal}${infer Rest}` ? Digits extends `${string}${string}${infer _}` ? [Digits, S] : TwoDigits<Rest, `${Digits}${Char}`> : [Digits, S];

/** `Position` counts the arguments, with the format itself as the first one. */
export type Format<S, Values, Heap, Position extends unknown[] = [0, 0], Result extends string = '"'> =
	S extends `${infer Before}%${infer After}`
		? After extends `%${infer Rest}` ? Format<Rest, Values, Heap, Position, `${Result}${Before}%`>
			: Values extends [infer Value extends string, ...infer Others]
				? Specification<After> extends [infer Text extends string, infer Kind extends string, infer Rest]
					? (Kind extends keyof Flags
						? Kind extends 'q' ? Text extends '' ? Quoted<Value> : '!specifier \'%q\' cannot have modifiers'
							: Modifiers<Text, Flags[Kind], Kind extends 'c' | 'p' ? false : true> extends [infer Found, infer Width, infer Precision]
								? Converted<Kind, Value, Found, Precision, Heap> extends infer Shown
									? Shown extends `"${infer Content}` ? Width extends '' ? Shown : Padded<Content, Found, FromText<Width>, Kind, Precision> extends infer Wide extends string ? `"${Wide}` : never
										: Shown extends 'integer' ? `!bad argument #${Position['length'] & number} to 'string.format' (number has no integer representation)`
										: Shown extends 'number' ? BadArgument<'string.format', Position['length'] & number, 'number', Value>
										: Shown
									: never
								: `!invalid conversion specification: '%${Text}${Kind}'`
						: `!invalid conversion '%${Text}${Kind}' to 'format'`) extends infer Done
						? Done extends `"${infer Content}` ? Format<Rest, Others, Heap, [...Position, 0], `${Result}${Before}${Content}`>
							: Done extends '!value has no literal form' ? `!bad argument #${Position['length'] & number} to 'string.format' (value has no literal form)`
							: Done
						: never
					: never
				: `!bad argument #${Position['length'] & number} to 'string.format' (no value)`
		: `${Result}${S & string}`;

/** Zeros go between the sign or prefix and the digits, unless there is a precision for an integer. */
type Padded<S extends string, Found, Width, Kind, Precision> =
	S extends never ? never
		: Subtract<Width, Length<S>> extends `-${string}` ? S
		: Found extends `${string}-${string}` ? PadEnd<S, Width, ' '>
		: Found extends `${string}0${string}`
			? [Kind, Precision] extends ['d' | 'i' | 'u' | 'x' | 'X' | 'o', `${Decimal}${string}`] ? PadStart<S, Width, ' '>
				: Lowercase<S> extends `${string}${'inf' | 'nan'}` ? PadStart<S, Width, ' '>
				: S extends `${infer Sign extends '-' | '+' | ' '}${infer Digits}` ? PadDigits<Digits, SubtractOne<Width>> extends infer Padding extends string ? `${Sign}${Padding}` : never
				: PadDigits<S, Width>
			: PadStart<S, Width, ' '>;

type PadDigits<S extends string, Width> =
	S extends `0${infer X extends 'x' | 'X'}${infer Digits}`
		? PadStart<Digits, Subtract<Width, '2'>, '0'> extends infer Padding extends string ? `0${X}${Padding}` : never
		: PadStart<S, Width, '0'>;

type SignFor<Text extends string, Found> =
	Text extends `-${string}` ? Text : Found extends `${string}+${string}` ? `+${Text}` : Found extends `${string} ${string}` ? ` ${Text}` : Text;

/** The text without padding, or what the value should have been. */
type Converted<Kind, Value extends string, Found, Precision, Heap> =
	Kind extends 's' | 'p'
		? Kind extends 'p'
			? TypeOf<Value> extends 'table' | 'function' | 'thread' ? ToString<Value, ''> extends `${string}: ${infer Address}` ? `"${Address}` : '"0x0' : Value extends `"${string}` ? '"0x0' : '"(null)'
			: ToString<Value, Heap> extends infer Text ? Precision extends '' ? Text : Text extends `"${infer Content}` ? `"${Take<Content, SmallerOf<FromText<Precision>, Length<Content>>>}` : Text : never
		: ToNumber<Value> extends infer Number
			? TypeOf<Number> extends 'number'
				? Kind extends 'd' | 'i' | 'u' | 'x' | 'X' | 'o' | 'c'
					? AsInteger<Number> extends infer Whole extends string
						? Whole extends `.${string}` ? 'integer'
							: (Kind extends 'c' ? ByteOf<Modulo<Whole, 'x2'>>
								: Kind extends 'd' | 'i' ? DigitsWithSign<Whole, Precision, Found>
								: ToUnsigned<Whole> extends infer U
									? Kind extends 'u' ? WithPrecision<ToText<U>, Precision> : InBase<Kind, U, Found, Precision>
									: never) extends infer Text extends string ? `"${Text}` : never
						: never
					: FloatText<Kind, ToFloat<Number>, Found, Precision> extends infer Text extends string ? `"${SignFor<Text, Found>}` : never
				: 'number'
			: never;

type SmallerOf<A, B> = Compare<A, B> extends '<' ? A : B;

type DigitsWithSign<N, Precision, Found> =
	WithPrecision<ToText<N extends `-${infer Rest}` ? Rest : N>, Precision> extends infer Digits extends string
		? N extends `-${string}` ? `-${Digits}` : SignFor<Digits, Found>
		: never;

type WithPrecision<Digits, Precision> =
	Precision extends '' ? Digits : [Digits, FromText<Precision>] extends ['0', '0'] ? '' : PadStart<Digits, FromText<Precision>, '0'>;

type InBase<Kind, N, Found, Precision> =
	WithPrecision<BaseDigits<N, Kind extends 'o' ? '8' : 'G'>, Precision> extends infer Digits extends string
		? [Found, N] extends [`${string}#${string}`, infer Value]
			? Kind extends 'o' ? Digits extends `0${string}` ? Digits : `0${Digits}`
				: Value extends '0' ? Digits
				: Kind extends 'X' ? `0X${Uppercase<Digits>}` : `0x${Digits}`
			: Kind extends 'X' ? Uppercase<Digits> : Digits
		: never;

type BaseDigits<N, Base, Result extends string = ''> =
	DivideNatural<N, Base> extends [infer Rest, infer Left extends string]
		? `${ToHexadecimal[Left]}${Result}` extends infer Digits extends string ? Rest extends '0' ? Digits : BaseDigits<Rest, Base, Digits> : never
		: never;

/** What `printf` writes for a float, without a sign for positive ones. */
type FloatText<Kind, F, Found, Precision> =
	F extends `.${string}_${string}`
		? [Precision extends '' ? '6' : FromText<Precision>, Found extends `${string}#${string}` ? true : false] extends [infer Digits, infer Alternate]
			? (Kind extends 'f' ? Fixed<F, Digits, Alternate>
				: Kind extends 'e' | 'E' ? WithExponent<F, Digits, Alternate>
				: Kind extends 'a' | 'A' ? HexadecimalFloat<WithoutSign<F>>
				: (Digits extends '0' ? '1' : Digits) extends infer Size ? General<Significant<F, Size>, Size, Alternate> : never) extends infer Text extends string
				? `${SignOf<F>}${Kind extends 'E' | 'G' | 'A' ? Uppercase<Text> : Text}` : never
			: never
		: Special<F>;

type Fixed<F, Decimals, Alternate> =
	F extends '' ? never
		: Expand<F> extends [infer Digits extends string, infer Places]
			? (Subtract<Places, Decimals> extends infer Extra
				? Extra extends `-${infer Missing}` ? PadEnd<Digits, Add<Length<Digits>, Missing>, '0'>
					: Extra extends '0' ? Digits
					: RoundDigits<Digits, Subtract<Length<Digits>, Extra>> extends [infer Rounded, unknown] ? Rounded : never
				: never) extends infer All extends string
				? PadStart<All, Increment<Decimals>, '0'> extends infer Shown extends string
					? Decimals extends '0' ? Alternate extends true ? `${Shown}.` : Shown
						: Take<Shown, Subtract<Length<Shown>, Decimals>> extends infer Whole extends string ? Shown extends `${Whole}${infer Fraction}` ? `${Whole}.${Fraction}` : never : never
					: never
				: never
			: never;

type WithExponent<F, Decimals, Alternate> =
	F extends '' ? never
		: Significant<F, Increment<Decimals>> extends [infer Digits extends string, infer Power, unknown]
			? PadEnd<Digits, Increment<Decimals>, '0'> extends `${infer First}${infer Rest}` ? `${First}${Rest extends '' ? Alternate extends true ? '.' : '' : `.${Rest}`}e${ExponentText<Power>}` : never
			: never;

/** The digits after the first one, which is always a 1. */
type HexadecimalFloat<F> =
	F extends `.${infer N}_${infer Exponent}`
		? N extends '0' ? '0x0p+0'
			: SubtractOne<BitLength<N>> extends infer Bits
				? HexadecimalDigits<N, Modulo<Negate<Bits>, '4'>> extends `1${infer Rest}`
					? Add<Exponent, Bits> extends infer Power
						? [TrimEnd<Rest>, ToText<Power>] extends [infer Digits extends string, infer Shown extends string]
							? `0x1${Digits extends '' ? '' : `.${Digits}`}p${Shown extends `-${string}` ? '' : '+'}${Shown}`
							: never
						: never
					: never
				: never
		: never;

type HexadecimalDigits<N, Shift> = N extends '' ? never : TwoToThe<Shift> extends infer Times ? Multiply<N, Times> extends infer Shifted ? BaseDigits<Shifted, 'G'> : never : never;

/** Text that Lua reads as the same value. */
type Quoted<Value extends string> =
	Value extends `"${infer Content}` ? Escaped<Content> extends infer Shown extends string ? `""${Shown}"` : never
		: TypeOf<Value> extends 'number'
			? Value extends `.${string}`
				? Value extends '.inf' ? '"1e9999' : Value extends '.-inf' ? '"-1e9999' : Value extends '.nan' | '.-nan' ? '"(0/0)'
				: HexadecimalFloat<WithoutSign<Value>> extends infer Text extends string ? `"${SignOf<Value>}${Text}` : never
				: Value extends '-8zÒvÉ3ÍXM9' ? '"0x8000000000000000' : NumberToText<Value> extends infer Digits extends string ? `"${Digits}` : never
			: Value extends 'nil' | 'true' | 'false' ? `"${Value}`
			: '!value has no literal form';

type Escaped<S, Result extends string = ''> =
	S extends `${infer Char}${infer Rest}`
		? (Char extends '"' | '\\' | '\n' ? `\\${Char}`
			: Compare<CodeOf[Char], 'W'> extends '<' ? ControlEscape<CodeOf[Char], Rest>
			: Char extends '\u{7F}' ? ControlEscape<CodeOf[Char], Rest> : Char) extends infer Shown extends string ? Escaped<Rest, `${Result}${Shown}`> : never
		: Result;

type ControlEscape<Code, Rest> =
	Code extends '' ? never
		: (Rest extends `${Decimal}${string}` ? PadStart<ToText<Code>, '3', '0'> : ToText<Code>) extends infer Digits extends string ? `\\${Digits}` : never;
