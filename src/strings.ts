/** Text operations. These take and return plain text, without the `"` that string values start with. */
import type {
	Add,
	AddOne,
	Compare,
	Increment,
	Subtract,
	SubtractOne,
} from './integers.ts';
import type { AllBytes, HighTen, LowTen } from './tables.ts';

/**
 * Text after text. The compiler works out what a conditional type in a template can be when it checks that template, which
 * can take long, but not when it comes from a parameter. This costs programs nothing.
 */
export type Glue<A, B, C = '', D = ''> = `${A & string}${B & string}${C & string}${D & string}`;

/** Counts ten characters at a time. */
export type Length<S, Count = '0'> =
	S extends `${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${infer Rest}`
		? Length<Rest, Add<Count, 'A'>>
		: Remaining<S, Count>;

type Remaining<S, Count> =
	S extends `${string}${string}${string}${infer Rest}` ? Remaining<Rest, Add<Count, '3'>>
		: S extends `${string}${infer Rest}` ? Remaining<Rest, Increment<Count>> : Count;

type DropOnes<S, Ones> =
	Ones extends '0' ? S
		: Ones extends '1' ? S extends `${string}${infer Rest}` ? Rest : ''
		: Ones extends '2' ? S extends `${string}${string}${infer Rest}` ? Rest : ''
		: Ones extends '3' ? S extends `${string}${string}${string}${infer Rest}` ? Rest : ''
		: Ones extends '4' ? S extends `${string}${string}${string}${string}${infer Rest}` ? Rest : ''
		: Ones extends '5' ? S extends `${string}${string}${string}${string}${string}${infer Rest}` ? Rest : ''
		: S extends `${string}${string}${string}${string}${string}${infer Rest}` ? DropOnes<Rest, Subtract<Ones, '5'>> : '';

type DropTens<S, Tens> =
	Tens extends '0' ? S
		: Tens extends '1' ? S extends `${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${infer Rest}` ? Rest : ''
		: Tens extends '2' ? S extends `${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${infer Rest}` ? Rest : ''
		: S extends `${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${infer Rest}` ? DropTens<Rest, Subtract<Tens, '2'>> : '';

/** The text without its first characters, skipping tens and ones directly for 0..99. */
export type Drop<S, Count> =
	Count extends '0' ? S
		: HighTen[Count & string] extends infer Tens extends string
			? string extends Tens
				? S extends `${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${infer Rest}` ? Drop<Rest, Subtract<Count, 'K'>> : ''
				: DropOnes<DropTens<S, Tens>, LowTen[Count & string]>
			: never;

export type Take<S, Count> = Drop<S, Count> extends infer Rest extends string ? S extends `${infer Start}${Rest}` ? Start : never : never;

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
					: AllBytes extends `${string}${CharA}${string}${CharB}${string}` ? '<' : '>'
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

export type PadStart<S, Width, Fill extends string> = S extends string ? Glue<Padding<Subtract<Width, Length<S>>, Fill>, S> : never;

export type PadEnd<S, Width, Fill extends string> = S extends string ? Glue<S, Padding<Subtract<Width, Length<S>>, Fill>> : never;

type Padding<Missing, Fill extends string> = Missing extends `-${string}` ? '' : Repeat<Fill, Missing>;
