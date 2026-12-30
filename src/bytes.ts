/**
 * Strings are bytes in Lua, and text is in UTF-8. A byte that is not ASCII is one of 128 braille characters here, so that
 * each byte is still one character for the compiler. Text is encoded on the way in and decoded on the way out.
 */
import type {
	Empty,
	Fuel,
	FullTank,
	SmallTank,
} from './fuel.ts';
import type { Add, Compare, DivideNatural } from './integers.ts';
import type { Glue } from './strings.ts';
import type {
	AsciiCode,
	Backwards,
	CharOf,
	CodeOf,
	CommonCharacters,
	Continuations,
	HighByte,
	OtherCharacters,
	SequenceLength,
} from './tables.ts';

/** Some compilers take the characters above U+FFFF apart. The others never see these. */
type HighSurrogate = '\u{D835}' | '\u{D83C}' | '\u{D83D}' | '\u{D83E}';

// ---------------------------------------------------------------------------------------------------------------------
// To bytes

/** Characters that stand for something else on the inside: bytes, and what memory and tokens are separated by. */
type Reserved = HighByte | '‹' | '›' | '⟨' | '⟩' | '¦';

/** Text from outside of the program. */
export type EncodeText<S extends string> = HasReserved<S> extends true ? EncodeLines<S> : EncodeRest<S>;

/** The compiler copies a union of templates every time it is used, unless it has a name. It only gets one from `|`. */
type AnyReserved = `${string}${Reserved}${string}` | never;
type AnyHighByte = `${string}${HighByte}${string}` | never;

/** These two are types of their own, because the compiler works with every one of the characters when it narrows to them. */
export type HasReserved<S> = S extends AnyReserved ? true : false;
type HasHighByte<S> = S extends AnyHighByte ? true : false;

/** The lines are separate, because the compiler only allows so many steps for each type. */
type EncodeLines<S extends string, Result extends string = ''> =
	S extends `${infer Line}\n${infer Rest}` ? EncodeLines<Rest, Glue<Result, EncodeRest<Line, AsciiCode>, '\n'>> : Glue<Result, EncodeRest<S, AsciiCode>>;

type EncodeSome<S extends string, Same extends Record<string, string>, Result extends string, F extends Fuel> =
	S extends `${infer A}${infer B}${infer C}${infer D}${infer Rest}`
		? F extends Empty ? [S, Result]
			: string extends Same[A | B | C | D]
				? EncodeOne<A, `${B}${C}${D}${Rest}`, Same> extends [infer Bytes extends string, infer After extends string] ? EncodeSome<After, Same, `${Result}${Bytes}`, F['n']> : never
				: EncodeSome<Rest, Same, `${Result}${A}${B}${C}${D}`, F['n']>
		: S extends `${infer A}${infer Rest}`
			? EncodeOne<A, Rest, Same> extends [infer Bytes extends string, infer After extends string] ? EncodeSome<After, Same, `${Result}${Bytes}`, F> : never
			: Result;

type EncodeOne<A extends string, Rest, Same extends Record<string, string>> =
	string extends Same[A]
		? A extends HighSurrogate
			? Rest extends `${infer B}${infer After}` ? [BytesOf<`${A}${B}`>, After] : [A, Rest]
			: [BytesOf<A>, Rest]
		: [A, Rest];

/** Finds out whether there is anything to encode, which costs less than making new text. `S` ends with eight spaces that do not count. */
type IsSame<S, Same extends Record<string, string>, Left extends Fuel = FullTank> =
	S extends `${infer A}${infer B}${infer C}${infer D}${infer E}${infer F}${infer G}${infer H}${infer Rest}`
		? string extends Same[A | B | C | D | E | F | G | H] ? false
			: '        ' extends `${Rest}${string}` ? true
			: Left extends Empty ? false : IsSame<Rest, Same, Left['n']>
		: never;

/** Leaves the bytes that are there already, like those of an escape sequence, as they are. */
export type EncodeRest<S extends string, Same extends Record<string, string> = CodeOf> =
	S extends '' ? '' : IsSame<`${S}        `, Same> extends true ? S : EncodeAll<S, Same>;

type EncodeAll<S extends string, Same extends Record<string, string>, Result extends string = ''> =
	EncodeSome<S, Same, Result, FullTank> extends infer Found
		? Found extends string ? Found : Found extends [infer Rest extends string, infer Result2 extends string] ? EncodeAll<Rest, Same, Result2> : never
		: never;

/** The characters that stand for bytes are in two rows, and the rows are in terms of those characters. */
type BytesOf<Char extends string> =
	string extends CodeOf[Char]
		? BytesIn<Char, CommonCharacters, OtherCharacters>
		: Continuations extends `${string}${Char}${string}` ? `⣢⢢${Char}`
		: CommonCharacters extends `${string}⣢⢣\u{E000}${infer Row}\u{E002}${string}` ? Row extends `${string}${Char}${infer Last}${string}` ? `⣢⢣${Last}` : never : never;

type BytesIn<Char extends string, Table, Next = ''> =
	Table extends `${string}${Char}${infer Last}${string}\u{E002}${infer Lead}\u{E001}${string}` ? `${Lead}${Last}`
		: Next extends '' ? Char : BytesIn<Char, Next>;

/** A type of its own because its parameter is cheaper to look something up with than the arithmetic that gives the code. */
export type ByteOf<Code> = CharOf[Code & string];

/** The bytes of a character by its number. Like Lua, this goes on past what UTF-8 has now, up to 2^31. */
export type EncodeCode<Code> =
	Compare<Code, 'S1'> extends '<' ? CharOf[Code & string] : EncodeLong<Code>;

/** What the first byte has room for with that many others behind it, and what it starts at. */
type FirstBytes = [['W', 'â1'], ['G', 'O2'], ['8', 'e2'], ['4', 'o2'], ['2', 's2']];

type EncodeLong<Code, Firsts = FirstBytes, Result extends string = ''> =
	Code extends '' ? never
		: [DivideNatural<Code, 'Å'>, Firsts] extends [[infer Rest, infer Left], [[infer Room, infer Start], ...infer More]]
			? [ByteOf<Add<Rest, Start>>, ByteOf<Add<Left, 'S1'>>] extends [infer First extends string, infer Last extends string]
				? Compare<Rest, Room> extends '<' ? `${First}${Last}${Result}` : EncodeLong<Rest, More, `${Last}${Result}`>
				: never
			: never;

// ---------------------------------------------------------------------------------------------------------------------
// From bytes

export type DecodeText<S> = HasHighByte<S> extends true ? DecodeCommon<S, SmallTank> : S;

/**
 * Text often has the same few characters many times. Those that start with the most common bytes are looked for in all of
 * the text, which gets past everything else at once. That works in any order, because those bytes only start characters.
 */
type DecodeCommon<S, F extends Fuel> =
	S extends `${string}⣢${infer Second}${infer Last}${string}` ? DecodeEverywhere<S, `⣢${Second}`, Last, F>
		: S extends `${string}⣂${infer Last}${string}` ? DecodeEverywhere<S, '⣂', Last, F>
		: S extends `${string}⣃${infer Last}${string}` ? DecodeEverywhere<S, '⣃', Last, F>
		: DecodeOthers<S>;

type DecodeEverywhere<S, Lead extends string, Last extends string, F extends Fuel> =
	F extends Empty ? DecodeOthers<S>
		: CharacterOf<Lead, Last> extends infer Char extends string
			// a character that stands for a byte would look like that byte afterwards
			? string extends CodeOf[Char] ? Char extends '' ? DecodeOthers<S> : DecodeCommon<ReplaceRuns<S, `${Lead}${Last}`, Char>, F['n']> : DecodeOthers<S>
			: never;

type DecodeOthers<S, Result extends string = ''> =
	HasHighByte<S> extends true
		? DecodeSome<S, Result, FullTank> extends infer Found ? Found extends [infer Rest, infer Result2 extends string] ? DecodeOthers<Rest, Result2> : Found : never
		: `${Result}${S & string}`;

/** Goes from one character that is not ASCII to the next, past the lines without any. */
type DecodeSome<S, Result extends string, F extends Fuel> =
	F extends Empty ? [S, Result]
		: S extends `${infer Line}\n${infer Rest}`
			? HasHighByte<Line> extends true ? DecodeNext<S, Result, F['n']> : DecodeSome<Rest, `${Result}${Line}\n`, F['n']>
			: HasHighByte<S> extends true ? DecodeNext<S, Result, F['n']> : `${Result}${S & string}`;

type DecodeNext<S, Result extends string, F extends Fuel> =
	F extends Empty ? [S, Result]
		: S extends `${infer A}${infer B}${infer C}${infer D}${infer Rest}`
			? string extends AsciiCode[A | B | C | D] ? DecodeFirst<A, `${B}${C}${D}${Rest}`, Result, F['n']> : DecodeNext<Rest, `${Result}${A}${B}${C}${D}`, F['n']>
			: S extends `${infer A}${infer Rest}` ? DecodeFirst<A, Rest, Result, F['n']> : Result;

/** Bytes that are not UTF-8 become the character that stands for what cannot be shown. */
type DecodeFirst<A extends string, Rest extends string, Result extends string, F extends Fuel> =
	SequenceLength[A] extends infer Size
		? string extends Size ? DecodeNext<Rest, `${Result}${A}`, F['n']>
			: SequenceOf<Size, `${A}${Rest}`> extends [infer Bytes extends string, infer Char extends string]
				? `${A}${Rest}` extends `${Bytes}${infer After}` ? DecodeSome<string extends CodeOf[Char] ? ReplaceRuns<After, Bytes, Char> : After, `${Result}${Char}`, F['n']> : never
				: DecodeSome<Rest, `${Result}\u{FFFD}`, F['n']>
		: never;

/** The same character is often there several times in a row. */
type ReplaceRuns<S, From extends string, To extends string> =
	S extends `${string}${From}${From}${From}${From}${string}` ? Replace<Replace<S, `${From}${From}${From}${From}`, `${To}${To}${To}${To}`>, From, To> : Replace<S, From, To>;

type Replace<S, From extends string, To extends string, Result extends string = '', F extends Fuel = FullTank> =
	S extends '' ? Result
		: S extends `${infer A}${From}${infer B}${From}${infer C}${From}${infer D}${From}${infer Rest}`
			? F extends Empty ? Replace<S, From, To> extends infer Changed extends string ? `${Result}${Changed}` : never
				: Replace<Rest, From, To, `${Result}${A}${To}${B}${To}${C}${To}${D}${To}`, F['n']>
			: S extends `${infer A}${From}${infer Rest}` ? Replace<Rest, From, To, `${Result}${A}${To}`> : `${Result}${S & string}`;

/** The bytes of the first character, and what it is, or nothing when that is not valid. */
type SequenceOf<Size, S> =
	Size extends '2' ? S extends `${infer A}${infer B}${string}` ? Sequence<A, B> : []
		: Size extends '3' ? S extends `${infer A}${infer B}${infer C}${string}` ? Sequence<`${A}${B}`, C> : []
		: Size extends '4' ? S extends `${infer A}${infer B}${infer C}${infer D}${string}` ? Sequence<`${A}${B}${C}`, D> : []
		: [];

type Sequence<Lead extends string, Last extends string> = CharacterOf<Lead, Last> extends infer Char ? Char extends '' ? [] : [`${Lead}${Last}`, Char] : never;

/** A character is behind the last byte of the one before it. */
type CharacterOf<Lead extends string, Last extends string> =
	Backwards extends `${string}${Last}${infer Before}${string}`
		? Lead extends '⣢⢢' ? Last : CharacterIn<Lead, Before, CommonCharacters, OtherCharacters>
		: '';

type CharacterIn<Lead extends string, Before extends string, Table, Next = ''> =
	Table extends `${string}\u{E001}${Lead}${string}${Before}${infer A}${infer B}${string}` ? A extends HighSurrogate ? `${A}${B}` : A
		: Next extends '' ? '' : CharacterIn<Lead, Before, Next>;
