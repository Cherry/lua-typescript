/**
 * Source to tokens, all of them before the parser starts. They become one string where every token ends in `¦`, so that
 * the parser takes the next one with a single template match, and can look further ahead with another.
 *
 * Keywords and operators are themselves, names are `‹name›`, numbers start with `#` and strings with `"`. The end is
 * `$`, a character that means nothing is in quotes, and `!` starts a message about something that is not a token.
 *
 * Lines are split at their spaces. The compiler remembers what a type with the same arguments gave before, so words that
 * a program uses all the time, like `local`, cost next to nothing after the first.
 */

import type { ByteOf, EncodeCode, EncodeRest } from './bytes.ts';
import type { Empty, Fuel, FullTank } from './fuel.ts';
import type {
	Add,
	Compare,
	FromText,
	Increment,
	Multiply,
	ToText,
	TrimZeros,
} from './integers.ts';
import type { ParseNumeral } from './library.ts';
import type { Glue } from './strings.ts';
import type { FromHexadecimal } from './tables.ts';

type Lower = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j' | 'k' | 'l' | 'm' | 'n' | 'o' | 'p' | 'q' | 'r' | 's' | 't' | 'u' | 'v' | 'w' | 'x' | 'y' | 'z';
type Letter = Lower | Uppercase<Lower> | '_';
type Decimal = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
type WordChar = Letter | Decimal;
type Space = ' ' | '\n' | '\t' | '\r' | '\v' | '\f';

type Keyword =
	| 'and' | 'break' | 'do' | 'else' | 'elseif' | 'end' | 'false' | 'for' | 'function' | 'goto' | 'if' | 'in'
	| 'local' | 'nil' | 'not' | 'or' | 'repeat' | 'return' | 'then' | 'true' | 'until' | 'while';

type LongOperator = '==' | '~=' | '<=' | '>=' | '//' | '..' | '<<' | '>>' | '::';
type Operator =
	| '+' | '-' | '*' | '/' | '^' | '%' | '#' | '<' | '>' | '=' | '(' | ')' | '{' | '}' | '[' | ']' | ';' | ':' | ',' | '.' | '&' | '|' | '~';

/** What makes splitting a line at its spaces wrong. */
type Delimiter = '"' | '\'' | '--' | '[[' | '[=';

/** Looking for a word in a text is much faster than comparing it with each part of a union. */
type Keywords = ' and break do else elseif end false for function goto if in local nil not or repeat return then true until while ';

type Name<Text extends string> = Keywords extends `${string} ${Text} ${string}` ? `${Text}¦` : `‹${Text}›¦`;

type ScanWord<S, Text extends string, Tokens extends string> =
	S extends `${infer Char}${infer Second}${infer Rest}`
		? Char extends WordChar
			? Second extends WordChar ? ScanWord<Rest, `${Text}${Char}${Second}`, Tokens> : Scan<`${Second}${Rest}`, `${Tokens}${Name<`${Text}${Char}`>}`>
			: Scan<S, `${Tokens}${Name<Text>}`>
		: S extends '' ? `${Tokens}${Name<Text>}`
		: S extends WordChar ? `${Tokens}${Name<`${Text}${S}`>}`
		: Scan<S, `${Tokens}${Name<Text>}`>;

type ScanNumber<S, Text extends string, Tokens extends string> =
	S extends `${infer Char}${infer Rest}`
		? Char extends Decimal ? ScanNumber<Rest, `${Text}${Char}`, Tokens>
			: Char extends Letter | '.' ? ScanLongNumber<S, Text, Tokens>
			: Scan<S, Glue<Tokens, '#', FromText<Text>, '¦'>>
		: Glue<Tokens, '#', FromText<Text>, '¦'>;

/** Everything that looks like it is still the same number. Only the letter of an exponent can have a sign after it. */
type ScanLongNumber<S, Text extends string, Tokens extends string> =
	S extends `${infer Char}${infer Rest}`
		? Char extends WordChar | '.'
			? Char extends (Text extends `0${'x' | 'X'}${string}` ? 'p' | 'P' : 'e' | 'E')
				? Rest extends `${infer Sign extends '+' | '-'}${infer After}` ? ScanLongNumber<After, `${Text}${Char}${Sign}`, Tokens> : ScanLongNumber<Rest, `${Text}${Char}`, Tokens>
				: ScanLongNumber<Rest, `${Text}${Char}`, Tokens>
			: Scan<S, `${Tokens}${LongNumber<Text>}`>
		: `${Tokens}${LongNumber<Text>}`;

type LongNumber<Text extends string> =
	ParseNumeral<Lowercase<Text>> extends infer Value extends string ? Value extends 'nil' ? Glue<'!malformed number near \'', Malformed<Text>, '\'¦'> : `#${Value}¦` : never;

/** Lua stops after the first letter that cannot be in a number. */
type Malformed<S, Result extends string = '', Exponent = S extends `0${'x' | 'X'}${string}` ? 'p' | 'P' : 'e' | 'E'> =
	S extends `${infer Char}${infer Rest}`
		? Char extends Exponent ? Rest extends `${infer Sign extends '+' | '-'}${infer After}` ? Malformed<After, `${Result}${Char}${Sign}`, Exponent> : Malformed<Rest, `${Result}${Char}`, Exponent>
			: Char extends Decimal | '.' ? Malformed<Rest, `${Result}${Char}`, Exponent>
			: string extends FromHexadecimal[Lowercase<Char>] ? `${Result}${Char}` extends '0x' | '0X' ? Malformed<Rest, `${Result}${Char}`, Exponent> : `${Result}${Char}`
			: Malformed<Rest, `${Result}${Char}`, Exponent>
		: Result;

/** Tokens of a piece of source without spaces, strings or comments. */
type Scan<S, Tokens extends string = ''> =
	S extends '' ? Tokens
		: S extends Keyword | Operator | LongOperator ? `${Tokens}${S}¦`
		: S extends `${infer Char}${infer Rest}`
			? Char extends Letter ? ScanWord<Rest, Char, Tokens>
				: Char extends Decimal ? ScanNumber<Rest, Char, Tokens>
				: Char extends Space ? Scan<Rest, Tokens>
				: Rest extends `${infer Second}${infer After}`
					? `${Char}${Second}` extends LongOperator
						? S extends `...${infer End}` ? Scan<End, `${Tokens}...¦`> : Scan<After, `${Tokens}${Char}${Second}¦`>
						: S extends `.${Decimal}${string}` ? ScanLongNumber<S, '', Tokens> : ScanOperator<Char, Rest, Tokens>
					: ScanOperator<Char, Rest, Tokens>
			: never;

type ScanOperator<Char extends string, Rest, Tokens extends string> =
	Char extends Operator ? Scan<Rest, `${Tokens}${Char}¦`>
		: Glue<Tokens, '\'', EncodeRest<Char>, '\'¦'>;

/** Commas split long lines too, since a long list without spaces would be too much for `Scan`. */
type SomeWords<Line, Tokens extends string, F extends Fuel> =
	F extends Empty ? [Line, Tokens]
		: (Line extends `${infer Word} ${infer Rest}`
			? Word extends `${infer Start},${infer End}` ? [`${End} ${Rest}`, Start, ',¦'] : [Rest, Word, '']
			: Line extends `${infer Start},${infer End}` ? [End, Start, ',¦']
			: 0
		) extends [infer NextLine, infer Piece, infer Comma extends string]
			? SomeWords<NextLine, `${Tokens}${Scan<Piece>}${Comma}`, F['n']>
			: `${Tokens}${Scan<Line>}`;

/** The compiler stops after 1,000 tail calls, so this and the other loops here start again before that. */
type LongWords<Line, Tokens extends string = ''> =
	SomeWords<Line, Tokens, FullTank> extends infer Found
		? Found extends string ? Found : Found extends [infer Rest, infer Tokens2 extends string] ? LongWords<Rest, Tokens2> : never
		: never;

type Commas = `${string},${string},${string},${string},${string},${string},${string},${string},${string}`;
type Spaces = `${string} ${string} ${string} ${string} ${string} ${string} ${string} ${string} ${string}`;
type LongLine = `${Commas}${Commas}` | `${Spaces}${Spaces}${Spaces}${Spaces}${Spaces}${Spaces}${Spaces}${Spaces}`;

/** A type of its own, because the compiler works with every part of a long line when it narrows to one. */
type IsLong<Line> = Line extends LongLine ? true : false;
type Words<Line> = IsLong<Line> extends true ? LongWords<Line> : ShortWords<Line>;

type ShortWords<Line, Tokens extends string = ''> =
	Line extends `${infer A} ${infer B} ${infer Rest}` ? ShortWords<Rest, `${Tokens}${Scan<A>}${Scan<B>}`>
		: Line extends `${infer Word} ${infer Rest}` ? `${Tokens}${Scan<Word>}${Scan<Rest>}` : `${Tokens}${Scan<Line>}`;

type Before<S, Text extends string> = S extends `${infer Start}${Text}${string}` ? Start : S;

/** The part of a line before its first string or comment. */
type Plain<Line> = Before<Before<Before<Before<Before<Line, '"'>, '\''>, '--'>, '[['>, '[='>;

/** Tokens up to the end of the next string or comment, and the source after it. */
type Delimited<S, Line> =
	S extends '' ? never
		: Plain<Line> extends infer Start extends string
			? S extends `${Start}${infer Rest}`
				? (Rest extends `--${infer Comment}` ? SkipComment<Comment, LongBracket<Comment>>
					: (Rest extends `${infer Quote extends '"' | '\''}${infer Text}` ? Quoted<Text, Quote> : LongBracket<Rest>) extends infer Found
						? Found extends [infer Text extends string, infer After] ? [Glue<'"', EncodeRest<Text>, '¦'>, After]
							: Found extends { error: infer Message extends string; } ? [Glue<'!', EncodeRest<Message>, '¦'>, '']
							: Found extends 'none' ? [`!invalid long string delimiter near '${Delimiting<Rest>}'¦`, '']
							: ['!unfinished long string (starting at line ¤) near <eof>¦', '']
						: never) extends [infer Token extends string, infer After]
					? Words<Start> extends infer Found extends string ? [`${Found}${Token}`, After] : never
					: never
				: never
			: never;

type SkipComment<Comment, Long> =
	Long extends [string, infer After] ? ['', After]
		: Long extends 'unfinished' ? ['!unfinished long comment (starting at line ¤) near <eof>¦', '']
		: ['', Comment extends `${string}\n${infer After}` ? `\n${After}` : ''];

type LongBracket<S> = S extends `[${infer Rest}` ? BracketLevel<Rest> : 'none';

type Delimiting<S, Result extends string = ''> = S extends `${infer Char extends '[' | '='}${infer Rest}` ? Delimiting<Rest, `${Result}${Char}`> : Result;

/** A long bracket can have any number of equals signs. Only its exact closing delimiter ends it. */
type BracketLevel<S, Level extends string = ''> =
	S extends `=${infer Rest}` ? BracketLevel<Rest, `${Level}=`>
		: S extends `[${infer Rest}`
			? Rest extends `${infer Text}]${Level}]${infer After}` ? [Text extends `\n${infer Trimmed}` ? Trimmed : Text, After] : 'unfinished'
			: 'none';

type Quoted<S, Quote extends string> =
	S extends `${infer Text}${Quote}${infer Rest}`
		? Text extends `${string}${'\\' | '\n'}${string}` ? Escaped<S, Quote> : [Text, Rest]
		: Escaped<S, Quote>;

/** `Text` is all that Lua has read of the string, with the escape sequences before the last one replaced. */
type StringError<Message extends string, Quote extends string, Text extends string> = { error: `${Message} near '${Quote}${Text}'`; };

/** The end of the line comes before that of the string, unless this is where the source ends. */
type Unfinished<S, Quote extends string, Result extends string> =
	S extends `${infer Line}\n${infer Rest}` ? Rest extends '' ? UnfinishedAtEnd : StringError<'unfinished string', Quote, `${Result}${Line}`> : UnfinishedAtEnd;
type UnfinishedAtEnd = { error: 'unfinished string near <eof>'; };

interface Escapes { 'n': '\n'; 't': '\t'; 'r': '\r'; 'a': '\u{7}'; 'b': '\b'; 'f': '\f'; 'v': '\v'; '\\': '\\'; '"': '"'; '\'': '\''; '\n': '\n'; }

type Escaped<S, Quote extends string, Result extends string = ''> =
	S extends '' ? UnfinishedAtEnd
		: Before<S, Quote> extends `${infer Start}\\${string}`
			? Start extends `${string}\n${string}` ? Unfinished<S, Quote, Result>
				: S extends `${Start}\\${infer Escape}${infer After}`
					? Escape extends keyof Escapes | 'z' ? Escaped<Escape extends 'z' ? SkipSpace<After> : After, Quote, `${Result}${Start}${Escape extends keyof Escapes ? Escapes[Escape] : ''}`>
						: Escape extends Decimal ? AfterDecimal<DecimalDigits<`${Escape}${After}`>, Quote, `${Result}${Start}`>
						: Escape extends 'x' ? AfterHexadecimal<After, Quote, `${Result}${Start}`>
						: Escape extends 'u' ? AfterUnicode<After, Quote, `${Result}${Start}`>
						: StringError<'invalid escape sequence', Quote, `${Result}${Start}\\${Escape}`>
					: UnfinishedAtEnd
			: S extends `${infer Text}${Quote}${infer Rest}`
				? Text extends `${string}\n${string}` ? Unfinished<S, Quote, Result> : [`${Result}${Text}`, Rest]
				: Unfinished<S, Quote, Result>;

type FirstCharacter<S> = S extends `${infer Char}${string}` ? Char : '';

type SkipSpace<S> = S extends `${Space}${infer Rest}` ? SkipSpace<Rest> : S;

type AfterDecimal<Found, Quote extends string, Result extends string> =
	Found extends [infer Digits extends string, infer Rest]
		? ByteOf<FromText<Digits>> extends infer Char extends string
			? string extends Char ? StringError<'decimal escape too large', Quote, `${Result}\\${Digits}${FirstCharacter<Rest>}`> : Escaped<Rest, Quote, `${Result}${Char}`>
			: never
		: never;

type DecimalDigits<S, Digits extends string = ''> =
	Digits extends `${infer _0}${infer _1}${infer _2}` ? _2 extends '' ? NextDecimal<S, Digits> : [Digits, S] : NextDecimal<S, Digits>;
type NextDecimal<S, Digits extends string> =
	S extends `${infer Char extends Decimal}${infer Rest}` ? DecimalDigits<Rest, `${Digits}${Char}`> : [Digits, S];


/** Exactly two digits. */
type AfterHexadecimal<S, Quote extends string, Result extends string> =
	S extends `${infer High}${infer Low}${infer Rest}`
		? [FromHexadecimal[Lowercase<High>], FromHexadecimal[Lowercase<Low>]] extends [infer A, infer B]
			? string extends A ? StringError<'hexadecimal digit expected', Quote, `${Result}\\x${High}`>
				: string extends B ? StringError<'hexadecimal digit expected', Quote, `${Result}\\x${High}${Low}`>
				: Add<Multiply<A, 'G'>, B> extends infer Code ? Escaped<Rest, Quote, Glue<Result, ByteOf<TrimZeros<Code>>>> : never
			: never
		: StringError<'hexadecimal digit expected', Quote, `${Result}\\x${S & string}`>;

type AfterUnicode<S, Quote extends string, Result extends string> =
	S extends `{${infer Text}` ? UnicodeDigits<Text> extends infer Found
		? Found extends [infer Code, infer Rest] ? Escaped<Rest, Quote, Glue<Result, EncodeCode<Code>>>
			: Found extends { message: infer Message extends string; digits: infer Digits extends string; } ? StringError<Message, Quote, `${Result}\\u{${Digits}`> : never
		: never
		: StringError<'missing \'{\'', Quote, `${Result}\\u${FirstCharacter<S>}`>;

/** Codes can be up to 2^31, and Lua looks at that before it reads one more digit. */
type UnicodeDigits<S, Value = '0', Digits extends string = ''> =
	S extends `${infer Char}${infer Rest}`
		? string extends FromHexadecimal[Lowercase<Char>]
			? Digits extends '' ? { message: 'hexadecimal digit expected'; digits: Char; }
				: Char extends '}' ? [TrimZeros<Value>, Rest] : { message: 'missing \'}\''; digits: `${Digits}${Char}`; }
			: Compare<Value, 'SÒLY1'> extends '<' ? UnicodeDigits<Rest, Add<Multiply<Value, 'G'>, FromHexadecimal[Lowercase<Char>]>, `${Digits}${Char}`>
			: { message: 'UTF-8 value too large'; digits: `${Digits}${Char}`; }
		: { message: Digits extends '' ? 'hexadecimal digit expected' : 'missing \'}\''; digits: Digits; };

type SomeLines<S, Tokens extends string, F extends Fuel> =
	F extends Empty ? [S, Tokens]
		: S extends `${infer Line}\n${infer Rest}`
			? Line extends `${string}${Delimiter}${string}`
				? Delimited<S, Line> extends [infer Found extends string, infer After] ? SomeLines<After, `${Tokens}${Found}`, F['n']> : never
				: SomeLines<Rest, Glue<Tokens, Words<Line>>, F['n']>
			: S extends '' ? `${Tokens}$¦` : SomeLines<`${S & string}\n`, Tokens, F['n']>;

type Lines<S, Tokens extends string = ''> =
	SomeLines<S, Tokens, FullTank> extends infer Found
		? Found extends string ? Found : Found extends [infer Rest, infer Tokens2 extends string] ? Lines<Rest, Tokens2> : never
		: never;

type SomeNewlines<S, Result extends string, F extends Fuel> =
	S extends `${infer Before}\r${infer After}`
		? F extends Empty ? [S, Result]
			: Before extends `${string}\n` ? SomeNewlines<After, `${Result}${Before}`, F['n']>
			: SomeNewlines<After extends `\n${infer Rest}` ? Rest : After, `${Result}${Before}\n`, F['n']>
		: `${Result}${S & string}`;

/** Lua counts CR, LF, CRLF and LFCR as one newline each, including inside long strings. */
type Normalize<S, Result extends string = ''> =
	SomeNewlines<S, Result, FullTank> extends infer Found
		? Found extends string ? Found : Found extends [infer Rest, infer Result2 extends string] ? Normalize<Rest, Result2> : never
		: never;

export type Tokens<Source> = Source extends string ? Source extends `${string}\r${string}` ? Lines<Normalize<Source>> : Lines<Source> : never;

/** The line of a token, from the tokens that start with it. Only errors need this, so it goes through the source again. */
export type LineOf<Source, Rest> =
	Rest extends string ? Tokens<Source> extends `${infer Start}${Rest}` ? ToText<FindLine<Normalize<Source>, Start>> : '?' : never;

type SomeOfLine<S, Start, Line, F extends Fuel> =
	F extends Empty ? [S, Start, Line]
		: S extends `${infer Text}\n${infer Rest}`
			? (Text extends `${string}${Delimiter}${string}` ? Delimited<S, Text> : [Words<Text>, `\n${Rest}`]) extends [infer Found extends string, infer After extends string]
				? CountLines<S, SkipLine<After>, Line> extends infer Next
					? Found extends '' ? SomeOfLine<SkipLine<After>, Start, Next, F['n']>
						: Start extends `${Found}${infer More}` ? SomeOfLine<SkipLine<After>, More, Next, F['n']> : Line
					: never
				: never
			: Line;

type FindLine<S, Start, Line = '1'> =
	SomeOfLine<S, Start, Line, FullTank> extends infer Found
		? Found extends [infer S2, infer Start2, infer Line2] ? FindLine<S2, Start2, Line2> : Found
		: never;

type SkipLine<S> = S extends `\n${infer Rest}` ? Rest : S;

type CountLines<S, Rest extends string, Line> = S extends `${infer Skipped}${Rest}` ? AddLines<Skipped, Line> : Line;
type AddLines<S, Line> = S extends `${string}\n${infer Rest}` ? AddLines<Rest, Increment<Line>> : Line;
