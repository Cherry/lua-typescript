/** Text operations. These take and return plain text, without the `"` that string values start with. */
import type {
	Add,
	AddOne,
	Compare,
	FromText,
	Increment,
	Subtract,
	SubtractOne,
} from './integers.ts';
import type { Ascii } from './tables.ts';

type Decimal = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

/** Counts ten characters at a time. */
export type Length<S, Count = '0'> =
	S extends `${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${infer Rest}`
		? Length<Rest, Add<Count, 'A'>>
		: Remaining<S, Count>;

type Remaining<S, Count> =
	S extends `${string}${string}${string}${infer Rest}` ? Remaining<Rest, Add<Count, '3'>>
		: S extends `${string}${infer Rest}` ? Remaining<Rest, Increment<Count>> : Count;

/** The text without its first characters. */
type Drop<S, Count> =
	Count extends '0' ? S
		: Count extends '1' ? S extends `${string}${infer Rest}` ? Rest : ''
		: Count extends '2' ? S extends `${string}${string}${infer Rest}` ? Rest : ''
		: Count extends '3' ? S extends `${string}${string}${string}${infer Rest}` ? Rest : ''
		: Count extends '4' ? S extends `${string}${string}${string}${string}${infer Rest}` ? Rest : ''
		: Count extends '5' ? S extends `${string}${string}${string}${string}${string}${infer Rest}` ? Rest : ''
		: Count extends '6' | '7' | '8' | '9'
			? S extends `${string}${string}${string}${string}${string}${string}${infer Rest}` ? Drop<Rest, Subtract<Count, '6'>> : ''
			: S extends `${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${infer Rest}` ? Drop<Rest, Subtract<Count, 'A'>> : '';

type Take<S, Count> = Drop<S, Count> extends infer Rest extends string ? S extends `${infer Start}${Rest}` ? Start : never : never;

/** A position from the end becomes one from the start. */
type FromStart<S, Position> = Position extends `-${string}` ? Add<Increment<Length<S>>, Position> : Position;

export type Substring<S, From, To> =
	From extends To ? CharAt<S, FromStart<S, From>>
		: To extends '-1' ? From extends `-${infer Count}` ? Last<S, Count, Length<S>> : From extends '0' ? S : Drop<S, SubtractOne<From>>
		: [FromStart<S, From>, FromStart<S, To>] extends [infer Start, infer End]
			? [Start extends '0' | `-${string}` ? '1' : Start] extends [infer First]
				? Compare<End, First> extends '<' ? ''
					: Take<Drop<S, SubtractOne<First>>, AddOne<Subtract<End, First>>>
				: never
			: never;

type CharAt<S, Position> =
	Position extends '0' | `-${string}` ? '' : Drop<S, SubtractOne<Position>> extends `${infer Char}${string}` ? Char : '';

type Last<S, Count, All> = Compare<Count, All> extends '<' ? Drop<S, Subtract<All, Count>> : S;

export type Repeat<S extends string, Count, Result extends string = ''> =
	Count extends '0' ? Result
		: Count extends '1' ? `${Result}${S}`
		: Count extends '2' ? `${Result}${S}${S}`
		: Count extends '3' | '4' | '5' | '6' | '7' | '8' | '9' ? Repeat<S, Subtract<Count, '3'>, `${Result}${S}${S}${S}`>
		: Repeat<S, Subtract<Count, 'A'>, `${Result}${S}${S}${S}${S}${S}${S}${S}${S}${S}${S}`>;

/** Whether A comes before B. */
export type TextCompare<A, B> =
	A extends B ? '='
		: A extends `${infer CharA}${infer RestA}`
			? B extends `${infer CharB}${infer RestB}`
				? CharA extends CharB ? TextCompare<RestA, RestB>
					: Ascii extends `${string}${CharA}${string}${CharB}${string}` ? '<' : '>'
				: '>'
			: '<';

/** The positions of the first match, as Lua's `string.find` gives them. */
export type Find<S, Text extends string, From> =
	From extends '0' ? Find<S, Text, '1'>
		: From extends `-${string}` ? FromStart<S, From> extends infer Start ? Find<S, Text, Start extends `-${string}` ? '1' : Start> : never
		: Text extends '' ? Compare<From, Increment<Length<S>>> extends '>' ? ['nil'] : [From, SubtractOne<From>]
		: (From extends '1' ? S : Drop<S, SubtractOne<From>>) extends `${infer Before}${Text}${string}`
			? Add<From, Length<Before>> extends infer Start
				? [Start, SubtractOne<Add<Start, Length<Text>>>]
				: never
			: ['nil'];

type PadLeft<S extends string, Width, Fill extends string> =
	Subtract<Width, Length<S>> extends infer Missing ? Missing extends `-${string}` ? S : Repeat<Fill, Missing> extends infer Filling extends string ? `${Filling}${S}` : never : never;

type PadRight<S extends string, Width> =
	Subtract<Width, Length<S>> extends infer Missing ? Missing extends `-${string}` ? S : Repeat<' ', Missing> extends infer Filling extends string ? `${S}${Filling}` : never : never;

/** Zeros go between the sign and the digits. */
type PadZeros<S extends string, Width> =
	S extends `-${infer Digits}`
		? PadLeft<Digits, SubtractOne<Width>, '0'> extends infer Padded extends string ? `-${Padded}` : never
		: PadLeft<S, Width, '0'>;

type Pad<S extends string, Flags> =
	Flags extends '' ? S
		: Flags extends `-${infer Width}` ? PadRight<S, FromText<Width>>
		: Flags extends `0${infer Width}` ? PadZeros<S, FromText<Width>>
		: PadLeft<S, FromText<Flags>, ' '>;

type FormatFlags<S, Flags extends string = ''> =
	S extends `${infer Char}${infer Rest}` ? Char extends Decimal | '-' ? FormatFlags<Rest, `${Flags}${Char}`> : [Flags, Char, Rest] : never;

/** `Texts` are the arguments after `tostring`. */
export type Format<S, Texts, Result extends string = ''> =
	S extends `${infer Before}%${infer After}`
		? After extends `%${infer Rest}`
			? Format<Rest, Texts, `${Result}${Before}%`>
			: FormatFlags<After> extends [infer Flags, infer Kind, infer Rest]
				? Kind extends 'd' | 'i' | 's'
					? Texts extends [infer Text extends string, ...infer Others]
						? [Kind, Text] extends ['s', string] | ['d' | 'i', `${bigint}`] ? Pad<Text, Flags> extends infer Padded extends string ? Format<Rest, Others, `${Result}${Before}${Padded}`> : never
							: '!bad argument to \'format\' (number expected)'
						: '!bad argument to \'format\' (no value)'
					: `!invalid conversion '%${Kind & string}' to 'format'`
				: '!invalid conversion \'%\' to \'format\''
		: `"${Result}${S & string}`;
