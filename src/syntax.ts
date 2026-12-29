/**
 * The text of syntax errors. The parser only gives a message and the tokens that were left, so that everything else is
 * left to do for programs that have an error.
 *
 * - `near ` at the end of a message gets the token
 * - `(to close)` becomes what has to be closed and its line, when that is another one
 * - `¤` is the line of the token, and then the error itself is at the line of `Other`
 */
import type { EncodeRest } from './bytes.ts';
import type { Text } from './evaluate.ts';
import type { Empty, Fuel, SmallTank } from './fuel.ts';
import type { Compare, ToText } from './integers.ts';
import type { LineOf, Tokens } from './lexer.ts';
import type { Glue } from './strings.ts';
import type { CodeOf } from './tables.ts';

export type SyntaxError<Message extends string, Position, Other = 0> = ['!', Message, Position, Other];

/** Characters that cannot be shown are a number, which is that of the first byte. */
type ShownCharacter<Char extends string> =
	EncodeRest<Char> extends `${infer Byte}${string}`
		? [Compare<CodeOf[Byte], 'V'>, Compare<CodeOf[Byte], 'R1'>] extends ['>', '<'] ? Byte : Glue<'<\\', ToText<CodeOf[Byte]>, '>'> : never;

/** The token does not say what was around the text. */
type Quoted<Content extends string, Source> =
	Source extends `${string}"${Content}"${string}` ? `"${Content}"` : Source extends `${string}[[${Content}]]${string}` ? `[[${Content}]]` : `'${Content}'`;

type Shown<Token, Source> =
	Token extends '$' ? '<eof>'
		: Token extends `‹${infer Name}›` ? `'${Name}'`
		: Token extends `"${infer Content}` ? Quoted<Content, Source> extends infer All extends string ? `'${All}'` : never
		: Token extends `'${infer Char}'` ? Glue<'\'', ShownCharacter<Char>, '\''>
		: Token extends `#${infer Digits}` ? Digits extends '' ? '\'#\'' : Text<Digits> extends infer Number extends string ? `'${Number}'` : never
		: `'${Token & string}'`;

type Opening = 'if' | 'for' | 'while' | 'repeat' | 'function' | 'do' | '(' | '{' | '[';
type Closing = 'end' | 'until' | ')' | '}' | ']';

/**
 * Goes through the tokens until `Stop`, and gives what is open there as `[kind, tokens, outer, whether its own 'do' is
 * still to come]`, and the last token before it.
 */
type Walk<T, Stop, Open, Last, F extends Fuel = SmallTank> =
	F extends Empty ? ['paused', T, Open, Last]
		: T extends Stop ? [Open, Last]
		: T extends `${infer Token}¦${infer Rest}`
			? Token extends Opening
				? Walk<
					Rest,
					Stop,
					Token extends 'do' ? Open extends [infer Kind, infer Start, infer Outer, true] ? [Kind, Start, Outer, false] : [Token, T, Open, false]
						: [Token, T, Open, Token extends 'for' | 'while' ? true : false],
					T,
					F['n']
				>
				: Token extends Closing
					? Open extends [unknown, unknown, infer Outer, unknown] ? Outer extends 'stop' ? [Open, T] : Walk<Rest, Stop, Outer, T, F['n']> : Walk<Rest, Stop, Open, T, F['n']>
					: Walk<Rest, Stop, Open, T, F['n']>
			: [Open, Last];

type WalkTo<T, Stop, Open = [], Last = T> =
	Walk<T, Stop, Open, Last> extends infer Found
		? Found extends ['paused', infer T2, infer Open2, infer Last2] ? WalkTo<T2, Stop, Open2, Last2> : Found
		: never;

/** What is open, up to the function. */
type InFunction<Open> =
	Open extends [infer Kind, infer Start, infer Outer, infer Waits] ? [Kind, Start, Kind extends 'function' ? 'stop' : InFunction<Outer>, Waits] : [];

/** The tokens at the end of the function that a position is in. */
export type EndOfFunction<Source, Position> =
	WalkTo<Tokens<Source>, OwnTokens<Position>> extends [infer Open, unknown] ? WalkTo<OwnTokens<Position>, '$¦', InFunction<Open>> extends [unknown, infer Last] ? Last : never : never;

type ToClose<Source, Position, Line> =
	WalkTo<Tokens<Source>, Position> extends [[infer Kind extends string, infer Start, unknown, unknown], unknown]
		? LineOf<Source, Start> extends infer Opened extends string ? Opened extends Line ? '' : ` (to close '${Kind}' at line ${Opened})` : never
		: '';

/** Loaded code has its number at the end. */
type OwnTokens<Position> = Position extends `${infer Own}⟩${string}` ? Own : Position;

type Describe<Message, Position, Other, Source, Prefix extends string> =
	[LineOf<Source, Position>, Position extends `!${infer Lexed}¦${string}` ? Lexed : Message] extends [infer Line extends string, infer Reason extends string]
		? Reason extends `${infer Start}¤${infer End}`
			? LineOf<Source, Position extends `!${string}` ? '$¦' : Other extends 0 ? EndOfFunction<Source, Position> : Other> extends infer Here extends string
				? `${Prefix}${Here}: ${Start}${Line}${End}` : never
			: Reason extends `${infer Start}near ` ? Glue<Prefix, Line, ': ', Near<Start, Position, Source, Line>>
			: `${Prefix}${Line}: ${Reason}`
		: never;

type Near<Start extends string, Position, Source, Line> =
	Position extends `${infer Token}¦${string}`
		? Glue<Start extends `${infer Wanted} (to close) ` ? Glue<Wanted, ToClose<Source, Position, Line>, ' '> : Start, 'near ', Shown<Token, Source>>
		: never;

/** What real Lua says, after its line. */
export type ErrorText<Error, Source, Prefix extends string> =
	Error extends ['!', infer Message, infer Position, infer Other] ? Describe<Message, OwnTokens<Position>, OwnTokens<Other>, Source, Prefix> : never;
