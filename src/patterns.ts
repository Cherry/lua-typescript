/**
 * String patterns. A pattern becomes a linked list of `[kind, what it matches, next]` first, which the compiler remembers,
 * so that a loop that uses the same pattern again only pays for matching:
 *
 * - `one`, `many` and `few` are for a character of the set once, as often as possible, and as seldom as possible. The set
 *   is a string of all the characters in it, so that checking one is a single template match
 * - `maybe` is for `?`
 * - `open`, `close` and `here` are for captures, the last one for `()`
 * - `same` is for `%1`, `balance` for `%b`, `edge` for `%f`, and `end` for a `$` at the end
 *
 * Matching keeps what is left of the text instead of a position. The two together say where a match is.
 */
import type { Empty, Fuel, FullTank } from './fuel.ts';
import type {
	AddOne,
	Subtract,
	SubtractOne,
	ToText,
} from './integers.ts';
import type { Drop, Length } from './strings.ts';
import type { AllBytes, Classes } from './tables.ts';

type Digit = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

// ---------------------------------------------------------------------------------------------------------------------
// Compiling

/** Kinds and their sets, last one first, which `Linked` turns around. */
type Compile<P, Done = []> =
	P extends `${infer Char}${infer Rest}`
		? Char extends '('
			? Rest extends `)${infer After}` ? Compile<After, ['here', '', Done]> : Compile<Rest, ['open', '', Done]>
			: Char extends ')' ? Compile<Rest, ['close', '', Done]>
			: P extends '$' ? Linked<['end', '', Done]>
			: Char extends '%'
				? Rest extends `${infer Kind}${infer After}`
					? Kind extends 'b'
						? After extends `${infer Open}${infer Close}${infer Then}` ? Compile<Then, ['balance', [Open, Close], Done]> : '!malformed pattern (missing arguments to \'%b\')'
						: Kind extends 'f'
							? After extends `[${infer Inside}` ? SetOf<Inside> extends [infer Set, infer Then] ? Compile<Then, ['edge', Set, Done]> : SetOf<Inside> : '!missing \'[\' after \'%f\' in pattern'
							: Kind extends Digit ? Compile<After, ['same', Kind, Done]>
							: Kind extends '0' ? '!invalid capture index %0'
							: Repeated<ClassOf<Kind>, After, Done>
					: '!malformed pattern (ends with \'%\')'
				: Char extends '[' ? SetOf<Rest> extends [infer Set, infer After] ? Repeated<Set, After, Done> : SetOf<Rest>
				: Repeated<Char extends '.' ? AllBytes : Char, Rest, Done>
		: Linked<Done>;

type Repeated<Set, P, Done> =
	P extends `*${infer Rest}` ? Compile<Rest, ['many', Set, Done]>
		: P extends `+${infer Rest}` ? Compile<Rest, ['many', Set, ['one', Set, Done]]>
		: P extends `-${infer Rest}` ? Compile<Rest, ['few', Set, Done]>
		: P extends `?${infer Rest}` ? Compile<Rest, ['maybe', Set, Done]>
		: Compile<P, ['one', Set, Done]>;

type Linked<Done, Next = 'matched'> = Done extends [infer Kind, infer Set, infer Before] ? Linked<Before, [Kind, Set, Next]> : Next;

type ClassOf<Kind extends string> = Classes[Kind] extends infer Set ? string extends Set ? Kind : Set : never;

/** From after the `[`. A `]` that comes first is one of the characters. */
type SetOf<P> =
	P extends `^${infer Inside}`
		? SetItems<Inside, '', true> extends [infer Set, infer Rest] ? [Without<AllBytes, Set>, Rest] : SetItems<Inside, '', true>
		: SetItems<P, '', true>;

type SetItems<P, Set extends string, IsFirst = false> =
	P extends `${infer Char}${infer Rest}`
		? [Char, IsFirst] extends [']', false] ? [Set, Rest]
			: Char extends '%'
				? Rest extends `${infer Kind}${infer After}` ? SetItems<After, `${Set}${ClassOf<Kind> & string}`> : '!malformed pattern (missing \']\')'
				: Rest extends `-${infer To}${infer After}`
					? To extends ']' ? SetItems<Rest, `${Set}${Char}`> : SetItems<After, `${Set}${RangeOf<Char, To>}`>
					: SetItems<Rest, `${Set}${Char}`>
		: '!malformed pattern (missing \']\')';

type RangeOf<From extends string, To extends string> =
	From extends To ? From : AllBytes extends `${string}${From}${infer Between}${To}${string}` ? `${From}${Between}${To}` : '';

type Without<All, Set> =
	Set extends `${infer Char}${infer Rest}` ? Without<All extends `${infer Before}${Char}${infer After}` ? `${Before}${After}` : All, Rest> : All;

/** The pattern without a `^` in front, and whether there was one. */
type Compiled<P> = P extends `^${infer Rest}` ? [Compile<Rest>, 'anchored'] : [Compile<P>, 'anywhere'];

// ---------------------------------------------------------------------------------------------------------------------
// Matching

/**
 * `Start` is what is left of the text from where the match starts. `Whole` is the pattern for trying again after that, or 0.
 * Captures are `[what is left at the start, what is left at the end, captures before it]`, with 0 for the end of an
 * open one. `Else` is where matching goes on when it fails from here, as `[text, pattern, captures, else]`. Gives
 * `[start, end, captures]`, 'none' or an error.
 */
type Match<S, P, Captures, Else, Start, Whole, Text, F extends Fuel> =
	F extends Empty ? ['paused', S, P, Captures, Else, Start]
		: P extends [infer Kind, infer Set, infer Next]
			? Kind extends 'one' | 'many' | 'maybe'
				? S extends `${infer Char}${infer Rest}`
					? Set extends `${string}${Char}${string}`
						? Kind extends 'one' ? Match<Rest, Next, Captures, Else, Start, Whole, Text, F['n']>
							: Match<Rest, Kind extends 'many' ? P : Next, Captures, [S, Next, Captures, Else], Start, Whole, Text, F['n']>
						: Kind extends 'one' ? Fail<Else, Start, Whole, Text, F['n']> : Match<S, Next, Captures, Else, Start, Whole, Text, F['n']>
					: Kind extends 'one' ? Fail<Else, Start, Whole, Text, F['n']> : Match<S, Next, Captures, Else, Start, Whole, Text, F['n']>
				: Kind extends 'few' ? Match<S, Next, Captures, [S, ['one', Set, P], Captures, Else], Start, Whole, Text, F['n']>
				: Kind extends 'open' ? Match<S, Next, [S, 0, Captures], Else, Start, Whole, Text, F['n']>
				: Kind extends 'here' ? Match<S, Next, [S, 'position', Captures], Else, Start, Whole, Text, F['n']>
				: Kind extends 'close'
					? CloseCapture<Captures, S> extends infer Closed ? Closed extends 'none' ? '!invalid pattern capture' : Match<S, Next, Closed, Else, Start, Whole, Text, F['n']> : never
					: (Kind extends 'end' ? S extends '' ? S : 0
						: Kind extends 'edge' ? IsEdge<S, Text, Set> extends true ? S : 0
						: Kind extends 'balance' ? S extends `${Set[0 & keyof Set] & string}${infer Rest}` ? Balance<Rest, Set> : 0
						: NthCapture<Captures, Set> extends infer Known
							? Known extends [infer Content extends string] ? S extends `${Content}${infer Rest}` ? Rest : 0 : 1
							: never) extends infer After
						? After extends 1 ? `!invalid capture index %${Set & string}`
							: After extends 0 ? Fail<Else, Start, Whole, Text, F['n']>
							: Match<After, Next, Captures, Else, Start, Whole, Text, F['n']>
						: never
			: P extends `!${string}` ? P
			: HasOpen<Captures> extends true ? '!unfinished capture'
			: [Start, S, Captures];

type HasOpen<Captures> = Captures extends [unknown, infer End, infer Before] ? End extends 0 ? true : HasOpen<Before> : false;

type Fail<Else, Start, Whole, Text, F extends Fuel> =
	Else extends [infer S, infer P, infer Captures, infer Outer] ? Match<S, P, Captures, Outer, Start, Whole, Text, F['n']>
		: Whole extends 0 ? 'none'
		: Start extends `${string}${infer Rest}` ? Match<Rest, Whole, [], [], Rest, Whole, Text, F['n']>
		: 'none';

/** Closes the last one that is open. */
type CloseCapture<Captures, S> =
	Captures extends [infer Start, infer End, infer Before]
		? End extends 0 ? [Start, S, Before]
			: CloseCapture<Before, S> extends infer Closed ? Closed extends 'none' ? 'none' : [Start, End, Closed] : never
		: 'none';

type IsEdge<S, Text, Set> =
	[LastOf<Text extends `${infer Before}${S & string}` ? Before : ''>, S extends `${infer Char}${string}` ? Char : '\0'] extends [infer Last extends string, infer Next extends string]
		? Set extends `${string}${Last}${string}` ? false : Set extends `${string}${Next}${string}` ? true : false
		: never;

type LastOf<S> = S extends '' ? '\0' : Drop<S, SubtractOne<Length<S>>>;

type Balance<S, Pair, Depth extends unknown[] = [0]> =
	Pair extends [infer Open, infer Close]
		? S extends `${infer Char}${infer Rest}`
			? Char extends Close ? Depth extends [unknown, ...infer Outer] ? Outer extends [] ? Rest : Balance<Rest, Pair, Outer> : never
				: Balance<Rest, Pair, Char extends Open ? [...Depth, 0] : Depth>
			: 0
		: never;

/** Matching stops now and then, because the compiler only does so many steps for each type. */
type RunMatch<S, P, Captures, Else, Start, Whole, Text> =
	Match<S, P, Captures, Else, Start, Whole, Text, FullTank> extends infer Result
		? Result extends ['paused', infer S2, infer P2, infer Captures2, infer Else2, infer Start2] ? RunMatch<S2, P2, Captures2, Else2, Start2, Whole, Text> : Result
		: never;

/** The first match in `S`, which is the end of `Text`. A `^` only counts for `find`, `match` and `gsub`. */
type FirstMatch<S, P, Text> =
	Compiled<P> extends [infer Whole, infer Where]
		? Whole extends `!${string}` ? Whole : RunMatch<S, Whole, [], [], S, Where extends 'anchored' ? 0 : Whole, Text>
		: never;

// ---------------------------------------------------------------------------------------------------------------------
// Results

/** What is between two ends of the same text. */
type Between<From, To> = From extends `${infer Content}${To & string}` ? Content : never;

type PositionIn<Text, Rest> = Rest extends string ? AddOne<Subtract<Length<Text>, Length<Rest>>> : never;

type CaptureOf<Start, End, Text> = End extends 'position' ? PositionIn<Text, Start> : End extends 0 ? 0 : `"${Between<Start, End> & string}`;

type CapturesOf<Captures, Text, Result extends unknown[] = []> =
	Captures extends [infer Start, infer End, infer Before] ? CapturesOf<Before, Text, [CaptureOf<Start, End, Text>, ...Result]> : Result;

/** The whole match when there are no captures. */
type CapturesOrAll<Found, Text> =
	Found extends [infer Start, infer End, infer Captures] ? Captures extends [] ? [`"${Between<Start, End> & string}`] : CapturesOf<Captures, Text> : never;

type NthCapture<Captures, Position> =
	CapturesOf<Captures, ''> extends infer All
		? All extends unknown[] ? NthOf<All, Position> extends `"${infer Content}` ? [Content] : 0 : never
		: never;

type NthOf<Values, Position> = Values extends [infer Value, ...infer Rest] ? Position extends '1' ? Value : NthOf<Rest, SubtractOne<Position>> : 'none';

/** What is left of the text from a position on. Nil when that is after the end. */
type From<Text, Position> = Position extends '1' ? Text : Drop<Text, SubtractOne<Position>>;

export type FindPattern<Text, P, Position> =
	FirstMatch<From<Text, Position>, P, Text> extends infer Found
		? Found extends [infer Start, infer End, infer Captures]
			? [PositionIn<Text, Start>, SubtractOne<PositionIn<Text, End>>, ...CapturesOf<Captures, Text>]
			: Found extends 'none' ? ['nil'] : Found
		: never;

export type MatchPattern<Text, P, Position> =
	FirstMatch<From<Text, Position>, P, Text> extends infer Found
		? Found extends [unknown, unknown, unknown] ? CapturesOrAll<Found, Text> : Found extends 'none' ? ['nil'] : Found
		: never;

/**
 * The next match that is not an empty one right after the last match, as `[start, end, captures]`. Positions are those of
 * the first character of the match and the first one after it.
 */
export type ScanPattern<Text, P, Position, Last, Anchors> =
	(Anchors extends 'true' ? Compiled<P> : [Compile<P>, 'anywhere']) extends [infer Whole, infer Where]
		? NextMatch<From<Text, Position>, Whole, Last extends '0' ? 0 : From<Text, Last>, Text, Where extends 'anchored' ? 0 : Whole> extends infer Found
			? Found extends [infer Start, infer End, unknown] ? [PositionIn<Text, Start>, PositionIn<Text, End>, ...CapturesOrAll<Found, Text>]
				: Found extends 'none' ? ['nil'] : Found
			: never
		: never;

type NextMatch<S, Whole, Last, Text, Again = Whole> =
	Whole extends `!${string}` ? Whole
		: RunMatch<S, Whole, [], [], S, Again, Text> extends infer Found
			? Found extends [Last, Last, unknown]
				? Again extends 0 ? 'none' : Last extends `${string}${infer Rest}` ? NextMatch<Rest, Whole, Last, Text, Again> : 'none'
				: Found
			: never;

/** `string.gsub` with text to put in. Gives the text and how many matches there were. */
export type Substitute<Text, P, Replacement, Limit> =
	Compiled<P> extends [infer Whole, infer Where]
		? SubstituteRest<Text, Whole, Where extends 'anchored' ? 0 : Whole, 0, Text, Replacement, Limit>
		: never;

type SubstituteRest<S, Whole, Again, Last, Text, Replacement, Limit, Count = '0', Result extends string = '"'> =
	Limit extends '0' | `-${string}` ? [`${Result}${S & string}`, Count]
		: NextMatch<S, Whole, Last, Text, Again> extends infer Found
			? Found extends [infer Start, infer End, unknown]
				? Fill<Replacement, Between<Start, End>, CapturesOrAll<Found, Text>> extends infer Filled extends string
					? Filled extends `!${string}` ? Filled
						: `${Result}${Between<S, Start>}${Filled}` extends infer Result2 extends string
							? Again extends 0 ? [`${Result2}${End & string}`, AddOne<Count>]
								: SubstituteRest<End, Whole, Again, End, Text, Replacement, Limit extends 'nil' ? Limit : SubtractOne<Limit>, AddOne<Count>, Result2>
							: never
					: never
				: Found extends 'none' ? [`${Result}${S & string}`, Count] : Found
			: never;

/** Puts the match in for `%0` and captures for `%1` and so on. */
type Fill<Replacement, All, Captures, Result extends string = ''> =
	Replacement extends `${infer Before}%${infer Kind}${infer Rest}`
		? Kind extends '%' ? Fill<Rest, All, Captures, `${Result}${Before}%`>
			: Kind extends '0' ? Fill<Rest, All, Captures, `${Result}${Before}${All & string}`>
			: Kind extends Digit
				? NthOf<Captures, Kind> extends infer Value
					? Value extends 'none' ? `!invalid capture index %${Kind}`
						: Fill<Rest, All, Captures, `${Result}${Before}${Value extends `"${infer Content}` ? Content : ToText<Value>}`>
					: never
				: '!invalid use of \'%\' in replacement string'
		: Replacement extends `${string}%` ? '!invalid use of \'%\' in replacement string'
		: `${Result}${Replacement & string}`;
