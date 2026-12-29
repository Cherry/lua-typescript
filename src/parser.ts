/**
 * Tokens to instructions, in one pass. Instructions are grouped in blocks, which have a label and go on to another
 * block at the end. `if` and loops jump between them, so nested statements do not make the parser recurse.
 *
 * A block is a linked list with its last instruction first, each `[operator, key, a, b, position, previous]`. `Link`
 * turns it around when it runs for the first time, so code that never runs costs little. Positions are the tokens
 * that were left, which `LineOf` can find the line of.
 *
 * The state of the parser is `[names, count, blocks, label]`:
 *
 * - `names` has `a‹name›` for variables that are assigned to and `c‹name›` for those that a function captures. The ones
 *   that are both have to live on the heap to be shared
 * - `count` numbers labels, functions and unnamed variables
 * - `blocks` is a union of the finished blocks, as `[label, code, next label]`
 * - `label` is the one of the block that is being made
 *
 * The scope has `‹name›=variable¦` for each name, with the newest first, so the first match is the visible one. There
 * is a `!` in front of read-only ones. `|5|` is where function 5 starts, `~5~` where loop 5 does, `^` stands for a
 * declared global and `*` for `global *`. A `&` is in front of what has to be closed at the end of its block. After the
 * `||` at the end are the libraries that the program needs as tables.
 *
 * What an expression gives is `[value, tokens, code, state]`. Errors have a `!` in front, and pass through.
 */
import type { Less, NotAnInteger } from './evaluate.ts';
import type { Empty, Fuel, SmallTank } from './fuel.ts';
import type { Increment } from './integers.ts';
import type {
	BuiltinName,
	BuiltinValue,
	Constants,
	LibraryName,
	LibraryUses,
	PureName,
	QuickName,
} from './library.ts';
import type { HintOf } from './names.ts';
import type { Fold, Optimize } from './optimize.ts';
import type { Glue } from './strings.ts';
import type { SyntaxError } from './syntax.ts';

export type State = [names: string, count: string, blocks: unknown, label: string];

type Expected<Wanted extends string, T> = SyntaxError<`${Wanted} expected near `, T>;
type Unexpected<T> = SyntaxError<'unexpected symbol near ', T>;

/** For what ends something that started further up. */
type Unclosed<Wanted extends string, T> = SyntaxError<`'${Wanted}' expected (to close) near `, T>;

/** For when a result was not followed by what had to come next. */
type ExpectedAfter<Result, Wanted extends string> = Result extends AnyError ? Result : Result extends [unknown, infer T, unknown, unknown] ? Expected<Wanted, T> : never;
type UnclosedAfter<Result> = Result extends AnyError ? Result : Result extends [unknown, infer T, unknown, unknown] ? Unclosed<')', T> : never;

/** For a statement that cannot be the last one of its block. */
type ExpectedEnd<Stack, T> =
	Stack extends ['function', ''] ? Expected<'<eof>', T> : Unclosed<Stack extends ['repeat', ...unknown[]] ? 'until' : 'end', T>;

type AnyError = SyntaxError<string, unknown, unknown>;

/** Everything that is not known until the program runs. */
type Dynamic = `‹${string}` | `⟨${string}` | unknown[];

// ---------------------------------------------------------------------------------------------------------------------
// Names

type Declare<Scope extends string, Name extends string> =
	Scope extends `${string}|${infer Id}|${string}` ? Unused<Scope, `${Name}${Id extends '' ? '' : `.${Id}`}`> : never;

type Unused<Scope, Variable extends string> =
	Scope extends `${string}=‹${Variable}›¦${string}` ? Unused<Scope, `${Variable}'`> : `‹${Variable}›`;

/** A name that is not in the scope. Declaring any global means that the others have to be declared too. */
type Global<Scope, Name, T> =
	Scope extends `${string}^${string}`
		? Scope extends `${string}*${string}` ? GlobalValue<Name, Scope>
			: Name extends '_ENV' ? '{0' : SyntaxError<`variable '${Name & string}' not declared`, T>
		: GlobalValue<Name, Scope>;

type GlobalValue<Name, Scope> =
	Name extends BuiltinName | LibraryName | '_VERSION' | '_G' | '_ENV'
		? Name extends '_ENV' ? '{0'
			: Scope extends `${string}||_G` ? `⟨{0."${Name}⟩`
			: Name extends LibraryName ? Scope extends `${string}||${string}+${Name}${string}` ? `{${Name}` : `:${Name}`
			: BuiltinValue<Name>
		: `⟨{0."${Name & string}⟩`;

/** Whether a global is a field of a local variable called `_ENV`. */
type HasEnvironment<Scope, Variable> = Variable extends `⟨${string}` ? Scope extends `${string}‹_ENV›=${string}` ? true : false : false;

/** The same for a declaration, which does not have to be in the scope. Builtins that the program replaces are, and are not constants. */
type DeclaredGlobal<Scope, Name extends string> = Scope extends `${string}‹${Name}›=⟨{0."${Name}⟩¦${string}` ? `⟨{0."${Name}⟩` : GlobalValue<Name, Scope>;

type IsReadOnly<Scope, Name extends string> =
	Scope extends `${infer Before}‹${Name}›=${string}` ? Before extends `${string}!` ? true : false
		: Scope extends `${infer Before}*${string}` ? Before extends `${string}!` ? true : false : false;

type AddName<Names extends string, Kind extends string, Variable extends string> =
	Names extends `${string}${Kind}${Variable}${string}` ? Names : `${Names}${Kind}${Variable}`;

/**
 * The names after a variable is assigned to. Real Lua gets a global before it goes on to the arguments of a call, and
 * marking those that have a second value as captured is what makes `Link` do that too.
 */
type Assigned<Names extends string, Scope, Name extends string, Variable extends string> =
	Variable extends `⟨${string}` ? AddName<Names, Names extends `${string}a${Variable}${string}` ? 'c' : 'a', Variable>
		: Scope extends `${infer Before}‹${Name}›=${string}`
			? Before extends `${string}|${string}` ? AddName<AddName<Names, 'c', Variable>, 'a', Variable> : AddName<Names, 'a', Variable>
			: AddName<Names, 'a', Variable>;

// ---------------------------------------------------------------------------------------------------------------------
// Expressions

type Comparison = '<' | '>' | '<=' | '>=' | '==' | '~=';
type Factor = '*' | '/' | '//' | '%';
type Term = '+' | '-' | Factor;
type Shift = '<<' | '>>';
type BelowPower = 'and' | 'or' | Comparison | '|' | '~' | '&' | Shift | '..' | Term;
type BinaryOperator = BelowPower | '^';

/** Which operators end the right side of an operator. `..` and `^` group to the right. Power also binds tighter than unary operators. */
interface EndedBy {
	'or': 'or';
	'and': 'or' | 'and';
	'<': 'or' | 'and' | Comparison;
	'>': 'or' | 'and' | Comparison;
	'<=': 'or' | 'and' | Comparison;
	'>=': 'or' | 'and' | Comparison;
	'==': 'or' | 'and' | Comparison;
	'~=': 'or' | 'and' | Comparison;
	'|': 'or' | 'and' | Comparison | '|';
	'~': 'or' | 'and' | Comparison | '|' | '~';
	'&': 'or' | 'and' | Comparison | '|' | '~' | '&';
	'<<': 'or' | 'and' | Comparison | '|' | '~' | '&' | Shift;
	'>>': 'or' | 'and' | Comparison | '|' | '~' | '&' | Shift;
	'..': 'or' | 'and' | Comparison | '|' | '~' | '&' | Shift;
	'+': Exclude<BelowPower, Factor>;
	'-': Exclude<BelowPower, Factor>;
	'*': BelowPower;
	'/': BelowPower;
	'^': BelowPower;
	'//': BelowPower;
	'%': BelowPower;
	'not': BelowPower;
	'negate': BelowPower;
	'#': BelowPower;
	'complement': BelowPower;
}

interface Unary { 'not': 'not'; '-': 'negate'; '#': '#'; '~': 'complement'; }

/**
 * `Stack` has the operators that wait for their right side, as `[operator, left, code before, outer]`. The right side
 * starts with no code, to see whether it needs any.
 */
type Operand<T, Scope extends string, Stack, Code, St extends State> =
	T extends `${infer First}¦${infer Rest}`
		? First extends `‹${infer Name}›`
			? Scope extends `${infer Before}${First}=${infer Variable}¦${string}`
				? Variable extends `⟨${string}`
					? HasEnvironment<Scope, Variable> extends true ? Operand<`‹_ENV›¦.¦${T}`, Scope, Stack, Code, St> : Suffixes<Rest, Scope, Stack, Code, St, Variable>
					: Before extends `${string}|${string}`
						? St[0] extends `${string}c${Variable}${string}`
							? Suffixes<Rest, Scope, Stack, Code, St, Variable>
							: Suffixes<Rest, Scope, Stack, Code, [`${St[0]}c${Variable}`, St[1], St[2], St[3]], Variable>
						: Suffixes<Rest, Scope, Stack, Code, St, Variable>
				: Global<Scope, Name, T> extends infer Value
					? Value extends string
						? HasEnvironment<Scope, `⟨${Name}`> extends true ? Operand<`‹_ENV›¦.¦${T}`, Scope, Stack, Code, St> : Suffixes<Rest, Scope, Stack, Code, St, Value>
						: Value
					: never
			: First extends `"${string}` | 'nil' | 'true' | 'false' ? Operators<Rest, Scope, Stack, Code, St, First>
			: First extends `#${infer Digits}`
				? Digits extends '' ? Operand<Rest, Scope, ['#', 0, Code, Stack], [], St> : Operators<Rest, Scope, Stack, Code, St, Digits>
				: First extends '('
					? Operand<Rest, Scope, [], [], St> extends [infer Value, `)¦${infer After}`, infer Inner, infer St2 extends State]
						// only the first value of a call in parentheses counts
						? Suffixes<After, Scope, Stack, Append<Code, Inner>, St2, Value extends `‹%${string}` | ['item', unknown, unknown] ? ['only', Value, 0] : Value>
						: UnclosedAfter<Operand<Rest, Scope, [], [], St>>
					: First extends keyof Unary ? Operand<Rest, Scope, [Unary[First], 0, Code, Stack], [], St>
					: First extends '{'
						? Constructor<Rest, Scope, St> extends [infer Values, infer After, infer Inner, infer St2 extends State, infer Keyed]
							? Append<Code, Inner> extends infer Code2 ? Operators<After, Scope, Stack, ['table', `‹%${St2[1]}›`, Values, Keyed, T, Code2], Counted<St2>, `‹%${St2[1]}›`> : never
							: Constructor<Rest, Scope, St>
						: First extends 'function'
							? FunctionBody<Rest, Scope, St> extends [infer Id, infer After, infer St2 extends State]
								? Operators<After, Scope, Stack, ['function', `‹%${St2[1]}›`, Id, 0, T, Code], Counted<St2>, `‹%${St2[1]}›`>
								: FunctionBody<Rest, Scope, St>
							: First extends '...'
								? Scope extends `${infer Own}|${string}`
									? Own extends `${string}‹...›=${infer Table}¦${string}`
										? Operators<Rest, Scope, Stack, ['call', `‹%${St[1]}›`, ':...', [Table], T, Code], Counted<St>, `‹%${St[1]}›`>
										: Own extends `${string}‹...›¦${string}` ? Operators<Rest, Scope, Stack, Code, St, ['item', '‹...›', '0']>
										: SyntaxError<'cannot use \'...\' outside a vararg function near ', T>
									: never
								: Unexpected<T>
		: never;

type Counted<St extends State> = Increment<St[1]> extends infer Count extends string ? [St[0], Count, St[2], St[3]] : never;

type Append<Code, Inner> = Inner extends [] ? Code : Code extends [] ? Inner : ['block', Inner, 0, 0, 0, Code];

type Suffix = `${'.' | '[' | '(' | ':' | '{'}¦${string}` | `"${string}`;

/** Any number of fields, indexes and calls. */
type Suffixes<T, Scope extends string, Stack, Code, St extends State, Value> =
	T extends Suffix
		? T extends `.¦${string}`
			? T extends `.¦‹${infer Name}›¦${infer Rest}`
				? Suffixes<Rest, Scope, Stack, Code, St, Value extends `:${string}` ? LibraryField<Value, Name> : ['.', Value, `"${Name}`]>
				: T extends `.¦${infer Rest}` ? Expected<'<name>', Rest> : never
			: T extends `[¦${infer Rest}`
				? Operand<Rest, Scope, [], [], St> extends [infer Key, `]¦${infer After}`, infer Inner, infer St2 extends State]
					? Inner extends [] ? Suffixes<After, Scope, Stack, Code, St2, ['.', Value, Key]>
						: Keep<Value, Scope, Code, St2, T> extends [infer Kept, infer Code2, infer St3 extends State]
							? Suffixes<After, Scope, Stack, Append<Code2, Inner>, St3, ['.', Kept, Key]>
							: never
					: ExpectedAfter<Operand<Rest, Scope, [], [], St>, '\']\''>
				: T extends `:¦${infer Rest}`
					? Rest extends `‹${infer Name}›¦${infer After}`
						? (Value extends string ? [Value, Code, St] : Kept<Value, Code, St, T>) extends [infer Self, infer Code2, infer St2 extends State]
							? Arguments<After, Scope, St2, [Self]> extends [infer Values, infer After2, infer Inner, infer St3 extends State]
								? Append<Code2, Inner> extends infer Code3 ? Suffixes<After2, Scope, Stack, ['call', `‹%${St3[1]}›`, ['.', Self, `"${Name}`], Values, T, Code3], Counted<St3>, `‹%${St3[1]}›`> : never
								: Arguments<After, Scope, St2, [Self]>
							: never
						: Expected<'<name>', Rest>
					: Arguments<T, Scope, St, []> extends [infer Values, infer After, infer Inner, infer St2 extends State]
						? PureCall<Value, Values> extends [infer Kind, infer Name, unknown]
							? Suffixes<After, Scope, Stack, Append<Code, Inner>, St2, [Kind, Name, Values]>
							: Inner extends []
								? Suffixes<After, Scope, Stack, ['call', `‹%${St2[1]}›`, Value, Values, T, Code], Counted<St2>, `‹%${St2[1]}›`>
								: KeepReference<Value, Scope, Code, St2, T> extends [infer Callee, infer Code2, infer St3 extends State]
									? Append<Code2, Inner> extends infer Code3 ? Suffixes<After, Scope, Stack, ['call', `‹%${St3[1]}›`, Callee, Values, T, Code3], Counted<St3>, `‹%${St3[1]}›`> : never
									: never
						: Arguments<T, Scope, St, []>
		: Operators<T, Scope, Stack, Code, St, Value>;

/** A call that can be part of an expression. The ones that can need a metamethod have to know each argument for that. */
type PureCall<Callee, Values> =
	Callee extends `:${infer Name extends PureName}`
		? Name extends QuickName ? ['pure', Name, 0] : Values extends ['...', unknown, unknown] ? 0 : ['pure', Name, 0]
		: 0;

type LibraryField<Library extends string, Name extends string> =
	Library extends `:${infer Short extends LibraryName | 'native'}`
		? `${Short}.${Name}` extends infer Full extends string
			? Full extends BuiltinName ? `:${Full}`
				: Constants[Full] extends infer Known ? string extends Known ? `!${Full} is not supported` : Known : never
			: never
		: ['.', Library, `"${Name}`];

/** Takes the operators that the next one ends off the stack, until it is known what `Value` belongs to. */
type Operators<T, Scope extends string, Stack, Code, St extends State, Value> =
	T extends `${infer Next}¦${infer Rest}`
		? Next extends BinaryOperator
			? Stack extends [infer Operator extends keyof EndedBy, infer Left, infer Before, infer Outer]
				? Next extends EndedBy[Operator]
					? Code extends [] ? Operators<T, Scope, Outer, Before, St, Combine<Operator, Left, Value>>
						: CombineCode<T, Scope, Outer, Code, St, Operator, Left, Before, Value>
					: Operand<Rest, Scope, [Next, Value, Code, Stack], [], St>
				: Operand<Rest, Scope, [Next, Value, Code, Stack], [], St>
			: Stack extends [infer Operator, infer Left, infer Before, infer Outer]
				? Code extends [] ? Operators<T, Scope, Outer, Before, St, Combine<Operator, Left, Value>>
					: CombineCode<T, Scope, Outer, Code, St, Operator, Left, Before, Value>
				: [Value, T, Code, St]
		: never;

/** The right side has a call in it. `left and call()` only runs that when it has to, and other operators get the left side first. */
type CombineCode<T, Scope extends string, Stack, Code, St extends State, Operator, Left, Before, Right> =
	Operator extends 'and' | 'or'
		? Operators<T, Scope, Stack, [Operator, `‹%${St[1]}›`, Left, ['merge', `‹%${St[1]}›`, Right, 0, T, Code], T, Before], Counted<St>, `‹%${St[1]}›`>
		: Keep<Left, Scope, Before, St, T> extends [infer Kept, infer Code2, infer St2 extends State]
			? Operators<T, Scope, Stack, Append<Code2, Code>, St2, Combine<Operator, Kept, Right>>
			: never;

/** Works out constants right away. */
type Combine<Operator, Left, Right> =
	Operator extends 'and' | 'or' ? [Operator, Left, Right]
		: Operator extends '>' ? Combine<'<', Right, Left>
		: Operator extends '>=' ? Combine<'<=', Right, Left>
		: Right extends Dynamic ? Left extends 0 ? [Operator, Right, 0] : [Operator, Left, Right]
		: Left extends Dynamic ? [Operator, Left, Right]
		: Fold<Left extends 0 ? [Operator, Right, 0] : [Operator, Left, Right]>;

/** Whether running code cannot change a value. Other functions can change a variable from outside this one. */
type IsStable<Value, Scope> =
	Value extends string
		? Value extends `‹${string}`
			? Value extends `‹%${string}` ? true : Scope extends `${infer Own}|${string}` ? Own extends `${string}=${Value}¦${string}` ? true : false : never
			: Value extends `⟨${string}` ? false : true
		: Value extends 0 ? true : false;

/** An expression that still has the same value after the code that follows. */
type Keep<Value, Scope, Code, St extends State, T> =
	IsStable<Value, Scope> extends true ? [Value, Code, St] : Kept<Value, Code, St, T>;

type Kept<Value, Code, St extends State, T> =
	[Glue<'‹%', St[1], HintOf<Value>, '›'>, Counted<St>] extends [infer Copy, infer After] ? [Copy, ['let', Copy, Value, 0, T, Code], After] : never;

/** Defer copying a callee or table operand until `Link` knows which variables can change. */
type KeepReference<Value, Scope, Code, St extends State, T> =
	IsStable<Value, Scope> extends true ? [Value, Code, St]
		: Value extends string
			? [Glue<'‹%', St[1], HintOf<Value>, '›'>, Counted<St>] extends [infer Copy, infer After] ? [['kept', Copy, Value], ['keep', Copy, Value, 0, T, Code], After] : never
			: Kept<Value, Code, St, T>;

type Arguments<T, Scope extends string, St extends State, First extends unknown[]> =
	T extends `(¦${infer Rest}`
		? Rest extends `)¦${infer After}` ? [First, After, [], St]
			: List<Rest, Scope, St, First> extends [infer Values, `)¦${infer After}`, infer Code, infer St2] ? [Values, After, Code, St2]
			: UnclosedAfter<List<Rest, Scope, St, First>>
		: T extends `"${infer Content}¦${infer Rest}` ? [[...First, `"${Content}`], Rest, [], St]
		: T extends `{¦${infer Rest}`
			? Constructor<Rest, Scope, St> extends [infer Values, infer After, infer Code, infer St2 extends State, infer Keyed]
				? Counted<St2> extends infer St3 ? [[...First, `‹%${St2[1]}›`], After, ['table', `‹%${St2[1]}›`, Values, Keyed, T, Code], St3] : never
				: Constructor<Rest, Scope, St>
			: SyntaxError<'function arguments expected near ', T>;

/** Gives a tuple of expressions, or `['...', expressions, variable]` when the last one can have any number of values. */
type List<T, Scope extends string, St extends State, Values extends unknown[] = [], Code = []> =
	T extends string ? Operand<T, Scope, [], [], St> extends [infer Value, infer After, infer Inner, infer St2 extends State]
		? Inner extends []
			? After extends `,¦${infer Rest}` ? List<Rest, Scope, St2, [...Values, Value], Code>
				: Value extends ['item', '‹...›', '0'] ? [['...', Values, '‹...›'], After, Code, St2]
				: [[...Values, Value], After, Code, St2]
			: KeepAll<Values, Scope, Code, St2, T> extends [infer Kept extends unknown[], infer Code2, infer St3 extends State]
				? After extends `,¦${infer Rest}` ? List<Rest, Scope, St3, [...Kept, Value], Append<Code2, Inner>>
					: LastItem<Kept, Value, Code2, Inner> extends [infer All, infer Code3] ? [All, After, Code3, St3] : never
				: never
		: Operand<T, Scope, [], [], St>
		: never;

/** The end of a list. A call there gives all of its values. */
type LastItem<Values extends unknown[], Value, Code, Inner> =
	Value extends ['item', '‹...›', '0'] ? Append<Code, Inner> extends infer Code2 ? [['...', Values, '‹...›'], Code2] : never
		: Inner extends ['call', Value, infer Callee, infer Arguments, infer Position, infer Before]
			? Append<Code, ['call', `…${Value & string}`, Callee, Arguments, Position, Before]> extends infer Code2 ? [['...', Values, Value], Code2] : never
			: Append<Code, Inner> extends infer Code2 ? [[...Values, Value], Code2] : never;

/** Arguments are copies, so unlike the sides of an operator, even the function's own variables are kept. */
type KeepAll<Values, Scope, Code, St extends State, T, Kept extends unknown[] = []> =
	Values extends [infer Value, ...infer Rest]
		? Value extends `‹%${string}` ? KeepAll<Rest, Scope, Code, St, T, [...Kept, Value]>
			: Value extends Dynamic ? KeepAll<Rest, Scope, ['let', `‹%${St[1]}›`, Value, 0, T, Code], Counted<St>, T, [...Kept, `‹%${St[1]}›`]>
			: KeepAll<Rest, Scope, Code, St, T, [...Kept, Value]>
		: [Kept, Code, St];

/** `{...}`. Gives the values without a key as `List` does, and pairs of the others at the end. */
type Constructor<T, Scope extends string, St extends State, Values extends unknown[] = [], Keyed extends unknown[] = [], Code = []> =
	T extends `}¦${infer Rest}` ? [Values, Rest, Code, St, Keyed]
		: AssignedName<T> extends [infer Name extends string, infer Rest] ? KeyedItem<`"${Name}`, Rest, Scope, St, Values, Keyed, Code>
		: T extends `[¦${infer Rest}`
			? Operand<Rest, Scope, [], [], St> extends [infer Key, `]¦=¦${infer After}`, infer Inner, infer St2 extends State]
				? KeyedItem<Key, After, Scope, St2, Values, Keyed, Append<Code, Inner>>
				: Operand<Rest, Scope, [], [], St> extends [unknown, `]¦${infer After}`, unknown, unknown] ? Expected<'\'=\'', After>
				: ExpectedAfter<Operand<Rest, Scope, [], [], St>, '\']\''>
			: Operand<T, Scope, [], [], St> extends [infer Value, infer After, infer Inner, infer St2 extends State]
				? (Inner extends [] ? [Values, Code, St2] : KeepAll<Values, Scope, Code, St2, T>) extends [infer Kept extends unknown[], infer Code2, infer St3 extends State]
					? After extends `${'' | ',¦' | ';¦'}}¦${infer End}`
						? LastItem<Kept, Value, Code2, Inner> extends [infer All, infer Code3] ? [All, End, Code3, St3, Keyed] : never
						: After extends `${',' | ';'}¦${infer Rest}`
							? Constructor<Rest, Scope, St3, [...Kept, Value], Keyed, Append<Code2, Inner>>
							: Unclosed<'}', After>
					: never
				: Operand<T, Scope, [], [], St>;

/** The name and what comes after the `=`. A pattern for both at once would find a `=` that is further on. */
type AssignedName<T> = T extends `‹${infer Name}›¦${infer Rest}` ? Rest extends `=¦${infer After}` ? [Name, After] : 0 : 0;

type KeyedItem<Key, T, Scope extends string, St extends State, Values extends unknown[], Keyed extends unknown[], Code> =
	Operand<T, Scope, [], [], St> extends [infer Value, infer After, infer Inner, infer St2 extends State]
		? After extends `${',' | ';'}¦${infer Rest}`
			? Constructor<Rest, Scope, St2, Values, [...Keyed, [Key, Value]], Append<Code, Inner>>
			: After extends `}¦${infer End}` ? Append<Code, Inner> extends infer Code2 ? [Values, End, Code2, St2, [...Keyed, [Key, Value]]] : never
			: Unclosed<'}', After>
		: Operand<T, Scope, [], [], St>;

// ---------------------------------------------------------------------------------------------------------------------
// Functions

/** From the parameters to `end`. Gives the function's number, which is also the label of its first block. */
type FunctionBody<T, Scope extends string, St extends State, Self extends string = ''> =
	T extends `(¦${infer Names})¦${infer Body}`
		? Parameters<`${Self}${Names}`, St[1], `|${St[1]}|${Scope}`, T> extends [infer Code, infer Inner extends string]
			? Statements<Body, Code, Inner, ['function', St[1]], FunctionState<St>> extends infer Result
				? Result extends [infer After, infer Code, infer St2 extends State]
					? After extends `end¦${infer Rest}` ? [St[1], Rest, [St2[0], St2[1], St[2] | St2[2] | [St2[3], Code, 'return'], St[3]]]
						: Unclosed<'end', After>
					: Result
				: never
			: ParametersError<T>
		: ParametersError<T>;

/** Goes through them again to find what is wrong. */
type ParametersError<T> =
	T extends `${infer Before}¦${infer Rest}`
		? Before extends '(' | ','
			? Rest extends `‹${string}›¦${infer After}` ? After extends `,¦${string}` ? ParametersError<After> : Expected<'\')\'', After>
				: Rest extends `...¦${infer After}` ? Expected<'\')\'', After extends `‹${string}›¦${infer More}` ? More : After>
				: Expected<'<name> or \'...\'', Rest>
			: Expected<'\'(\'', T>
		: never;

/** The function's own blocks are apart from the others until its end, which keeps the union that each block goes into small. */
type FunctionState<St extends State> = Increment<St[1]> extends infer Count extends string ? [St[0], Count, never, St[1]] : never;

/** Gives the scope with the parameters, and the code that the function starts with. */
type Parameters<Names, Id extends string, Scope extends string, Start, Variables extends string[] = []> =
	Names extends '' ? [Variables extends [] ? ['enter', Variables, 0, 0, Start, []] : ['box', Variables, 0, 0, 0, ['enter', Variables, 0, 0, Start, []]], Scope]
		: Names extends `‹${infer Name}›¦${infer Rest}`
			? Rest extends '' | `,¦${'‹' | '...'}${string}`
				? Unused<Scope, `${Name}.${Id}`> extends infer Variable extends string
					? Parameters<Rest extends `,¦${infer More}` ? More : Rest, Id, `‹${Name}›=${Variable}¦${Scope}`, Start, [...Variables, Variable]>
					: never
				: 'invalid'
			: Names extends '...¦' ? [['box', Variables, 0, 0, 0, ['enter', [...Variables, '...'], 0, 0, Start, []]], `‹...›¦${Scope}`]
			// Keep a private reference for ... even when another local shadows the name.
			: Names extends `...¦‹${infer Name}›¦`
				? [
					['call', `‹${Name}.${Id}›`, ':table.pack', ['...', [], '‹...›'], 0, ['box', Variables, 0, 0, 0, ['enter', [...Variables, '...'], 0, 0, Start, []]]],
					`!‹${Name}›=‹${Name}.${Id}›¦‹...›=‹${Name}.${Id}›¦${Scope}`,
				]
				: 'invalid';

type ReturnNothing = ['end', '', 0, 0, 0, 0];

// ---------------------------------------------------------------------------------------------------------------------
// Statements

/** The compiler stops after 1,000 tail calls, which `Block` avoids by giving up its state for this to start it again. */
type Statements<T, Code, Scope extends string, Stack, St extends State> =
	Block<T, Code, Scope, Stack, St, SmallTank> extends infer Result
		? Result extends ['paused', infer T2, infer Code2, infer Scope2 extends string, infer Stack2, infer St2 extends State]
			// `Link` has the same limit, and starts again for each block
			? Statements<T2, Code2 extends [] ? [] : ['block', Code2, 0, 0, 0, []], Scope2, Stack2, St2>
			: Result
		: never;

/**
 * Parses statements up to the end of the function, one for each step. `Stack` has the statements that this is inside of,
 * as `[kind, number, scope, a, b, outer]`. Gives `[tokens, code, state]`.
 */
type Block<T, Code, Scope extends string, Stack, St extends State, F extends Fuel> =
	F extends Empty ? ['paused', T, Code, Scope, Stack, St]
		// asking about the code is what makes the compiler work it out now, instead of all of it at the end
		: Code extends 0 ? never
		: T extends `${infer First}¦${infer Rest}`
			? First extends `‹${infer Name}›`
				? Rest extends `=¦${infer Value}`
					? Operand<Value, Scope, [], Code, St> extends [infer Value, infer After, infer Code2, infer St2 extends State]
						? After extends `,¦${string}` ? AssignmentOrCall<T, Code, Scope, Stack, St, F['n']>
							: Assign<Scope, Name, Value, Code2, St2, T> extends [infer Code3, infer St3 extends State]
								? Block<After, Code3, Scope, Stack, St3, F['n']>
								: Assign<Scope, Name, Value, Code2, St2, T>
						: Operand<Value, Scope, [], Code, St>
					: First extends '‹global›'
						? Rest extends `${'function' | '<' | '*' | `‹${string}`}¦${string}` ? GlobalStatement<Rest, Code, Scope, Stack, St, F['n']> : AssignmentOrCall<T, Code, Scope, Stack, St, F['n']>
						: AssignmentOrCall<T, Code, Scope, Stack, St, F['n']>
				: First extends 'local' ? Local<Rest, Code, Scope, Stack, St, F['n']>
				: First extends 'end' ? End<Rest, Code, Scope, Stack, St, F['n'], T>
				: First extends 'if'
					? Operand<Rest, Scope, [], Code, St> extends [infer Condition, `then¦${infer Body}`, infer Code2, infer St2 extends State]
						? Block<Body, ['if', `e${St2[1]}`, Condition, 0, Rest, Code2], Scope, ['if', St2[1], Scope, `e${St2[1]}`, 0, Stack], Counted<St2>, F['n']>
						: ExpectedAfter<Operand<Rest, Scope, [], Code, St>, '\'then\''>
					: First extends 'return' ? Return<Rest, Code, Scope, Stack, St, F['n']>
					: First extends 'for' ? For<Rest, Code, Scope, Stack, St, F['n']>
					: First extends 'else' | 'elseif' ? Else<First, Rest, Code, Scope, Stack, St, F['n'], T>
					: First extends 'while'
						? Operand<Rest, Scope, [], [], St> extends [infer Condition, `do¦${infer Body}`, infer Inner, infer St2 extends State]
							? Append<Code, Inner> extends infer Code2 ? OpenLoop<Body, ['if', `x${St2[1]}`, Condition, 0, Rest, ['mark', `‹~${St2[1]}›`, 0, 0, 0, Code2]], Scope, Scope, ['while', [Condition, Inner], Rest, Stack], St2, F['n']> : never
							: ExpectedAfter<Operand<Rest, Scope, [], [], St>, '\'do\''>
						: First extends 'function' ? FunctionStatement<Rest, Code, Scope, Stack, St, F['n']>
						: First extends 'do' ? Block<Rest, Code, Scope, ['do', St[1], Scope, 0, 0, Stack], Counted<St>, F['n']>
						: First extends 'repeat' ? OpenLoop<Rest, ['mark', `‹~${St[1]}›`, 0, 0, 0, Code], Scope, Scope, ['repeat', 0, 0, Stack], St, F['n']>
						: First extends 'until' ? Until<Rest, Code, Scope, Stack, St, F['n'], T>
						: First extends 'break'
							? Scope extends `${infer Inner}~${infer Id}~${string}`
								? Inner extends `${string}|${string}` ? SyntaxError<'break outside loop near ', T> : Block<Rest, [], Scope, Stack, Closed<St, CloseIn<Inner, Code, T>, `x${Id}`, `u${St[1]}`>, F['n']>
								: SyntaxError<'break outside loop near ', T>
							: First extends 'goto'
								? Rest extends `‹${infer Name}›¦${infer After}` ? Block<After, [], Scope, Stack, Closed<St, Code, ['goto', Name, Stack, Scope, T], `u${St[1]}`>, F['n']> : Expected<'<name>', Rest>
								: First extends '::'
									? Rest extends `‹${infer Name}›¦::¦${infer After}`
										? LabelName<Name, Stack> extends infer Label extends string
											? Label extends St[3] | Labels<St[2]> ? SyntaxError<`label '${Name}' already defined on line ¤`, T, T>
												: Block<After, [], Scope, Stack, Closed<St, Code, ['label', Label, LabelScope<After, Scope>, Scope, After], Label>, F['n']>
											: never
										: Rest extends `‹${string}›¦${infer After}` ? Expected<'\'::\'', After> : Expected<'<name>', Rest>
									: First extends ';' ? Block<Rest, Code, Scope, Stack, St, F['n']>
									: First extends '(' ? AssignmentOrCall<T, Code, Scope, Stack, St, F['n']>
									: First extends '$' ? Stack extends ['function', string] ? [T, Code, St] : ExpectedEnd<Stack, T>
									: Unexpected<T>
			: never;

type Labels<Blocks> = Blocks extends [infer Label, unknown, unknown] ? Label : never;

/** Finishes the block, which goes on to `Next`, and starts the one at `Label`. */
type Closed<St extends State, Code, Next, Label extends string> =
	St[2] | [St[3], Code, Next] extends infer Blocks ? [St[0], St[1], Blocks, Label] : never;

/** The code with what closes the variables of the scope that `Kind` ends. They are found newest first, which is the right order. */
type CloseBlock<Code, Kind, Id extends string, Scope, Outer extends string, T> =
	Scope extends `${string}&${string}`
		? Kind extends 'if' | 'do' ? Scope extends `${infer Inner}${Outer}` ? CloseIn<Inner, Code, T> : never
			: Scope extends `${infer Inner}~${Id}~${string}` ? CloseIn<Inner, Code, T> : Code
		: Code;

type CloseIn<Inner, Code, T> =
	Inner extends `${string}&!‹${string}›=${infer Variable}¦${infer Rest}` ? CloseIn<Rest, ['close', Variable, 0, 0, T, Code], T> : Code;

type End<T, Code, Scope, Stack, St extends State, F extends Fuel, Before> =
	Stack extends [infer Kind, infer Id extends string, infer Outer extends string, infer A, infer B, infer Rest]
		? CloseBlock<Code, Kind, Id, Scope, Outer, Before> extends infer Code
			? Kind extends 'if'
				? B extends 0
					? Block<T, [], Outer, Rest, Closed<St, Code, A, A & string>, F>
					: A extends 0
						? Block<T, [], Outer, Rest, Closed<St, Code, B, B & string>, F>
						: Block<T, [], Outer, Rest, Closed<[St[0], St[1], St[2] | [A, [], B], St[3]], Code, B, B & string>, F>
				: Kind extends 'for' ? Block<T, [], Outer, Rest, Closed<St, [A, B, `b${Id}`, 0, 0, Code], `x${Id}`, `x${Id}`>, F>
				: Kind extends 'while'
					? A extends [infer Condition, infer Inner]
						? Append<Code, Inner> extends infer Code2 ? Block<T, [], Outer, Rest, Closed<St, ['loop', `‹~${Id}›`, Condition, `b${Id}`, B, Code2], `x${Id}`, `x${Id}`>, F> : never
						: never
					: Kind extends 'each'
						? Block<
							T,
							Scope extends `${string}~${Id}~&${string}` ? ['close', `‹@${Id}›`, 0, 0, Before, []] : [],
							Outer,
							Rest,
							Closed<St, ['each', `‹@${Id}›`, A, `b${Id}`, B, Code], `x${Id}`, `x${Id}`>,
							F
						>
						: Kind extends 'do' ? Block<T, Code, Outer, Rest, St, F>
						: ExpectedEnd<Stack, Before>
			: never
		: Stack extends ['function', ''] ? ExpectedEnd<Stack, Before> : [Before, Code, St];

type Else<First, T, Code, Inside, Stack, St extends State, F extends Fuel, Before> =
	Stack extends ['if', infer Id extends string, infer Scope extends string, infer A extends string, unknown, infer Outer]
		? Closed<St, CloseBlock<Code, 'if', Id, Inside, Scope, Before>, `d${Id}`, A> extends infer St2 extends State
			? First extends 'else' ? Block<T, [], Scope, ['if', Id, Scope, 0, `d${Id}`, Outer], St2, F>
				: Operand<T, Scope, [], [], St2> extends [infer Condition, `then¦${infer Body}`, infer Code2, infer St3 extends State]
					? Block<Body, ['if', `${A}'`, Condition, 0, T, Code2], Scope, ['if', Id, Scope, `${A}'`, `d${Id}`, Outer], St3, F>
					: ExpectedAfter<Operand<T, Scope, [], [], St2>, '\'then\''>
			: never
		: ExpectedEnd<Stack, Before>;

/**
 * Starts the body of a loop, at a label for each next time around. Variables of the loop can need boxes, like parameters.
 * `Hidden` is a variable without a name that is closed after the loop.
 */
type OpenLoop<T, Code, Scope extends string, Outer, Entry, St extends State, F extends Fuel, Hidden extends string = ''> =
	Entry extends [infer Kind, infer A, infer B, infer Stack]
		? Block<T, Kind extends 'each' ? ['box', A, 0, 0, 0, []] : [], `~${St[1]}~${Hidden}${Scope}`, [Kind, St[1], Outer, A, B, Stack], Closed<Counted<St>, Code, `${Kind extends 'each' ? 'x' : 'b'}${St[1]}`, `b${St[1]}`>, F>
		: never;

type Until<T, Code, Scope extends string, Stack, St extends State, F extends Fuel, Before> =
	Stack extends ['repeat', infer Id extends string, infer Outer extends string, unknown, unknown, infer Rest]
		? Operand<T, Scope, [], Code, St> extends [infer Condition, infer After, infer Code2, infer St2 extends State]
			? Combine<'not', 0, Condition> extends infer Again
				? CloseBlock<[], 'repeat', Id, Scope, Outer, T> extends infer Closing
					? Closing extends [] ? Block<After, [], Outer, Rest, Closed<St2, ['loop', `‹~${Id}›`, Again, `b${Id}`, T, Code2], `x${Id}`, `x${Id}`>, F>
						// the condition can use the variables that are closed after it
						: Block<After, [], Outer, Rest, Closed<St2, ['loop', `‹~${Id}›`, '‹%›', `b${Id}`, T, Append<['let', '‹%›', Again, 0, T, Code2], Closing>], `x${Id}`, `x${Id}`>, F>
					: never
				: never
			: Operand<T, Scope, [], Code, St>
		: ExpectedEnd<Stack, Before>;

type BlockEnd = `${'end' | 'else' | 'elseif' | 'until' | '$'}¦${string}`;

type Return<T, Code, Scope extends string, Stack, St extends State, F extends Fuel> =
	T extends BlockEnd ? Block<T, [], Scope, Stack, Closed<St, Code, ReturnNothing, `u${St[1]}`>, F>
		: T extends `;¦${infer Rest}`
			? Rest extends BlockEnd ? Block<Rest, [], Scope, Stack, Closed<St, Code, ReturnNothing, `u${St[1]}`>, F> : ExpectedEnd<Stack, Rest>
			: List<T, Scope, St> extends [infer Values, infer After, infer Inner, infer St2 extends State]
				? (After extends `;¦${infer Rest}` ? Rest : After) extends infer T2
					? T2 extends BlockEnd
						? Block<T2, [], Scope, Stack, Closed<St2, ReturnCode<Values, Append<Code, Inner>, T, Scope>, 0, `u${St2[1]}`>, F>
						: ExpectedEnd<Stack, T2>
					: never
				: List<T, Scope, St>;

/** `return call()` does not need to come back, so recursion that way can go on forever, unless there is something to close first. */
type ReturnCode<Values, Code, T, Scope> =
	Values extends [infer Value] ? ['return', '', Value, 0, T, Code]
		: Values extends ['...', [], infer Variable]
			? (Scope extends `${infer Own}|${string}` ? Own extends `${string}&${string}` ? [] : 0 : never) extends [] ? ['returns', '', Values, 0, T, Code]
				: TailCall<Code, `…${Variable & string}`> extends infer Changed ? Changed extends [] ? ['returns', '', Values, 0, T, Code] : Changed : never
			: ['returns', '', Values, 0, T, Code];

type TailCall<Code, Variable> =
	Code extends ['call', Variable, infer Callee, infer Values, infer Position, infer Before] ? ['tail call', '', Callee, Values, Position, Before]
		: Code extends ['block', infer Inner, 0, 0, 0, infer Before]
			? TailCall<Inner, Variable> extends infer Changed ? Changed extends [] ? [] : ['block', Changed, 0, 0, 0, Before] : never
			: [];

/** Constant numeric bounds can be checked once and stored as the initial loop cell. */
type FixedRange<From, To> =
	Extract<From | To, Dynamic | NotAnInteger> extends never ? Less<To, From> extends 'false' ? true : false : false;

type For<T, Code, Scope extends string, Stack, St extends State, F extends Fuel> =
	AssignedName<T> extends [infer Name extends string, infer Rest]
		? List<Rest, Scope, St> extends [infer Range, `do¦${infer Body}`, infer Inner, infer St2 extends State]
			? ForRange<Range> extends [infer From, infer To, infer By]
				// a name of its own, because the limit is in the same cell
				? [`‹${Name}#${St2[1]}›`, Append<Code, Inner>] extends [infer Variable extends string, infer Code2]
					? OpenLoop<
						Body,
						By extends '1' ? FixedRange<From, To> extends true
							? ['range', `${Variable}${From & string}¦${To & string}¦`, 0, 0, T, Code2]
							: ['for', Variable, [From, To, By], `x${St2[1]}`, T, Code2]
							: ['for by', Variable, [From, To, By], `x${St2[1]}`, T, Code2],
						`!‹${Name}›=${Variable}¦${Scope}`,
						Scope,
						['for', By extends '1' ? 'next' : 'next by', Variable, Stack],
						St2,
						F
					>
					: never
				: Range extends [unknown] ? Expected<'\',\'', `do¦${Body}`> : SyntaxError<'\'do\' expected near \',\'', T>
			: ExpectedAfter<List<Rest, Scope, St>, List<Rest, Scope, St> extends [[unknown], ...unknown[]] ? '\',\'' : '\'do\''>
		: NameList<T, '', [], 'for'> extends infer Listed
			? Listed extends [infer Names extends string[], infer After]
				? After extends `in¦${infer Rest}`
					? List<Rest, Scope, St> extends [infer Values, `do¦${infer Body}`, infer Inner, infer St2 extends State]
						? [EachVariables<Names, St2[1], Scope>, Append<Code, Inner>] extends [[infer Variables, infer Inside extends string], infer Code2]
							? OpenLoop<
								Body,
								['each', `‹@${St2[1]}›`, Variables, `b${St2[1]}`, T, ['in', `‹@${St2[1]}›`, Values, Variables, T, Code2]],
								Inside,
								Scope,
								['each', Variables, T, Stack],
								St2,
								F,
								// a fourth value is closed after the loop, and `ipairs` never gives one
								Values extends ['...', [], unknown] ? Inner extends ['call', unknown, ':ipairs', ...unknown[]] ? '' : `&!‹›=‹@${St2[1]}›¦`
									: Values extends [unknown, unknown?, unknown?] ? '' : `&!‹›=‹@${St2[1]}›¦`
							>
							: never
						: ExpectedAfter<List<Rest, Scope, St>, '\'do\''>
					: Expected<T extends `${string}¦${infer Next}¦${string}` ? Next extends ',' ? '\'in\'' : '\'=\' or \'in\'' : '\'in\'', After>
				: Listed
			: never;

type ForRange<Range> =
	Range extends ['...', infer First extends unknown[], infer Variable] ? ForRange<[...First, ['item', Variable, '0']]>
		: Range extends [infer From, infer To] ? [From, To, '1']
		: Range extends [unknown, unknown, unknown] ? Range : 0;

/** The first one is read-only, since it is also where the loop is. */
type EachVariables<Names, Id extends string, Scope extends string, Variables extends unknown[] = []> =
	Names extends [infer Name extends string, ...infer Rest]
		? EachVariables<Rest, Id, `${Variables extends [] ? '!' : ''}‹${Name}›=‹${Name}#${Id}›¦${Scope}`, [...Variables, `‹${Name}#${Id}›`]>
		: [Variables, Scope];

/** `Mark` is the `!` of an attribute in front of all of the names. */
type NameList<T, Mark extends string, Names extends string[] = [], Kind = 'local'> =
	T extends `‹${infer Name}›¦${infer Rest}`
		? (Kind extends 'for' ? ['', Rest] : Attribute<Rest, Mark, Kind>) extends infer Marked
			? Marked extends [infer Own extends string, infer After]
				? Own extends '!&' ? Extract<Names[number], `!&${string}`> extends never ? NameThen<Name, Own, After, Mark, Names, Kind>
					: SyntaxError<'multiple to-be-closed variables in local list', T>
					: NameThen<Name, Own, After, Mark, Names, Kind>
				: Marked
			: never
		: Expected<'<name>', T>;

type NameThen<Name extends string, Own extends string, After, Mark extends string, Names extends string[], Kind> =
	After extends `,¦${infer More}` ? NameList<More, Mark, [...Names, `${Own}${Name}`], Kind> : [[...Names, `${Own}${Name}`], After];

type Attribute<T, Mark extends string = '', Kind = 'local'> =
	T extends `<¦${infer Rest}`
		? Rest extends `‹${infer Name}›¦${infer After}`
			? Name extends 'const' | 'close'
				? [Kind, Name] extends ['global', 'close'] ? SyntaxError<'global variables cannot be to-be-closed', T>
					: After extends `>¦${infer End}` ? [Name extends 'close' ? '!&' : '!', End] : Expected<'\'>\'', After>
				: SyntaxError<`unknown attribute '${Name}'`, Rest>
			: Expected<'<name>', Rest>
		: [Mark, T];

type AttributeAndNames<T> =
	Attribute<T> extends infer Marked ? Marked extends [infer Mark extends string, infer Rest] ? NameList<Rest, Mark> : Marked : never;

type Local<T, Code, Scope extends string, Stack, St extends State, F extends Fuel> =
	AssignedName<T> extends [infer Name extends string, infer Rest]
		? Operand<Rest, Scope, [], Code, St> extends [infer Value, infer After, infer Code2, infer St2 extends State]
			? After extends `,¦${string}` ? LocalList<T, Code, Scope, Stack, St, F>
				: Declare<Scope, Name> extends infer Variable extends string
					? Block<After, Store<Variable, Value, Code2, T>, `‹${Name}›=${Variable}¦${Scope}`, Stack, St2, F>
					: never
			: Operand<Rest, Scope, [], Code, St>
		: T extends `function¦‹${infer Name}›¦${infer Rest}`
			? Declare<Scope, Name> extends infer Variable extends string
				? FunctionBody<Rest, `‹${Name}›=${Variable}¦${Scope}`, St> extends [infer Id, infer After, infer St2 extends State]
					? Block<After, ['function', Variable, Id, 0, T, Code], `‹${Name}›=${Variable}¦${Scope}`, Stack, St2, F>
					: FunctionBody<Rest, `‹${Name}›=${Variable}¦${Scope}`, St>
				: never
			: T extends `function¦${infer Rest}` ? Expected<'<name>', Rest>
			: LocalList<T, Code, Scope, Stack, St, F>;

/** Makes the instruction that found the value store it, if there is one, and stores it with another one otherwise. */
type Store<Variable extends string, Value, Code, T> =
	Value extends `‹%${string}`
		? Code extends [infer Operator extends 'call' | 'function' | 'table', Value, infer A, infer B, infer Position, infer Before]
			? [Operator, Variable, A, B, Position, Before]
			: ['let', Variable, Value, 0, T, Code]
		: ['let', Variable, Value, 0, T, Code];

type LocalList<T, Code, Scope extends string, Stack, St extends State, F extends Fuel> =
	AttributeAndNames<T> extends infer Listed
		? Listed extends [infer Names, infer Rest]
			? Rest extends `=¦${infer List1}`
				? List<List1, Scope, St> extends [infer Values, infer After, infer Inner, infer St2 extends State]
					? DeclareLocals<Names, Values, Append<Code, Inner>, Scope, T> extends [infer Code2, infer Inside extends string]
						? Block<After, Code2, Inside, Stack, St2, F>
						: never
					: List<List1, Scope, St>
				: DeclareLocals<Names, [], Code, Scope, T> extends [infer Code2, infer Inside extends string] ? Block<Rest, Code2, Inside, Stack, St, F>
				: never
			: Listed
		: never;

/**
 * The names become visible after all of the values, so `local x = x` uses the outer one. A variable never has the name
 * of one that is still visible, so storing the first value cannot change the ones after it.
 */
type DeclareLocals<Names, Values, Code, Scope extends string, T, ToClose = []> =
	Names extends [infer Marked extends string, ...infer Rest]
		? TakeValue<Values> extends [infer Value, infer Others]
			? Marked extends `!${infer Name}`
				? Name extends `&${infer Plain}`
					? Declare<Scope, Plain> extends infer Variable extends string
						? DeclareLocals<Rest, Others, ['let', Variable, Value, 0, T, Code], `&!‹${Plain}›=${Variable}¦${Scope}`, T, [Variable, Plain]>
						: never
					: Declare<Scope, Name> extends infer Variable extends string
						? DeclareLocals<Rest, Others, ['let', Variable, Value, 0, T, Code], `!‹${Name}›=${Variable}¦${Scope}`, T, ToClose>
						: never
				: Declare<Scope, Marked> extends infer Variable extends string
					? DeclareLocals<Rest, Others, ['let', Variable, Value, 0, T, Code], `‹${Marked}›=${Variable}¦${Scope}`, T, ToClose>
					: never
			: never
		: [ToClose extends [infer Variable, infer Name] ? ['to close', Variable, Name, Variable, T, Code] : Code, Scope];

/** The next value of a list, and what is left of it. The end of an open list counts up the values taken. */
type TakeValue<Values> =
	Values extends ['...', infer First, infer Variable, ...infer Taken]
		? First extends [infer Value, ...infer Rest]
			? [Value, ['...', Rest, Variable]]
			: [['item', Variable, `${Taken['length']}`], ['...', [], Variable, ...Taken, 0]]
		: Values extends [infer Value, ...infer Rest] ? [Value, Rest] : ['nil', []];

/** Code that stores into a variable that is already there, and the state with it assigned. */
type Assign<Scope, Name extends string, Value, Code, St extends State, T> =
	(Scope extends `${string}‹${Name}›=${infer Variable}¦${string}` ? Variable : Global<Scope, Name, T>) extends infer Variable
		? Variable extends string
			? HasEnvironment<Scope, Variable extends `‹${string}` ? '' : `⟨${Name}`> extends true ? AssignField<Scope, `"${Name}`, Value, Code, St, T>
				: IsReadOnly<Scope, Name> extends true ? SyntaxError<`attempt to assign to const variable '${Name}'`, T>
				: [AssignCode<Variable, Value, Code, T>, Assigned<St[0], Scope, Name, GlobalName<Variable, Name>>] extends [infer Code2, infer Names] ? [Code2, [Names, St[1], St[2], St[3]]] : never
			: Variable
		: never;

/** A global that is a field of the local `_ENV`. */
type AssignField<Scope, Key, Value, Code, St extends State, T> =
	Operand<'‹_ENV›¦;¦', Scope & string, [], [], St> extends [infer Table, unknown, unknown, infer St2] ? [['index', Table, Key, Value, T, Code], St2] : never;

/** Assigning to a builtin is what makes `Parse` start over, with it as an ordinary global. */
type GlobalName<Variable extends string, Name extends string> = Variable extends `${'‹' | '⟨'}${string}` ? Variable : `:${Name};`;

type AssignCode<Variable extends string, Value, Code, T> =
	Variable extends `‹${string}`
		? Value extends ['+', Variable, '1'] ? ['increment', Variable, Value, 0, T, Code]
			: Value extends `‹%${string}`
				? Code extends ['call', Value, infer A, infer B, infer Position, infer Before]
					? ['call', `=${Variable}`, A, B, Position, Before]
					: ['set', Variable, Value, 0, T, Code]
				: ['set', Variable, Value, 0, T, Code]
		: ['global', Variable extends `⟨${infer Key}⟩` ? Key : Variable, Value, 0, T, Code];

/** Anything else that starts with a name or a parenthesis: a call, or something to assign to. */
type AssignmentOrCall<T, Code, Scope extends string, Stack, St extends State, F extends Fuel> =
	Operand<T, Scope, [], [], St> extends [infer Target, infer After, infer Inner, infer St2 extends State]
		? After extends `${'=' | ','}¦${string}`
			? Targets<After, Scope, Append<Code, Inner>, St2, [], Target, T> extends infer Listed
				? Listed extends [infer All, infer Rest, infer Code2, infer St3 extends State]
					? List<Rest, Scope, St3> extends [infer Values, infer Final, infer Inner2, infer St4 extends State]
						? AssignAll<All, Values, Scope, Code2, Inner2, St4, T> extends infer Result
							? Result extends [infer Code3, infer St5 extends State] ? Block<Final, Code3, Scope, Stack, St5, F> : Result
							: never
						: List<Rest, Scope, St3>
					: Listed
				: never
			: Inner extends ['call', Target, infer Callee, infer Values, infer Position, infer Before]
				// a call that is a statement does not need its results
				? Block<After, Append<Code, ['call', '', Callee, Values, Position, Before]>, Scope, Stack, St2, F>
				: Target extends ['pure', unknown, unknown] ? Block<After, ['let', '‹%›', Target, 0, T, Append<Code, Inner>], Scope, Stack, St2, F>
				: SyntaxError<'syntax error near ', After>
		: Operand<T, Scope, [], [], St>;

/** The targets up to the `=`, each a table and a key, or the name of a variable. `Last` started at `Before`. */
type Targets<T, Scope extends string, Code, St extends State, All extends unknown[], Last, Before> =
	TargetOf<Last, Before> extends infer Target
		? Target extends 0 ? SyntaxError<'syntax error near ', T>
			: T extends `=¦${infer Rest}` ? [[...All, Target], Rest, Code, St]
			: T extends `,¦${infer Rest}`
				// values are stored from right to left, but the error is about the first name that cannot be assigned to
				? (Target extends string ? Assign<Scope, Target, 'nil', [], St, T> : 0) extends infer Early
					? Early extends AnyError ? Early
						: Operand<Rest, Scope, [], [], St> extends [infer Next, infer After, infer Inner, infer St2 extends State]
							? Targets<After, Scope, Append<Code, Inner>, St2, [...All, Target], Next, Rest>
							: Operand<Rest, Scope, [], [], St>
					: never
				: Expected<'\'=\'', T>
		: never;

/** 0 is for everything that cannot be assigned to. */
type TargetOf<Value, T> =
	Value extends ['.', unknown, unknown] ? Value
		: Value extends `‹%${string}` ? 0
		: Value extends string ? T extends `‹${infer Name}›¦${infer Rest}` ? Rest extends `${'.' | '('}¦${string}` ? 0 : Name : 0
		: 0;

/** `Code` is that of the targets, and `Inner` that of the values. */
type AssignAll<Targets, Values, Scope extends string, Code, Inner, St extends State, T> =
	Targets extends [infer Target]
		? TakeValue<Values> extends [infer Value, unknown]
			? Target extends ['.', infer Table, infer Key]
				? Inner extends [] ? IndexCode<Table, Key, Value, Code, T> extends infer Code2 ? [Code2, St] : never
					: Keep<Table, Scope, Code, St, T> extends [infer Table2, infer Code2, infer St2 extends State]
						? Keep<Key, Scope, Code2, St2, T> extends [infer Key2, infer Code3, infer St3]
							? IndexCode<Table2, Key2, Value, Append<Code3, Inner>, T> extends infer Code4 ? [Code4, St3] : never
							: never
						: never
				: Assign<Scope, Target & string, Value, Append<Code, Inner>, St, T>
			: never
		: AssignSeveral<Targets, Values, Scope, Append<Code, Inner>, St, T>;

type IndexCode<Table, Key, Value, Code, T> =
	Key extends ['+', ['#', Table, 0], '1'] ? ['append', Table, Value, 0, T, Code] : ['index', Table, Key, Value, T, Code];

/**
 * When all targets are table entries, no store overwrites a local directly. Lua uses the current
 * function's locals as the table and key, even if __newindex changes them. Outer variables may
 * need copies. The right-hand value is always evaluated before the first store.
 */
type KeepEntry<Table, Key, Value, Scope, Code, St extends State, T> =
	KeepReference<Table, Scope, Code, St, T> extends [infer Table2, infer Code2, infer St2 extends State]
		? KeepReference<Key, Scope, Code2, St2, T> extends [infer Key2, infer Code3, infer St3 extends State]
			? KeepAll<[Value], Scope, Code3, St3, T, [Table2, Key2]>
			: never
		: never;

/** Saves the operands before storing from right to left, so that `a, b = b, a` swaps. */
type AssignSeveral<Targets, Values, Scope extends string, Code, St extends State, T, Pending = [], TablesOnly = Targets extends ['.', unknown, unknown][] ? true : false> =
	Targets extends [infer Target, ...infer Rest]
		? TakeValue<Values> extends [infer Value, infer Others]
			// The last value is stored first. Assign it directly when the target is a variable.
			? (Targets extends [string] ? [[Value], Code, St]
				: Target extends ['.', infer Table, infer Key]
					? TablesOnly extends true ? KeepEntry<Table, Key, Value, Scope, Code, St, T> : KeepAll<[Table, Key, Value], Scope, Code, St, T>
					: KeepAll<[Value], Scope, Code, St, T>
			) extends [infer Kept, infer Code2, infer St2 extends State]
				? AssignSeveral<Rest, Others, Scope, Code2, St2, T, [Pending, Target, Kept], TablesOnly>
				: never
			: never
		: StoreAll<Pending, Scope, Code, St, T>;

type StoreAll<Pending, Scope extends string, Code, St extends State, T> =
	Pending extends [infer Before, infer Target, infer Kept]
		? Kept extends [infer Table, infer Key, infer Value] ? StoreAll<Before, Scope, ['index', Table, Key, Value, T, Code], St, T>
			: Kept extends [infer Value]
				? Assign<Scope, Target & string, Value, Code, St, T> extends infer Result
					? Result extends [infer Code2, infer St2 extends State] ? StoreAll<Before, Scope, Code2, St2, T> : Result
					: never
				: never
		: [Code, St];

type FunctionStatement<T, Code, Scope extends string, Stack, St extends State, F extends Fuel> =
	T extends `‹${infer Name}›¦${infer Rest}`
		? Rest extends `(¦${string}`
			// finds out that it cannot be assigned to before going through all of it
			? Assign<Scope, Name, 'nil', Code, St, T> extends infer Early
				? Early extends AnyError ? Early
					: FunctionBody<Rest, Scope, St> extends [infer Id, infer After, infer St2 extends State]
						? Assign<Scope, Name, `‹%${St2[1]}›`, ['function', `‹%${St2[1]}›`, Id, 0, T, Code], Counted<St2>, T> extends [infer Code2, infer St3 extends State]
							? Block<After, Code2, Scope, Stack, St3, F>
							: never
						: FunctionBody<Rest, Scope, St>
				: never
			: Operand<`‹${Name}›¦;¦`, Scope, [], [], St> extends [infer Target, unknown, unknown, infer St2 extends State]
				? FunctionField<Target, Rest, Code, Scope, Stack, St2, Fuel, T>
				: Operand<`‹${Name}›¦;¦`, Scope, [], [], St>
		: Expected<'<name>', T>;

type FunctionField<Target, T, Code, Scope extends string, Stack, St extends State, F extends Fuel, Position> =
	T extends `${infer Separator extends '.' | ':'}¦‹${infer Name}›¦${infer Rest}`
		? [Separator, Rest] extends ['.', `${'.' | ':'}¦${string}`] ? FunctionField<['.', Target, `"${Name}`], Rest, Code, Scope, Stack, St, Fuel, Position>
			: FunctionBody<Rest, Scope, St, Separator extends ':' ? Rest extends `(¦)¦${string}` ? '‹self›¦' : '‹self›¦,¦' : ''> extends infer Result
				? Result extends [infer Id, infer After, infer St2 extends State]
					? Block<After, ['index', Target, `"${Name}`, `‹%${St2[1]}›`, Position, ['function', `‹%${St2[1]}›`, Id, 0, Position, Code]], Scope, Stack, Counted<St2>, F>
					: Result
				: never
		: T extends `${'.' | ':'}¦${infer Rest}` ? Expected<'<name>', Rest> : Expected<'\'(\'', T>;

/** `global` is only a keyword in front of a declaration, so programs that use it as a name still work. */
type GlobalStatement<T, Code, Scope extends string, Stack, St extends State, F extends Fuel> =
	T extends `function¦‹${infer Name}›¦${infer Rest}`
		? DeclareGlobals<Scope, [Name]> extends infer Inside extends string
			? FunctionBody<Rest, Inside, St> extends [infer Id, infer After, infer St2 extends State]
				? CheckUndefined<Code, [Name], Scope, T> extends infer Checked
					? Assign<Inside, Name, `‹%${St2[1]}›`, ['function', `‹%${St2[1]}›`, Id, 0, T, Checked], Counted<St2>, T> extends [infer Code2, infer St3 extends State]
						? Block<After, Code2, Inside, Stack, St3, F>
						: never
					: never
				: FunctionBody<Rest, Inside, St>
			: never
		: Attribute<T, '', 'global'> extends infer Marked
			? Marked extends [infer Mark extends string, infer Rest]
				? Rest extends `*¦${infer After}` ? Block<After, Code, `${Mark}*^${Scope}`, Stack, St, F>
					: NameList<Rest, Mark, [], 'global'> extends infer Listed
						? Listed extends [infer Names, infer After]
							? DeclareGlobals<Scope, Names> extends infer Inside extends string
								? After extends `=¦${infer List1}`
									? List<List1, Scope, St> extends [infer Values, infer Final, infer Inner, infer St2 extends State]
										? AssignGlobals<Names, Values, CheckUndefined<Append<Code, Inner>, Names, Scope, T>, Scope, St2, T> extends [infer Code2, infer St3 extends State]
											? Block<Final, Code2, Inside, Stack, St3, F>
											: never
										: List<List1, Scope, St>
									: Block<After, Code, Inside, Stack, St, F>
								: never
							: Listed
						: never
				: Marked
			: never;

type DeclareGlobals<Scope extends string, Names> =
	Names extends [infer Marked extends string, ...infer Rest]
		? DeclaredGlobal<Scope, Unmarked<Marked>> extends infer Variable extends string
			? DeclareGlobals<`^${Marked extends `!${string}` ? '!' : ''}‹${Unmarked<Marked>}›=${Variable}¦${Scope}`, Rest> : never
		: Scope;

type AssignGlobals<Names, Values, Code, Scope, St extends State, T> =
	Names extends [infer Marked extends string, ...infer Rest]
		? TakeValue<Values> extends [infer Value, infer Others]
			? DeclaredGlobal<Scope, Unmarked<Marked>> extends infer Variable extends string
				? Assigned<St[0], Scope, Unmarked<Marked>, GlobalName<Variable, Unmarked<Marked>>> extends infer Changed extends string
					? AssignGlobals<Rest, Others, AssignCode<Variable, Value, Code, T>, Scope, [Changed, St[1], St[2], St[3]], T>
					: never
				: never
			: never
		: [Code, St];

/** A declaration with a value is an error at runtime when the global already has one. */
type CheckUndefined<Code, Names, Scope, T> =
	Names extends [infer Marked extends string, ...infer Rest]
		? [DeclaredGlobal<Scope, Unmarked<Marked>>, Unmarked<Marked>] extends [infer Variable, infer Name] ? CheckUndefined<['undefined', '', Variable, Name, T, Code], Rest, Scope, T> : never
		: Code;

type Unmarked<Name extends string> = Name extends `!${infer Plain}` ? Plain : Name;

// ---------------------------------------------------------------------------------------------------------------------
// Linking

/** The variables that are assigned to and captured, by functions that then have to share them. */
type BoxesOf<Names, All = Names> =
	Names extends `${string}a‹${infer Name}›${infer Rest}`
		? (All extends `${string}c‹${Name}›${string}` ? `‹${Name}›` | `=‹${Name}›` : never) | BoxesOf<Rest, All>
		: never;

type ChangingGlobals<Names, All = Names> =
	Names extends `${string}c⟨${infer Name}⟩${infer Rest}`
		? (All extends `${string}a⟨${Name}⟩${string}` ? `⟨${Name}⟩` : never) | ChangingGlobals<Rest, All>
		: never;

type Fact = [label: string, code: unknown, next: unknown];

/** The compiler only works out the ones that are used. */
type LinkAll<Facts extends Fact, Boxes> = {
	[Block in Facts as Block[0]]: Link<
		Block[1],
		Block[2] extends 'return' ? ReturnNothing : Block[2],
		Boxes
	>;
};

/** The arms of one if share an end label, but each has its own local labels. */
type LabelName<Name, Stack> =
	Stack extends ['if', infer Id extends string, unknown, infer Arm extends string | 0, unknown, unknown] ? `${Name & string}@${Id}:${Arm}`
		: Stack extends [unknown, infer Id extends string, ...unknown[]] ? `${Name & string}@${Id}` : never;

/** A trailing label is outside the block's locals, except before until, which still reads them. */
type LabelScope<After, Scope> =
	After extends `;¦${infer Rest}` | `::¦‹${string}›¦::¦${infer Rest}` ? LabelScope<Rest, Scope>
		: After extends `${'end' | 'else' | 'elseif' | '$'}¦${string}` ? '' : Scope;

/** Scope entries are newest first. Report the first declaration the jump would skip. */
type SkippedName<Added, Name = never> =
	Added extends `${string}‹${infer Next}›=${string}¦${infer Rest}` ? SkippedName<Rest, Next> : Name;

/** Gives the label, and the part of the scope that the jump leaves. */
type FindLabel<Name extends string, Stack, Scope extends string, T, Targets, From = Scope, Label extends string = LabelName<Name, Stack>> =
	Extract<Targets, ['label', Label, string, string, string]> extends infer Found
		? [Found] extends [never]
			? Stack extends [unknown, unknown, infer Outside extends string, unknown, unknown, infer Outer] ? FindLabel<Name, Outer, Outside, T, Targets, From>
				: SyntaxError<`no visible label '${Name}' for <goto> at line ¤`, T>
			: Found extends ['label', Label, `${infer Added}${Scope}`, string, infer After]
				? [SkippedName<Added>] extends [never] ? [Label, Left<From, Scope>]
					: SyntaxError<`<goto ${Name}> at line ¤ jumps into the scope of '${SkippedName<Added>}'`, T, SkipLabels<After>>
				: Found extends ['label', Label, string, infer There extends string, string] ? [Label, Left<From, Scope extends `${string}${There}` ? There : Scope>] : never
		: never;

/** Lua goes past the labels and semicolons that are after a label before it looks at the jumps to it. */
type SkipLabels<T> = T extends `;¦${infer Rest}` | `::¦‹${string}›¦::¦${infer Rest}` ? SkipLabels<Rest> : T;

type Left<Scope, Outer extends string> = Scope extends `${infer Inner}${Outer}` ? Inner : '';

/** Check all jumps before linking, including ones in functions that are never called. */
type ResolveJumps<Blocks, Targets = Blocks extends [unknown, unknown, infer Next] ? Next : never> =
	Blocks extends [infer Id, infer Code, infer Next]
		? Next extends ['goto', infer Name extends string, infer Stack, infer Scope extends string, infer T]
			? FindLabel<Name, Stack, Scope, T, Targets> extends infer To ? To extends [infer Label extends string, infer Inner] ? [Id, CloseIn<Inner, Code, T>, Label] : To : never
			: Next extends ['label', infer Label, string, string, string] ? [Id, Code, Label] : Blocks
		: never;

/** If several jumps fail, report the first one in source order. */
type FirstJumpError<T, Errors> =
	T extends `${string}goto¦${infer Rest}`
		? Extract<Errors, SyntaxError<string, `goto¦${Rest}`, unknown>> extends infer Here ? [Here] extends [never] ? FirstJumpError<Rest, Errors> : Here : never
		: never;

type Linked<Blocks, Names, Scope, Tokens, Errors = Extract<Blocks, AnyError>> =
	[Errors] extends [never] ? [LinkAll<Blocks & Fact, BoxesOf<Names> | ChangingGlobals<Names>>, Scope] : FirstJumpError<Tokens, Errors>;

/** Table stores cannot change unboxed locals, even through __newindex. */
type Resolve<Value, Boxes> = Value extends ['kept', infer Copy, infer Variable] ? Variable extends Boxes ? Copy : Variable : Value;

/** Turns the list around, so that an instruction is `[operator, key, a, next, b, position]`. */
type Link<Code, Next, Boxes> =
	Code extends [infer Operator, infer Key, infer A, infer B, infer Position, infer Before]
		? Operator extends 'index'
			? [Resolve<Key, Boxes>, Optimize<Resolve<A, Boxes>, Boxes>, Optimize<B, Boxes>] extends [infer Table, infer FastA, infer FastB]
				? Link<Before, [Operator, Table, FastA, Next, FastB, Position], Boxes>
				: never
			: Key extends Boxes ? Link<Before, LinkBoxed<Operator, Key & string, A, Next, B, Position>, Boxes>
			: Operator extends 'block' ? Link<Key, Next, Boxes> extends infer Linked ? Link<Before, Linked, Boxes> : never
			: Operator extends 'and' | 'or'
				? Link<B, Next | 0, Boxes> extends infer Linked ? Link<Before, [Operator, Key, A, Next, Linked, Position], Boxes> : never
				: Operator extends 'box'
					? BoxedOnly<Key, Boxes> extends infer Boxed ? Link<Before, Boxed extends [] ? Next : ['box', '', Boxed, Next, 0, 0], Boxes> : never
					: Operator extends 'keep' ? Link<Before, A extends Boxes ? ['let', Key, A, Next, B, Position] : Next, Boxes>
					: A extends ['kept', unknown, unknown] ? Link<Before, [Operator, Key, Resolve<A, Boxes>, Next, B, Position], Boxes>
					: Operator extends 'let' | 'set' | 'if' | 'return' | 'loop' ? Optimize<A, Boxes> extends infer Fast ? Link<Before, [Operator, Key, Fast, Next, B, Position], Boxes> : never
					: Link<Before, [Operator, Key, A, Next, B, Position], Boxes>
		: Next;

type BoxedOnly<Variables, Boxes, Result extends unknown[] = []> =
	Variables extends [infer Variable, ...infer Rest] ? BoxedOnly<Rest, Boxes, Variable extends Boxes ? [...Result, Variable] : Result> : Result;

type LinkBoxed<Operator, Key extends string, A, Next, B, Position> =
	Key extends `⟨${string}` ? [Operator, Key, A, Next, B, Position]
		: Operator extends 'let' ? ['new box', Key, A, Next, 0, Position]
		: Operator extends 'set' | 'increment' ? ['set box', Key, A, Next, 0, Position]
		: Operator extends 'function' ? ['new box', Key, 'nil', ['function', '‹%›', A, ['set box', Key, '‹%›', Next, 0, Position], 0, Position], 0, Position]
		: Operator extends 'call' | 'table'
			? [Operator, '‹%›', A extends ['kept', infer Kept, unknown] ? Kept : A, Key extends `=${infer Variable}` ? ['set box', Variable, '‹%›', Next, 0, Position] : ['new box', Key, '‹%›', Next, 0, Position], B, Position]
			: [Operator, Key, A, Next, B, Position];

/** Builtins that the program replaces are ordinary globals. */
type ReplacedScope<Names, Scope extends string> =
	Names extends `${string}a:${infer Name};${infer Rest}`
		? ReplacedScope<Rest, Name extends '_ENV' ? `‹_ENV›=‹_ENV›¦${Scope}` : `‹${Name}›=⟨{0."${Name}⟩¦${Scope}`>
		: Scope;

/**
 * Gives the blocks and the scope that all of it is in, or a syntax error. Something else that runs together with a program
 * has labels that start at `Id`, so that they are different ones, and `Entry` for the first one.
 */
export type Parse<Tokens, Scope extends string = Glue<'||', LibraryUses<Tokens>>, Id extends string = '1', Entry extends string = '0', Start = []> =
	Statements<Tokens, Scope extends `${string}‹_ENV›${string}` ? ['box', ['‹_ENV›'], 0, 0, 0, Start] : Start, `‹...›¦${Scope}`, ['function', ''], ['', Id, never, Entry]> extends infer Result
		? Result extends AnyError ? Result
			: Result extends [unknown, infer Code, infer St extends State]
				? St[0] extends `${string}a:${string}` ? Parse<Tokens, ReplacedScope<St[0], Scope>, Id, Entry, Start>
					: Tokens extends `${string}${'goto' | '::'}¦${string}`
						? Linked<ResolveJumps<St[2] | [St[3], Code, 'return']>, St[0], Scope, Tokens>
						: [LinkAll<(St[2] | [St[3], Code, 'return']) & Fact, BoxesOf<St[0]> | ChangingGlobals<St[0]>>, Scope]
				: never
		: never;
