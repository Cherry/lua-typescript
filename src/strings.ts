/** Text operations. These take and return plain text, without the `"` that string values start with. */
import type {
	Add,
	AddOne,
	Compare,
	FlipInteger,
	Subtract,
} from './integers.ts';
import type { Ascii, Digit } from './tables.ts';

/** Counts ten characters at a time. Numbers are lowest digit first, so the last few characters are the first digit. */
export type Length<S, Tens extends string = '0'> =
	S extends `${infer _0}${infer _1}${infer _2}${infer _3}${infer _4}${infer _5}${infer _6}${infer _7}${infer _8}${infer _9}${infer Rest}`
		? Length<Rest, AddOne<Tens>>
		: Tens extends '0' ? Remaining<S> : `${Remaining<S>}${Tens}`;

type Remaining<S, Count extends Digit = '0'> =
	S extends `${infer _}${infer Rest}` ? Remaining<Rest, NextCount[Count]> : Count;

type NextCount = { '0': '1'; '1': '2'; '2': '3'; '3': '4'; '4': '5'; '5': '6'; '6': '7'; '7': '8'; '8': '9'; '9': '9'; };

type DropDigit<S, Count extends Digit> = {
	'0': S;
	'1': S extends `${infer _0}${infer Rest}` ? Rest : '';
	'2': S extends `${infer _0}${infer _1}${infer Rest}` ? Rest : '';
	'3': S extends `${infer _0}${infer _1}${infer _2}${infer Rest}` ? Rest : '';
	'4': S extends `${infer _0}${infer _1}${infer _2}${infer _3}${infer Rest}` ? Rest : '';
	'5': S extends `${infer _0}${infer _1}${infer _2}${infer _3}${infer _4}${infer Rest}` ? Rest : '';
	'6': DropDigit<DropDigit<S, '5'>, '1'>;
	'7': DropDigit<DropDigit<S, '5'>, '2'>;
	'8': DropDigit<DropDigit<S, '5'>, '3'>;
	'9': DropDigit<DropDigit<S, '5'>, '4'>;
}[Count];

type DropTens<S, Tens> =
	Tens extends '0' | '' ? S
		: S extends `${infer _0}${infer _1}${infer _2}${infer _3}${infer _4}${infer _5}${infer _6}${infer _7}${infer _8}${infer _9}${infer Rest}`
			? DropTens<Rest, Subtract<Tens, '1'>>
			: '';

/** The text without its first characters. */
type Drop<S, Count> = Count extends `${infer Ones extends Digit}${infer Tens}` ? DropDigit<DropTens<S, Tens>, Ones> : S;

type Take<S, Count> = Drop<S, Count> extends infer Rest extends string ? S extends `${infer Start}${Rest}` ? Start : never : never;

/** A position from the end becomes one from the start. */
type FromStart<S, Position> = Position extends `-${string}` ? Add<AddOne<Length<S>>, Position> : Position;

export type Substring<S, From, To> =
	[FromStart<S, From>, FromStart<S, To>] extends [infer Start, infer End]
		? [Compare<Start, '1'> extends '<' ? '1' : Start] extends [infer First]
			? Compare<End, First> extends '<' ? ''
				: Take<Drop<S, Subtract<First, '1'>>, AddOne<Subtract<End, First>>>
			: never
		: never;

type RepeatDigit<S extends string> = {
	'0': '';
	'1': S;
	'2': `${S}${S}`;
	'3': `${S}${S}${S}`;
	'4': `${S}${S}${S}${S}`;
	'5': `${S}${S}${S}${S}${S}`;
	'6': `${S}${S}${S}${S}${S}${S}`;
	'7': `${S}${S}${S}${S}${S}${S}${S}`;
	'8': `${S}${S}${S}${S}${S}${S}${S}${S}`;
	'9': `${S}${S}${S}${S}${S}${S}${S}${S}${S}`;
};

export type Repeat<S extends string, Count, Result extends string = ''> =
	Count extends `${infer Ones extends Digit}${infer Tens}`
		? Repeat<`${RepeatDigit<S>['9']}${S}`, Tens, `${Result}${RepeatDigit<S>[Ones]}`>
		: Result;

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
		: From extends `-${string}` ? Add<AddOne<Length<S>>, From> extends infer Start ? Find<S, Text, Start extends `-${string}` ? '1' : Start> : never
		: Text extends '' ? Compare<From, AddOne<Length<S>>> extends '>' ? ['nil'] : [From, Subtract<From, '1'>]
		: Subtract<From, '1'> extends infer Skipped
			? Drop<S, Skipped> extends `${infer Before}${Text}${string}`
				? Add<Skipped, AddOne<Length<Before>>> extends infer Start
					? [Start, Subtract<Add<Start, Length<Text>>, '1'>]
					: never
				: ['nil']
			: never;

type PadLeft<S extends string, Width, Fill extends string> =
	Subtract<Width, Length<S>> extends infer Missing ? Missing extends `-${string}` ? S : `${Repeat<Fill, Missing>}${S}` : never;

type PadRight<S extends string, Width> =
	Subtract<Width, Length<S>> extends infer Missing ? Missing extends `-${string}` ? S : `${S}${Repeat<' ', Missing>}` : never;

/** Zeros go between the sign and the digits. */
type PadZeros<S extends string, Width> =
	S extends `-${infer Digits}` ? `-${PadLeft<Digits, Subtract<Width, '1'>, '0'>}` : PadLeft<S, Width, '0'>;

type Pad<S extends string, Flags> =
	Flags extends '' ? S
		: Flags extends `-${infer Width}` ? PadRight<S, FlipInteger<Width>>
		: Flags extends `0${infer Width}` ? PadZeros<S, FlipInteger<Width>>
		: PadLeft<S, FlipInteger<Flags>, ' '>;

type FormatFlags<S, Flags extends string = ''> =
	S extends `${infer Char}${infer Rest}` ? Char extends Digit | '-' ? FormatFlags<Rest, `${Flags}${Char}`> : [Flags, Char, Rest] : never;

/** `Texts` are the arguments after `tostring`. */
export type Format<S, Texts, Result extends string = ''> =
	S extends `${infer Before}%${infer After}`
		? After extends `%${infer Rest}`
			? Format<Rest, Texts, `${Result}${Before}%`>
			: FormatFlags<After> extends [infer Flags, infer Kind, infer Rest]
				? Kind extends 'd' | 'i' | 's'
					? Texts extends [infer Text extends string, ...infer Others]
						? [Kind, Text] extends ['s', string] | ['d' | 'i', `${bigint}`] ? Format<Rest, Others, `${Result}${Before}${Pad<Text, Flags>}`>
							: '!bad argument to \'format\' (number expected)'
						: '!bad argument to \'format\' (no value)'
					: `!invalid conversion '%${Kind & string}' to 'format'`
				: '!invalid conversion \'%\' to \'format\''
		: `"${Result}${S & string}`;
