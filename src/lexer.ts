/**
 * Source to tokens, all of them before the parser starts. They become one string where every token ends in `¦`, so that
 * the parser takes the next one with a single template match, and can look further ahead with another.
 *
 * Keywords and operators are themselves, names are `‹name›`, numbers start with `#` and strings with `"`. The end is
 * `$`, and `!` starts a message about something that is not a token.
 *
 * Lines are split at their spaces. The compiler remembers what a type with the same arguments gave before, so words that
 * a program uses all the time, like `local`, cost next to nothing after the first.
 */
import type { Wrap } from './bits.ts';
import type {
	Add,
	FromText,
	Increment,
	Multiply,
	ToText,
	TrimZeros,
} from './integers.ts';
import type { CharOf, FromHexadecimal } from './tables.ts';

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

type Name<Text extends string> = Text extends Keyword ? `${Text}¦` : `‹${Text}›¦`;

type ScanWord<S, Text extends string, Tokens extends string> =
	S extends `${infer Char}${infer Rest}`
		? Char extends WordChar ? ScanWord<Rest, `${Text}${Char}`, Tokens> : Scan<S, `${Tokens}${Name<Text>}`>
		: `${Tokens}${Name<Text>}`;

type ScanNumber<S, Text extends string, Tokens extends string> =
	S extends `${infer Char}${infer Rest}`
		? Char extends Decimal ? ScanNumber<Rest, `${Text}${Char}`, Tokens>
			: Char extends Letter
				? [Text, Char] extends ['0', 'x' | 'X'] ? ScanHexadecimal<Rest, '', Tokens> : `${Tokens}!malformed number near '${Char}'¦`
				: S extends `.${Decimal}${string}` ? `${Tokens}!only integers are supported, not floats¦`
				: Scan<S, `${Tokens}#${FromText<Text>}¦`>
		: `${Tokens}#${FromText<Text>}¦`;

type ScanHexadecimal<S, Value extends string, Tokens extends string> =
	S extends `${infer Char}${infer Rest}`
		? string extends FromHexadecimal[Lowercase<Char>]
			? Char extends Letter ? `${Tokens}!malformed number near '${Char}'¦` : Value extends '' ? `${Tokens}!malformed number near '0x'¦` : Scan<S, `${Tokens}#${Wrap<Value> & string}¦`>
			: ScanHexadecimal<Rest, Add<Multiply<Value extends '' ? '0' : Value, 'G'>, FromHexadecimal[Lowercase<Char>]>, Tokens>
		: Value extends '' ? `${Tokens}!malformed number near '0x'¦` : `${Tokens}#${Wrap<Value> & string}¦`;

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
						: S extends `.${Decimal}${string}` ? `${Tokens}!only integers are supported, not floats¦` : ScanOperator<Char, Rest, Tokens>
					: ScanOperator<Char, Rest, Tokens>
			: never;

type ScanOperator<Char extends string, Rest, Tokens extends string> =
	Char extends Operator ? Scan<Rest, `${Tokens}${Char}¦`>
		: `${Tokens}!unexpected symbol near '${Char}'¦`;

type Words<Line, Tokens extends string = ''> =
	Line extends `${infer Word} ${infer Rest}` ? Words<Rest, `${Tokens}${Scan<Word>}`> : `${Tokens}${Scan<Line>}`;

type Before<S, Text extends string> = S extends `${infer Start}${Text}${string}` ? Start : S;

/** The part of a line before its first string or comment. */
type Plain<Line> = Before<Before<Before<Before<Before<Line, '"'>, '\''>, '--'>, '[['>, '[='>;

/** Tokens up to the end of the next string or comment, and the source after it. */
type Delimited<S, Line> =
	Plain<Line> extends infer Start extends string
		? S extends `${Start}${infer Rest}`
			? Rest extends `--${infer Comment}`
				? LongBracket<Comment> extends [string, infer After] ? [Words<Start>, After]
					: LongBracket<Comment> extends 'unfinished' ? [`${Words<Start>}!unfinished long comment¦`, '']
					: [Words<Start>, Comment extends `${string}\n${infer After}` ? `\n${After}` : '']
				: (Rest extends `${infer Quote extends '"' | '\''}${infer Text}` ? Quoted<Text, Quote> : LongBracket<Rest>) extends infer Found
					? Found extends [infer Text extends string, infer After] ? [`${Words<Start>}"${Text}¦`, After]
						: Found extends { error: infer Message extends string; } ? [`${Words<Start>}!${Message}¦`, '']
						: Found extends 'none' ? [`${Words<Start>}!invalid long string delimiter¦`, '']
						: [`${Words<Start>}!unfinished string¦`, '']
					: never
			: never
		: never;

type LongBracket<S> = S extends `[${infer Rest}` ? BracketLevel<Rest> : 'none';

/** A long bracket can have any number of equals signs. Only its exact closing delimiter ends it. */
type BracketLevel<S, Level extends string = ''> =
	S extends `=${infer Rest}` ? BracketLevel<Rest, `${Level}=`>
		: S extends `[${infer Rest}`
			? Rest extends `${infer Text}]${Level}]${infer After}` ? [Text extends `\n${infer Trimmed}` ? Trimmed : Text, After] : 'unfinished'
			: 'none';

type Quoted<S, Quote extends string> =
	S extends `${infer Text}${Quote}${infer Rest}`
		? Text extends `${string}${'\\' | '\n'}${string}` ? Escaped<S, Quote> : [Text, Rest]
		: 'unfinished';

interface Escapes { 'n': '\n'; 't': '\t'; 'r': '\r'; 'a': '\u{7}'; 'b': '\b'; 'f': '\f'; 'v': '\v'; '\\': '\\'; '"': '"'; '\'': '\''; '\n': '\n'; }

type Escaped<S, Quote extends string, Result extends string = ''> =
	S extends `${infer Text}${Quote}${infer Rest}`
		? Text extends `${infer Start}\\${string}`
			? Start extends `${string}\n${string}` ? 'unfinished'
				: S extends `${Start}\\${infer Escape}${infer After}`
					? Escape extends keyof Escapes ? Escaped<After, Quote, `${Result}${Start}${Escapes[Escape]}`>
						: Escape extends 'z' ? Escaped<SkipSpace<After>, Quote, `${Result}${Start}`>
						: Escape extends Decimal ? AfterCode<DecimalCode<`${Escape}${After}`>, Quote, `${Result}${Start}`>
						: Escape extends 'x' | 'u' ? AfterCode<HexadecimalCode<Escape, After>, Quote, `${Result}${Start}`>
						: { error: 'invalid escape sequence'; }
					: never
			: Text extends `${string}\n${string}` ? 'unfinished' : [`${Result}${Text}`, Rest]
		: 'unfinished';

type SkipSpace<S> = S extends `${Space}${infer Rest}` ? SkipSpace<Rest> : S;

type AfterCode<Found, Quote extends string, Result extends string> =
	Found extends [infer Code, infer Rest]
		? Code extends 'invalid' ? { error: 'invalid escape sequence'; }
			: Code extends keyof CharOf ? Escaped<Rest, Quote, `${Result}${CharOf[Code]}`> : { error: 'this character code is not supported'; }
		: { error: 'invalid escape sequence'; };

type DecimalCode<S, Digits extends string = ''> =
	Digits extends `${infer _0}${infer _1}${infer _2}` ? _2 extends '' ? NextDecimal<S, Digits> : [FromText<Digits>, S] : NextDecimal<S, Digits>;
type NextDecimal<S, Digits extends string> =
	S extends `${infer Char extends Decimal}${infer Rest}` ? DecimalCode<Rest, `${Digits}${Char}`> : [FromText<Digits>, S];

type HexadecimalCode<Kind, S> =
	Kind extends 'x' ? S extends `${infer High}${infer Low}${infer Rest}` ? [FromHexadecimalText<`${High}${Low}`>, Rest] : 'invalid'
		: S extends `{${infer Text}}${infer Rest}` ? Text extends '' ? 'invalid' : [FromHexadecimalText<Text>, Rest] : 'invalid';

type FromHexadecimalText<S, Value = '0'> =
	S extends `${infer Char}${infer Rest}`
		? string extends FromHexadecimal[Lowercase<Char>] ? 'invalid' : FromHexadecimalText<Rest, Add<Multiply<Value, 'G'>, FromHexadecimal[Lowercase<Char>]>>
		: TrimZeros<Value>;

type Lines<S, Tokens extends string = ''> =
	S extends `${infer Line}\n${infer Rest}`
		? Line extends `${string}${Delimiter}${string}`
			? Delimited<S, Line> extends [infer Found extends string, infer After] ? Lines<After, `${Tokens}${Found}`> : never
			: Lines<Rest, `${Tokens}${Words<Line>}`>
		: S extends '' ? `${Tokens}$¦` : Lines<`${S & string}\n`, Tokens>;

/** Lua counts CR, LF, CRLF and LFCR as one newline each, including inside long strings. */
type Normalize<S, Result extends string = ''> =
	S extends `${infer Before}\r${infer After}`
		? Before extends `${string}\n` ? Normalize<After, `${Result}${Before}`>
			: Normalize<After extends `\n${infer Rest}` ? Rest : After, `${Result}${Before}\n`>
		: `${Result}${S & string}`;

export type Tokens<Source> = Lines<Normalize<Source>>;

/** The line of a token, from the tokens that start with it. Only errors need this, so it goes through the source again. */
export type LineOf<Source, Rest> =
	Tokens<Source> extends `${infer Start}${Rest & string}` ? ToText<FindLine<Normalize<Source>, Start>> : '?';

type FindLine<S, Start, Line = '1'> =
	S extends `${infer Text}\n${infer Rest}`
		? (Text extends `${string}${Delimiter}${string}` ? Delimited<S, Text> : [Words<Text>, `\n${Rest}`]) extends [infer Found extends string, infer After extends string]
			? Found extends '' ? FindLine<SkipLine<After>, Start, CountLines<S, SkipLine<After>, Line>>
				: Start extends `${Found}${infer More}` ? FindLine<SkipLine<After>, More, CountLines<S, SkipLine<After>, Line>> : Line
			: never
		: Line;

type SkipLine<S> = S extends `\n${infer Rest}` ? Rest : S;

type CountLines<S, Rest extends string, Line> = S extends `${infer Skipped}${Rest}` ? AddLines<Skipped, Line> : Line;
type AddLines<S, Line> = S extends `${string}\n${infer Rest}` ? AddLines<Rest, Increment<Line>> : Line;
