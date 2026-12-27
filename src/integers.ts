/** Integers of any size, written lowest digit first: 12 is '21' and -12 is '-21'. */
import type {
	CompareDigit,
	DifferenceBorrow,
	DifferenceDigit,
	Digit,
	NextDigit,
	Parity,
	PreviousDigit,
	ProductDigits,
	SumCarry,
	SumDigit,
} from './tables.ts';

export type Reverse<S, Result extends string = ''> = S extends `${infer Char}${infer Rest}` ? Reverse<Rest, `${Char}${Result}`> : Result;

/** Between the usual way to write a number and the one used here. */
export type FlipInteger<N> = N extends `-${infer Digits}` ? `-${Reverse<Digits>}` : Reverse<N>;

/** N + 1 for N that is not negative. */
export type Increment<N> = N extends `${infer First extends Digit}${infer Rest}`
	? First extends '9'
		? Rest extends '' ? '01' : `0${Increment<Rest>}`
		: `${NextDigit[First]}${Rest}`
	: never;

export type AddOne<N> = N extends `${infer First extends Digit}${infer Rest}`
	? First extends '9'
		? Rest extends '' ? '01' : `0${Increment<Rest>}`
		: `${NextDigit[First]}${Rest}`
	: Add<N, '1'>;

export type SubtractOne<N> = N extends `${infer First extends Digit}${infer Rest}`
	? First extends '0' | '1'
		? Subtract<N, '1'>
		: `${PreviousDigit[First]}${Rest}`
	: Subtract<N, '1'>;

type AddDigits<A, B, Carry extends 0 | 1 = 0, Sum extends string = ''> =
	[A, B] extends [`${infer DigitA extends Digit}${infer RestA}`, `${infer DigitB extends Digit}${infer RestB}`]
		? AddDigits<RestA, RestB, SumCarry[Carry][DigitA][DigitB], `${Sum}${SumDigit[Carry][DigitA][DigitB]}`>
		: Carry extends 0
			? `${Sum}${A & string}${B & string}`
			: [A, B] extends ['', ''] ? `${Sum}1` : `${Sum}${Increment<`${A & string}${B & string}`>}`;

/** A - B where neither is negative, or `<` when the answer would be. */
type SubtractDigits<A, B, Borrow extends 0 | 1 = 0, Zeros extends string = '', Difference extends string = ''> =
	[A, B] extends [`${infer DigitA extends Digit}${infer RestA}`, `${infer DigitB extends Digit}${infer RestB}`]
		? DifferenceDigit[Borrow][DigitA][DigitB] extends '0'
			? SubtractDigits<RestA, RestB, DifferenceBorrow[Borrow][DigitA][DigitB], `${Zeros}0`, Difference>
			: SubtractDigits<RestA, RestB, DifferenceBorrow[Borrow][DigitA][DigitB], '', `${Difference}${Zeros}${DifferenceDigit[Borrow][DigitA][DigitB]}`>
		: B extends ''
			? Borrow extends 0
				? A extends '' ? Difference extends '' ? '0' : Difference : `${Difference}${Zeros}${A & string}`
				: A extends '' ? '<' : SubtractDigits<A, '0', Borrow, Zeros, Difference>
			: '<';

type DifferenceOf<A, B> =
	SubtractDigits<A, B> extends infer Difference
		? Difference extends '<' ? `-${SubtractDigits<B, A>}` : Difference
		: never;

export type Negate<N> = N extends '0' ? '0' : N extends `-${infer Digits}` ? Digits : `-${N & string}`;

/** The first digits show that both are numbers, so the common case needs no other check. */
export type AddNatural<A, B> =
	A extends `${infer DigitA extends Digit}${infer RestA}`
		? B extends `${infer DigitB extends Digit}${infer RestB}`
			? AddDigits<RestA, RestB, SumCarry[0][DigitA][DigitB], SumDigit[0][DigitA][DigitB]>
			: 'not natural'
		: 'not natural';

export type SubtractNatural<A, B> =
	[A, B] extends [`${Digit}${string}`, `${Digit}${string}`]
		? SubtractDigits<A, B> extends infer Difference ? Difference extends '<' ? `-${SubtractDigits<B, A>}` : Difference : never
		: 'not natural';

export type CompareNatural<A, B> =
	A extends `${infer DigitA extends Digit}${infer RestA}`
		? B extends `${infer DigitB extends Digit}${infer RestB}`
			? CompareDigits<RestA, RestB, CompareDigit['='][DigitA][DigitB]>
			: 'not natural'
		: 'not natural';

export type Add<A, B> =
	A extends `-${infer DigitsA}`
		? B extends `-${infer DigitsB}` ? `-${AddDigits<DigitsA, DigitsB>}` : DifferenceOf<B, DigitsA>
		: B extends `-${infer DigitsB}` ? DifferenceOf<A, DigitsB> : AddDigits<A, B>;

export type Subtract<A, B> =
	A extends `-${infer DigitsA}`
		? B extends `-${infer DigitsB}` ? DifferenceOf<DigitsB, DigitsA> : `-${AddDigits<DigitsA, B>}`
		: B extends `-${infer DigitsB}` ? AddDigits<A, DigitsB> : DifferenceOf<A, B>;

/** Compares from the lowest digit up, so the last difference it sees is the one that counts. */
type CompareDigits<A, B, SoFar extends '<' | '=' | '>' = '='> =
	[A, B] extends [`${infer DigitA extends Digit}${infer RestA}`, `${infer DigitB extends Digit}${infer RestB}`]
		? CompareDigits<RestA, RestB, CompareDigit[SoFar][DigitA][DigitB]>
		: A extends '' ? B extends '' ? SoFar : '<' : '>';

export type Compare<A, B> =
	A extends `-${infer DigitsA}`
		? B extends `-${infer DigitsB}` ? CompareDigits<DigitsB, DigitsA> : '<'
		: B extends `-${string}` ? '>' : CompareDigits<A, B>;

type MultiplyDigit<A, By extends Digit, Carry extends keyof ProductDigits = '0', Product extends string = ''> =
	A extends `${infer First extends Digit}${infer Rest}`
		? ProductDigits[Carry][First][By] extends `${infer Low}${infer High extends keyof ProductDigits}`
			? MultiplyDigit<Rest, By, High, `${Product}${Low}`>
			: never
		: Carry extends '0' ? Product : `${Product}${Carry}`;

type MultiplyDigits<A, B, Shift extends string = '', Total extends string = '0'> =
	B extends `${infer First extends Digit}${infer Rest}`
		? First extends '0'
			? MultiplyDigits<A, Rest, `${Shift}0`, Total>
			: MultiplyDigits<A, Rest, `${Shift}0`, Total extends '0' ? `${Shift}${MultiplyDigit<A, First>}` : AddDigits<Total, `${Shift}${MultiplyDigit<A, First>}`>>
		: Total;

export type Multiply<A, B> =
	A extends '0' ? '0'
		: B extends '0' ? '0'
		: A extends `-${infer DigitsA}`
			? B extends `-${infer DigitsB}` ? MultiplyDigits<DigitsA, DigitsB> : `-${MultiplyDigits<DigitsA, B>}`
			: B extends `-${infer DigitsB}` ? `-${MultiplyDigits<A, DigitsB>}` : MultiplyDigits<A, B>;

/** How many times B goes into A, which is less than 10, and what is left. */
type DivideDigit<A, B, Quotient extends Digit = '0'> =
	SubtractDigits<A, B> extends infer Left
		? Left extends '<' ? [Quotient, A] : DivideDigit<Left, B, NextDigit[Quotient]>
		: never;

/** Long division, which takes the digits of the dividend from the highest down. */
type DivideDigits<Digits, B, Quotient extends string = '', Remainder extends string = '0'> =
	Digits extends `${infer First}${infer Rest}`
		? DivideDigit<Remainder extends '0' ? First : `${First}${Remainder}`, B> extends [infer Result extends string, infer Left extends string]
			? DivideDigits<Rest, B, `${Result}${Quotient}` extends '0' ? '' : `${Result}${Quotient}`, Left>
			: never
		: [Quotient extends '' ? '0' : Quotient, Remainder];

export type TrimZeros<Digits> = Digits extends `${infer Lower}0` ? Lower extends '' ? '0' : TrimZeros<Lower> : Digits;

/** Zeros at the end of the divisor only move digits to the remainder, so dividing by 1000 needs no division. */
type DivideNatural<A, B, Moved extends string = ''> =
	B extends '1' ? [A, Moved extends '' ? '0' : TrimZeros<Moved>]
		: [A, B] extends [`${infer First}${infer RestA}`, `0${infer RestB}`]
			? RestA extends '' ? ['0', TrimZeros<`${Moved}${First}`>] : DivideNatural<RestA, RestB, `${Moved}${First}`>
			: DivideDigits<Reverse<A>, B> extends [infer Quotient, infer Left extends string] ? [Quotient, TrimZeros<`${Moved}${Left}`>] : never;

/** The quotient and the remainder. Lua rounds the quotient down, not towards zero. */
type DivideBoth<A, B> =
	A extends `-${infer DigitsA}`
		? B extends `-${infer DigitsB}`
			? DivideNatural<DigitsA, DigitsB> extends [infer Quotient, infer Left] ? [Quotient, Negate<Left>] : never
			: DivideNatural<DigitsA, B> extends [infer Quotient, infer Left]
				? Left extends '0' ? [Negate<Quotient>, '0'] : [Negate<AddOne<Quotient>>, Subtract<B, Left>]
				: never
		: B extends `-${infer DigitsB}`
			? DivideNatural<A, DigitsB> extends [infer Quotient, infer Left]
				? Left extends '0' ? [Negate<Quotient>, '0'] : [Negate<AddOne<Quotient>>, Subtract<Left, DigitsB>]
				: never
			: DivideNatural<A, B>;

type QuotientOf<Both> = Both extends [infer Quotient, unknown] ? Quotient : never;
type RemainderOf<Both> = Both extends [unknown, infer Remainder] ? Remainder : never;

export type Divide<A, B> =
	B extends '0' ? '!attempt to perform \'n//0\''
		: QuotientOf<DivideBoth<A, B>>;

export type Modulo<A, B> =
	B extends '0' ? '!attempt to perform \'n%%0\''
		: A extends `${infer First extends Digit}${string}`
			? B extends '2' ? Parity[First] : RemainderOf<DivideBoth<A, B>>
			: RemainderOf<DivideBoth<A, B>>;
