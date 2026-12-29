/** Between Lua's values and TypeScript's types. */
import type { DecodeText, EncodeText } from './bytes.ts';
import type { Text } from './evaluate.ts';
import type { FloatToType, ParseDecimal } from './floats.ts';
import type { NewTable, SetIndex } from './heap.ts';
import type {
	AddOne,
	FromText,
	Negate,
	ToText,
} from './integers.ts';

/** A sequence becomes a tuple, and any other table an object. Integers too large for `number` become a `bigint`. */
export type ToType<Value, Heap> =
	Value extends `"${infer Content}` ? DecodeText<Content>
		: Value extends 'nil' ? undefined
		: Value extends 'true' ? true
		: Value extends 'false' ? false
		: Value extends `{${string}` ? TableToType<Value, Heap>
		: Value extends `${'(' | ':'}${string}` ? (...values: never[]) => unknown
		: Value extends `.${string}` ? FloatToType<Value>
		: ToText<Value> extends `${infer Integer extends number}` ? number extends Integer ? ToBigInt<Value> : Integer : ToBigInt<Value>;

type ToBigInt<Value> = ToText<Value> extends `${infer Integer extends bigint}` ? Integer : never;

type TableToType<Table extends string, Heap> =
	Entries<Heap, Table> extends infer All extends [string, unknown]
		? [Heap extends `${string}⟨${Table}#⟩0⟨${string}` ? 0 : Exclude<All[0], `${number}`>] extends [never] ? Sequence<Heap, Table, '1'>
			: { [Entry in All as KeyToType<Entry[0]>]: Entry[1] }
		: never;

type KeyToType<Key> =
	(Key extends `"${infer Name}` ? DecodeText<Name> : Text<Key> extends `${infer Position extends number}` ? Position : Text<Key>) extends infer Shown extends string | number ? Shown : never;

type Entries<Cells, Table extends string, All extends [string, unknown] = never, Heap = Cells> =
	Cells extends `${string}⟨${Table}.${infer Key}⟩${infer Value}⟨${infer Rest}`
		? Entries<`⟨${Rest}`, Table, All | [Key, ToType<Value, Heap>], Heap>
		: All;

type Sequence<Heap, Table extends string, Position, Values extends unknown[] = []> =
	Heap extends `${string}⟨${Table}.${Position & string}⟩${infer Value}⟨${string}`
		? Sequence<Heap, Table, AddOne<Position>, [...Values, ToType<Value, Heap>]>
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
type FromType<Type, Heap> =
	Type extends string ? EncodeText<Type> extends infer Content extends string ? [`"${Content}`, Heap] : never
		: Type extends number | bigint
			? [
				`${Type}` extends `${bigint}` ? `${Type}` extends `-${infer Digits}` ? Negate<FromText<Digits>> : FromText<`${Type}`>
					: `${Type}` extends `-${infer Digits}` ? ParseDecimal<Digits, '-'> : ParseDecimal<`${Type}`>,
				Heap,
			]
			: Type extends boolean ? [`${Type}`, Heap]
			: Type extends null | undefined ? ['nil', Heap]
			: Type extends readonly unknown[] ? FromTuple<Type, Heap>
			: FromObject<Type, UnionToTuple<keyof Type>, NewTable<Heap, []>>;

type FromTuple<Types, Heap> =
	FromTypes<Types, Heap> extends [infer Values, infer Heap2] ? NewTable<Heap2, Values> : never;

export type FromTypes<Types, Heap, Values extends unknown[] = []> =
	Types extends readonly [infer Type, ...infer Rest]
		? FromType<Type, Heap> extends [infer Value, infer Heap2] ? FromTypes<Rest, Heap2, [...Values, Value]> : never
		: [Values, Heap];

type FromObject<Type, Keys, Made> =
	Made extends [infer Table extends string, infer Heap extends string]
		? Keys extends [infer Key extends keyof Type & string, ...infer Rest]
			? FromType<Type[Key], Heap> extends [infer Value extends string, infer Heap2 extends string]
				? EncodeText<Key> extends infer Name extends string
					? SetIndex<Heap2, Table, `"${Name}`, Value> extends infer Changed ? FromObject<Type, Rest, [Table, Changed]> : never
					: never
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
