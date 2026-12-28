/** Between Lua's values and TypeScript's types. */
import type { Text } from './evaluate.ts';
import type { NewTable, SetIndex } from './heap.ts';
import type { AddOne, FromText, ToText } from './integers.ts';
import type { Reserved } from './memory.ts';

/** A sequence becomes a tuple, and any other table an object. Integers too large for `number` become a `bigint`. */
export type ToType<Value, Heap> =
	Value extends `"${infer Content}` ? Content
		: Value extends 'nil' ? undefined
		: Value extends 'true' ? true
		: Value extends 'false' ? false
		: Value extends `{${string}` ? TableToType<Value, Heap>
		: Value extends `${'(' | ':'}${string}` ? (...values: never[]) => unknown
		: ToText<Value> extends `${infer Integer extends number}` ? number extends Integer ? ToBigInt<Value> : Integer : ToBigInt<Value>;

type ToBigInt<Value> = ToText<Value> extends `${infer Integer extends bigint}` ? Integer : never;

type TableToType<Table extends string, Heap> =
	Entries<Heap, Table> extends infer All extends [string, unknown]
		? Heap extends `${string}⟨${Table}#⟩0⟨${string}`
			? { [Entry in All as KeyToType<Entry[0]>]: Entry[1] }
			: Exclude<All[0], `${number}`> extends never ? Sequence<Heap, Table, '1'> : { [Entry in All as KeyToType<Entry[0]>]: Entry[1] }
		: never;

type KeyToType<Key> = Key extends `"${infer Name}` ? Name : Text<Key> extends `${infer Position extends number}` ? Position : Text<Key>;

type Entries<Cells, Table extends string, All extends [string, unknown] = never, Heap = Cells> =
	Cells extends `${string}⟨${Table}.${infer Key}⟩${infer Value}⟨${infer Rest}`
		? Entries<`⟨${Rest}`, Table, All | [Key, ToType<Value, Heap>], Heap>
		: All;

type Sequence<Heap, Table extends string, Position extends string, Values extends unknown[] = []> =
	Heap extends `${string}⟨${Table}.${Position}⟩${infer Value}⟨${string}`
		? Sequence<Heap, Table, AddOne<Position> & string, [...Values, ToType<Value, Heap>]>
		: Values;

/** What can be passed to a program. */
export type Input = string | number | bigint | boolean | null | undefined | readonly Input[] | { readonly [key: string]: Input; };

/** Whether there is a type in this that has many values, like `string`, which a program cannot run with. */
export type IsWide<Type> = [WidePart<Type>] extends [never] ? false : true;

// an object does not need to have a key like `string` or `id-${string}`, but it does need a literal one
type WidePart<Type> =
	// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- `object` does not extend a record of strings
	Type extends string | number ? {} extends Record<Type, 0> ? true : never
		: Type extends bigint ? bigint extends Type ? true : never
		: Type extends readonly (infer Item)[] ? number extends Type['length'] ? true : WidePart<Item>
		: Type extends object ? { [Key in keyof Type]: WidePart<Type[Key]> }[keyof Type] : never;

/** Gives a value and the heap with everything that is in it. */
type FromType<Type, Heap extends string> =
	Type extends string ? [Type extends `${string}${Reserved}${string}` ? '"?' : `"${Type}`, Heap]
		: Type extends number | bigint ? [`${Type}` extends `-${infer Digits}` ? `-${FromText<Digits> & string}` : `${Type}` extends `${bigint}` ? FromText<`${Type}`> : 'nil', Heap]
		: Type extends boolean ? [`${Type}`, Heap]
		: Type extends null | undefined ? ['nil', Heap]
		: Type extends readonly unknown[] ? FromTuple<Type, Heap>
		: FromObject<Type, UnionToTuple<keyof Type>, NewTable<Heap, []>>;

type FromTuple<Types, Heap extends string> =
	FromTypes<Types, Heap> extends [infer Values, infer Heap2] ? NewTable<Heap2, Values> : never;

export type FromTypes<Types, Heap extends string, Values extends unknown[] = []> =
	Types extends readonly [infer Type, ...infer Rest]
		? FromType<Type, Heap> extends [infer Value, infer Heap2 extends string] ? FromTypes<Rest, Heap2, [...Values, Value]> : never
		: [Values, Heap];

type FromObject<Type, Keys, Made> =
	Made extends [infer Table extends string, infer Heap extends string]
		? Keys extends [infer Key extends keyof Type & string, ...infer Rest]
			? FromType<Type[Key], Heap> extends [infer Value extends string, infer Heap2 extends string]
				? FromObject<Type, Rest, [Table, SetIndex<Heap2, Table, `"${Key}`, Value>]>
				: never
			: Made
		: never;

/** The order is the compiler's own, which is usually the one the keys were written in. */
type UnionToTuple<Union, Result extends unknown[] = []> =
	[Union] extends [never] ? Result : LastOf<Union> extends infer Last ? UnionToTuple<Exclude<Union, Last>, [Last, ...Result]> : never;

type LastOf<Union> =
	(Union extends unknown ? (member: () => Union) => void : never) extends (all: infer All) => void
		? All extends () => infer Last ? Last : never
		: never;
