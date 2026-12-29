/** Code that a program loads while it runs, and where in the code something is. */
import type { Allocate } from './heap.ts';
import type { LineOf, Tokens } from './lexer.ts';
import type { NativeEnd } from './natives.ts';
import type { Parse } from './parser.ts';
import type { Glue } from './strings.ts';
import type { ErrorText } from './syntax.ts';

/** Real Lua's name for code: what is after a `=` or `@`, or else its first line, up to 45 characters of it. */
type NameOfChunk<Name> =
	Name extends `${'=' | '@'}${infer Rest}` ? Rest
		: Name extends `${infer Line}\n${string}` ? Glue<'[string "', Shortened<Line>, '..."]'>
		: Shortened<Name> extends infer Short extends string ? `[string "${Short}${Short extends Name ? '' : '...'}"]` : never;

type Shortened<Line, Count extends unknown[] = [], Result extends string = ''> =
	Count['length'] extends 45 ? Result
		: Line extends `${infer Char}${infer Rest}` ? Shortened<Rest, [...Count, 0], `${Result}${Char}`> : Result;

/** What the name and the source of a chunk are under, next to the blocks. */
export type SourceKey<Id> = `source ${Id & string}`;

/** `load` for text. Gives its results, and the heap and the blocks after it. */
export type LoadChunk<Text extends string, Name, Mode, Environment, Heap, Blocks> =
	[Text extends `\u{1B}Lua${string}` ? 'binary' : 'text', Allocate<Heap>] extends [infer Kind extends string, [infer Id extends string, infer Changed extends string]]
		? Mode extends `"${infer Allowed}`
			? Allowed extends `${string}${Kind extends 'text' ? 't' : 'b'}${string}` ? LoadChunk<Text, Name, 'nil', Environment, Heap, Blocks>
				: [['nil', `"attempt to load a ${Kind} chunk (mode is '${Allowed}')`], Heap, Blocks]
			: NameOfChunk<Name extends `"${infer Given}` ? Given : Text> extends infer Shown extends string
				? Text extends `\u{1B}Lua${infer Label}`
					// `string.dump` only gives the label of the function
					? Label extends keyof Blocks & string ? [[`(${Id}`], `${Changed}(${Id}⟩#${Label}@⟩¦⟨`, Blocks]
						: [['nil', `"${Shown}: bad binary format (truncated chunk)`], Heap, Blocks]
					: LoadText<Text, Shown, Name extends `"${infer Given}` ? Given : Text, Environment, Heap, Blocks, Id, Changed>
				: never
		: never;

/** Its positions end with its number, and its labels are far away from those of programs. */
type LoadText<Text, Shown extends string, Name, Environment, Heap, Blocks, Id extends string, Changed extends string> =
	Parse<
		Glue<Tokens<Text>, '⟩', Id, '¦'>,
		Environment extends [] ? '||_G' : '‹_ENV›=‹_ENV›¦||_G',
		`000000${Id}`,
		`=${Id}`,
		['enter', ['...'], 0, 0, 0, []]
	> extends infer Parsed
		? Parsed extends ['!', ...unknown[]] ? ErrorText<Parsed, Text, `${Shown}:`> extends infer Message extends string ? [['nil', `"${Message}`], Heap, Blocks] : never
			: Parsed extends [infer Added, infer Scope]
				? [
					[`(${Id}`],
					`${Changed}(${Id}⟩#=${Id}@⟩¦${Scope extends `${string}‹_ENV›${string}` ? `‹_ENV›${Environment extends [infer Given extends string] ? Given : '{0'}¦` : ''}⟨`,
					Blocks & Added & Record<SourceKey<Id>, [shown: Shown, text: Text, name: Name]>,
				]
				: never
		: never;

export type LineIn<Text, Position> = Position extends `${infer Rest}⟩${string}` ? LineOf<Text, Rest> : LineOf<Text, Position>;

/** What the code around a position is shown as, its text, and its name. */
export type SourceOf<Position, Text, Blocks> =
	Position extends `${string}⟩${infer Id}¦` ? Blocks extends Record<SourceKey<Id>, infer Found> ? Found : never : ['line', Text, '=line'];

/** The name and line of a position, as errors start with. The library's own code has none. */
export type PlaceOf<Position, Text, Blocks> =
	Position extends 0 | `${string}${NativeEnd}` ? ''
		: SourceOf<Position, Text, Blocks> extends [infer Name extends string, infer Source, unknown]
			? LineIn<Source, Position> extends infer Line extends string ? `${Name}${Position extends `${string}⟩${string}¦` ? ':' : ' '}${Line}` : never
			: '';
