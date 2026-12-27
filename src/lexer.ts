import type { Digit } from './tables.ts';

type Lower = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j' | 'k' | 'l' | 'm' | 'n' | 'o' | 'p' | 'q' | 'r' | 's' | 't' | 'u' | 'v' | 'w' | 'x' | 'y' | 'z';
export type Letter = Lower | Uppercase<Lower> | '_';
type WordChar = Letter | Digit;
type Space = ' ' | '\n' | '\t' | '\r';

export type Keyword =
	| 'and' | 'break' | 'do' | 'else' | 'elseif' | 'end' | 'false' | 'for' | 'function' | 'goto' | 'if' | 'in'
	| 'local' | 'nil' | 'not' | 'or' | 'repeat' | 'return' | 'then' | 'true' | 'until' | 'while';

type LongOperator = '==' | '~=' | '<=' | '>=' | '//' | '..';
type Operator = '+' | '-' | '*' | '%' | '#' | '<' | '>' | '=' | '(' | ')' | '{' | '}' | '[' | ']' | ';' | ':' | ',' | '.';

/** A syntax error, with the source that was left when it was found. */
export type SyntaxError<Message extends string, Rest> = ['!', Message, Rest];

type Word<S, Text extends string> =
	S extends `${infer Char}${infer Rest}`
		? Char extends WordChar ? Word<Rest, `${Text}${Char}`> : [Text, S]
		: [Text, ''];

/** `Digits` is lowest digit first, so each new digit goes in front. */
type NumberToken<S, Digits extends string> =
	S extends `${infer Char}${infer Rest}`
		? Char extends Digit ? NumberToken<Rest, `${Char}${Digits}`>
			: Char extends Letter ? SyntaxError<`malformed number near '${Char}'`, S>
			: S extends `.${Digit}${string}` ? SyntaxError<'only integers are supported, not floats', S>
			: [`#${TrimZeros<Digits>}`, S]
		: [`#${TrimZeros<Digits>}`, ''];

type TrimZeros<Digits extends string> = Digits extends `${infer Higher}0` ? Higher extends '' ? '0' : TrimZeros<Higher> : Digits;

type Escapes = { 'n': '\n'; 't': '\t'; 'r': '\r'; '\\': '\\'; '"': '"'; '\'': '\''; '\n': '\n'; };

/** String values start with `"`, which is what tells them apart from other values. */
type StringToken<S, Quote extends string> =
	S extends `${infer Text}${Quote}${infer Rest}`
		? Text extends `${string}\\${string}` ? EscapedString<S, Quote> : [`"${Text}`, Rest]
		: SyntaxError<'unfinished string', S>;

type EscapedString<S, Quote extends string, Text extends string = ''> =
	S extends `${infer Char}${infer Rest}`
		? Char extends Quote ? [`"${Text}`, Rest]
			: Char extends '\\'
				? Rest extends `${infer Escape extends keyof Escapes}${infer After}`
					? EscapedString<After, Quote, `${Text}${Escapes[Escape]}`>
					: SyntaxError<'invalid escape sequence', Rest>
				: EscapedString<Rest, Quote, `${Text}${Char}`>
		: SyntaxError<'unfinished string', S>;

type AfterComment<S> =
	S extends `[[${infer Comment}`
		? Comment extends `${string}]]${infer Rest}` ? Token<Rest> : SyntaxError<'unfinished long comment', S>
		: S extends `${string}\n${infer Rest}` ? Token<`\n${Rest}`> : ['', ''];

/**
 * The next token and the source after it. Names, keywords and operators are themselves, numbers start with `#`,
 * strings with `"`, and the end of the source is empty. The parser asks for the same token more than once when it
 * looks ahead, which costs little because the compiler remembers the answer.
 */
export type Token<S> =
	S extends `${infer Char}${infer Rest}`
		? Char extends Space ? Token<Rest>
			: Char extends Letter ? Word<Rest, Char>
			: Char extends Digit ? NumberToken<Rest, Char>
			: Char extends '"' | '\'' ? StringToken<Rest, Char>
			: S extends `--${infer After}` ? AfterComment<After>
			: S extends `[[${infer Text}]]${infer After}` ? [`"${Text extends `\n${infer Trimmed}` ? Trimmed : Text}`, After]
			: S extends `...${infer After}` ? ['...', After]
			: LongOrShort<Char, Rest>
		: ['', ''];

type LongOrShort<Char extends string, Rest> =
	Rest extends `${infer Second}${infer After}`
		? `${Char}${Second}` extends LongOperator ? [`${Char}${Second}`, After] : Short<Char, Rest>
		: Short<Char, Rest>;

type Short<Char extends string, Rest> =
	Char extends Operator ? [Char, Rest]
		: Char extends '/' | '^' ? SyntaxError<`'${Char}' makes floats, which are not supported`, Rest>
		: SyntaxError<`unexpected symbol near '${Char}'`, Rest>;
