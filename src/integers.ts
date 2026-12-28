/**
 * Integers of any size, in base 100 and written lowest digit first: 7 is '7', 12 is 'C' and 1234 is 'YC'. Most numbers
 * in a program are a single digit this way, so most arithmetic is one step in a table. A table gives `string` for what
 * is not in it, which is how the long way is found without a check in front.
 */
import type {
	Complement,
	Difference,
	Digit,
	Division,
	DivisionOfHundreds,
	FromDecimal,
	NextDigit,
	Order,
	PreviousDigit,
	Product,
	Sum,
	ToDecimal,
	ToPaddedDecimal,
} from './tables.ts';

export type Reverse<S, Result extends string = ''> = S extends `${infer Char}${infer Rest}` ? Reverse<Rest, `${Char}${Result}`> : Result;

type LongToText<N, Result extends string = ''> =
	N extends `${infer First}${infer Rest}`
		? Rest extends '' ? `${ToDecimal[First]}${Result}` : LongToText<Rest, `${ToPaddedDecimal[First]}${Result}`>
		: Result;

/** The usual way to write a number. */
export type ToText<N> =
	ToDecimal[N & string] extends infer Decimal extends string
		? string extends Decimal ? N extends `-${infer Digits}` ? `-${LongToText<Digits>}` : LongToText<N> : Decimal
		: never;

export type TrimZeros<Digits> = Digits extends `${infer Lower}0` ? Lower extends '' ? '0' : TrimZeros<Lower> : Digits;

/** Takes decimal digits lowest first, two at a time. */
type FromPairs<S, Result extends string = ''> =
	S extends `${infer Low}${infer High}${infer Rest}`
		? High extends '' ? `${Result}${FromDecimal[Low]}` : FromPairs<Rest, `${Result}${FromDecimal[`${High}${Low}`]}`>
		: S extends '' ? Result : `${Result}${FromDecimal[S & string]}`;

/** From decimal digits in the usual order, which may start with zeros. */
export type FromText<S> =
	FromDecimal[S & string] extends infer Digit
		? string extends Digit ? TrimZeros<FromPairs<Reverse<S>>> : Digit
		: never;

/** N + 1 for N that is not negative. */
export type Increment<N> =
	NextDigit[N & string] extends infer Next extends string
		? string extends Next
			? N extends `${infer First}${infer Rest}`
				? NextDigit[First] extends '01' ? `0${Increment<Rest>}` : `${NextDigit[First]}${Rest}`
				: '1'
			: Next
		: never;

export type AddOne<N> = N extends `-${string}` ? Add<N, '1'> : Increment<N>;

export type SubtractOne<N> =
	PreviousDigit[N & string] extends infer Previous ? string extends Previous ? Add<N, '-1'> : Previous : never;

/** The carry goes to the rest of A, before its next digit is taken. */
type AddDigits<A, B, Total extends string = ''> =
	A extends `${infer DigitA}${infer RestA}`
		? B extends `${infer DigitB}${infer RestB}`
			? Sum[DigitA][DigitB] extends `${infer Digit}${infer Carry}`
				? AddDigits<Carry extends '' ? RestA : Increment<RestA>, RestB, `${Total}${Digit}`>
				: never
			: `${Total}${A}`
		: `${Total}${B & string}`;

/** A - B where neither is negative, or `<` when the answer would be. The borrow goes to the rest of B. */
type SubtractDigits<A, B, Total extends string = ''> =
	B extends `${infer DigitB}${infer RestB}`
		? A extends `${infer DigitA}${infer RestA}`
			? Difference[DigitA][DigitB] extends infer Digit extends string
				? string extends Digit
					? SubtractDigits<RestA, Increment<RestB>, `${Total}${Complement[Difference[DigitB][DigitA]]}`>
					: SubtractDigits<RestA, RestB, `${Total}${Digit}`>
				: never
			: '<'
		: A extends '' ? TrimZeros<Total> : `${Total}${A & string}`;

type DifferenceOf<A, B> =
	SubtractDigits<A, B> extends infer Result
		? Result extends '<' ? `-${SubtractDigits<B, A>}` : Result
		: never;

export type Negate<N> = N extends '0' ? '0' : N extends `-${infer Digits}` ? Digits : `-${N & string}`;

export type Add<A, B> =
	Sum[A & string][B & string] extends infer Total
		? string extends Total ? AddLong<A, B> : Total
		: never;

export type AddLong<A, B> =
	A extends `-${infer DigitsA}`
		? B extends `-${infer DigitsB}` ? `-${AddDigits<DigitsA, DigitsB>}` : DifferenceOf<B, DigitsA>
		: B extends `-${infer DigitsB}` ? DifferenceOf<A, DigitsB> : AddDigits<A, B>;

export type Subtract<A, B> =
	Difference[A & string][B & string] extends infer Total
		? string extends Total ? SubtractLong<A, B> : Total
		: never;

export type SubtractLong<A, B> =
	A extends `-${infer DigitsA}`
		? B extends `-${infer DigitsB}` ? DifferenceOf<DigitsB, DigitsA> : `-${AddDigits<DigitsA, B>}`
		: B extends `-${infer DigitsB}` ? AddDigits<A, DigitsB> : DifferenceOf<A, B>;

/** Compares from the lowest digit up, so the last difference it sees is the one that counts. */
type CompareDigits<A, B, SoFar = '='> =
	A extends `${infer DigitA}${infer RestA}`
		? B extends `${infer DigitB}${infer RestB}`
			? CompareDigits<RestA, RestB, DigitA extends DigitB ? SoFar : Order extends `${string}<${DigitA}>${string}<${DigitB}>${string}` ? '<' : '>'>
			: '>'
		: B extends '' ? SoFar : '<';

export type Compare<A, B> =
	A extends B ? '='
		: A extends `-${infer DigitsA}`
			? B extends `-${infer DigitsB}` ? CompareDigits<DigitsB, DigitsA> : '<'
			: B extends `-${string}` ? '>' : CompareDigits<A, B>;

type MultiplyDigit<A, By extends string, Carry extends string = '0', Total extends string = ''> =
	A extends `${infer First}${infer Rest}`
		? Product[First][By] extends `${infer Low}${infer High}`
			? Sum[Low][Carry] extends `${infer Digit}${infer More}`
				? MultiplyDigit<Rest, By, More extends '' ? High extends '' ? '0' : High : High extends '' ? '1' : NextDigit[High], `${Total}${Digit}`>
				: never
			: never
		: Carry extends '0' ? Total : `${Total}${Carry}`;

/**
 * For two digits on each side the outside products do not overlap. Put the low and high products
 * side by side, then add the two cross products one place up. A missing high product means that
 * at least one input has more than two digits.
 */
type MultiplyNatural<A, B> =
	B extends Digit ? MultiplyDigit<A, B>
		: A extends Digit ? MultiplyDigit<B, A>
		: [A, B] extends [`${infer LowA}${infer HighA}`, `${infer LowB}${infer HighB}`]
			? Product[HighA][HighB] extends infer High extends string
				? string extends High ? MultiplyDigits<A, B>
					: Product[LowA][LowB] extends `${infer Low}${infer Carry}`
						? `${Low}${AddDigits<`${Carry extends '' ? '0' : Carry}${High}`, AddDigits<Product[LowA][HighB], Product[HighA][LowB]>>}`
						: never
				: never
			: never;

type MultiplyDigits<A, B, Shift extends string = '', Total = ''> =
	B extends `${infer First}${infer Rest}`
		? First extends '0'
			? MultiplyDigits<A, Rest, `${Shift}0`, Total>
			: MultiplyDigits<A, Rest, `${Shift}0`, Total extends '' ? `${Shift}${MultiplyDigit<A, First>}` : AddDigits<Total, `${Shift}${MultiplyDigit<A, First>}`>>
		: Total;

export type Multiply<A, B> =
	Product[A & string][B & string] extends infer Total
		? string extends Total ? MultiplyLong<A, B> : Total
		: never;

export type MultiplyLong<A, B> =
	A extends '0' ? '0'
		: B extends '0' ? '0'
		: A extends `-${infer DigitsA}`
			? B extends `-${infer DigitsB}` ? MultiplyNatural<DigitsA, DigitsB> : `-${MultiplyNatural<DigitsA, B> & string}`
			: B extends `-${infer DigitsB}` ? `-${MultiplyNatural<A, DigitsB> & string}` : MultiplyNatural<A, B>;

/** Divides `High * 100 + Low`, where High is less than the divisor. What is left of the hundreds is added to Low. */
type DivideTwoDigits<High extends string, Low extends string, B extends string, Quotient extends string = '0'> =
	High extends '0' | ''
		? Division[Low][B] extends infer Both
			? string extends Both ? [Quotient, Low] : Both extends `${infer Digit}${infer Left}` ? [Sum[Quotient][Digit], Left] : never
			: never
		: DivisionOfHundreds[High][B] extends `${infer Digit}${infer Left}`
			? Sum[Left][Low] extends `${infer Low2}${infer High2}` ? DivideTwoDigits<High2, Low2, B, Sum[Quotient][Digit]> : never
			: never;

/**
 * Divide the high digits first so numbers with a common prefix share the cached quotient and remainder.
 * Switch to tail recursion for longer dividends to keep the instantiation depth bounded.
 */
type DivideByDigit<A, B extends string> =
	A extends `${infer Low}${infer Rest}`
		? Rest extends '' ? DivideTwoDigits<'0', Low, B>
			: Rest extends `${string}${string}${string}${string}${infer _}` ? DivideReversed<Reverse<A>, B>
			: DivideByDigit<Rest, B> extends [infer High extends string, infer Carry extends string]
				? DivideTwoDigits<Carry, Low, B> extends [infer Digit extends string, infer Left]
					? [High extends '0' ? Digit : `${Digit}${High}`, Left]
					: never
				: never
		: ['0', '0'];

/** Takes the digits of the dividend from the highest down. */
type DivideReversed<Digits, B extends string, Quotient extends string = '', Remainder extends string = '0'> =
	Digits extends `${infer First}${infer Rest}`
		? DivideTwoDigits<Remainder, First, B> extends [infer Digit extends string, infer Left extends string]
			? DivideReversed<Rest, B, `${Digit}${Quotient}`, Left>
			: never
		: [TrimZeros<Quotient>, Remainder];

/** The divisor times 64, 32, 16, 8, 4, 2 and 1, together with those numbers. */
type Multiples<B, Values = ['1', '2', '4', '8', 'G', 'W', 'Å'], Result = []> =
	Values extends [infer Value, ...infer Rest] ? Multiples<AddDigits<B, B>, Rest, [B, Value, Result]> : Result;

/** How many times the divisor goes into A, which is less than 100, and what is left. */
type DivideOnce<A, List, Quotient extends string = '0'> =
	List extends [infer Multiple, infer Value extends string, infer Rest]
		? SubtractDigits<A, Multiple> extends infer Left
			? Left extends '<' ? DivideOnce<A, Rest, Quotient> : DivideOnce<Left, Rest, Sum[Quotient][Value]>
			: never
		: [Quotient, A];

type DivideByLong<Digits, List, Quotient extends string = '', Remainder extends string = '0'> =
	Digits extends `${infer First}${infer Rest}`
		? DivideOnce<Remainder extends '0' ? First : `${First}${Remainder}`, List> extends [infer Digit extends string, infer Left extends string]
			? DivideByLong<Rest, List, `${Digit}${Quotient}`, Left>
			: never
		: [TrimZeros<Quotient>, Remainder];

/** Zeros at the end of the divisor only move digits to the remainder. */
type DivideNatural<A, B, Moved extends string = ''> =
	B extends '1' ? [A, Moved extends '' ? '0' : TrimZeros<Moved>]
		: [A, B] extends [`${infer First}${infer RestA}`, `0${infer RestB}`]
			? RestA extends '' ? ['0', TrimZeros<`${Moved}${First}`>] : DivideNatural<RestA, RestB, `${Moved}${First}`>
			: (B extends `${infer Digit}${infer More}` ? More extends '' ? DivideByDigit<A, Digit> : DivideByLong<Reverse<A>, Multiples<B>> : never) extends [infer Quotient, infer Left extends string]
				? [Quotient, TrimZeros<`${Moved}${Left}`>]
				: never;

/** The quotient and the remainder. Lua rounds the quotient down, not towards zero. */
type DivideBoth<A, B> =
	A extends `-${infer DigitsA}`
		? B extends `-${infer DigitsB}`
			? DivideNatural<DigitsA, DigitsB> extends [infer Quotient, infer Left] ? [Quotient, Negate<Left>] : never
			: DivideNatural<DigitsA, B> extends [infer Quotient, infer Left]
				? Left extends '0' ? [Negate<Quotient>, '0'] : [Negate<Increment<Quotient>>, Subtract<B, Left>]
				: never
		: B extends `-${infer DigitsB}`
			? DivideNatural<A, DigitsB> extends [infer Quotient, infer Left]
				? Left extends '0' ? [Negate<Quotient>, '0'] : [Negate<Increment<Quotient>>, Subtract<Left, DigitsB>]
				: never
			: DivideNatural<A, B>;

export type Divide<A, B> =
	Division[A & string][B & string] extends infer Both
		? string extends Both ? DivideLong<A, B> : Both extends `${infer Quotient}${string}` ? Quotient : never
		: never;

type First<Both> = Both extends [infer Quotient, unknown] ? Quotient : never;
type Last<Both> = Both extends [unknown, infer Left] ? Left : never;

/** The table has every single digit that is not lower than the one it is divided by. */
export type DivideLong<A, B> =
	B extends Digit
		? B extends '0' ? '!attempt to perform \'n//0\''
			: A extends Digit ? '0'
			: A extends `-${string}` ? First<DivideBoth<A, B>>
			: B extends '1' ? A
			: First<DivideByDigit<A, B>>
		: A extends `-${string}` ? First<DivideBoth<A, B>>
		: B extends `0${infer RestB}` ? A extends `${string}${infer RestA}` ? RestA extends '' ? '0' : Divide<RestA, RestB> : never
		: First<DivideBoth<A, B>>;

export type Modulo<A, B> =
	Division[A & string][B & string] extends infer Both
		? string extends Both ? ModuloLong<A, B> : Both extends `${string}${infer Left}` ? Left : never
		: never;

export type ModuloLong<A, B> =
	B extends Digit
		? B extends '0' ? '!attempt to perform \'n%%0\''
			: A extends Digit ? A
			: A extends `-${string}` ? Last<DivideBoth<A, B>>
			: Last<DivideByDigit<A, B>>
		: Last<DivideBoth<A, B>>;
