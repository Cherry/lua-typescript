/**
 * Tables. The table `{5` is made of the cells `{5.key` for each key, `{5#` for its length and `{5^` for its metatable.
 * A removed key leaves the cell `{5!key` behind, which marks its place for loops that remove keys as they go.
 */
import type { AddOne, SubtractOne } from './integers.ts';
import type { WriteHeap } from './memory.ts';

/** Gives the number of a new thing, and the heap for the one after it. */
export type Allocate<Heap> = Heap extends `${infer Id}⟨${infer Cells}` ? [Id, `${AddOne<Id>}⟨${Cells}`] : never;

export type NewTable<Heap, Values> =
	Allocate<Heap> extends [infer Id extends string, infer After extends string]
		? Values extends []
			? [`{${Id}`, `${After}{${Id}#⟩0⟨`]
			: Values extends [infer A extends string]
				? [`{${Id}`, `${After}{${Id}#⟩1⟨{${Id}.1⟩${A}⟨`]
				: [`{${Id}`, Fill<`{${Id}`, Values, `${After}{${Id}#⟩0⟨`>]
		: never;

type Fill<Table extends string, Values, Heap extends string, Count extends string = '1'> =
	Values extends [infer A extends string, infer B extends string, infer C extends string, ...infer Rest]
		? AddOne<Count> extends infer CountB extends string
			? AddOne<CountB> extends infer CountC extends string
				? Fill<Table, Rest, `${Heap}${Table}.${Count}⟩${A}⟨${Table}.${CountB}⟩${B}⟨${Table}.${CountC}⟩${C}⟨`, AddOne<CountC>>
				: never
			: never
		: Values extends [infer A extends string, ...infer Rest]
			? Fill<Table, Rest, `${Heap}${Table}.${Count}⟩${A}⟨`, AddOne<Count>>
			: Settle<Table, SubtractOne<Count>, Heap>;

/** Sets the length, skipping `nil`s at the end. */
type Settle<Table extends string, Count extends string, Heap extends string> =
	Heap extends `${infer Before}⟨${Table}.${Count}⟩nil⟨${infer After}`
		? Settle<Table, SubtractOne<Count>, `${Before}⟨${After}`>
		: WriteHeap<Heap, `${Table}#`, Count>;

/** The heap after `Table[Key] = Value`, or an error. */
export type SetIndex<Heap extends string, Table extends string, Key extends string, Value extends string> =
	Value extends 'nil' ? Remove<Heap, Table, Key>
		: Value extends `!${string}` ? Value
		: Heap extends `${infer Before}⟨${Table}.${Key}⟩${string}⟨${infer After}`
			? `${Before}⟨${Table}.${Key}⟩${Value}⟨${After}`
			: Table extends `{${string}`
				? Key extends 'nil' ? '!index is nil'
					: Key extends `!${string}` ? Key : Insert<Heap, Table, Key, Value>
				: NotATable<Table, Key>;

type NotATable<Value extends string, Key> =
	Value extends `!${string}` ? Value
		: `!attempt to index a ${KindOf<Value>} value${Key extends `"${infer Name}` ? ` (field '${Name}')` : ''}`;

type KindOf<Value> =
	Value extends 'nil' ? 'nil'
		: Value extends 'true' | 'false' ? 'boolean'
		: Value extends `"${string}` ? 'string'
		: Value extends `(${string}` | `:${string}` ? 'function' : 'number';

type Insert<Heap extends string, Table extends string, Key extends string, Value extends string> =
	Heap extends `${string}⟨${Table}#⟩${infer Count}⟨${string}`
		? Key extends AddOne<Count>
			? Grow<Table, Key, Place<Heap, Table, Key, Value>>
			: Place<Heap, Table, Key, Value>
		: never;

type Place<Heap extends string, Table extends string, Key extends string, Value extends string> =
	Heap extends `${infer Before}⟨${Table}!${Key}⟩⟨${infer After}`
		? `${Before}⟨${Table}.${Key}⟩${Value}⟨${After}`
		: `${Heap}${Table}.${Key}⟩${Value}⟨`;

/** The length is at least `Count` now, or more when the keys after it were already there. */
type Grow<Table extends string, Count extends string, Heap extends string> =
	AddOne<Count> extends infer Next extends string
		? Heap extends `${string}⟨${Table}.${Next}⟩${string}`
			? Grow<Table, Next, Heap>
			: WriteHeap<Heap, `${Table}#`, Count>
		: never;

type Remove<Heap extends string, Table extends string, Key extends string> =
	Heap extends `${infer Before}⟨${Table}.${Key}⟩${string}⟨${infer After}`
		? `${Before}⟨${Table}!${Key}⟩⟨${After}` extends infer Removed extends string
			? Removed extends `${string}⟨${Table}#⟩${Key}⟨${string}`
				? Shrink<Removed, Table, SubtractOne<Key>>
				: Removed
			: never
		: Table extends `{${string}`
			? Key extends `!${string}` ? Key : Heap
			: NotATable<Table, Key>;

type Shrink<Heap extends string, Table extends string, Count extends string> =
	Count extends '0' ? WriteHeap<Heap, `${Table}#`, '0'>
		: Heap extends `${string}⟨${Table}.${Count}⟩${string}`
			? WriteHeap<Heap, `${Table}#`, Count>
			: Shrink<Heap, Table, SubtractOne<Count>>;

/** The key and value after `Key`, in the order they were added. */
export type Next<Heap, Table extends string, Key extends string> =
	Key extends 'nil'
		? FirstOf<Heap, Table>
		: Heap extends `${string}⟨${Table}.${Key}⟩${infer After}` ? FirstOf<`⟨${After}`, Table>
		: Heap extends `${string}⟨${Table}!${Key}⟩${infer After}` ? FirstOf<`⟨${After}`, Table>
		: ['nil'];

/** Constructors keep a cell for each `nil` between other values, and those do not count. */
type FirstOf<Cells, Table extends string> =
	Cells extends `${string}⟨${Table}.${infer Key}⟩${infer Value}⟨${infer Rest}`
		? Value extends 'nil' ? FirstOf<`⟨${Rest}`, Table> : [Key, Value]
		: ['nil'];
