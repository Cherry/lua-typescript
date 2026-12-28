/**
 * Memory is two strings of cells. Finding a cell is a single template match however many there are, because the compiler
 * searches the string natively. Tuples and objects would cost something for every element, each time one of them changes.
 *
 * Variables are `‹name›value¦`, and the ones of a call come before the ones that its function captured, so that they are
 * found first. An expression refers to a variable as `‹name›`, which is already the text to search for.
 *
 * The heap is `⟨key⟩value⟨key⟩value⟨`. It starts with the number of the next thing to go in it. Those are:
 *
 * - tables, which `heap.ts` is about
 * - functions, as `⟨(5⟩#label@variables`, with the label of the first block and what the function captured
 * - boxes, as `⟨&5⟩value`, for variables that closures share, which then have `&5` as their value
 * - global variables, as `⟨:name⟩value`
 */
export type Read<Variables, Name extends string> = Variables extends `${string}${Name}${infer Value}¦${string}` ? Value : 'nil';

export type Write<Variables extends string, Name extends string, Value extends string> =
	Variables extends `${infer Before}${Name}${string}¦${infer After}`
		? `${Before}${Name}${Value}¦${After}`
		: `${Name}${Value}¦${Variables}`;

export type ReadHeap<Heap, Key extends string> = Heap extends `${string}⟨${Key}⟩${infer Value}⟨${string}` ? Value : 'nil';

export type WriteHeap<Heap extends string, Key extends string, Value extends string> =
	Heap extends `${infer Before}⟨${Key}⟩${string}⟨${infer After}`
		? `${Before}⟨${Key}⟩${Value}⟨${After}`
		: `${Heap}${Key}⟩${Value}⟨`;

/** Characters that memory gives a meaning to, which programs therefore cannot contain. */
export type Reserved = '‹' | '›' | '⟨' | '⟩' | '¦';

/** Several values in one cell, like the values of `...`. */
export type Pack<Values, Packed extends string = ''> =
	Values extends [infer Value extends string, ...infer Rest] ? Pack<Rest, `${Packed}${Value}›`> : Packed;

export type Unpack<Packed, Values extends unknown[] = []> =
	Packed extends `${infer Value}›${infer Rest}` ? Unpack<Rest, [...Values, Value]> : Values;

export type EmptyHeap = '1⟨';
