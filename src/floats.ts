/**
 * Floating-point numbers, with the same 64 bits as Lua's. `.X_Y` stands for X * 2^Y, where both are integers like those of
 * `integers.ts`, so all of the arithmetic is exact until `Make` rounds the result. The others are `.inf`, `.-inf`,
 * `.nan` and `.-nan`.
 *
 * There is only one way to write each number, so that comparing the text is enough to know that two are the same:
 *
 * - whole numbers below 2^53 have 0 as their exponent
 * - larger ones have 53 bits in front of theirs
 * - fractions have an odd number in front of theirs
 */
import type {
	Add,
	AddOne,
	Compare,
	Divide,
	DivideNatural,
	FromText,
	Increment,
	Multiply,
	Negate,
	Subtract,
	SubtractOne,
	ToText,
} from './integers.ts';
import type {
	Drop,
	Glue,
	Length,
	PadEnd,
	PadStart,
	Repeat,
	Take,
} from './strings.ts';
import type {
	FromHexadecimal,
	HalvingsOf,
	LargePowerOfFive,
	LargePowerOfTwo,
	PowerOfFive,
	PowerOfTwo,
} from './tables.ts';

type Zero = '0' | '-0';

/** The first line keeps the compiler from trying it for every string when it checks the types that use this. */
export type TwoToThe<Power> =
	string extends Power ? never
		: PowerOfTwo[Power & string] extends infer Known
			? string extends Known
				? DivideNatural<Power, 'S1'> extends [infer Times extends string, infer Left extends string]
					? string extends LargePowerOfTwo[Times] ? Multiply<TwoToThe<Subtract<Power, 'sB'>>, LargePowerOfTwo['9']>
						: Left extends '0' ? LargePowerOfTwo[Times] : Multiply<LargePowerOfTwo[Times], PowerOfTwo[Left]>
					: never
				: Known
			: never;

type FiveToThe<Power> =
	string extends Power ? never
		: PowerOfFive[Power & string] extends infer Known
			? string extends Known
				? DivideNatural<Power, 'Å'> extends [infer Times extends string, infer Left extends string]
					? string extends LargePowerOfFive[Times] ? Multiply<FiveToThe<Subtract<Power, 'sB'>>, LargePowerOfFive['I']>
						: Left extends '0' ? LargePowerOfFive[Times] : Multiply<LargePowerOfFive[Times], PowerOfFive[Left]>
					: never
				: Known
			: never;

// ---------------------------------------------------------------------------------------------------------------------
// Rounding

type HighestDigit<N> = N extends `${infer First}${infer Rest}` ? Rest extends '' ? First : HighestDigit<Rest> : '0';

/** The logarithm of 100 is 6.6438561897..., and ten decimals of that are five digits. */
type BitsBelow<Digits> = Multiply<Digits, 'çIxcÅ6'> extends `${string}${string}${string}${string}${string}${infer Whole}` ? Whole extends '' ? '0' : Whole : '0';

/** How many bits N has. The bits of its highest digit and those of the places below add up to that, or one less. */
export type BitLength<N> =
	N extends '0' ? '0'
		: string extends HalvingsOf[N & string] ? LongBitLength<N> : Increment<HalvingsOf[N & string]>;

type LongBitLength<N> =
	Add<HalvingsOf[HighestDigit<N>], BitsBelow<SubtractOne<Length<N>>>> extends infer Bits
		? Compare<N, TwoToThe<Increment<Bits>>> extends '<' ? Increment<Bits> : Increment<Increment<Bits>>
		: never;

/** Whether N is certainly below 2^53, without counting its bits. */
type IsShort<N> = N extends `${string}${string}${string}${string}${string}${string}${string}${infer Rest}` ? Rest extends '' ? true : false : true;

/** The closest number that there is to Sign N * 2^Exponent, for N that is not negative. */
export type Make<Sign extends string, N, Exponent> =
	N extends '0' ? `.${Sign}0_0`
		: [Exponent, IsShort<N>] extends ['0', true] ? `.${Sign}${N & string}_0`
		: BitLength<N> extends infer Bits
			? Excess<Bits, Exponent> extends infer Extra
				? Extra extends '0' | `-${string}` ? Fit<Sign, N, Exponent, Bits> : RoundOff<Sign, N, Exponent, Extra>
				: never
			: never;

/** How many bits are too many. The smallest exponent is -1074, so numbers close to that have fewer. */
type Excess<Bits, Exponent> =
	[Subtract<Bits, 'u'>, Exponent extends `-${string}` ? Subtract<'-ÏA', Exponent> : '-1'] extends [infer Long, infer Small]
		? Compare<Long, Small> extends '<' ? Small : Long
		: never;

type OddDigit = '1' | '3' | '5' | '7' | '9' | 'B' | 'D' | 'F' | 'H' | 'J' | 'L' | 'N' | 'P' | 'R' | 'T' | 'V' | 'X' | 'Z' | 'b' | 'd' | 'g' | 'i' | 'k' | 'm' | 'p' | 'r' | 'u' | 'w' | 'y' | 'À' | 'Â' | 'Ä' | 'Æ' | 'È' | 'Ê' | 'Ì' | 'Î' | 'Ð' | 'Ò' | 'Ô' | 'Ö' | 'Ù' | 'Û' | 'Ý' | 'ß' | 'á' | 'ã' | 'å' | 'ç' | 'é';
/** With the `|` this union has a name, and the compiler does not copy those every time they are used. */
type Odd = `${OddDigit}${string}` | never;
type IsOdd<N> = N extends Odd ? true : false;

/** Halfway goes to the even one. */
type RoundOff<Sign extends string, N, Exponent, Extra> =
	DivideNatural<N, TwoToThe<Extra>> extends [infer Kept, infer Left]
		? Compare<Left, TwoToThe<SubtractOne<Extra>>> extends infer Side
			? Make<Sign, Side extends '>' ? Increment<Kept> : Side extends '=' ? IsOdd<Kept> extends true ? Increment<Kept> : Kept : Kept, Add<Exponent, Extra>>
			: never
		: never;

type Fit<Sign extends string, N, Exponent, Bits> =
	Exponent extends '0' ? `.${Sign}${N & string}_0`
		: Exponent extends `-${string}` ? Halve<Sign, N, Exponent>
		: Add<Bits, Exponent> extends infer Size
			? Compare<Size, 'u'> extends '>'
				? Compare<Size, 'OA'> extends '>' ? `.${Sign}inf`
					: Subtract<'u', Bits> extends infer Room ? Written<Sign, Multiply<N, TwoToThe<Room>>, Subtract<Exponent, Room>> : never
				: Written<Sign, Multiply<N, TwoToThe<Exponent>>, '0'>
			: never;

type MultipleOfFour = `${Fours}${string}` | never;
type Fours = '0' | '4' | '8' | 'C' | 'G' | 'K' | 'O' | 'S' | 'W' | 'a' | 'e' | 'j' | 'o' | 's' | 'x' | 'Á' | 'Å' | 'É' | 'Í' | 'Ñ' | 'Õ' | 'Ú' | 'Þ' | 'â' | 'æ';

type Written<Sign extends string, N, Exponent> = [N, Exponent] extends [infer Digits extends string, infer Power extends string] ? `.${Sign}${Digits}_${Power}` : never;

/** Takes the twos out of a fraction. */
type Halve<Sign extends string, N, Exponent> =
	Exponent extends '0' ? `.${Sign}${N & string}_0`
		: N extends MultipleOfFour
			? Exponent extends '-1' ? Written<Sign, Divide<N, '2'>, '0'> : Divide<N, '4'> extends infer Quarter ? Halve<Sign, Quarter, Add<Exponent, '2'>> : never
			: IsOdd<N> extends true ? `.${Sign}${N & string}_${Exponent & string}`
			: Written<Sign, Divide<N, '2'>, AddOne<Exponent>>;

type MakeSigned<N, Exponent> = N extends `-${infer Digits}` ? Make<'-', Digits, Exponent> : Make<'', N, Exponent>;

/** The closest one to an integer. */
export type ToFloat<N> = N extends `.${string}` ? N : MakeSigned<N, '0'>;

/** The integer that has the same value, or nil. */
export type ToInteger<F> =
	F extends `.${infer N}_${infer Exponent}`
		? Exponent extends '0' ? N extends '-0' ? '0' : N
			: Exponent extends `-${string}` ? 'nil'
			: Compare<Exponent, 'B'> extends '>' ? 'nil' : InRange<Multiply<N, TwoToThe<Exponent>>>
		: 'nil';

/** Whole numbers are the same key as the integer. */
export type ToKey<F> = ToInteger<F> extends infer N ? N extends 'nil' ? F : N : never;

/** Only those that Lua's integers have room for. */
type InRange<N> =
	Compare<N, '7zÒvÉ3ÍXM9'> extends '>' ? 'nil' : Compare<N, '-8zÒvÉ3ÍXM9'> extends '<' ? 'nil' : N;

// ---------------------------------------------------------------------------------------------------------------------
// Arithmetic

type Infinite = '.inf' | '.-inf';
type NotNumber = '.nan' | '.-nan';
export type NegateFloat<F> = F extends `.-${infer Rest}` ? `.${Rest}` : F extends `.${infer Rest}` ? `.-${Rest}` : never;

/** With exponents this far apart, only the larger number is left after rounding. */
type Far = 'K1';

type AddFloats<A, B> =
	A extends `.${infer NA}_${infer EA}`
		? B extends `.${infer NB}_${infer EB}`
			? NA extends Zero ? NB extends Zero ? NA extends NB ? A : '.0_0' : B
				: NB extends Zero ? A
				: EA extends EB ? MakeSigned<Add<NA, NB>, EA>
				: Subtract<EA, EB> extends infer Apart
					? Apart extends `-${infer Distance}`
						? Compare<Distance, Far> extends '>' ? B : MakeSigned<Add<NA, Multiply<NB, TwoToThe<Distance>>>, EA>
						: Compare<Apart, Far> extends '>' ? A : MakeSigned<Add<Multiply<NA, TwoToThe<Apart>>, NB>, EB>
					: never
			: B
		: A extends NotNumber ? A
		: B extends NotNumber ? B
		: B extends `.${string}_${string}` | A ? A : '.nan';

export type SignOf<F> = F extends `.-${string}` ? '-' : '';
export type WithoutSign<F> = F extends `.-${infer Rest}` ? `.${Rest}` : F;
type SignOfBoth<A, B> = SignOf<A> extends SignOf<B> ? '' : '-';

export type MultiplyFloats<A, B> =
	A extends NotNumber ? A
		: B extends NotNumber ? B
		: SignOfBoth<A, B> extends infer Sign extends string
			? [WithoutSign<A>, WithoutSign<B>] extends [`.${infer NA}_${infer EA}`, `.${infer NB}_${infer EB}`] ? Make<Sign, Multiply<NA, NB>, Add<EA, EB>>
				: '.0_0' extends WithoutSign<A> | WithoutSign<B> ? '.nan'
				: `.${Sign}inf`
			: never;

export type DivideFloats<A, B> =
	A extends NotNumber ? A
		: B extends NotNumber ? B
		: SignOfBoth<A, B> extends infer Sign extends string
			? [WithoutSign<A>, WithoutSign<B>] extends [`.${infer NA}_${infer EA}`, `.${infer NB}_${infer EB}`]
				? NB extends '0' ? NA extends '0' ? '.nan' : `.${Sign}inf`
					: NA extends '0' ? `.${Sign}0_0`
					: DivideNatural<NA, NB> extends [infer Whole, '0'] ? Make<Sign, Whole, Subtract<EA, EB>>
					: MakeRatio<Sign, NA, NB, Subtract<EA, EB>>
				: A extends Infinite ? B extends Infinite ? '.nan' : `.${Sign}inf`
				: `.${Sign}0_0`
			: never;

/** The closest number to A / B * 2^Exponent. 55 bits of the quotient and one that says whether there is more are enough. */
export type MakeRatio<Sign extends string, A, B, Exponent> =
	A extends '0' ? `.${Sign}0_0`
		: Subtract<Add<'w', BitLength<B>>, BitLength<A>> extends infer Room
			? (Room extends `-${string}` ? '0' : Room) extends infer Shift
				? DivideNatural<Multiply<A, TwoToThe<Shift>>, B> extends [infer Quotient, infer Left]
					? Make<Sign, Add<Multiply<Quotient, '2'>, Left extends '0' ? '0' : '1'>, SubtractOne<Subtract<Exponent, Shift>>>
					: never
				: never
			: never;

/** Both as integers with the same exponent. */
type Align<A, B> =
	A extends '' ? never
		: [A, B] extends [`.${infer NA}_${infer EA}`, `.${infer NB}_${infer EB}`]
			? EA extends EB ? [Unsigned<NA>, Unsigned<NB>, EA]
				: Subtract<EA, EB> extends infer Apart
					? Apart extends `-${infer Distance}` ? [Unsigned<NA>, Multiply<Unsigned<NB>, TwoToThe<Distance>>, EA] : [Multiply<Unsigned<NA>, TwoToThe<Apart>>, Unsigned<NB>, EB]
					: never
			: never;

type Unsigned<N> = N extends '-0' ? '0' : N;

/** What is left of dividing towards zero is exact. */
export type Remainder<A, B> =
	A extends NotNumber ? A
		: B extends NotNumber ? B
		: A extends Infinite ? '.nan'
		: B extends Infinite ? A
		: B extends '.0_0' | '.-0_0' ? '.nan'
		: Align<WithoutSign<A>, WithoutSign<B>> extends [infer NA, infer NB, infer Exponent]
			? DivideNatural<NA, NB> extends [unknown, infer Left] ? Make<SignOf<A>, Left, Exponent> : never
			: never;

type ModuloFloats<A, B> =
	Remainder<A, B> extends infer Left
		? Left extends NotNumber | '.0_0' | '.-0_0' ? Left : SignOf<Left> extends SignOf<B> ? Left : AddFloats<Left, B>
		: never;

export type FloorInteger<F> =
	F extends `.${infer N}_${infer Exponent}`
		? Exponent extends `-${infer Places}` ? Divide<N, TwoToThe<Places>> : Multiply<Unsigned<N>, TwoToThe<Exponent>>
		: never;

export type FloorFloat<F> = F extends `.${string}_-${string}` ? FloorInteger<F> extends infer Whole ? Whole extends '0' ? '.0_0' : ToFloat<Whole> : never : F;

/** Towards zero, which keeps the sign. */
export type Truncate<F> =
	F extends `.-${infer Rest}`
		? FloorFloat<`.${Rest}`> extends infer Whole ? NegateFloat<Whole> : never
		: FloorFloat<F>;

export type FloatArithmetic<Operator, A, B> =
	Operator extends '+' ? AddFloats<A, B>
		: Operator extends '-' ? AddFloats<A, NegateFloat<B>>
		: Operator extends '*' ? MultiplyFloats<A, B>
		: Operator extends '/' ? DivideFloats<A, B>
		: Operator extends '//' ? FloorFloat<DivideFloats<A, B>>
		: ModuloFloats<A, B>;

/** A whole number to a power that is not negative, rounded once. */
export type NaturalPower<Base, Power, Result = '1'> =
	Power extends '0' ? Result
		: IsOdd<Power> extends true ? NaturalPower<Base, SubtractOne<Power>, Multiply<Result, Base>>
		: NaturalPower<Multiply<Base, Base>, Divide<Power, '2'>, Result>;

// ---------------------------------------------------------------------------------------------------------------------
// Comparison

type Exactly<Value> = Value extends `.${string}` ? Value : `.${Value & string}_0`;

/** Integers do not get rounded for this, so it can compare any two numbers. Nothing is in order with NaN. */
export type CompareNumbers<A, B> = CompareFloats<Exactly<A>, Exactly<B>>;

type CompareFloats<A, B> =
	A extends NotNumber ? 'unordered'
		: B extends NotNumber ? 'unordered'
		: A extends B ? '='
		: A extends '.inf' ? '>' : B extends '.inf' ? '<' : A extends '.-inf' ? '<' : B extends '.-inf' ? '>'
		: [A, B] extends [`.${infer NA}_${infer EA}`, `.${infer NB}_${infer EB}`]
			? NA extends Zero ? NB extends Zero ? '=' : NB extends `-${string}` ? '>' : '<'
				: NB extends Zero ? NA extends `-${string}` ? '<' : '>'
				: Subtract<EA, EB> extends infer Apart
					? Compare<Apart, Far> extends '>' ? NA extends `-${string}` ? '<' : '>'
						: Compare<Apart, `-${Far}`> extends '<' ? NB extends `-${string}` ? '>' : '<'
						: Align<A, B> extends [infer SameA, infer SameB, unknown] ? Compare<SameA, SameB> : never
					: never
			: never;

// ---------------------------------------------------------------------------------------------------------------------
// From text

type Decimal = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
type IsDigits<S> = S extends '' ? true : S extends `${Decimal}${infer Rest}` ? IsDigits<Rest> : false;

/** Digits times a power of ten. */
type FromDecimal<Sign extends string, Digits, Power> =
	Digits extends '0' ? `.${Sign}0_0`
		: Add<Power, Multiply<Length<Digits>, '2'>> extends infer Size
			? Compare<Size, 'C3'> extends '>' ? `.${Sign}inf`
				: Compare<Size, '-U3'> extends '<' ? `.${Sign}0_0`
				: Power extends `-${infer Places}`
					? DivideNatural<Digits, FiveToThe<Places>> extends [infer Whole, '0'] ? Make<Sign, Whole, Power> : MakeRatio<Sign, Digits, FiveToThe<Places>, Power>
					: Make<Sign, Multiply<Digits, FiveToThe<Power>>, Power>
			: never;

/** The part after the `e`, or nil. */
type ExponentOf<S> =
	S extends `${'-' | '+'}${infer Digits}` ? Digits extends '' ? 'nil' : IsDigits<Digits> extends true ? S extends `-${string}` ? Negate<FromText<Digits>> : FromText<Digits> : 'nil'
		: S extends '' ? 'nil' : IsDigits<S> extends true ? FromText<S> : 'nil';

type Mantissa<S> = S extends `${infer Whole}.${infer Fraction}` ? [Whole, Fraction] : [S, ''];

/** A decimal numeral with a fraction or an exponent, in lowercase and without a sign, or nil. */
export type ParseDecimal<S, Sign extends string = ''> =
	S extends '' ? 'nil'
		: (S extends `${infer Start}e${infer Power}` ? [Mantissa<Start>, ExponentOf<Power>] : [Mantissa<S>, '0']) extends [[infer Whole extends string, infer Fraction extends string], infer Power]
			? Power extends 'nil' ? 'nil'
				: `${Whole}${Fraction}` extends infer Digits
					? Digits extends '' ? 'nil'
						: IsDigits<Digits> extends true ? FromDecimal<Sign, FromText<Digits>, Subtract<Power, Length<Fraction>>> : 'nil'
					: never
			: never;

type HexadecimalDigits<S, Total = '0'> =
	S extends `${infer Char}${infer Rest}`
		? string extends FromHexadecimal[Char] ? 'nil' : HexadecimalDigits<Rest, Add<Multiply<Total, 'G'>, FromHexadecimal[Char]>>
		: Total;

/** What comes after `0x` when that has a fraction or an exponent, in lowercase, or nil. */
export type ParseHexadecimal<S> =
	S extends '' ? 'nil'
		: (S extends `${infer Start}p${infer Power}` ? [Mantissa<Start>, ExponentOf<Power>] : [Mantissa<S>, '0']) extends [[infer Whole extends string, infer Fraction extends string], infer Power]
			? Power extends 'nil' ? 'nil'
				: `${Whole}${Fraction}` extends infer Digits
					? Digits extends '' ? 'nil'
						: HexadecimalDigits<Digits> extends infer N ? N extends 'nil' ? 'nil' : Make<'', N, Subtract<Power, Multiply<Length<Fraction>, '4'>>> : never
					: never
			: never;

// ---------------------------------------------------------------------------------------------------------------------
// To text

/** All of the digits that a number has, and how many of those are behind the point. */
export type Expand<F> =
	WithoutSign<F> extends `.${infer N}_${infer Exponent}`
		? Exponent extends `-${infer Places}` ? [ToText<Multiply<N, FiveToThe<Places>>>, Places] : [ToText<Multiply<N, TwoToThe<Exponent>>>, '0']
		: never;

type IsZeros<S> = S extends '' ? true : S extends `0${infer Rest}` ? IsZeros<Rest> : false;

/** The first digits, rounded, and whether that was exact. It can give one more, when nines become a ten. */
export type RoundDigits<Digits extends string, Count> =
	Count extends `-${string}` ? ['0', false]
		: Compare<Count, Length<Digits>> extends '<'
			? Take<Digits, Count> extends infer Kept extends string
				? Digits extends `${Kept}${infer Next}${infer Rest}`
					? IsZeros<`${Next}${Rest}`> extends true ? [Kept extends '' ? '0' : Kept, true]
						: [RoundsUp<Kept, Next, Rest> extends true ? PadStart<ToText<Increment<Kept extends '' ? '0' : FromText<Kept>>>, Count, '0'> : Kept extends '' ? '0' : Kept, false]
					: never
				: never
			: [Digits, true];

type RoundsUp<Kept, Next, Rest> =
	Next extends '0' | '1' | '2' | '3' | '4' ? false
		: [Next, IsZeros<Rest>] extends ['5', true] ? Kept extends `${string}${'1' | '3' | '5' | '7' | '9'}` ? true : false
		: true;

export type TrimEnd<S> = S extends `${infer Rest}0` ? TrimEnd<Rest> : S;

type Point<Whole extends string, Fraction> = Fraction extends '' ? Whole : `${Whole}.${Fraction & string}`;

/** An exponent has at least two digits. */
export type ExponentText<Power> =
	PadStart<ToText<Power extends `-${infer Digits}` ? Digits : Power>, '2', '0'> extends infer Shown extends string ? `${Power extends `-${string}` ? '-' : '+'}${Shown}` : never;

/** `Size` significant digits, as `[digits, power of the first one, exact]`. */
export type Significant<F, Size> =
	F extends '' ? never
		: Expand<F> extends [infer Digits extends string, infer Places]
			? Digits extends '0' ? ['0', '0', true]
				: RoundDigits<Digits, Size> extends [infer Rounded extends string, infer Exact]
					? SubtractOne<Subtract<Length<Digits>, Places>> extends infer Power
						? Compare<Length<Rounded>, Size> extends '>' ? Exact extends true ? [Rounded, Power, true] : [Take<Rounded, Size>, AddOne<Power>, Exact] : [Rounded, Power, Exact]
						: never
					: never
			: never;

/** Like `%g` in C, which takes away the zeros at the end unless `Zeros` says to keep them. */
export type General<Parts, Size, Zeros = false> =
	Parts extends [infer Digits extends string, infer Power, unknown]
		? (Zeros extends true ? PadEnd<Digits, Size, '0'> : TrimEnd<Digits>) extends infer Shown extends string
			? Power extends `-${infer Below}`
				? Compare<Below, '4'> extends '>' ? Scientific<Shown, Power> : Repeat<'0', SubtractOne<Below>> extends infer Zeros extends string ? `0.${Zeros}${Shown}` : never
				: Compare<Power, Size> extends '<'
					? PadEnd<Shown, Increment<Power>, '0'> extends infer Padded ? Take<Padded, Increment<Power>> extends infer Whole extends string ? Point<Whole, Drop<Padded, Increment<Power>>> : never : never
					: Scientific<Shown, Power>
			: never
		: never;

type Scientific<Digits, Power> = Digits extends `${infer First}${infer Rest}` ? `${Point<First, Rest>}e${ExponentText<Power>}` : never;

export type Special<F> = F extends '.nan' ? '-nan' : F extends '.-nan' ? 'nan' : F extends '.inf' ? 'inf' : '-inf';

/** What `tostring` gives: 15 digits when those are enough to get the number back, and 17 otherwise. */
export type FloatToText<F> =
	F extends `.${infer N}_${infer Exponent}`
		? [Exponent, IsShort<N>] extends ['0', true] ? Glue<N extends '-0' ? '-0' : ToText<N>, '.0'>
			: Significant<F, 'F'> extends infer Parts
				? ((Parts extends [unknown, unknown, true] ? 'enough' : ParseDecimal<General<Parts, 'F'>>) extends 'enough' | WithoutSign<F>
					? General<Parts, 'F'>
					: General<Significant<F, 'H'>, 'H'>) extends infer Digits extends string
					? `${SignOf<F>}${Digits}${Digits extends `${string}${'.' | 'e'}${string}` ? '' : '.0'}` : never
				: never
		: Special<F>;

/** TypeScript writes numbers with as few digits as it takes to get the same number back. */
export type FloatToType<F> =
	F extends `.${infer N}_${infer Exponent}`
		? [Exponent, IsShort<N>] extends ['0', true] ? AsNumber<N extends '-0' ? '0' : ToText<N>>
			: Shortest<F, 'F'> extends infer Digits extends string ? AsNumber<`${SignOf<F>}${Digits}`> : never
		: number;

type Shortest<F, Size> =
	Significant<F, Size> extends infer Parts
		? (Parts extends [unknown, unknown, true] ? 'enough' : Size extends 'H' ? 'enough' : ParseDecimal<General<Parts, 'H'>>) extends 'enough' | WithoutSign<F> ? General<Parts, 'L'> : Shortest<F, Increment<Size>>
		: never;

type AsNumber<S> = S extends `${infer Value extends number}` ? Value : number;
