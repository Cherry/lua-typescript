/**
 * Memory is one string of cells, `‹key›value` one after another, closed by a last `‹`. Finding a cell is a single
 * template match however many there are, because the compiler searches the string natively. Tuples cost one
 * instantiation per element, and those count towards the compiler's limit of 5 million.
 *
 * Variables use `‹›`. The heap uses `⟨⟩`, so that it can hold the variables a closure captured.
 */
export type Read<Memory, Key extends string> = Memory extends `${string}‹${Key}›${infer Value}‹${string}` ? Value : 'nil';

export type Write<Memory extends string, Key extends string, Value extends string> =
	Memory extends `${infer Before}‹${Key}›${string}‹${infer After}`
		? `${Before}‹${Key}›${Value}‹${After}`
		: `${Memory}${Key}›${Value}‹`;

export type ReadHeap<Heap, Key extends string> = Heap extends `${string}⟨${Key}⟩${infer Value}⟨${string}` ? Value : 'nil';

export type WriteHeap<Heap extends string, Key extends string, Value extends string> =
	Heap extends `${infer Before}⟨${Key}⟩${string}⟨${infer After}`
		? `${Before}⟨${Key}⟩${Value}⟨${After}`
		: `${Heap}${Key}⟩${Value}⟨`;

/** Characters that memory gives a meaning to, which programs therefore cannot contain. */
export type Reserved = '‹' | '›' | '⟨' | '⟩' | '¦';

/** Several values in one cell, like the values of `...`. */
export type Pack<Values, Packed extends string = ''> =
	Values extends [infer Value extends string, ...infer Rest] ? Pack<Rest, `${Packed}${Value}¦`> : Packed;

export type Unpack<Packed, Values extends unknown[] = []> =
	Packed extends `${infer Value}¦${infer Rest}` ? Unpack<Rest, [...Values, Value]> : Values;

/** The heap starts with the number of the next thing to go in it. */
export type EmptyHeap = '1⟨';
