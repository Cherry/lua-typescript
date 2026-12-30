/**
 * Integers of any size, in base 100 and written lowest digit first: 7 is '7', 12 is 'C' and 1234 is 'YC'. Most numbers
 * in a program are a single digit this way, so most arithmetic is one step in a table. A table gives `string` for what
 * is not in it, which is how the long way is found without a check in front.
 */
import type { FloatArithmetic } from './floats.ts';
import type { Glue } from './strings.ts';
import type {
	Complement,
	Difference,
	Digit,
	Division,
	DivisionOfHundreds,
	FromDecimal,
	HighTen,
	LowTen,
	NextDigit,
	NextSigned,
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
	N extends '0' ? '0'
		: ToDecimal[N & string] extends infer Decimal extends string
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
	S extends '0' ? '0'
		: FromDecimal[S & string] extends infer Digit
			? string extends Digit ? TrimZeros<FromPairs<Reverse<S>>> : Digit
			: never;

/** N + 1 for N that is not negative. */
export type Increment<N> =
	N extends '0' ? '1'
		: NextDigit[N & string] extends infer Next extends string
			? string extends Next
				? N extends `${infer First}${infer Rest}`
					? NextDigit[First] extends '01' ? `0${Increment<Rest>}` : `${NextDigit[First]}${Rest}`
					: '1'
				: Next
			: never;

export type AddOne<N> =
	N extends '0' ? '1'
		: NextSigned[N & string] extends infer Next extends string
			? string extends Next
				? N extends `.${string}` ? FloatArithmetic<'+', N, '.1_0'>
					: N extends `-${string}` ? Add<N, '1'> : Increment<N>
				: Next
			: never;

export type SubtractOne<N> =
	N extends '1' ? '0'
		: PreviousDigit[N & string] extends infer Previous ? string extends Previous ? Add<N, '-1'> : Previous : never;

/** The carry goes to the rest of A, before its next digit is taken. */
type AddDigits<A, B, Total extends string = ''> =
	A extends `${infer DigitA}${infer RestA}`
		? B extends `${infer DigitB}${infer RestB}`
			? Sum[DigitB] extends `${string}|${DigitA}:${infer Digit}${infer Carry}|${string}`
				? RestA extends ''
					? `${Total}${Digit}${Carry extends '' ? RestB : Increment<RestB>}`
					: RestB extends ''
						? `${Total}${Digit}${Carry extends '' ? RestA : Increment<RestA>}`
						: Sum[RestB] extends `${string}|${RestA}:${infer High}|${string}`
							? Carry extends '' ? `${Total}${Digit}${High}` : `${Total}${Digit}${Increment<High>}`
							: AddDigits<Carry extends '' ? RestA : Increment<RestA>, RestB, `${Total}${Digit}`>
				: never
			: `${Total}${A}`
		: `${Total}${B & string}`;

/** A - B where neither is negative, or `<` when the answer would be. The borrow goes to the rest of B. */
type SubtractDigits<A, B, Total extends string = ''> =
	B extends `${infer DigitB}${infer RestB}`
		? A extends `${infer DigitA}${infer RestA}`
			? Difference[DigitB] extends `${string}|${DigitA}:${infer Digit}|${string}`
				? Digit extends `-${infer Missing}`
					? SubtractDigits<RestA, Increment<RestB>, `${Total}${Complement[Missing]}`>
					: SubtractDigits<RestA, RestB, `${Total}${Digit}`>
				: never
			: '<'
		: A extends '' ? TrimZeros<Total> : `${Total}${A & string}`;

type DifferenceLong<A, B> =
	SubtractDigits<A, B> extends infer Result
		? Result extends '<' ? Glue<'-', SubtractDigits<B, A>> : Result
		: never;

/** Fast path for 1- or 2-digit natural numbers, avoiding recursion, TrimZeros, and double subtraction. */
type DifferenceOf<A, B> =
	A extends `${infer LowA}${infer RestA}`
		? B extends `${infer LowB}${infer RestB}`
			? Difference[RestB extends '' ? '0' : RestB] extends `${string}|${RestA extends '' ? '0' : RestA}:${infer High}|${string}`
				? High extends `-${infer Negative}` ? `-${Borrowed<LowB, LowA, Negative>}`
					: High extends '0' ? Difference[LowB] extends `${string}|${LowA}:${infer Low}|${string}` ? Low : never
					: Borrowed<LowA, LowB, High>
				: DifferenceLong<A, B>
			: never
		: never;

/** The digits of a positive difference, where the low ones can borrow from `High`. */
type Borrowed<LowA extends string, LowB extends string, High extends string> =
	Difference[LowB] extends `${string}|${LowA}:${infer Low}|${string}`
		? Low extends `-${infer Missing}`
			? PreviousDigit[High] extends infer Rest extends string
				? Rest extends '0' ? Complement[Missing] : `${Complement[Missing]}${Rest}`
				: never
			: `${Low}${High}`
		: never;

export type Negate<N> = N extends '0' ? '0' : N extends `-${infer Digits}` ? Digits : `-${N & string}`;

/*
 * The compiler works out as much as it can of every type that is written down, even when nothing uses it. It stops at the
 * first question about a parameter, so asking whether that is zero here saves a lot of work for all of the types that
 * calculate something.
 */
export type Add<A, B> =
	A extends '0' ? B
		: B extends '0' ? A
		: Sum[B & string] extends `${string}|${A & string}:${infer Total}|${string}` ? Total : AddLong<A, B>;

export type AddLong<A, B> =
	A extends '0' ? B
		: B extends '0' ? A
		: A extends `-${string}`
			? A extends `-${infer DigitsA}`
				? B extends `-${string}`
					? B extends `-${infer DigitsB}` ? Glue<'-', AddDigits<DigitsA, DigitsB>> : never
					: DifferenceOf<B, DigitsA>
				: never
			: B extends `-${string}`
				? B extends `-${infer DigitsB}` ? DifferenceOf<A, DigitsB> : never
				: AddDigits<A, B>;

export type Subtract<A, B> =
	A extends '0' ? Negate<B>
		: B extends '0' ? A
		: A extends B ? '0'
		: Difference[B & string] extends `${string}|${A & string}:${infer Total}|${string}` ? Total : SubtractLong<A, B>;

export type SubtractLong<A, B> =
	A extends '0' ? Negate<B>
		: B extends '0' ? A
		: A extends `-${string}`
			? A extends `-${infer DigitsA}`
				? B extends `-${string}`
					? B extends `-${infer DigitsB}` ? DifferenceOf<DigitsB, DigitsA> : never
					: Glue<'-', AddDigits<DigitsA, B>>
				: never
			: B extends `-${string}`
				? B extends `-${infer DigitsB}` ? AddDigits<A, DigitsB> : never
				: DifferenceOf<A, B>;

type CompareDigit<A extends string, B extends string, Same = '='> =
	A extends B ? Same : Difference[B] extends `${string}|${A}:-${string}|${string}` ? '<' : '>';

/** Compares from the lowest digit up, with a direct path for 1- and 2-digit numbers. */
type CompareDigits<A, B, SoFar = '='> =
	A extends `${infer DigitA}${infer RestA}`
		? B extends `${infer DigitB}${infer RestB}`
			? RestA extends ''
				? RestB extends '' ? CompareDigit<DigitA, DigitB, SoFar> : '<'
				: RestB extends '' ? '>'
				: RestA extends RestB ? CompareDigit<DigitA, DigitB, SoFar>
				: Difference[RestB] extends `${string}|${RestA}:${infer High}|${string}` ? High extends `-${string}` ? '<' : '>'
				: CompareDigits<RestA, RestB, CompareDigit<DigitA, DigitB, SoFar>>
			: '>'
		: B extends '' ? SoFar : '<';

export type Compare<A, B> =
	A extends B ? '='
		: A extends `-${string}`
			? B extends `-${string}`
				? A extends `-${infer DigitsA}` ? B extends `-${infer DigitsB}` ? CompareDigits<DigitsB, DigitsA> : never : never
				: '<'
			: B extends `-${string}` ? '>' : CompareDigits<A, B>;

type SumOf<A extends string, B extends string> = Sum[B] extends `${string}|${A}:${infer Total}|${string}` ? Total : never;

type ProductOf<A extends string, B extends string> = Product[B] extends `${string}|${A}:${infer Total}|${string}` ? Total : never;

type MultiplyDigit<A, By extends string> =
	By extends '1' ? A & string
		: A extends `${infer Low}${infer High}`
			? High extends '' ? ProductOf<Low, By>
				: Low extends '0'
					? Product[By] extends `${string}|${High}:${infer Upper}|${string}` ? `0${Upper}` : `0${MultiplyDigitLong<High, By>}`
					: Product[By] extends `${string}|${High}:${infer Upper}|${string}`
						? Product[By] extends `${string}|${Low}:${infer Digit}${infer Carry}|${string}`
							? `${Digit}${Carry extends '' ? Upper : Carry extends '1' ? Increment<Upper> : AddDigits<Upper, Carry>}`
							: never
						: MultiplyDigitLong<A, By>
			: never;

type MultiplyDigitLong<A, By extends string, Carry extends string = '0', Total extends string = ''> =
	A extends `${infer First}${infer Rest}`
		? Product[By] extends `${string}|${First}:${infer Low}${infer High}|${string}`
			? Sum[Carry] extends `${string}|${Low}:${infer Digit}${infer More}|${string}`
				? MultiplyDigitLong<Rest, By, More extends '' ? High extends '' ? '0' : High : High extends '' ? '1' : NextDigit[High], `${Total}${Digit}`>
				: never
			: never
		: Carry extends '0' ? Total : `${Total}${Carry}`;

/** Adds three single base-100 digits, giving 1 or 2 digits (carry is 0, 1 or 2). */
type AddThree<A extends string, B extends string, C extends string> =
	Sum[B] extends `${string}|${A}:${infer D1}${infer C1}|${string}`
		? Sum[C] extends `${string}|${D1}:${infer D2}${infer C2}|${string}`
			? C1 extends '' ? `${D2}${C2}`
				: C2 extends '' ? `${D2}1` : `${D2}2`
			: never
		: never;

/** Combines `H + Q + K` where `H = H0 + 100*H1` (<= 9801), `Q = Q0 + 100*Q1` (<= 198) and `K` is `''` or `'1'`. */
type CombineHigh<H0 extends string, H1 extends string, Q0 extends string, Q1 extends string> =
	Sum[Q0] extends `${string}|${H0}:${infer D2}${infer K2}|${string}`
		? H1 extends ''
			? Q1 extends '' ? `${D2}${K2}` : K2 extends '' ? `${D2}${Q1}` : `${D2}${NextDigit[Q1]}`
			: Q1 extends ''
				? K2 extends '' ? `${D2}${H1}` : `${D2}${NextDigit[H1]}`
				: K2 extends '' ? `${D2}${NextDigit[H1]}` : `${D2}${SumOf<H1, '2'>}`
		: never;

export type Double<A> =
	A extends `-${string}` ? A extends `-${infer Digits}` ? `-${DoubleNatural<Digits>}` : never : DoubleNatural<A>;

type DoubleNatural<A> =
	A extends `${infer Low}${infer High}`
		? High extends '' ? SumOf<Low, Low>
			: Sum[Low] extends `${string}|${Low}:${infer D0}${infer C0}|${string}`
				? Sum[High] extends `${string}|${High}:${infer Up}|${string}` ? `${D0}${C0 extends '' ? Up : Increment<Up>}` : MultiplyDigitLong<A, '2'>
				: never
		: never;

/** Adds a single cross-product high digit and carry into `H = H0 + 100*H1`. */
type AddHigh<H0 extends string, H1 extends string, X extends string, K1 extends string> =
	(K1 extends '' ? SumOf<H0, X> : AddThree<H0, X, K1>) extends `${infer D2}${infer K2}`
		? H1 extends '' ? `${D2}${K2}` : K2 extends '' ? `${D2}${H1}` : `${D2}${NextDigit[H1]}`
		: never;

/** Multiplies two 2-digit natural numbers directly using single-digit table lookups. */
type MulTwo<LowA extends string, HighA extends string, LowB extends string, HighB extends string, H extends string> =
	Product[LowB] extends `${string}|${LowA}:${infer L}${infer C0}|${string}`
		? Product[HighB] extends `${string}|${LowA}:${infer P0}${infer P1}|${string}`
			? Product[LowB] extends `${string}|${HighA}:${infer Q0}${infer Q1}|${string}`
				? (C0 extends '' ? SumOf<P0, Q0> : AddThree<P0, Q0, C0>) extends `${infer D1}${infer K1}`
					? H extends `${infer H0}${infer H1}`
						? P1 extends ''
							? Q1 extends ''
								? K1 extends '' ? `${L}${D1}${H}` : `${L}${D1}${CombineHigh<H0, H1, K1, ''>}`
								: `${L}${D1}${AddHigh<H0, H1, Q1, K1>}`
							: Q1 extends '' ? `${L}${D1}${AddHigh<H0, H1, P1, K1>}`
							: (K1 extends '' ? SumOf<P1, Q1> : AddThree<P1, Q1, K1>) extends `${infer R0}${infer R1}`
								? `${L}${D1}${CombineHigh<H0, H1, R0, R1>}`
								: never
						: never
					: never
				: never
			: never
		: never;

/**
 * For two digits on each side the outside products do not overlap. Add the cross products and
 * high product directly using single-digit table lookups without invoking `AddDigits`.
 */
type MultiplyNatural<A, B> =
	A extends '2' ? DoubleNatural<B>
		: A extends `${infer LowA}${infer HighA}`
			? B extends `${infer LowB}${infer HighB}`
				? HighA extends ''
					? HighB extends '' ? ProductOf<LowA, LowB> : MultiplyDigit<B, LowA>
					: HighB extends '' ? MultiplyDigit<A, LowB>
					: Product[HighB] extends `${string}|${HighA}:${infer H}|${string}`
						? LowA extends '0' ? LowB extends '0' ? `00${H}` : `0${MultiplyDigit<B, HighA>}`
							: LowB extends '0' ? `0${MultiplyDigit<A, HighB>}`
							: MulTwo<LowA, HighA, LowB, HighB, H>
						: MultiplyStrip<A, B>
				: never
			: never;

/** Strip trailing base-100 zeros tail-recursively for 3+ digit numbers (such as fixed-point 100^20). */
type MultiplyStrip<A, B, Zeros extends string = ''> =
	A extends '1' ? `${Zeros}${B & string}`
		: B extends '1' ? `${Zeros}${A & string}`
		: A extends `00000${infer RestA}` ? MultiplyStrip<RestA, B, `${Zeros}00000`>
		: B extends `00000${infer RestB}` ? MultiplyStrip<A, RestB, `${Zeros}00000`>
		: A extends `0${infer RestA}` ? MultiplyStrip<RestA, B, `${Zeros}0`>
		: B extends `0${infer RestB}` ? MultiplyStrip<A, RestB, `${Zeros}0`>
		: Zeros extends '' ? MultiplyDigits<A, B> : Glue<Zeros, MultiplyNatural<A, B>>;

/** The lowest digit of the total is done after each digit of B. */
type MultiplyDigits<A, B, Done extends string = '', Total extends string = ''> =
	B extends `${infer First}${infer Rest}`
		? (First extends '0' ? Total : Total extends '' ? MultiplyDigit<A, First> : AddDigits<Total, MultiplyDigit<A, First>>) extends infer Sum extends string
			? Sum extends `${infer Low}${infer High}` ? MultiplyDigits<A, Rest, `${Done}${Low}`, High> : MultiplyDigits<A, Rest, `${Done}0`>
			: never
		: `${Done}${Total}`;

/** Fast squaring for `x * x`, halving operand evaluation, sign checks, and cross-product lookups. */
export type SquareLong<A> =
	A extends '0' ? '0'
		: A extends `-${string}` ? A extends `-${infer Digits}` ? SquareNatural<Digits> : never : SquareNatural<A>;

type SquareNatural<A> =
	A extends `${infer Low}${infer High}`
		? High extends '' ? ProductOf<Low, Low>
			: Low extends '0'
				? Product[High] extends `${string}|${High}:${infer H}|${string}` ? `00${H}` : MultiplyStrip<A, A>
				: Product[High] extends `${string}|${High}:${infer H}|${string}`
					? Product[Low] extends `${string}|${Low}:${infer L}${infer C0}|${string}`
						? Product[High] extends `${string}|${Low}:${infer X0}${infer X1}|${string}`
							? (C0 extends '' ? SumOf<X0, X0> : AddThree<X0, X0, C0>) extends `${infer D1}${infer K1}`
								? H extends `${infer H0}${infer H1}`
									? X1 extends ''
										? K1 extends '' ? `${L}${D1}${H}`
											: `${L}${D1}${CombineHigh<H0, H1, K1, ''>}`
										: (K1 extends '' ? SumOf<X1, X1> : AddThree<X1, X1, K1>) extends `${infer Q0}${infer Q1}`
											? `${L}${D1}${CombineHigh<H0, H1, Q0, Q1>}`
											: never
									: never
								: never
							: never
						: never
					: MultiplyStrip<A, A>
		: never;

export type Multiply<A, B> =
	A extends '0' ? '0'
		: B extends '0' ? '0'
		: Product[B & string] extends `${string}|${A & string}:${infer Total}|${string}` ? Total : MultiplyLong<A, B>;

export type MultiplyLong<A, B> =
	A extends '0' ? '0'
		: B extends '0' ? '0'
		: A extends `-${string}`
			? A extends `-${infer DigitsA}`
				? B extends `-${string}`
					? B extends `-${infer DigitsB}` ? MultiplyNatural<DigitsA, DigitsB> : never
					: Glue<'-', MultiplyNatural<DigitsA, B>>
				: never
			: B extends `-${string}`
				? B extends `-${infer DigitsB}` ? Glue<'-', MultiplyNatural<A, DigitsB>> : never
				: MultiplyNatural<A, B>;

/** Divides `High * 100 + Low`, where High is less than the divisor. What is left of the hundreds is added to Low. */
type DivideTwoDigits<High extends string, Low extends string, B extends string> =
	High extends '0' | ''
		? Division[B] extends `${string}|${Low}:${infer Digit}${infer Left}|${string}` ? [Digit, Left] : never
		: DivisionOfHundreds[B] extends `${string}|${High}:${infer Digit}${infer Left}|${string}`
			? Sum[Low] extends `${string}|${Left}:${infer Low2}${infer High2}|${string}`
				? High2 extends ''
					? Division[B] extends `${string}|${Low2}:${infer Digit2}${infer Left2}|${string}` ? [SumOf<Digit, Digit2>, Left2] : never
					: DivideTwoDigitsMore<High2, Low2, B, Digit>
				: never
			: never;

type DivideTwoDigitsMore<High extends string, Low extends string, B extends string, Quotient extends string> =
	High extends '0' | ''
		? Division[B] extends `${string}|${Low}:${infer Digit}${infer Left}|${string}` ? [SumOf<Quotient, Digit>, Left] : never
		: DivisionOfHundreds[B] extends `${string}|${High}:${infer Digit}${infer Left}|${string}`
			? Sum[Low] extends `${string}|${Left}:${infer Low2}${infer High2}|${string}` ? DivideTwoDigitsMore<High2, Low2, B, SumOf<Quotient, Digit>> : never
			: never;

/** Quotient of dividing a natural number by 10 in base 100. */
type DivTenQuotient<A> =
	A extends `${infer D0}${infer D1}${infer D2}`
		? D2 extends ''
			? HighTen[D1] extends '0' ? FromDecimal[`${LowTen[D1]}${HighTen[D0]}`] : `${FromDecimal[`${LowTen[D1]}${HighTen[D0]}`]}${HighTen[D1]}`
			: HighTen[D2] extends infer H2 extends string
				? string extends H2 ? First<DivideByDigitLong<A, 'A'>>
					: H2 extends '0'
						? `${FromDecimal[`${LowTen[D1]}${HighTen[D0]}`]}${FromDecimal[`${LowTen[D2]}${HighTen[D1]}`]}`
						: `${FromDecimal[`${LowTen[D1]}${HighTen[D0]}`]}${FromDecimal[`${LowTen[D2]}${HighTen[D1]}`]}${H2}`
				: never
		: HighTen[A & string];

/** Dividing by 10 in base 100 shifts decimal pairs across adjacent base-100 digits. */
type DivTen<A> =
	A extends `${infer D0}${infer D1}${infer D2}`
		? D2 extends ''
			? [HighTen[D1] extends '0' ? FromDecimal[`${LowTen[D1]}${HighTen[D0]}`] : `${FromDecimal[`${LowTen[D1]}${HighTen[D0]}`]}${HighTen[D1]}`, LowTen[D0]]
			: HighTen[D2] extends infer H2 extends string
				? string extends H2 ? DivideByDigitLong<A, 'A'>
					: [
						H2 extends '0'
							? `${FromDecimal[`${LowTen[D1]}${HighTen[D0]}`]}${FromDecimal[`${LowTen[D2]}${HighTen[D1]}`]}`
							: `${FromDecimal[`${LowTen[D1]}${HighTen[D0]}`]}${FromDecimal[`${LowTen[D2]}${HighTen[D1]}`]}${H2}`,
						LowTen[D0],
					]
				: never
		: [HighTen[A & string], LowTen[A & string]];

/**
 * Divide the high digits first so numbers with a common prefix share the cached quotient and remainder.
 * Switch to tail recursion for longer dividends to keep the instantiation depth bounded.
 */
type DivideByDigit<A, B extends string> =
	B extends 'A' ? DivTen<A> : DivideByDigitLong<A, B>;

type DivideByDigitLong<A, B extends string> =
	A extends `${infer Low}${infer Rest}`
		? Rest extends '' ? DivideTwoDigits<'0', Low, B>
			: Rest extends `${string}${string}${string}${string}${infer _}` ? DivideReversed<Reverse<A>, B>
			: DivideByDigitLong<Rest, B> extends [infer High extends string, infer Carry extends string]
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
type Multiples<B> =
	AddDigits<B, B> extends infer Two
		? AddDigits<Two, Two> extends infer Four
			? AddDigits<Four, Four> extends infer Eight ? MoreMultiples<Eight, [Four, '4', [Two, '2', [B, '1', []]]]> : never
			: never
		: never;

type MoreMultiples<Eight, Others> =
	AddDigits<Eight, Eight> extends infer Sixteen
		? AddDigits<Sixteen, Sixteen> extends infer Half ? [AddDigits<Half, Half>, 'Å', [Half, 'W', [Sixteen, 'G', [Eight, '8', Others]]]] : never
		: never;

/** How many times the divisor goes into A, which is less than 100, and what is left. */
type DivideOnce<A, List, Quotient extends string = '0'> =
	List extends [infer Multiple, infer Value extends string, infer Rest]
		? SubtractDigits<A, Multiple> extends infer Left
			? Left extends '<' ? DivideOnce<A, Rest, Quotient> : DivideOnce<Left, Rest, SumOf<Quotient, Value>>
			: never
		: [Quotient, A];

type DivideByLong<Digits, List, Quotient extends string = '', Remainder extends string = '0'> =
	Digits extends `${infer First}${infer Rest}`
		? DivideOnce<Remainder extends '0' ? First : `${First}${Remainder}`, List> extends [infer Digit extends string, infer Left extends string]
			? DivideByLong<Rest, List, `${Digit}${Quotient}`, Left>
			: never
		: [Quotient extends '' ? '0' : TrimZeros<Quotient>, Remainder];

/** The divisor does not go into fewer digits than it has, so all but one of those can start as the remainder. */
type SkipDigits<Digits, B, List, Remainder extends string = ''> =
	B extends `${string}${infer RestB}`
		? RestB extends '' ? DivideByLong<Digits, List, '', Remainder>
			: Digits extends `${infer First}${infer Rest}` ? SkipDigits<Rest, RestB, List, `${First}${Remainder}`> : ['0', Remainder]
		: never;

/** Zeros at the end of the divisor only move digits to the remainder. */
export type DivideNatural<A, B, Moved extends string = ''> =
	A extends '0' ? ['0', Moved extends '' ? '0' : TrimZeros<Moved>]
		: B extends '1' ? [A, Moved extends '' ? '0' : TrimZeros<Moved>]
		: [A, B] extends [`${infer First}${infer RestA}`, `0${infer RestB}`]
			? RestA extends '' ? ['0', TrimZeros<`${Moved}${First}`>] : DivideNatural<RestA, RestB, `${Moved}${First}`>
			: (B extends `${infer Digit}${infer More}` ? More extends '' ? DivideByDigit<A, Digit> : SkipDigits<Reverse<A>, B, Multiples<B>> : never) extends [infer Quotient, infer Left extends string]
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
	A extends '0' ? B extends '0' ? '!attempt to divide by zero' : '0'
		: B extends '1' ? A
		: Division[B & string] extends `${string}|${A & string}:${infer Quotient}${string}|${string}` ? Quotient : DivideLong<A, B>;

type First<Both> = Both extends [infer Quotient, unknown] ? Quotient : never;
type Last<Both> = Both extends [unknown, infer Left] ? Left : never;

/** Fast floor division by 100 (shifts off one base-100 digit). */
export type DivideByHundred<A> =
	A extends `-${string}`
		? A extends `-${infer Low}${infer Rest}`
			? Rest extends '' ? '-1' : Low extends '0' ? `-${Rest}` : `-${Increment<Rest>}`
			: never
		: A extends `${string}${infer Rest}` ? Rest extends '' ? '0' : Rest : never;

/** Fast floor division by 1000 (shifts off one base-100 digit and divides the rest by 10). */
export type DivideByThousand<A> =
	A extends `-${string}`
		? A extends `-${infer Low}${infer Rest}`
			? Rest extends '' ? '-1'
				: Low extends '0'
					? DivTen<Rest> extends [infer Quotient extends string, infer Left]
						? Left extends '0' ? Negate<Quotient> : `-${Increment<Quotient>}`
						: never
					: `-${Increment<DivTenQuotient<Rest>>}`
			: never
		: A extends `${string}${infer Rest}` ? Rest extends '' ? '0' : DivTenQuotient<Rest> : never;

/** The table has every single digit divided by a non-zero single digit. */
export type DivideLong<A, B> =
	A extends '0' ? B extends '0' ? '!attempt to divide by zero' : '0'
		: B extends `0${infer RestB}`
			? RestB extends '' ? '!attempt to divide by zero'
				: RestB extends '1' ? DivideByHundred<A>
				: RestB extends 'A' ? DivideByThousand<A>
				: A extends `-${infer Low}${infer RestA}` ? RestA extends '' ? '-1' : DivideNegShift<RestA, RestB, Low>
				: A extends `${string}${infer RestA}` ? RestA extends '' ? '0' : Divide<RestA, RestB> : never
			: NextDigit[B & string] extends infer NextB
				? string extends NextB ? First<DivideBoth<A, B>>
					: A extends `-${infer DigitsA}` ? DivideNegByDigit<DigitsA, B & string>
					: B extends '1' ? A
					: NextDigit[A & string] extends infer NextA
						? string extends NextA ? First<DivideByDigit<A, B & string>> : '0'
						: never
				: never;

type DivideNegByDigit<DigitsA extends string, B extends string> =
	B extends '1' ? `-${DigitsA}`
		: DivideByDigit<DigitsA, B> extends [infer Quotient extends string, infer Left]
			? Left extends '0' ? Negate<Quotient> : `-${Increment<Quotient>}`
			: never;

type DivideNegShift<RestA extends string, RestB extends string, Low extends string> =
	(NextDigit[RestB] extends infer NextB ? string extends NextB ? DivideNatural<RestA, RestB> : DivideByDigit<RestA, RestB> : never) extends [infer Quotient extends string, infer Left]
		? Low extends '0' ? Left extends '0' ? Negate<Quotient> : `-${Increment<Quotient>}` : `-${Increment<Quotient>}`
		: never;

export type Modulo<A, B> =
	A extends '0' ? B extends '0' ? '!attempt to perform \'n%0\'' : '0'
		: Division[B & string] extends `${string}|${A & string}:${infer _}${infer Left}|${string}` ? Left : ModuloLong<A, B>;

export type ModuloLong<A, B> =
	A extends '0' ? B extends '0' ? '!attempt to perform \'n%0\'' : '0'
		: B extends Digit
			? B extends '0' ? '!attempt to perform \'n%0\''
				: A extends Digit ? A
				: A extends `-${string}` ? Last<DivideBoth<A, B>>
				: Last<DivideByDigit<A, B>>
			: Last<DivideBoth<A, B>>;
