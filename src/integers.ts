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
		: string extends NextDigit[N & string] ? N extends '' ? '1' : IncrementLong<N>
		: NextDigit[N & string];

type IncrementLong<N> =
	N extends `${infer First}${infer Rest}`
		? NextDigit[First] extends '01' ? `0${Increment<Rest>}` : `${NextDigit[First]}${Rest}`
		: never;

export type AddOne<N> =
	N extends '0' ? '1'
		: string extends NextSigned[N & string]
			? N extends `.${string}` ? FloatArithmetic<'+', N, '.1_0'>
				: N extends `-${string}` ? Add<N, '1'> : IncrementLong<N>
			: NextSigned[N & string];

export type SubtractOne<N> =
	N extends '1' ? '0'
		: PreviousDigit[N & string] extends infer Previous ? string extends Previous ? Add<N, '-1'> : Previous : never;

type AddDigits<A, B, Total extends string = ''> =
	A extends `${infer DigitA}${infer RestA}`
		? B extends `${infer DigitB}${infer RestB}`
			? Sum[DigitB] extends `${string}|${DigitA}:${infer Digit}${infer Carry}|${string}` ? AddRests<RestA, RestB, Carry, `${Total}${Digit}`> : never
			: `${Total}${A}`
		: `${Total}${B & string}`;

/** What is after the first digit is one digit itself or nothing for most numbers. */
type AddRests<A extends string, B extends string, Carry, Total extends string> =
	B extends '' ? `${Total}${Carry extends '' ? A : Increment<A>}`
		: A extends '' ? `${Total}${Carry extends '' ? B : Increment<B>}`
		: Sum[B] extends `${string}|${A}:${infer High}|${string}` ? `${Total}${Carry extends '' ? High : Increment<High>}`
		: AddDigits<Carry extends '' ? A : Increment<A>, B, Total>;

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

/** What is after the first digit is one digit itself or nothing for most numbers, which takes no recursion. */
type DifferenceOf<A, B> =
	A extends `${infer LowA}${infer RestA}`
		? B extends `${infer LowB}${infer RestB}` ? DifferenceHigh<Difference[RestB], RestA, LowA, LowB, A, B> : never
		: never;

type DifferenceHigh<Row, RestA extends string, LowA extends string, LowB extends string, A, B> =
	Row extends `${string}|${RestA}:${infer High}|${string}`
		? High extends '0' ? DifferenceDigit<LowA, LowB>
			: High extends `-${infer Digit}` ? Glue<'-', Borrowed<DifferenceDigit<LowB, LowA>, Digit>>
			: Borrowed<DifferenceDigit<LowA, LowB>, High>
		: DifferenceLong<A, B>;

type DifferenceDigit<A extends string, B extends string> = Difference[B] extends `${string}|${A}:${infer Left}|${string}` ? Left : never;

/** The digits of a positive difference, where the low one can borrow from `High`. */
type Borrowed<Low, High> =
	Low extends `-${infer Missing}` ? WithoutZero<Complement[Missing], PreviousDigit[High & string]> : `${Low & string}${High & string}`;

type WithoutZero<Low extends string, High extends string> = High extends '0' ? Low : `${Low}${High}`;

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
	A extends `-${string}`
		? B extends `-${string}` ? Glue<'-', AddDigits<Negate<A>, Negate<B>>> : DifferenceOf<B, Negate<A>>
		: B extends `-${string}` ? DifferenceOf<A, Negate<B>>
		: AddDigits<A, B>;

export type Subtract<A, B> =
	A extends '0' ? Negate<B>
		: B extends '0' ? A
		: A extends B ? '0'
		: Difference[B & string] extends `${string}|${A & string}:${infer Total}|${string}` ? Total : SubtractLong<A, B>;

export type SubtractLong<A, B> =
	A extends `-${string}`
		? B extends `-${string}` ? DifferenceOf<Negate<B>, Negate<A>> : Glue<'-', AddDigits<Negate<A>, B>>
		: B extends `-${string}` ? AddDigits<A, Negate<B>>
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

type MultiplyDigit<A, By extends string> =
	By extends '1' ? A & string
		: A extends `${infer Low}${infer High}` ? MultiplyRow<Product[By], Low, High, A, By>
		: never;

type MultiplyRow<Row, Low extends string, High extends string, A, By extends string> =
	Row extends `${string}|${Low}:${infer Digit}${infer Carry}|${string}`
		? High extends '' ? `${Digit}${Carry}`
			: Row extends `${string}|${High}:${infer Up0}${infer Up1}|${string}` ? `${Digit}${AddPairs<SumOf<Up0, Carry>, Up1, ''>}`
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

/** Adds three digits, of which any can be missing. The result is less than 300. */
type AddThree<A extends string, B extends string, C extends string> =
	C extends '' ? SumOf<A, B>
		: A extends '' ? SumOf<B, C>
		: B extends '' ? SumOf<A, C>
		: AddDigit<SumOf<A, B>, Sum[C]>;

/** Adds the digit of `Row` to a sum of two digits. */
type AddDigit<Total, Row> =
	Total extends `${infer Digit}${infer High}`
		? Row extends `${string}|${Digit}:${infer Low}${infer Carry}|${string}`
			? High extends '' ? `${Low}${Carry}` : `${Low}${Carry extends '' ? High : NextDigit[High]}`
			: never
		: never;

/** Puts the second digits after the sum of the first ones, which can have a carry. */
type AddPairs<Low, HighA extends string, HighB extends string> =
	Low extends `${infer Digit}${infer Carry}` ? `${Digit}${AddThree<HighA, HighB, Carry>}` : '';

type DoubleNatural<A> =
	A extends `${infer Low}${infer High}`
		? High extends '' ? SumOf<Low, Low>
			: Sum[Low] extends `${string}|${Low}:${infer D0}${infer C0}|${string}`
				? Sum[High] extends `${string}|${High}:${infer Up}|${string}` ? `${D0}${C0 extends '' ? Up : Increment<Up>}` : MultiplyDigitLong<A, '2'>
				: never
		: never;

type MultiplyNatural<A, B> =
	A extends '2' ? DoubleNatural<B>
		: A extends `${infer LowA}${infer HighA}`
			? B extends `${infer LowB}${infer HighB}`
				? HighA extends '' ? MultiplyDigit<B, LowA>
					: HighB extends '' ? MultiplyDigit<A, LowB>
					: MultiplyTwo<Product[LowB], Product[HighB], LowA, HighA, A, B>
				: never
			: never;

/** Two digits on each side take four products. Those of the low digits and of the high digits do not overlap. */
type MultiplyTwo<RowLow, RowHigh, LowA extends string, HighA extends string, A, B> =
	RowHigh extends `${string}|${HighA}:${infer High0}${infer High1}|${string}`
		? RowHigh extends `${string}|${LowA}:${infer P0}${infer P1}|${string}` ? MultiplyLow<RowLow, LowA, HighA, P0, P1, High0, High1> : never
		: MultiplyStrip<A, B>;

type MultiplyLow<Row, LowA extends string, HighA extends string, P0 extends string, P1 extends string, High0 extends string, High1 extends string> =
	Row extends `${string}|${LowA}:${infer Low}${infer Carry}|${string}`
		? Row extends `${string}|${HighA}:${infer Q0}${infer Q1}|${string}` ? AddProducts<Low, AddThree<P0, Q0, Carry>, P1, Q1, High0, High1> : never
		: never;

/** `Middle` is the sum of everything for the second digit, which can have a carry. */
type AddProducts<Low extends string, Middle, P1 extends string, Q1 extends string, High0 extends string, High1 extends string> =
	Middle extends `${infer Digit}${infer Carry}` ? `${Low}${Digit}${AddUpper<AddThree<P1, Q1, Carry>, High0, High1>}` : never;

type AddUpper<Sum, High0 extends string, High1 extends string> =
	Sum extends `${infer Sum0}${infer Sum1}` ? AddPairs<SumOf<High0, Sum0>, High1, Sum1> : `${High0}${High1}`;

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

/** The products of the low and the high digit are the same one when both sides are, which saves a question. */
export type SquareLong<A> = SquareNatural<A extends `-${string}` ? Negate<A> : A>;

type SquareNatural<A> =
	A extends `${infer Low}${infer High}`
		? High extends '' ? MultiplyDigit<Low, Low> : SquareTwo<Product[High], Low, High, A>
		: never;

type SquareTwo<Row, Low extends string, High extends string, A> =
	Row extends `${string}|${High}:${infer High0}${infer High1}|${string}`
		? Row extends `${string}|${Low}:${infer P0}${infer P1}|${string}` ? SquareLow<Product[Low], Low, P0, P1, High0, High1> : never
		: MultiplyStrip<A, A>;

type SquareLow<Row, LowA extends string, P0 extends string, P1 extends string, High0 extends string, High1 extends string> =
	Row extends `${string}|${LowA}:${infer Low}${infer Carry}|${string}` ? AddProducts<Low, AddThree<P0, P0, Carry>, P1, P1, High0, High1> : never;

export type Multiply<A, B> =
	A extends '0' ? '0'
		: B extends '0' ? '0'
		: Product[B & string] extends `${string}|${A & string}:${infer Total}|${string}` ? Total : MultiplyLong<A, B>;

export type MultiplyLong<A, B> =
	A extends '0' ? '0'
		: B extends '0' ? '0'
		: A extends `-${string}`
			? B extends `-${string}` ? MultiplyNatural<Negate<A>, Negate<B>> : Glue<'-', MultiplyNatural<Negate<A>, B>>
			: B extends `-${string}` ? Glue<'-', MultiplyNatural<A, Negate<B>>>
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
				: Remainder<A, B>
			: Last<DivideBoth<A, B>>;

/** The remainder of a natural number by one digit. Most numbers have two digits at most, which need no quotient. */
type Remainder<A, B extends string> =
	A extends `${infer Low}${infer High}`
		? B extends 'A' ? LowTen[Low]
			: Division[B] extends `${string}|${High}:${string}${infer Carry}|${string}` ? RemainderOfTwo<DivisionOfHundreds[B], Carry, Low, B>
			: Last<DivideByDigit<A, B>>
		: never;

type RemainderOfTwo<Hundreds, Carry extends string, Low extends string, B extends string> =
	Carry extends '0' ? Division[B] extends `${string}|${Low}:${string}${infer Left}|${string}` ? Left : never
		: Hundreds extends `${string}|${Carry}:${string}${infer Left}|${string}`
			? Sum[Low] extends `${string}|${Left}:${infer Digit}|${string}`
				? Division[B] extends `${string}|${Digit}:${string}${infer Rest}|${string}` ? Rest : Last<DivideByDigit<Digit, B>>
				: never
			: never;
