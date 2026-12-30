/**
 * The type of what a Redis script replies. Nothing is known about the values in the database, so unlike everything else
 * here this does not run the program. It goes through the instructions with types in the place of values, along both
 * sides of every branch, and goes around loops until nothing new comes out of them.
 *
 * What is known at some point of a program is a union of facts, each `[key, value]`:
 *
 * - `‹name›` is a variable
 * - `{site→1` is an element of the table that was made at `site`, `{site→*` one at any position, `{site→"name` a field
 *   and `{site→?` one with any name
 * - `{site#` is how long the table is, as a tuple with one element more than that, or `'n'` for any length
 *
 * A key with more than one value has a fact for each, so when branches come together all of it is one union. The values
 * that a function gets are in a table at `<`, and the ones that it returns in one at `>`.
 *
 * Values are TypeScript's own types, `null` for nil, and the interfaces below. `undefined` is a nil that a script does
 * not expect, like a missing key: both sides of a branch can happen, but it does not make it into the reply.
 */
import type { DecodeText, EncodeText, HasReserved } from './bytes.ts';
import type {
	Empty,
	Fuel,
	FullTank,
	SmallTank,
} from './fuel.ts';
import type { AddOne, Compare, ToText } from './integers.ts';
import type { Tokens } from './lexer.ts';
import type { ParseBlocks } from './parser.ts';
import type { CommandReply, Status } from './redis-commands.ts';
import type { ErrorText, SyntaxError } from './syntax.ts';

interface Table<Site = unknown> { table: Site; }
interface Closure<Label = unknown> { closure: Label; }
interface Builtin<Name = unknown> { builtin: Name; }
interface Library<Name = unknown> { library: Name; }
interface Iterator<Kind = unknown, Site = unknown> { each: Kind; table: Site; }
interface Failure { err: string; }

type Nil = null | undefined;
type Falsy = Nil | false;

/** What gives up on a script. The reply is `unknown` then. */
type Stuck = 'stuck';

// ---------------------------------------------------------------------------------------------------------------------
// Facts

type Read<S, Key> = S extends [Key, infer Value] ? Value : never;
type Facts<Key, Value> = Value extends unknown ? [Key, Value] : never;
type Without<S, Key> = S extends [Key, unknown] ? never : S;
type Write<S, Key, Value> = Without<S, Key> | Facts<Key, Value>;

type Truthy<Value> = Value extends Falsy ? never : Value;
type FalsyPart<Value> = Value extends Falsy ? Value : unknown extends Value ? null | false : never;
type NotNil<Value> = Value extends Nil ? never : Value;

/** Keys and arguments are there when a script is called the way that it is meant to be. */
type Absent<Site> = Site extends 'KEYS' | 'ARGV' ? undefined : null;

type LengthOf<S, Site extends string> = Read<S, `{${Site}#`>;

type AbsentAt<Length, Position extends string, Site> = Length extends 'n' ? Absent<Site> : Position extends keyof Length ? never : null;

type ElementAt<S, Site extends string, Position extends string> =
	| Read<S, `{${Site}→${Position}`>
	| Read<S, `{${Site}→*`>
	| AbsentAt<LengthOf<S, Site>, Position, Site>;

type NameSlot = `"${string}` | '?';
type Elements<S, Site extends string> = S extends [`{${Site}→${infer Slot}`, infer Value] ? Slot extends NameSlot ? never : Value : never;
type Fields<S, Site extends string> = S extends [`{${Site}→${infer Slot}`, infer Value] ? Slot extends NameSlot ? Value : never : never;

/** Forgets how long a table is, and where its elements were. */
type Loosen<S, Site extends string> =
	S extends [`{${Site}${infer Part}`, infer Value]
		? Part extends '#' ? [`{${Site}#`, 'n']
			: Part extends `→${infer Slot}` ? Slot extends NameSlot ? S : Value extends Nil ? never : [`{${Site}→*`, Value]
			: S
		: S;

/**
 * A table that is made again in a loop is a new one, and the one from before can still be in use. That one gets a `²`.
 * Everything that is known about the new one can then be replaced, while the old ones share what they have.
 */
type Aged<Name, Site extends string> = Name extends `${Site}${infer Part}` ? Part extends `²${string}` ? Name : `${Site}²${Part}` : Name;

type AgeValue<Value, Site extends string> =
	Value extends Iterator<infer Kind, infer Name> ? Iterator<Kind, Aged<Name, Site>>
		: Value extends Table<infer Name> ? Table<Aged<Name, Site>>
		: Value;

type AgeFact<S, Site extends string> = S extends [infer Key, infer Value] ? [Aged<Key, `{${Site}`>, AgeValue<Value, Site>] : never;

/** Adds the facts of a new table. What is in it can be the one from before, but the keys are its own. */
type Make<S, Site extends string, Contents> =
	[LengthOf<S, Site>] extends [never] ? S | Contents
		: AgeFact<S, Site> | (Contents extends [infer Key, infer Value] ? [Key, AgeValue<Value, Site>] : never);

type Positions<Shifted> = Exclude<keyof Shifted, keyof [] | '0'> & string;

/** The facts of a table with these elements. One element more in front makes the positions start at 1. */
type ListFacts<Site extends string, Values> =
	Values extends unknown[]
		? number extends Values['length'] ? [`{${Site}#`, 'n'] | Facts<`{${Site}→*`, NotNil<Values[number]>> : ShiftedFacts<Site, [0, ...Values]>
		: never;

type ShiftedFacts<Site extends string, Shifted extends unknown[]> =
	| [`{${Site}#`, { [Position in keyof Shifted]: 0 }]
	| { [Position in Positions<Shifted>]: Facts<`{${Site}→${Position}`, Shifted[Position & keyof Shifted]> }[Positions<Shifted>];

/** All of the values that a table or a call has, as a tuple when it is known how many there are. */
type Spread<S, Site extends string, Length = LengthOf<S, Site>, Values extends unknown[] = []> =
	[Length] extends [never] ? unknown[]
		: 'n' extends Length ? (Elements<S, Site> | Absent<Site>)[]
		: `${[0, ...Values]['length'] & number}` extends infer Position extends string
			? Extract<Length, Record<Position, 0>> extends never ? Values
				: ElementAt<S, Site, Position> extends infer Value ? Spread<S, Site, Length, [...Values, Value]> : never
			: never;

// ---------------------------------------------------------------------------------------------------------------------
// Tables

type ReadName<Known> = [Known] extends [never] ? null : Known | undefined;

type ReadKey<S, Site extends string, Key> =
	Key extends number ? number extends Key ? Elements<S, Site> | Absent<Site> : ElementAt<S, Site, `${Key}`>
		: Key extends string ? string extends Key ? Fields<S, Site> | null : ReadName<Read<S, `{${Site}→"${Key}`> | Read<S, `{${Site}→?`>>
		: unknown extends Key ? Elements<S, Site> | Fields<S, Site> | null
		: null;

/** Indexing anything that is not here is an error in Lua, so nothing comes out of it. */
type Index<Value, Key, S> =
	unknown extends Value ? unknown
		: Value extends Table<infer Site extends string> ? ReadKey<S, Site, Key>
		: Value extends Library<infer Name extends string> ? Key extends string ? LibraryField<`${Name}.${Key}`> : unknown
		: Value extends string ? Key extends string ? Builtin<`string.${Key}`> : null
		: Value extends Status | Failure ? Key extends keyof Value ? Value[Key] : null
		: never;

type LibraryField<Name extends string> =
	Name extends `redis.${'LOG_' | 'REPL_'}${string}` | 'redis.REDIS_VERSION_NUM' ? number
		: Name extends 'redis.REDIS_VERSION' ? string
		: Name extends 'cjson.null' ? unknown
		: Builtin<Name>;

type IsUnion<Type, All = Type> = [Type] extends [never] ? false : Type extends unknown ? [All] extends [Type] ? false : true : never;

/** Whether a value is certainly one table, so that storing something in it replaces what was there. */
type IsExact<Value> = IsUnion<Value> extends true ? false : Value extends Table<`${string}²${string}`> ? false : true;

type StoreElement<S, Site extends string, Value> = Loosen<S, Site> | Facts<`{${Site}→*`, NotNil<Value>>;

type StoreAt<S, Site extends string, Position extends number, Value, Exact, Length = LengthOf<S, Site>> =
	[Exact, IsUnion<Length>] extends [true, false]
		? Length extends unknown[]
			? `${Position}` extends keyof Length ? Write<S, `{${Site}→${Position}`, Value>
				: Position extends Length['length'] ? Write<Write<S, `{${Site}→${Position}`, Value>, `{${Site}#`, [...Length, 0]>
				: StoreElement<S, Site, Value>
			: StoreElement<S, Site, Value>
		: StoreElement<S, Site, Value>;

type StoreKey<S, Site extends string, Key, Value, Exact> =
	unknown extends Key ? StoreElement<S, Site, Value> | Facts<`{${Site}→?`, Value>
		: IsUnion<Key> extends true ? Key extends unknown ? StoreKey<S, Site, Key, Value, false> : never
		: Key extends number ? number extends Key ? StoreElement<S, Site, Value> : StoreAt<S, Site, Key, Value, Exact>
		: Key extends string
			? string extends Key ? S | Facts<`{${Site}→?`, Value>
				: Exact extends true ? Write<S, `{${Site}→"${Key}`, Value> : S | Facts<`{${Site}→"${Key}`, Value>
			: S;

type Store<S, Target, Key, Value, Exact = IsExact<Target>> =
	unknown extends Target ? S
		: Target extends Table<infer Site extends string> ? StoreKey<S, Site, NotNil<Key>, Value, Exact>
		: never;

/** The length does not say where the end is when something in front of it can be nil. */
type NextPosition<S, Target> =
	IsExact<Target> extends true
		? Target extends Table<infer Site extends string>
			? [IsUnion<LengthOf<S, Site>>, Extract<Elements<S, Site>, Nil>] extends [false, never] ? LengthOf<S, Site> extends infer Length extends unknown[] ? Length['length'] : number : number
			: number
		: number;

type AppendTo<S, Target, Value> = Store<S, Target, NextPosition<S, Target>, Value>;

// ---------------------------------------------------------------------------------------------------------------------
// Expressions

type NumberOf<Digits> = ToText<Digits> extends `${infer Value extends number}` ? Value : number;

type Global<Name> =
	Name extends 'KEYS' | 'ARGV' ? Table<Name>
		: Name extends 'redis' | 'server' ? Library<'redis'>
		: Name extends 'cjson' | 'cmsgpack' | 'bit' | 'struct' ? Library<Name>
		: Name extends 'unpack' ? Builtin<'table.unpack'>
		: unknown;

/** Constants look like they do in the parser. */
type EvaluateName<E extends string, S> =
	E extends `‹${string}` ? Read<S, E>
		: E extends `"${infer Content}` ? Content
		: E extends 'nil' ? null
		: E extends 'true' ? true
		: E extends 'false' ? false
		: E extends `⟨{0."${infer Name}⟩` ? Global<Name>
		: E extends `${':' | '{'}${infer Name}` ? Name extends 'math' | 'string' | 'table' | 'os' ? Library<Name> : Builtin<Name>
		: E extends `!${infer Name} is not supported` ? Builtin<Name>
		: E extends `.${string}` ? number
		: NumberOf<E>;

type Equality = '==' | '~=';
type Order = '<' | '<=';
type Arithmetic = '+' | '-' | '*' | '/' | '^' | '//' | '%' | '&' | '|' | '~' | '<<' | '>>';

type Evaluate<E, S> =
	E extends string ? EvaluateName<E, S>
		: E extends ['+', ['#', infer Target, 0], '1'] ? NextPosition<S, Evaluate<Target, S>>
		: E extends [infer Operator, infer A, infer B, ...unknown[]]
			? Operator extends '.' ? Index<Evaluate<A, S>, Evaluate<B, S>, S>
				: Operator extends 'and' ? FalsyPart<Evaluate<A, S>> | Evaluate<B, Assume<A, true, S>>
				: Operator extends 'or' ? Truthy<Evaluate<A, S>> | Evaluate<B, Assume<A, false, S>>
				: Operator extends '==' ? IsEqual<Evaluate<A, S>, Evaluate<B, S>>
				: Operator extends '~=' ? Not<IsEqual<Evaluate<A, S>, Evaluate<B, S>>>
				: Operator extends 'not' ? Not<Evaluate<A, S>>
				: Operator extends Order ? boolean
				: Operator extends '..' ? string
				: Operator extends Arithmetic | '#' | 'negate' | 'complement' ? number
				: Operator extends 'item' ? ElementAt<S, A & string, ToText<AddOne<B>>>
				: Operator extends 'only' | 'kept' ? Evaluate<A, S>
				: Operator extends 'pure' ? Nth<CallPure<A, EvaluateList<B, S>, S>, 0>
				: unknown
			: unknown;

type Not<Value> = Value extends Falsy ? true : unknown extends Value ? boolean : false;

/** The part that two types have in common. */
type Meet<A, B> = unknown extends A ? B : unknown extends B ? A : MeetEach<A, B>;
type MeetEach<A, B> = A extends unknown ? B extends unknown ? A extends B ? A : B extends A ? B : never : never : never;

type OneNil<Value> = Value extends undefined ? null : Value;

/** It does not say so when two values are certainly equal, since `Assume` finds that out too. */
type IsEqual<A, B> = [Meet<OneNil<A>, OneNil<B>>] extends [never] ? false : boolean;

/** The values of a list of expressions as a tuple, which is an array when the end of it can be anything. */
type EvaluateList<List, S> =
	List extends ['...', infer First, infer Rest extends string]
		? [EvaluateEach<First, S>, Spread<S, Rest>] extends [infer Values extends unknown[], infer More extends unknown[]] ? [...Values, ...More] : never
		: EvaluateEach<List, S>;

type EvaluateEach<List, S, Done extends unknown[] = []> =
	List extends [infer First, ...infer Rest] ? Evaluate<First, S> extends infer Value ? EvaluateEach<Rest, S, [...Done, Value]> : never : Done;

type Nth<Values, Position extends number> =
	Values extends unknown[]
		? number extends Values['length'] ? Values[Position] | (Values extends [unknown, ...unknown[]] ? never : null)
			: `${Position}` extends keyof Values ? Values[Position] : null
		: never;

// ---------------------------------------------------------------------------------------------------------------------
// Conditions

/** What is known after a condition had an outcome, which is nothing at all when it cannot. */
type Assume<E, Outcome extends boolean, S> =
	[S] extends [never] ? never
		: E extends [infer Operator, infer A, infer B, ...unknown[]]
			? Operator extends 'not' ? Assume<A, Opposite<Outcome>, S>
				: Operator extends 'and'
					? Outcome extends true ? Assume<B, true, Assume<A, true, S>> : Assume<A, false, S> | Assume<B, false, Assume<A, true, S>>
					: Operator extends 'or'
						? Outcome extends true ? Assume<A, true, S> | Assume<B, true, Assume<A, false, S>> : Assume<B, false, Assume<A, false, S>>
						: Operator extends '==' ? AssumeEqual<A, B, Outcome, Proven<E, S>>
						: Operator extends '~=' ? AssumeEqual<A, B, Opposite<Outcome>, Proven<E, S>>
						: AssumeValue<E, Evaluate<E, S>, Outcome, Proven<E, S>>
			: AssumeValue<E, Evaluate<E, S>, Outcome, S>;

type Opposite<Outcome> = Outcome extends true ? false : true;

type AssumeValue<E, Value, Outcome, S> = Narrow<E, Outcome extends true ? Truthy<Value> : FalsyPart<Value>, S>;

/** Only variables can be narrowed, since a call would give something else the next time. */
type Narrow<E, Value, S> = [Value] extends [never] ? never : E extends `‹${string}` ? Write<S, E, Value> : S;

/** Whether there is only one value of a type, so that being different from it rules out the type. */
type IsSingle<Value> =
	IsUnion<Value> extends true ? false
		: Value extends string | number | boolean | null ? string extends Value ? false : number extends Value ? false : true : false;

type Equalize<Value, Other, Outcome> =
	Outcome extends true ? Extract<Value, undefined> extends infer Missing ? Meet<Exclude<Value, undefined>, Other> | (null extends Other ? Missing : never) : never
		: unknown extends Value ? Value
		: IsSingle<Other> extends true ? Exclude<Value, Other | (null extends Other ? undefined : never)> : Value;

type AssumeEqual<A, B, Outcome extends boolean, S> =
	A extends ['pure', 'type', [infer Subject]] ? Narrow<Subject, OfType<Evaluate<Subject, S>, Evaluate<B, S>, Outcome>, S>
		: [Evaluate<A, S>, Evaluate<B, S>] extends [infer Left, infer Right]
			? Narrow<A, Equalize<Left, OneNil<Right>, Outcome>, S> extends infer S2 ? [S2] extends [never] ? never : Narrow<B, Equalize<Right, OneNil<Left>, Outcome>, S2> : never
			: never;

interface TypeNames { string: string; number: number; boolean: boolean; nil: null; }

type TypeName<Value> =
	unknown extends Value ? string
		: Value extends string ? 'string'
		: Value extends number ? 'number'
		: Value extends boolean ? 'boolean'
		: Value extends Nil ? 'nil'
		: Value extends Closure | Builtin | Iterator ? 'function' : 'table';

/** The part of a value that `type` gives a name for, or the rest of it. */
type OfType<Value, Name, Outcome> =
	unknown extends Value ? Outcome extends true ? Name extends keyof TypeNames ? TypeNames[Name] : unknown : unknown
		: Value extends unknown
			? TypeName<Value> extends Name
				? Outcome extends true ? Value : string extends Name ? Value : never
				: Outcome extends true ? never : Value
			: never;

/** Lua would have stopped if a variable were nil in arithmetic, a comparison or in front of a field, so afterwards it is not. */
type Proven<E, S> =
	E extends [infer Operator, infer A, infer B, ...unknown[]]
		? Operator extends Arithmetic | Order | '..' ? Proven<A, Proven<B, Present<A, Present<B, S>>>>
			: Operator extends '.' ? Proven<A, Present<A, S>>
			: Operator extends Equality ? Proven<A, Proven<B, S>>
			: Operator extends 'negate' ? Present<A, S>
			: S
		: S;

type Present<E, S> = E extends `‹${string}` ? S extends [E, Falsy] ? never : S : S;

// ---------------------------------------------------------------------------------------------------------------------
// Calls

type ToNumber<Value> = Value extends number | `${number}` ? number : Value extends string ? number | null : unknown extends Value ? number | null : null;

type TextFunction =
	| `string.${'format' | 'sub' | 'rep' | 'lower' | 'upper' | 'reverse' | 'char'}`
	| 'tostring' | 'table.concat' | 'cjson.encode' | 'cmsgpack.pack' | 'struct.pack' | 'redis.sha1hex' | 'bit.tohex';
type NumberFunction = `math.${string}` | `bit.${string}` | 'string.len' | 'rawlen' | 'os.time' | 'os.clock' | 'struct.size';
type SilentFunction = `redis.${'log' | 'set_repl' | 'breakpoint' | 'debug'}` | 'print';
type UnknownFunction = 'cjson.decode' | 'cmsgpack.unpack' | 'cmsgpack.unpack_one' | 'cmsgpack.unpack_limit' | 'struct.unpack';

/** What functions without effects give, as a tuple. Nothing comes out of an error. */
type CallPure<Name, Arguments, S> =
	Name extends TextFunction ? [string]
		: Name extends 'tonumber' ? [ToNumber<Nth<Arguments, 0>>]
		: Name extends 'type' ? [TypeName<Nth<Arguments, 0>>]
		: Name extends 'math.modf' ? [number, number]
		: Name extends NumberFunction ? [number]
		: Name extends UnknownFunction ? unknown[]
		: Name extends 'string.byte' ? (number | null)[]
		: Name extends 'string.gsub' ? [string, number]
		: Name extends 'string.find' ? [number | null, number | null, ...unknown[]]
		// an empty capture is a position instead of text
		: Name extends 'string.match' ? (Nth<Arguments, 1> extends infer Pattern ? string extends Pattern ? unknown : Pattern extends `${string}()${string}` ? unknown : string | null : never)[]
		: Name extends 'string.gmatch' ? [Iterator<Name, ''>]
		: Name extends 'pairs' | 'ipairs' ? [IteratorOf<Name, Nth<Arguments, 0>>]
		: Name extends 'next' ? [KeysOf<S, Nth<Arguments, 0>> | null, Contents<S, Nth<Arguments, 0>> | null]
		: Name extends 'rawget' ? [Index<Nth<Arguments, 0>, Nth<Arguments, 1>, S>]
		: Name extends 'rawequal' | 'redis.replicate_commands' | 'redis.acl_check_cmd' ? [boolean]
		: Name extends 'select' ? Arguments extends [infer From, ...infer Rest] ? From extends '#' ? [number] : From extends 1 ? Rest : (Rest[number] | null)[] : unknown[]
		: Name extends 'table.unpack' ? Arguments extends [Table<infer Site extends string>] ? Spread<S, Site> : (Contents<S, Nth<Arguments, 0>> | null)[]
		: Name extends 'assert' ? Arguments extends [infer Value, ...infer Rest] ? [Truthy<Value>] extends [never] ? never : [Truthy<Value>, ...Rest] : unknown[]
		: Name extends 'error' ? never
		: Name extends 'redis.status_reply' ? [Status<Nth<Arguments, 0> & string>]
		: Name extends 'redis.error_reply' ? [Failure]
		: Name extends SilentFunction ? []
		: Stuck;

type IteratorOf<Kind, Value> = unknown extends Value ? unknown : Value extends Table<infer Site> ? Iterator<Kind, Site> : never;

type KeysOf<S, Value> =
	unknown extends Value ? unknown
		: Value extends Table<infer Site extends string> ? ([Elements<S, Site>] extends [never] ? never : number) | ([Fields<S, Site>] extends [never] ? never : string) : never;

type Contents<S, Value> = unknown extends Value ? unknown : Value extends Table<infer Site extends string> ? NotNil<Elements<S, Site> | Fields<S, Site>> : never;

/** The facts of the tables in a reply. The ones inside of others are at `site/1`. */
type ReplyFacts<Reply, Site extends string> =
	Reply extends unknown[]
		? number extends Reply['length'] ? [`{${Site}#`, 'n'] | ReplyElement<Reply[number], `{${Site}→*`, `${Site}/*`> : ShiftedReplyFacts<[0, ...Reply], Site>
		: never;

type ShiftedReplyFacts<Shifted extends unknown[], Site extends string> =
	| [`{${Site}#`, { [Position in keyof Shifted]: 0 }]
	| { [Position in Positions<Shifted>]: ReplyElement<Shifted[Position & keyof Shifted], `{${Site}→${Position}`, `${Site}/${Position}`> }[Positions<Shifted>];

type ReplyElement<Reply, Key, Site extends string> = Facts<Key, ReplyValue<Reply, Site>> | ReplyFacts<Reply, Site>;
type ReplyValue<Reply, Site> = unknown extends Reply ? unknown : Reply extends null ? false : Reply extends unknown[] ? Table<Site> : Reply;

type CallRedis<Arguments, S, Site extends string, Extra = never> =
	CommandReply<Arguments> extends infer Reply ? [Make<S, Site, ReplyFacts<Reply, Site>>, [ReplyValue<Reply, Site> | Extra]] : never;

/**
 * What stays the same during a call:
 *
 * - `blocks` are those of the program by label
 * - `active` are the functions that this is inside of
 * - `kept` are the temporary variables that whatever called them still needs
 */
interface World { blocks: unknown; active: string; kept: unknown; }

/** Gives what is known after the call, and the values that came out of it as a tuple. */
type Call<Callee, Arguments extends unknown[], S, Site extends string, W extends World> =
	unknown extends Callee ? [S, unknown[]]
		: Callee extends Builtin<infer Name>
			? Name extends 'redis.call' ? CallRedis<Arguments, S, Site>
				: Name extends 'redis.pcall' ? CallRedis<Arguments, S, Site, Failure>
				: Name extends 'table.insert' ? CallInsert<Arguments, S>
				: Name extends 'table.remove' ? Arguments extends [Table<infer From extends string>, ...unknown[]] ? [Loosen<S, From>, [Elements<S, From> | Absent<From>]] : Stuck
				: Name extends 'table.sort' ? Arguments extends [Table<infer Sorted extends string>, ...unknown[]] ? [Loosen<S, Sorted>, []] : Stuck
				: Name extends 'rawset' ? Arguments extends [infer Target, infer Key, infer Value] ? [Store<S, Target, Key, Value>, [Target]] : Stuck
				: Name extends 'pcall' ? Arguments extends [infer Inner, ...infer Rest] ? AfterProtected<Call<Inner, Rest, S, Site, W>, S> : Stuck
				: CallPure<Name, Arguments, S> extends infer Values ? [Values] extends [never] ? never : Values extends Stuck ? Stuck : [S, Values] : never
			: Callee extends Closure<infer Label extends string>
				? W['active'] extends `${string}|${Label}|${string}` ? Stuck
					: Solve<[Label], [Label, S | ListFacts<'<', Arguments>], never, { blocks: W['blocks']; active: `|${Label}${W['active']}`; kept: S extends [`‹%${string}`, unknown] ? S[0] : never; }> extends infer After
						? Stuck extends After ? Stuck : [After] extends [never] ? never : [Without<After, OwnFacts> | Extract<S, [OwnFacts, unknown]>, Spread<After, '>'>]
						: never
				: never;

/** What each call has for itself, which are the only things with the same name in every function. */
type OwnFacts = `{>${string}` | `{‹...›${string}`;

type CallInsert<Arguments, S> =
	Arguments extends [infer Target, infer Value] ? [AppendTo<S, Target, Value>, []]
		: Arguments extends [infer Target, unknown, infer Value] ? [Store<S, Target, number, Value>, []]
		: Stuck;

/** Everything up to the error can have happened, or none of it. */
type AfterProtected<Result, S> =
	[Result] extends [never] ? [S, [false, string | Failure]]
		: Stuck extends Result ? Stuck
		: Result extends [infer After, infer Values] ? [S | After, [boolean, Nth<Values, 0> | string | Failure, ...(Values extends [unknown, ...infer Rest] ? Rest : Values extends [] ? [] : unknown[])]]
		: never;

/** Stores what came out of a call where the instruction says. */
type Deliver<Key, S, Values> =
	Key extends '' ? S
		: Key extends `…${infer Pack}` ? Without<S, `{${Pack}${string}`> | ListFacts<Pack, Values>
		: Key extends `${'' | '='}‹${infer Name}` ? Write<S, `‹${Name}`, Nth<Values, 0>> : never;

// ---------------------------------------------------------------------------------------------------------------------
// Instructions

/** Turns a block around, since the parser gives it with the last instruction first. */
type Forward<Code, Next> =
	Code extends [infer Operator, infer Key, infer A, infer B, unknown, infer Before]
		? Operator extends 'block' ? Forward<Key, Next> extends infer Inner ? Forward<Before, Inner> : never : Forward<Before, [Operator, Key, A, B, Next]>
		: Next;

/** What is known when a function returns these values. */
type Leave<S, Values> = [S] extends [never] ? never : Without<S, `{>${string}`> | ListFacts<'>', Values>;

type AssignFields<Pairs, S, Site extends string, Contents> =
	Pairs extends [[infer Key, infer Value], ...infer Rest]
		? StoreKey<Contents, Site, Evaluate<Key, S>, Evaluate<Value, S>, true> extends infer More ? AssignFields<Rest, S, Site, More> : never
		: Contents;

type Bind<Variables, Values, S> =
	Variables extends [infer Variable, ...infer Rest]
		? Variable extends '...' ? Without<S, `{‹...›${string}`> | ListFacts<'‹...›', Values>
			: Write<S, Variable, Nth<Values, 0>> extends infer S2 ? Bind<Rest, Values extends [unknown, ...infer More] ? More : Values, S2> : never
		: S;

/** What is known in the body of a loop. Nothing at all means that it never gets there. */
type Iterate<Iterated, Variables, S> =
	unknown extends Iterated ? Bind<Variables, unknown[], S>
		: Iterated extends Iterator<infer Kind, infer Site extends string>
			? Kind extends 'string.gmatch' ? Bind<Variables, unknown[], S>
				: (Kind extends 'ipairs' ? NotNil<Elements<S, Site>> : Contents<S, Table<Site>>) extends infer Value
					? [Value] extends [never] ? never : Bind<Variables, [Kind extends 'ipairs' ? number : KeysOf<S, Table<Site>>, Value], S>
					: never
			: Stuck;

/** The same for a function that the script has made. It ends the loop with a nil. */
type AfterStep<Result, Variables> =
	Stuck extends Result ? Stuck
		: Result extends [infer S, infer Values] ? [S, Variables extends [infer First, ...unknown[]] ? Narrow<First, NotNil<Nth<Values, 0>>, Bind<Variables, Values, S>> : never] : never;

/** `next, t` is the same as `pairs(t)`. */
type IteratedBy<Values> = Nth<Values, 0> extends infer First ? First extends Builtin<'next'> ? IteratorOf<'pairs', Nth<Values, 1>> : First : never;

/** Both sides of a branch. */
type Branch<E, S> = [Assume<E, true, S>, Assume<E, false, S>];

/**
 * Goes through the instructions of a block. `Edges` are the labels that it can go on to, with what is known there, and
 * `Exit` is what is known where the function ends. Nothing is known in code that cannot be reached.
 */
type Walk<Code, S, Edges extends unknown[], Exit, W extends World, F extends Fuel = FullTank> =
	F extends Empty ? Stuck
		: [S] extends [never] ? [S, Edges, Exit]
		: Code extends [infer Operator, infer Key, infer A, infer B, infer Next]
			? Operator extends 'let' | 'set' | 'keep' | 'increment' | 'merge'
				? Evaluate<A, S> extends infer Value
					? [Value] extends [never] ? [never, Edges, Exit] : Write<Proven<A, S>, Key, Value> extends infer S2 ? Walk<Next, S2, Edges, Exit, W, F['n']> : never
					: never
				: Operator extends 'call' | 'tail call'
					? Call<Evaluate<A, S>, EvaluateList<B, S>, S, Key extends '' ? '‹%›' : Key & string, W> extends infer Result
						? Stuck extends Result ? Stuck
							: Operator extends 'tail call' ? [never, Edges, Exit | (Result extends [infer After, infer Values] ? Leave<After, Values> : never)]
							: (Result extends [infer After, infer Values] ? Deliver<Key, After, Values> : never) extends infer S2 ? Walk<Next, S2, Edges, Exit, W, F['n']> : never
						: never
					: Operator extends 'if' ? Branch<A, S> extends [infer S2, infer Other] ? Walk<Next, S2, [...Edges, [Key, Other]], Exit, W, F['n']> : never
					: Operator extends 'if not' ? Branch<A, S> extends [infer Other, infer S2] ? Walk<Next, S2, [...Edges, [Key, Other]], Exit, W, F['n']> : never
					: Operator extends 'return' ? [never, Edges, Exit | Leave<S, [Evaluate<A, S>]>]
					: Operator extends 'returns' ? [never, Edges, Exit | Leave<S, EvaluateList<A, S>>]
					: Operator extends 'if ret'
						? Branch<A, S> extends [infer Inside, infer S2] ? Walk<Next, S2, Edges, Exit | Leave<Inside, [Evaluate<Key, Inside>]>, W, F['n']> : never
						: Operator extends 'if inc'
							? Branch<A, S> extends [infer Inside, infer Skipped]
								? (Skipped | ([Inside] extends [never] ? never : Write<Inside, Key, number>)) extends infer S2 ? Walk<Next, S2, Edges, Exit, W, F['n']> : never
								: never
							: Operator extends 'table'
								? AssignFields<B, S, Key & string, ListFacts<Key & string, EvaluateList<A, S>>> extends infer Contents
									? Write<Make<S, Key & string, Contents>, Key, Table<Key>> extends infer S2 ? Walk<Next, S2, Edges, Exit, W, F['n']> : never
									: never
								: Operator extends 'function' ? Write<S, Key, Closure<A>> extends infer S2 ? Walk<Next, S2, Edges, Exit, W, F['n']> : never
								: Operator extends 'index' ? Store<S, Evaluate<Key, S>, Evaluate<A, S>, Evaluate<B, S>> extends infer S2 ? Walk<Next, S2, Edges, Exit, W, F['n']> : never
								: Operator extends 'append' ? AppendTo<S, Evaluate<Key, S>, Evaluate<A, S>> extends infer S2 ? Walk<Next, S2, Edges, Exit, W, F['n']> : never
								// Redis has Lua 5.1, where a loop has nothing to close
								: Operator extends 'mark' | 'box' | 'peel-mark' | 'close' ? Walk<Next, S, Edges, Exit, W, F['n']>
								: Operator extends 'and' ? WalkRight<A, Branch<A, S>, Key, B, Next, Edges, Exit, W, F['n']>
								: Operator extends 'or' ? Branch<A, S> extends [infer True, infer False] ? WalkRight<A, [False, True], Key, B, Next, Edges, Exit, W, F['n']> : never
								: Operator extends 'loop' ? Branch<A, S> extends [infer Again, infer S2] ? Walk<Next, S2, [...Edges, [B, Again]], Exit, W, F['n']> : never
								: Operator extends 'for' | 'for by' ? Write<S, Key, number> extends infer S2 ? Walk<Next, S2, [...Edges, [B, S]], Exit, W, F['n']> : never
								: Operator extends 'range' ? Key extends `${infer Name}›${string}` ? Write<S, `${Name}›`, number> extends infer S2 ? Walk<Next, S2, Edges, Exit, W, F['n']> : never : never
								: Operator extends 'next' | 'next by' ? Walk<Next, S, [...Edges, [A, S]], Exit, W, F['n']>
								: Operator extends 'in' ? Write<S, Key, IteratedBy<EvaluateList<A, S>>> extends infer S2 ? Walk<Next, S2, Edges, Exit, W, F['n']> : never
								: Operator extends 'each'
									? (Read<S, Key> extends Closure ? AfterStep<Call<Read<S, Key>, unknown[], S, Key & string, W>, A> : [S, Iterate<Read<S, Key>, A, S>]) extends infer Result
										? Stuck extends Result | (Result extends [unknown, infer Inside] ? Inside : never) ? Stuck
											: Result extends [infer S2, infer Inside] ? Walk<Next, S2, [...Edges, [B, Inside]], Exit, W, F['n']> : [never, Edges, Exit]
										: never
									: Operator extends 'enter' ? Bind<Key, Spread<S, '<'>, Without<S, `{<${string}`>> extends infer S2 ? Walk<Next, S2, Edges, Exit, W, F['n']> : never
									: Stuck
			: Code extends 'return' | ['end', ...unknown[]] ? [never, Edges, Exit | Leave<S, []>]
			: Code extends string ? [never, [...Edges, [Code, S]], Exit]
			: [S, Edges, Exit];

/** The right side of `and` or `or` when it has a call in it, which only runs on one side of the branch. */
type WalkRight<Left, Sides, Key, Code, Next, Edges extends unknown[], Exit, W extends World, F extends Fuel> =
	Sides extends [infer Inside, infer Skipped]
		? Walk<Forward<Code, 0>, Inside, [], never, W, F> extends infer Inner
			? Inner extends [infer After, ...unknown[]]
				? (After | ([Skipped] extends [never] ? never : Write<Skipped, Key, Evaluate<Left, Skipped>>)) extends infer S2 ? Walk<Next, S2, Edges, Exit, W, F> : never
				: Stuck
			: never
		: never;

// ---------------------------------------------------------------------------------------------------------------------
// Blocks

type BlocksOf<Parsed> = {
	[Block in Parsed as Block extends [infer Label extends string, ...unknown[]] ? Label : never]: Block extends [unknown, infer Code, infer Next, ...unknown[]] ? Forward<Code, Next> : never
};

type LabelId<Label> =
	Label extends `${string}@${string}` ? '0'
		: Label extends `${'b' | 'd' | 'e' | 'u' | 'x'}${infer Id}` ? Id extends `${infer Digits}'${string}` ? Digits : Id : '0';

/** Whether a block should wait for another one. Inner statements have higher numbers, and `d` and `x` are where a statement ends. */
type IsAfter<Label, Other> =
	Compare<LabelId<Label>, LabelId<Other>> extends infer Order ? Order extends '=' ? Label extends `${'d' | 'x'}${string}` ? true : false : Order extends '<' ? true : false : never;

/** What is left to do is in order, so that most blocks only have to be looked at once. */
type Schedule<Work, Label, Before extends unknown[] = []> =
	Work extends [infer First, ...infer Rest]
		? First extends Label ? [...Before, ...Work]
			: IsAfter<Label, First> extends true ? Schedule<Rest, Label, [...Before, First]> : [...Before, Label, ...Work]
		: [...Before, Label];

/** The tables that got longer since the last time around a loop. They could go on like that forever. */
type Growing<Old, New> =
	New extends [`{${infer Site}#`, infer Length] ? [LengthOf<Old, Site>] extends [never] ? never : [Length] extends [LengthOf<Old, Site>] ? never : Site : never;

type Join<Label, Old, New> =
	Label extends `b${string}` | `${string}@${string}`
		? Growing<Old, New> extends infer Sites ? [Sites] extends [never] ? Old | New : LoosenAll<Old | New, Sites> : never
		: Old | New;

type LoosenAll<S, Sites> =
	S extends [`{${infer Site}${'#' | '→'}${string}`, unknown] ? Site extends Sites ? Loosen<S, Site> : S : S;

/** Temporary variables are not used after the end of a block, and neither are tables that nothing has any more. */
type Lasting<S, Kept> = Reachable<S extends [`‹%${string}`, unknown] ? S extends [Kept, unknown] ? S : never : S>;
type Reachable<S, Sites = S extends [unknown, Table<infer Site>] ? Site : never> =
	S extends [`{${infer Site}${'#' | '→'}${string}`, unknown] ? Site extends Sites | 'KEYS' | 'ARGV' | '‹...›' ? S : never : S;

type Follow<Edges, Work, States, Kept> =
	Edges extends [[infer Label, infer Known], ...infer Rest]
		? [Known] extends [never] ? Follow<Rest, Work, States, Kept>
			: [Lasting<Known, Kept>, States extends [Label, infer Old] ? Old : never] extends [infer New, infer Old]
				? [New] extends [Old] ? Follow<Rest, Work, States, Kept>
					: [[Old] extends [never] ? New : Join<Label, Old, New>, Schedule<Work, Label>] extends [infer All, infer Work2]
						? Follow<Rest, Work2, (States extends [Label, unknown] ? never : States) | [Label, All], Kept>
						: never
				: never
		: [Work, States];

/** Goes on until no block finds out anything new. `States` has what is known at the start of each, as `[label, facts]`. */
type Solve<Work, States, Exit, W extends World, F extends Fuel = SmallTank> =
	F extends Empty ? Stuck
		: Work extends [infer Label, ...infer Rest]
			? Walk<W['blocks'][Label & keyof W['blocks']], States extends [Label, infer S] ? S : never, [], never, W> extends infer Walked
				? Walked extends [unknown, infer Edges, infer Left]
					? Follow<Edges, Rest, States, W['kept']> extends [infer Work2, infer States2] ? Solve<Work2, States2, Exit | Left, W, F['n']> : never
					: Stuck
				: never
			: Exit;

// ---------------------------------------------------------------------------------------------------------------------
// Replies

/** Puts the union together again, since editors would show the name of the type here that it came from. */
type Reply<Value, S, Inside> = ToReply<Value, S, Inside> extends infer All ? unknown extends All ? unknown : (All extends unknown ? [All] : never)[0] : never;

/**
 * Redis cuts off fractions, `true` is 1 and `false` is nothing, and so is anything that it has no reply for. An error is only
 * a value inside of an array. `Inside` are the tables that this is in, since one can be inside of itself.
 */
type ToReply<Value, S, Inside> =
	unknown extends Value ? unknown
		: Value extends undefined ? never
		: Value extends string ? DecodeText<Value>
		: Value extends number ? `${Value}` extends `${bigint}` ? Value : number
		: Value extends true ? 1
		: Value extends Status<infer Text> ? Text
		: Value extends Failure ? [Inside] extends [never] ? never : Error
		: Value extends Table<infer Site extends string> ? Site extends Inside ? unknown : TableReply<S, Site, Inside>
		: null;

/** Scripts can also make these, which are other types for clients that use RESP3. */
type OtherReply = `"${'double' | 'map' | 'set' | 'big_number' | 'verbatim_string'}`;

type TableReply<S, Site extends string, Inside> =
	[Read<S, `{${Site}→"err`>] extends [never]
		? [Read<S, `{${Site}→"ok`>] extends [never]
			? [Read<S, `{${Site}→${OtherReply}`>] extends [never] ? ArrayReply<S, Site, Inside | Site, LengthOf<S, Site>> : unknown
			: ToReply<NotNil<Read<S, `{${Site}→"ok`>>, S, Inside>
		: ToReply<Failure, S, Inside>;

/** An array ends at its first nil. */
type ArrayReply<S, Site extends string, Inside, Length> =
	'n' extends Length ? Reply<NotNil<Elements<S, Site>>, S, Inside>[]
		: Length extends unknown[] ? TupleReply<S, Site, Inside, Length> : never;

type TupleReply<S, Site extends string, Inside, Length, Done extends unknown[] = [], Ended = never> =
	`${[0, ...Done]['length'] & number}` extends infer Position extends string
		? Position extends keyof Length
			? ElementAt<S, Site, Position> extends infer Value
				? [NotNil<Value>] extends [never] ? Ended | Done
					: Reply<NotNil<Value>, S, Inside> extends infer Found ? TupleReply<S, Site, Inside, Length, [...Done, Found], Ended | (null extends Value ? unknown extends Value ? never : Done : never)> : never
				: never
			: Ended | Done
		: never;

type Start = ['{KEYS#', 'n'] | ['{KEYS→*', string] | ['{ARGV#', 'n'] | ['{ARGV→*', string] | ['{‹...›#', [0]];

type Analyze<Parsed, Source> =
	[Parsed] extends [SyntaxError<infer Message, unknown, unknown>]
		// Redis has Lua 5.1, where loops can assign to their own variables
		? Message extends `attempt to assign to const variable${string}` ? unknown
			: ErrorText<Parsed, Source, 'line '> extends infer Text ? { error: DecodeText<Text>; } : never
		: Solve<['0'], ['0', Start], never, { blocks: BlocksOf<Parsed>; active: '|'; kept: never; }> extends infer S
			? Stuck extends S ? unknown : Reply<ElementAt<S, '>', '1'>, S, never>
			: never;

type AnalyzeSource<Source> = Analyze<ParseBlocks<Tokens<Source>>, Source>;

/**
 * The type of what a Redis script replies to a client, from its source.
 *
 * ```ts
 * type Released = ScriptReply<`
 * 	if redis.call('GET', KEYS[1]) == ARGV[1] then
 * 		return redis.call('DEL', KEYS[1])
 * 	end
 * 	return 0
 * `>; // number
 * ```
 *
 * It is `unknown` when that depends on something that only the server knows, or when the source is not a literal.
 */
export type ScriptReply<Source extends string> =
	string extends Source ? unknown : AnalyzeSource<HasReserved<Source> extends true ? EncodeText<Source> : Source>;
