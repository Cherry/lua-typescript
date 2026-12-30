/**
 * Tables. The table `{5` is made of the cells `{5.key` for each key, `{5#` for its length and `{5^` for its metatable.
 * A removed key leaves the cell `{5!key` behind, which marks its place for loops that remove keys as they go.
 */
import type { Evaluate } from './evaluate.ts';
import type { ToKey } from './floats.ts';
import type { Increment, SubtractOne } from './integers.ts';
import type { WriteHeap } from './memory.ts';

/** Gives the number of a new thing, and the heap for the one after it. */
export type Allocate<Heap> = Heap extends `${infer Id}⟨${infer Cells}` ? [Id, `${Increment<Id>}⟨${Cells}`] : never;

export type NewTable<Heap, Values> =
	Allocate<Heap> extends [infer Id extends string, infer After extends string]
		? Values extends [] ? [`{${Id}`, `${After}{${Id}#⟩0⟨`]
			: Values extends [infer A extends string, infer B extends string] ? B extends 'nil' ? [`{${Id}`, Fill<`{${Id}`, Values, `${After}{${Id}#⟩0⟨`>]
				: [`{${Id}`, `${After}{${Id}#⟩2⟨{${Id}.1⟩${A}⟨{${Id}.2⟩${B}⟨`]
			: [`{${Id}`, Fill<`{${Id}`, Values, `${After}{${Id}#⟩0⟨`>]
		: never;

type Fill<Table extends string, Values, Heap extends string, Count extends string = '1'> =
	Values extends [infer A extends string, infer B extends string, infer C extends string, infer D extends string, ...infer Rest]
		? Increment<Count> extends infer CountB extends string
			? Increment<CountB> extends infer CountC extends string
				? Increment<CountC> extends infer CountD extends string
					? Fill<Table, Rest, `${Heap}${Table}.${Count}⟩${A}⟨${Table}.${CountB}⟩${B}⟨${Table}.${CountC}⟩${C}⟨${Table}.${CountD}⟩${D}⟨`, Increment<CountD>>
					: never
				: never
			: never
		: Values extends [infer A extends string, ...infer Rest]
			? Fill<Table, Rest, `${Heap}${Table}.${Count}⟩${A}⟨`, Increment<Count>>
			: Settle<Table, SubtractOne<Count>, Heap>;

/** Sets the length, skipping `nil`s at the end. */
type Settle<Table extends string, Count, Heap extends string> =
	Heap extends `${infer Before}⟨${Table}.${Count & string}⟩nil⟨${infer After}`
		? Settle<Table, SubtractOne<Count>, `${Before}⟨${After}`>
		: WriteHeap<Heap, `${Table}#`, Count & string>;

/** Errors, and floats, which are the same key as an integer when they are whole. */
export type UnusualKey = `${'!' | '.'}${string}` | 'nil';

type NotStored = 'nil' | `!${string}`;

/** The heap after `Table[Key] = Value`, or an error. */
export type SetIndex<Heap extends string, Table extends string, Key extends string, Value extends string> =
	Heap extends `${string}⟨${Table}.${Key}⟩${string}`
		? Heap extends `${infer Before}⟨${Table}.${Key}⟩${string}⟨${infer After}`
			? Value extends NotStored
				? Value extends 'nil' ? Remove<`${Before}⟨${Table}!${Key}⟩⟨${After}`, Table, Key> : Value
				: `${Before}⟨${Table}.${Key}⟩${Value}⟨${After}`
			: never
		: Value extends `!${string}` ? Value
		: Table extends `{${infer Id}`
			? Heap extends `${string}⟨{${Id}^⟩${string}` ? HasNewIndex<Heap, Table> extends true ? NewIndex<Heap, Table, Key, Value> : Insert<Heap, Table, Key, Value>
				: Insert<Heap, Table, Key, Value>
			: NotATable<Table>;

/** The error is what makes the machine look for `__newindex`. A whole float can still be a key that is there. */
type NewIndex<Heap extends string, Table extends string, Key extends string, Value extends string> =
	Key extends `!${string}` ? Key
		: ToKey<Key> extends infer Same extends string ? Heap extends `${string}⟨${Table}.${Same}⟩${string}` ? SetIndex<Heap, Table, Same, Value> : '!attempt to use __newindex' : never;

/** The same without looking for `__newindex`. */
export type SetRaw<Heap extends string, Table extends string, Key extends string, Value extends string> =
	Heap extends `${string}⟨${Table}.${Key}⟩${string}` ? SetIndex<Heap, Table, Key, Value> : Insert<Heap, Table, Key, Value>;

type NotATable<Value extends string> =
	Value extends `!${string}` ? Value
		: `!attempt to index a ${KindOf<Value>} value`;

type KindOf<Value> =
	Value extends 'nil' ? 'nil'
		: Value extends 'true' | 'false' ? 'boolean'
		: Value extends `"${string}` ? 'string'
		: Value extends `(${string}` | `:${string}` ? 'function' : 'number';

/** `Table[#Table + 1] = Value`. The machine goes the usual way for tables with a metatable. */
export type Append<Heap extends string, Table extends string, Value extends string> =
	Heap extends `${infer Before}⟨${Table}#⟩${infer Count}⟨${infer After}`
		? Heap extends `${string}⟨${Table}^⟩${string}` ? '!attempt to use a metatable'
			: Value extends NotStored ? Value extends 'nil' ? Heap : Value
			: Increment<Count> extends infer Key extends string
				? Place<`⟨${After}`, Table, Key, Value> extends infer Rest extends string
					? Increment<Key> extends infer NextKey extends string
						? Rest extends `${string}⟨${Table}.${NextKey}⟩${string}`
							? Grow<Table, NextKey, WriteHeap<`${Before}⟨${Table}#⟩${Key}${Rest}`, `${Table}#`, NextKey>>
							: `${Before}⟨${Table}#⟩${Key}${Rest}`
						: never
					: never
				: never
		: Table extends `!${string}` ? Table : `!attempt to get length of a ${KindOf<Table>} value`;

/** The heap after storing the pairs of a constructor in the table it made, or an error. The values without a key win from those. */
export type SetKeys<Heap, Table extends string, Pairs, Variables, Before, Values> =
	Pairs extends [[infer KeyExpression, infer ValueExpression], ...infer Rest]
		? [Evaluate<KeyExpression, Variables, Before>, Evaluate<ValueExpression, Variables, Before>] extends [infer Key extends string, infer Value extends string]
			? [Key, Value] extends [`"${string}`, `${'!' | 'nil'}${string}`] | [`${'!' | 'nil'}${string}`, string]
				? SetIndex<Heap & string, Table, Key, Value> extends infer Changed ? Changed extends `!${string}` ? Changed : SetKeys<Changed, Table, Rest, Variables, Before, Values> : never
				: Values extends `${string}⟨${Table}.${Key}⟩${string}` ? SetKeys<Heap, Table, Rest, Variables, Before, Values>
				: Heap extends `${string}⟨${Table}.${Key}⟩${string}` ? SetKeys<SetIndex<Heap, Table, Key, Value>, Table, Rest, Variables, Before, Values>
				: Key extends `"${string}` ? SetKeys<`${Heap & string}${Table}.${Key}⟩${Value}⟨`, Table, Rest, Variables, Before, Values>
				: SetIndex<Heap & string, Table, Key, Value> extends infer Changed ? Changed extends `!${string}` ? Changed : SetKeys<Changed, Table, Rest, Variables, Before, Values> : never
			: never
		: Heap;

type NonSequenceKey = `${'"' | '-' | '{' | '(' | ':' | '@' | '$'}${string}` | 'true' | 'false' | '0';

/** Adds a key that is not there, unless the value is `nil`. */
type Insert<Heap extends string, Table extends string, Key extends string, Value extends string> =
	Key extends UnusualKey
		? Key extends 'nil' ? '!table index is nil'
			: Key extends '.nan' | '.-nan' ? '!table index is NaN'
			: Key extends `!${string}` ? Key
			: ToKey<Key> extends infer Same extends string ? Same extends Key ? Value extends 'nil' ? Heap : Place<Heap, Table, Key, Value> : SetRaw<Heap, Table, Same, Value> : never
		: Value extends 'nil' ? Heap
		: Key extends NonSequenceKey ? Place<Heap, Table, Key, Value>
		: Heap extends `${infer Before}⟨${Table}#⟩${infer Count}⟨${infer After}`
			? Increment<Count> extends Key
				? Place<`⟨${After}`, Table, Key, Value> extends infer Rest extends string
					? Increment<Key> extends infer NextKey extends string
						? Rest extends `${string}⟨${Table}.${NextKey}⟩${string}`
							? Grow<Table, NextKey, WriteHeap<`${Before}⟨${Table}#⟩${Key}${Rest}`, `${Table}#`, NextKey>>
							: `${Before}⟨${Table}#⟩${Key}${Rest}`
						: never
					: never
				: `${Before}⟨${Table}#⟩${Count}${Place<`⟨${After}`, Table, Key, Value>}`
			: never;

type HasNewIndex<Heap, Table extends string> =
	Heap extends `${string}⟨${Table}^⟩${infer Metatable}⟨${string}`
		? Heap extends `${string}⟨${Metatable}."__newindex⟩${string}` ? true : false
		: false;

type Place<Cells extends string, Table extends string, Key extends string, Value extends string> =
	Cells extends `${string}⟨${Table}!${Key}⟩⟨${string}`
		? Cells extends `${infer Before}⟨${Table}!${Key}⟩⟨${infer After}`
			? `${Before}⟨${Table}.${Key}⟩${Value}⟨${After}`
			: never
		: `${Cells}${Table}.${Key}⟩${Value}⟨`;

/** The length is at least `Count` now, or more when the keys after it were already there. */
type Grow<Table extends string, Count, Heap extends string> =
	Heap extends `${string}⟨${Table}.${Increment<Count>}⟩${string}`
		? Grow<Table, Increment<Count>, WriteHeap<Heap, `${Table}#`, Increment<Count>>>
		: Heap;

type Remove<Heap extends string, Table extends string, Key extends string> =
	Heap extends `${string}⟨${Table}#⟩${Key}⟨${string}` ? Shrink<Heap, Table, SubtractOne<Key>> : Heap;

type Shrink<Heap extends string, Table extends string, Count> =
	Count extends '0' ? WriteHeap<Heap, `${Table}#`, '0'>
		: Heap extends `${string}⟨${Table}.${Count & string}⟩${string}`
			? WriteHeap<Heap, `${Table}#`, Count & string>
			: Shrink<Heap, Table, SubtractOne<Count>>;

/** The key and value after `Key`, in the order they were added, or an error when there is no such key. */
export type Next<Heap, Table extends string, Key extends string> =
	Key extends 'nil'
		? FirstOf<Heap, Table>
		: Heap extends `${string}⟨${Table}.${Key}⟩${infer After}` ? FirstOf<`⟨${After}`, Table>
		: Heap extends `${string}⟨${Table}!${Key}⟩${infer After}` ? FirstOf<`⟨${After}`, Table>
		: '!¦"invalid key to \'next\'';

/** Constructors keep a cell for each `nil` between other values, and those do not count. */
type FirstOf<Cells, Table extends string> =
	Cells extends `${string}⟨${Table}.${infer Key}⟩${infer Value}⟨${infer Rest}`
		? Value extends 'nil' ? FirstOf<`⟨${Rest}`, Table> : [Key, Value]
		: ['nil'];
