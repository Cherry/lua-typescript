/**
 * Powers, roots, logarithms and trigonometry. Except for what is exact, these are series in fixed point: a number X there
 * is the integer X * 100^20, so 40 decimals. That is more than twice what a float has, and rounding happens once at the end.
 */
import type {
	BitLength,
	DivideFloats,
	FloatArithmetic,
	FloorInteger,
	Make,
	MakeRatio,
	MultiplyFloats,
	NaturalPower,
	NegateFloat,
	ToFloat,
	TwoToThe,
} from './floats.ts';
import type {
	Add,
	AddOne,
	Compare,
	Divide,
	DivideNatural,
	Multiply,
	Negate,
	Subtract,
	SubtractOne,
} from './integers.ts';
import type { Fixed } from './tables.ts';

type NotNumber = '.nan' | '.-nan';
type Zero = '.0_0' | '.-0_0';

// ---------------------------------------------------------------------------------------------------------------------
// Fixed point

type Twenty = '00000000000000000000';
type One = `${Twenty}1`;
type OneSquared = `${Twenty}${One}`;

type Down<N> =
	N extends `-${infer Digits}` ? Negate<Down<Digits>>
		: N extends `${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${string}${infer Rest}`
			? Rest extends '' ? '0' : Rest : '0';

type Up<N> = N extends '0' ? '0' : N extends `-${infer Digits}` ? `-${Twenty}${Digits}` : `${Twenty}${N & string}`;

type Times<A, B> = Down<Multiply<A, B>>;

/** Rounds towards zero, so that the terms of a series get to it. */
type Over<A, B> = A extends `-${infer Digits}` ? Negate<Divide<Digits, B>> : Divide<A, B>;

/** A quotient of two in fixed point. */
type Ratio<A, B> = Over<Up<A>, B>;

type ToFixed<F> =
	F extends `.${infer N}_${infer Exponent}`
		? N extends '0' | '-0' ? '0'
			: Exponent extends `-${infer Places}` ? Over<Up<N>, TwoToThe<Places>> : Up<Multiply<N, TwoToThe<Exponent>>>
		: never;

/** A / 100^20 * 2^Exponent. The one is a parameter to keep the compiler from working with it before there is an A. */
type FromFixed<A, Exponent = '0', Unit = One> =
	A extends '0' ? '.0_0'
		: A extends `-${infer Digits}` ? MakeRatio<'-', Digits, Unit, Exponent> : MakeRatio<'', A, Unit, Exponent>;

type FromRatio<A, B> =
	A extends '0' ? '.0_0'
		: [A, B] extends [`-${infer NA}`, `-${infer NB}`] ? MakeRatio<'', NA, NB, '0'>
		: A extends `-${infer NA}` ? MakeRatio<'-', NA, B, '0'>
		: B extends `-${infer NB}` ? MakeRatio<'-', A, NB, '0'> : MakeRatio<'', A, B, '0'>;

/** The closest integer to A / B. */
type Nearest<A, B, HalfOfB> = Divide<Add<A, HalfOfB>, B>;

// ---------------------------------------------------------------------------------------------------------------------
// Series

/** The first two terms are 1 and X, and the series goes on from there. */
type ExpSeries<X, Term = X, Total = Add<X, One>, N = '2'> =
	Term extends '0' ? Total
		: Over<Times<Term, X>, N> extends infer Next ? ExpSeries<X, Next, Add<Total, Next>, AddOne<N>>
		: never;

/** X + X^3 / 3 + X^5 / 5 and so on, or with every other sign the other way around. */
type OddSeries<Square, Power, Total, N = '3'> =
	Times<Power, Square> extends infer Next
		? Over<Next, N> extends infer Term ? Term extends '0' ? Total : OddSeries<Square, Next, Add<Total, Term>, Add<N, '2'>> : never
		: never;

/** Sine and cosine only differ in where they start. */
type WaveSeries<NegativeSquare, Term, Total, N> =
	Term extends '0' ? Total
		: Over<Times<Term, NegativeSquare>, Multiply<N, AddOne<N>>> extends infer Next ? WaveSeries<NegativeSquare, Next, Add<Total, Next>, Add<N, '2'>>
		: never;

/** e^X for X in fixed point, as a float. */
type ExpFixed<X> =
	Nearest<X, Fixed['ln2'], Fixed['halfLn2']> extends infer Halvings
		? Compare<Halvings, 'UA'> extends '>' ? '.inf'
			: Compare<Halvings, '-ÛA'> extends '<' ? '.0_0'
			: FromFixed<ExpSeries<Subtract<X, Multiply<Halvings, Fixed['ln2']>>>, Halvings>
		: never;

/** The logarithm of N * 2^Exponent, which is taken as M * 2^(Bits + Exponent) with M between 2/3 and 4/3. */
type LogFixed<N, Exponent, Bits = BitLength<N>> =
	Over<Up<N>, TwoToThe<Bits>> extends infer M
		? (Compare<Multiply<M, '3'>, `${Twenty}2`> extends '<' ? [Over<Up<N>, TwoToThe<SubtractOne<Bits>>>, SubtractOne<Bits>] : [M, Bits]) extends [infer Scaled, infer Shift]
			? Ratio<Subtract<Scaled, One>, Add<Scaled, One>> extends infer X
				? Add<Multiply<OddSeries<Times<X, X>, X, X>, '2'>, Multiply<Add<Shift, Exponent>, Fixed['ln2']>>
				: never
			: never
		: never;

type Root<N, Guess> =
	Divide<Add<Guess, Divide<N, Guess>>, '2'> extends infer Next
		? Compare<Next, Guess> extends '<' ? Root<N, Next> : Guess
		: never;

/** The square root of an integer, rounded down. The first guess has to be too high. */
type IntegerRoot<N> = N extends '0' ? '0' : Root<N, TwoToThe<Divide<AddOne<BitLength<N>>, '2'>>>;

/** The arctangent for X up to 1. Taking off 1/2 and 1/4 first makes the series a lot shorter. */
type ArctangentFixed<X, Total = '0'> =
	X extends `-${infer Digits}` ? Subtract<Total, ArctangentFixed<Digits>>
		: Compare<X, Fixed['third']> extends '>' ? ArctangentFixed<Ratio<Subtract<X, Fixed['half']>, Add<Over<X, '2'>, One>>, Add<Total, Fixed['atan2']>>
		: Compare<X, Fixed['eighth']> extends '>' ? ArctangentFixed<Ratio<Subtract<X, Fixed['quarter']>, Add<Over<X, '4'>, One>>, Add<Total, Fixed['atan4']>>
		: Add<Total, OddSeries<Negate<Times<X, X>>, X, X>>;

// ---------------------------------------------------------------------------------------------------------------------
// Functions on floats

type SquareRoot<F> =
	F extends NotNumber | Zero | '.inf' ? F
		: F extends `.-${string}` ? '.nan'
		: F extends `.${infer N}_${infer Exponent}`
			// an even exponent, with enough bits in front of it for the root to have 55
			? (Divide<Exponent, '2'> extends infer Half ? Subtract<Exponent, Multiply<Half, '2'>> extends '0' ? [N, Half] : [Multiply<N, '2'>, Half] : never) extends [infer Even, infer Half]
				? IntegerRoot<Multiply<Even, TwoToThe<'A1'>>> extends infer Found
					? Multiply<Found, Found> extends Multiply<Even, TwoToThe<'A1'>> ? Make<'', Found, Subtract<Half, 'w'>>
						: Make<'', AddOne<Multiply<Found, '2'>>, Subtract<Half, 'x'>>
					: never
				: never
			: never;

/** Small enough for the next term of the series to disappear in the rounding. */
type IsTiny<F> = F extends `.${infer N}_-${infer Places}` ? Compare<Subtract<Places, BitLength<N extends `-${infer Digits}` ? Digits : N>>, 'U'> extends '>' ? true : false : false;

type Exp<F> =
	F extends NotNumber | '.inf' ? F
		: F extends '.-inf' ? '.0_0'
		: IsTiny<F> extends true ? FloatArithmetic<'+', '.1_0', F>
		: Compare<FloorInteger<F>, '87'> extends '>' ? '.inf'
		: Compare<FloorInteger<F>, '-k7'> extends '<' ? '.0_0'
		: ExpFixed<ToFixed<F>>;

type Log<F> =
	F extends NotNumber | '.inf' ? F
		: F extends Zero ? '.-inf'
		: F extends `.-${string}` ? '.nan'
		: F extends `.${infer N}_${infer Exponent}` ? FromFixed<LogFixed<N, Exponent>> : never;

type LogOf<F, Base> =
	F extends `.${infer N}_${infer Exponent}`
		? F extends `.-${string}` | Zero ? Log<F>
			: Base extends '.2_0' ? FromRatio<LogFixed<N, Exponent>, Fixed['ln2']>
			: Base extends '.A_0' ? FromRatio<LogFixed<N, Exponent>, Fixed['ln10']>
			: DivideFloats<Log<F>, Log<Base>>
		: Base extends '.2_0' | '.A_0' ? Log<F> : DivideFloats<Log<F>, Log<Base>>;

/** Turns by quarters of a circle, and what is left. */
type Quarters<F> =
	ToFixed<F> extends infer X
		? Nearest<X, Fixed['halfPi'], Fixed['quarterPi']> extends infer Turns ? [Subtract<Turns, Multiply<Divide<Turns, '4'>, '4'>>, Subtract<X, Multiply<Turns, Fixed['halfPi']>>] : never
		: never;

type SineFixed<X> = WaveSeries<Negate<Times<X, X>>, X, X, '2'>;
type CosineFixed<X> = Negate<Times<X, X>> extends infer Square ? Over<Square, '2'> extends infer Second ? WaveSeries<Square, Second, Add<Second, One>, '3'> : never : never;

type Wave<Turned> =
	Turned extends [infer Turns, infer X]
		? Turns extends '0' ? SineFixed<X>
			: Turns extends '1' ? CosineFixed<X>
			: Turns extends '2' ? Negate<SineFixed<X>> : Negate<CosineFixed<X>>
		: never;

type NextQuarter<Turned> = Turned extends [infer Turns, infer X] ? [Turns extends '3' ? '0' : AddOne<Turns>, X] : never;

type Sine<F> =
	F extends NotNumber | Zero ? F
		: F extends '.inf' | '.-inf' ? '.nan'
		: IsTiny<F> extends true ? F : FromFixed<Wave<Quarters<F>>>;

type Cosine<F> =
	F extends NotNumber ? F
		: F extends '.inf' | '.-inf' ? '.nan' : FromFixed<Wave<NextQuarter<Quarters<F>>>>;

type Tangent<F> =
	F extends NotNumber | Zero ? F
		: F extends '.inf' | '.-inf' ? '.nan'
		: IsTiny<F> extends true ? F
		: Quarters<F> extends infer Turned ? FromRatio<Wave<Turned>, Wave<NextQuarter<Turned>>> : never;

/** The angle of a point in fixed point. Dividing the smaller side by the larger one keeps the quotient below 1. */
type AngleFixed<Y, X> =
	Y extends `-${infer Digits}` ? Negate<AngleFixed<Digits, X>>
		: X extends `-${infer Digits}` ? AngleFixed<Y, Digits> extends infer Angle ? Subtract<Fixed['wholePi'], Angle> : never
		: Compare<Y, X> extends '>' ? ArctangentFixed<Ratio<X, Y>> extends infer Angle ? Subtract<Fixed['halfPi'], Angle> : never
		: ArctangentFixed<Ratio<Y, X>>;

/** `atan2`. Both sides are made integers first, so that the size of the numbers does not matter. */
type Arctangent<Y, X> =
	Y extends NotNumber ? Y
		: X extends NotNumber ? X
		: Y extends '.inf' | '.-inf'
			? X extends '.inf' ? SignedAngle<Y, Fixed['quarterPi']>
				: X extends '.-inf' ? SignedAngle<Y, Fixed['threeQuarterPi']>
				: SignedAngle<Y, Fixed['halfPi']>
			: X extends '.inf' ? Y extends `.-${string}` ? '.-0_0' : '.0_0'
			: X extends '.-inf' ? SignedAngle<Y, Fixed['wholePi']>
			: Y extends Zero ? X extends `.-${string}` ? SignedAngle<Y, Fixed['wholePi']> : Y
			: X extends Zero ? SignedAngle<Y, Fixed['halfPi']>
			: X extends '.1_0' ? IsTiny<Y> extends true ? Y : FromFixed<Angle<Y, X>>
			: FromFixed<Angle<Y, X>>;

type SignedAngle<Y, Angle> = Y extends `.-${string}` ? NegateFloat<FromFixed<Angle>> : FromFixed<Angle>;

type Angle<Y, X> =
	[Y, X] extends [`.${infer NY}_${infer EY}`, `.${infer NX}_${infer EX}`]
		? Subtract<EY, EX> extends infer Apart
			? Apart extends `-${infer Distance}` ? AngleFixed<NY, Multiply<NX, TwoToThe<Distance>>> : AngleFixed<Multiply<NY, TwoToThe<Apart>>, NX>
			: never
		: never;

type ArcsineFixed<X> = AngleFixed<X, IntegerRoot<Add<Negate<Multiply<X, X>>, OneSquared>>>;

type Arcsine<Name, F> =
	F extends NotNumber ? F
		: F extends '.inf' | '.-inf' ? '.nan'
		: ToFixed<F> extends infer X
			? Compare<X extends `-${infer Digits}` ? Digits : X, One> extends '>' ? '.nan'
				: Name extends 'math.acos' ? ArcsineFixed<X> extends infer Angle ? FromFixed<Subtract<Fixed['halfPi'], Angle>> : never
				: F extends Zero ? F
				: IsTiny<F> extends true ? F : FromFixed<ArcsineFixed<X>>
			: never;

type IsOddInteger<F> = F extends `.${infer N}_0` ? DivideNatural<N extends `-${infer Digits}` ? Digits : N, '2'> extends [unknown, '1'] ? true : false : false;
type IsWhole<F> = F extends `.${string}_-${string}` ? false : true;

/** An odd number times a power of two. */
type TakeTwos<N, Exponent> =
	DivideNatural<N, 'G'> extends [infer Rest, '0'] ? TakeTwos<Rest, Add<Exponent, '4'>>
		: DivideNatural<N, '2'> extends [infer Rest, '0'] ? TakeTwos<Rest, AddOne<Exponent>> : [N, Exponent];

/** The power of a number above 0. Whole powers are exact until the end, unless they would get very long. */
type PositivePower<Base, Power> =
	Base extends `.${infer N}_${infer Exponent}`
		? [Power extends `.${'-' | ''}${infer Whole}_0` ? Whole : 0, TakeTwos<N, Exponent>] extends [infer Whole, [infer Odd, infer Twos]]
			? Whole extends string
				? Compare<Multiply<BitLength<Odd>, Whole>, '05'> extends '<' ? WholePower<Odd, Twos, Power> : Odd extends '1' ? WholePower<Odd, Twos, Power> : LogPower<N, Exponent, Power>
				: LogPower<N, Exponent, Power>
			: never
		: never;

type WholePower<Odd, Twos, Power> =
	Power extends `.${infer Whole}_0`
		? Multiply<Twos, Whole> extends infer Exponent
			? Compare<Exponent, '0K'> extends '>' ? '.inf' : Compare<Exponent, '-0K'> extends '<' ? '.0_0' : Scale<Odd, Whole, Exponent>
			: never
		: never;

type Scale<Odd, Whole, Exponent> =
	Whole extends `-${infer Below}` ? MakeRatio<'', '1', NaturalPower<Odd, Below>, Exponent> : Make<'', NaturalPower<Odd, Whole>, Exponent>;

type LogPower<N, Exponent, Power> =
	Power extends `.${infer NP}_${infer EP}`
		? Multiply<LogFixed<N, Exponent>, NP> extends infer Product
			? ExpFixed<EP extends `-${infer Places}` ? Over<Product, TwoToThe<Places>> : Multiply<Product, TwoToThe<EP>>>
			: never
		: never;

type ComparedToOne<F> = Compare<F extends `.${infer N}_${infer Exponent}` ? FloorInteger<`.${N}_${Exponent}`> : '2', '1'>;

/** `pow` of C, with all of its special cases. */
type PowerOfFloats<A, B> =
	B extends Zero ? '.1_0'
		: A extends '.1_0' ? A
		: A extends NotNumber ? A
		: B extends NotNumber ? B
		: B extends '.inf' | '.-inf'
			? A extends '.-1_0' ? '.1_0'
				: (ComparedToOne<A extends `.-${infer Rest}` ? `.${Rest}` : A> extends '<' ? '.-inf' : '.inf') extends B ? '.inf' : '.0_0'
			: A extends Zero | '.inf' | '.-inf'
				? (A extends Zero ? B extends `.-${string}` ? '.inf' : '.0_0' : B extends `.-${string}` ? '.0_0' : '.inf') extends infer Size
					? A extends `.-${string}` ? IsOddInteger<B> extends true ? NegateFloat<Size> : Size : Size
					: never
				: A extends `.-${infer Rest}`
					? IsWhole<B> extends true ? IsOddInteger<B> extends true ? NegateFloat<PositivePower<`.${Rest}`, B>> : PositivePower<`.${Rest}`, B> : '.nan'
					: PositivePower<A, B>;

export type Power<A, B> = PowerOfFloats<ToFloat<A>, ToFloat<B>>;

export type FloatFunctionName = 'math.sqrt' | 'math.exp' | 'math.log' | 'math.sin' | 'math.cos' | 'math.tan' | 'math.asin' | 'math.acos' | 'math.atan' | 'math.deg' | 'math.rad';

/** `B` is nil without a second argument. */
export type FloatFunction<Name, A, B> =
	Name extends 'math.sqrt' ? SquareRoot<A>
		: Name extends 'math.exp' ? Exp<A>
		: Name extends 'math.log' ? B extends 'nil' ? Log<A> : LogOf<A, B>
		: Name extends 'math.sin' ? Sine<A>
		: Name extends 'math.cos' ? Cosine<A>
		: Name extends 'math.tan' ? Tangent<A>
		: Name extends 'math.asin' | 'math.acos' ? Arcsine<Name, A>
		: Name extends 'math.atan' ? Arctangent<A, B extends 'nil' ? '.1_0' : B>
		: Name extends 'math.deg' ? MultiplyFloats<A, Fixed['degrees']>
		: MultiplyFloats<A, Fixed['radians']>;
