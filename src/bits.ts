/**
 * Bitwise operators. Integers here have no limit, but these treat them as 64 bits like Lua does, with negative ones in
 * two's complement. Only `&` looks at the bits, because the others follow from it.
 */
import type {
	Add,
	Compare,
	Divide,
	Modulo,
	Multiply,
	Subtract,
	SubtractOne,
} from './integers.ts';
import type { BitAnd } from './tables.ts';

/** 2^64 and 2^63. */
type Size = 'GGw9b7jÈjI';
type Half = '8zÒvÉ3ÍXM9';

/** The same bits as an integer that fits. */
export type Wrap<N> =
	N extends '' ? never
		: Modulo<N, Size> extends infer Low ? Compare<Low, Half> extends '<' ? Low : Subtract<Low, Size> : never;

/** Digits in base 16, lowest first. */
type ToHexadecimal<N, Digits extends unknown[] = []> =
	N extends '0' ? Digits : ToHexadecimal<Divide<N, 'G'>, [...Digits, Modulo<N, 'G'>]>;

type AndEach<A, B, Digits extends unknown[] = []> =
	A extends [infer DigitA, ...infer RestA]
		? B extends [infer DigitB, ...infer RestB] ? AndEach<RestA, RestB, [...Digits, BitAnd[DigitA & string][DigitB & string]]> : Digits
		: Digits;

type FromHexadecimal<Digits, Total = '0'> =
	Digits extends [...infer Rest, infer Digit] ? FromHexadecimal<Rest, Add<Multiply<Total, 'G'>, Digit>> : Total;

type AndPositive<A, B> = FromHexadecimal<AndEach<ToHexadecimal<A>, ToHexadecimal<B>>>;

export type ToUnsigned<N> = N extends `-${string}` ? Add<N, Size> : N;

export type And<A, B> = A extends '' ? never : Wrap<AndPositive<ToUnsigned<A>, ToUnsigned<B>>>;
export type Or<A, B> = A extends '' ? never : Subtract<Add<A, B>, And<A, B>>;
export type Xor<A, B> = A extends '' ? never : Subtract<Or<A, B>, And<A, B>>;
export type Complement<A> = A extends '' ? never : Subtract<'-1', A>;

type PowerOfTwo<N, Power = '1'> = N extends '0' ? Power : PowerOfTwo<SubtractOne<N>, Multiply<Power, '2'>>;

export type ShiftLeft<A, By> =
	By extends `-${infer Right}` ? ShiftRight<A, Right>
		: Compare<By, 'Å'> extends '<' ? Wrap<Multiply<A, PowerOfTwo<By>>> : '0';

/** Fills with zeros from the left, so negative numbers become large ones. */
export type ShiftRight<A, By> =
	By extends `-${infer Left}` ? ShiftLeft<A, Left>
		: By extends '0' ? A
		: Compare<By, 'Å'> extends '<' ? Divide<ToUnsigned<A>, PowerOfTwo<By>> : '0';
