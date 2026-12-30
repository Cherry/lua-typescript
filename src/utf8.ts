/** The `utf8` library. Positions are those of bytes, and `Lax` is 'true' to allow every number up to 2^31. */
import type { EncodeCode } from './bytes.ts';
import type {
	Add,
	AddOne,
	Compare,
	Increment,
	Multiply,
	Subtract,
	SubtractOne,
} from './integers.ts';
import type { Drop, Length } from './strings.ts';
import type { CodeOf } from './tables.ts';

/** A byte that is not the first one of a character. */
type IsContinuation<S> =
	S extends `${infer Char}${string}` ? Compare<CodeOf[Char], 'S1'> extends '<' ? false : Compare<CodeOf[Char], 'á1'> extends '>' ? false : true : false;

/** For each first byte: what it starts at, how many others there are, and the lowest number that needs that many. */
type Sequences = [['s2', '5', 'ÅÞAÈ'], ['o2', '4', 'sÌ92'], ['e2', '3', 'aw6'], ['O2', '2', 'oK'], ['â1', '1', 'S1']];

/** The first character of some text as `[number, the rest]`, or 0 when it is not valid. */
type DecodeFirst<S, Lax> =
	S extends `${infer Char}${infer Rest}`
		? Compare<CodeOf[Char], 'S1'> extends '<' ? [CodeOf[Char], Rest]
			: Compare<CodeOf[Char], 'u2'> extends '>' ? 0
			: DecodeSequence<CodeOf[Char], Rest, Lax>
		: 0;

type DecodeSequence<Code, Rest, Lax, All = Sequences> =
	All extends [[infer Start, infer Count, infer Lowest], ...infer Others]
		? Compare<Code, Start> extends '<' ? DecodeSequence<Code, Rest, Lax, Others>
			: DecodeOthers<Rest, Count, Subtract<Code, Start>> extends [infer Value, infer After]
				? Compare<Value, Lowest> extends '<' ? 0
					: Lax extends 'true' ? [Value, After]
					: Compare<Value, 'BgB1'> extends '>' ? 0
					: [Compare<Value, 'æs5'>, Compare<Value, 'iÎ5'>] extends ['>' | '=', '<' | '='] ? 0 : [Value, After]
				: 0
		: 0;

type DecodeOthers<S, Count, Value> =
	Count extends '0' ? [Value, S]
		: IsContinuation<S> extends true
			? S extends `${infer Char}${infer Rest}` ? DecodeOthers<Rest, SubtractOne<Count>, Add<Multiply<Value, 'Å'>, Subtract<CodeOf[Char], 'S1'>>> : 0
			: 0;

/** Negative positions count from the end. */
export type BytePosition<Position, Size> =
	Position extends `-${string}` ? Add<Increment<Size>, Position> extends infer Start ? Start extends `-${string}` ? '0' : Start : never : Position;

/** Nil and a position when something is not valid. */
export type LengthOfText<S, From, To, Lax, Count = '0'> =
	Compare<From, To> extends '>' ? [Count]
		: DecodeFirst<S, Lax> extends [unknown, infer Rest] ? LengthOfText<Rest, Add<From, Subtract<Length<S>, Length<Rest>>>, To, Lax, Increment<Count>> : ['nil', From];

export type CodesOfText<S, From, To, Lax, Codes extends unknown[] = []> =
	Compare<From, To> extends '>' ? Codes
		: DecodeFirst<S, Lax> extends [infer Code, infer Rest] ? CodesOfText<Rest, Add<From, Subtract<Length<S>, Length<Rest>>>, To, Lax, [...Codes, Code]> : '!invalid UTF-8 code';

/** The start of the character after the one at a position, and its number. */
export type NextCode<Text, Position, Lax> =
	Text extends never ? never
		: SkipCharacter<Position extends '0' ? Text : Drop<Text, Position>, Position extends '0' ? '1' : AddOne<Position>> extends [infer Rest, infer Start]
			? Rest extends '' ? ['nil']
				: DecodeFirst<Rest, Lax> extends [infer Code, infer After]
					? IsContinuation<After> extends true ? '!invalid UTF-8 code' : [Start, Code]
					: '!invalid UTF-8 code'
			: never;

type SkipCharacter<S, Position> =
	IsContinuation<S> extends true ? S extends `${string}${infer Rest}` ? SkipCharacter<Rest, AddOne<Position>> : never : [S, Position];

/** Where character `Count` from a position starts and ends, or nil. */
export type OffsetOf<Text, Count, Position> =
	Count extends '0' ? EndingAt<Text, StartOf<Text, Position>>
		: IsContinuation<Drop<Text, SubtractOne<Position>>> extends true ? '!initial position is a continuation byte'
		: Count extends `-${infer Back}` ? Backward<Text, Position, Back> : Forward<Text, Position, Count, Length<Text>>;

type StartOf<Text, Position> =
	Position extends '1' ? Position : IsContinuation<Drop<Text, SubtractOne<Position>>> extends true ? StartOf<Text, SubtractOne<Position>> : Position;

type Backward<Text, Position, Count> =
	Count extends '0' ? EndingAt<Text, Position>
		: Position extends '1' ? ['nil'] : Backward<Text, StartOf<Text, SubtractOne<Position>>, SubtractOne<Count>>;

type Forward<Text, Position, Count, Size> =
	Count extends '1' ? EndingAt<Text, Position>
		: Compare<Position, Size> extends '>' ? ['nil']
		: SkipCharacter<Drop<Text, Position>, AddOne<Position>> extends [unknown, infer Next] ? Forward<Text, Next, SubtractOne<Count>, Size> : never;

type EndingAt<Text, Position> =
	Position extends '' ? never
		: SkipCharacter<Drop<Text, Position>, AddOne<Position>> extends [unknown, infer Next] ? [Position, Compare<Position, Length<Text>> extends '>' ? Position : SubtractOne<Next>] : never;

export type EncodeCodes<Codes, Result extends string = '"', Position extends unknown[] = [0]> =
	Codes extends [infer Code, ...infer Rest]
		? Code extends `-${string}` ? `!bad argument #${Position['length'] & number} to 'utf8.char' (value out of range)`
			: Compare<Code, 'maomL'> extends '>' ? `!bad argument #${Position['length'] & number} to 'utf8.char' (value out of range)`
			: EncodeCode<Code> extends infer Bytes extends string ? EncodeCodes<Rest, `${Result}${Bytes}`, [...Position, 0]> : never
		: Result;
