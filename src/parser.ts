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
import type { AddOne, Increment, Subtract } from './integers.ts';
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
import type {
	Boxes as AllBoxes,
	Fold,
	HasConstant,
	Optimize,
	OptimizeParts,
	Unbox,
	UnboxList,
	UnboxPairs,
	Uses,
} from './optimize.ts';
import type { Glue, Length } from './strings.ts';
import type { SyntaxError } from './syntax.ts';

export interface State { 0: string; 1: string; 2: unknown; 3: string; }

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

/** Everything but integers and strings. */
type NotRecorded = Dynamic | Exclude<NotAnInteger, `"${string}`>;

// ---------------------------------------------------------------------------------------------------------------------
// Names

type Declare<Scope extends string, Name extends string, Suffix extends string = ''> =
	Scope extends `${string}|${infer Id}|${string}` ? Unused<Scope, `${Name}${Id extends '' ? '' : `.${Id}`}${Suffix}`> : never;

/** Blocks next to each other can share a variable, so one that starts as a constant says so in its name to stay apart from the others. */
type DeclareConstant<Scope extends string, Name extends string, Value> =
	Declare<Scope, Name, Value extends `"${string}` ? '\'"' : `'${Value & string}`>;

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

/** Integer literals that can safely be propagated into arithmetic, comparisons and loop bounds. */
type IsIntConstant<Value> = Value extends string ? Value extends Dynamic | NotAnInteger ? false : true : false;

/** Adds an integer or a string that a local starts as. Two strings can share a variable, which is then not a constant. */
type RecordConstant<Names extends string, Variable extends string, Value> =
	Value extends `"${string}`
		? Names extends `${string}s${Variable}${string}` ? AddName<Names, 'a', Variable> : `${Names}s${Variable}${Value}¦`
		: Names extends `${string}k${Variable}${string}` ? Names : `${Names}k${Variable}${Value & string}¦`;

type ConstsOf<Names, All = Names, Result extends string = ''> =
	Names extends `${string}k‹${infer Name}›${infer Value}¦${infer Rest}`
		? All extends `${string}a‹${Name}›${string}` ? ConstsOf<Rest, All, Result> : ConstsOf<Rest, All, `${Result}‹${Name}›${Value}¦`>
		: Result;

type StrConstsOf<Names, All = Names, Result extends string = ''> =
	Names extends `${string}s‹${infer Name}›${infer Value}¦${infer Rest}`
		? All extends `${string}a‹${Name}›${string}` ? StrConstsOf<Rest, All, Result> : StrConstsOf<Rest, All, `${Result}‹${Name}›${Value}¦`>
		: Result;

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

type Counted<St extends State> = St extends never ? never : Increment<St[1]> extends infer Count extends string ? [St[0], Count, St[2], St[3]] : never;

type Append<Code, Inner> = Inner extends [] ? Code : Code extends [] ? Inner : ['block', Inner, 0, 0, 0, Code];

type Suffix = `${'.' | '[' | '(' | ':' | '{'}¦${string}` | `"${string}`;

type StringMethod = 'sub' | 'rep' | 'len' | 'upper' | 'lower' | 'reverse';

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
								? [Self, Name, Scope] extends [`"${string}`, StringMethod, string]
									? Scope extends `${string}||${`${string}+string${string}` | '_G'}`
										? Append<Code2, Inner> extends infer Code3 ? Suffixes<After2, Scope, Stack, ['call', `‹%${St3[1]}›`, ['.', Self, `"${Name}`], Values, T, Code3], Counted<St3>, `‹%${St3[1]}›`> : never
										: Suffixes<After2, Scope, Stack, Append<Code2, Inner>, St3, ['pure', `string.${Name}`, Values, 1]>
									: Append<Code2, Inner> extends infer Code3 ? Suffixes<After2, Scope, Stack, ['call', `‹%${St3[1]}›`, ['.', Self, `"${Name}`], Values, T, Code3], Counted<St3>, `‹%${St3[1]}›`> : never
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
		? `${Short}.${Name}` extends BuiltinName ? `:${Short}.${Name}`
			: string extends Constants[`${Short}.${Name}`] ? `!${Short}.${Name} is not supported` : Constants[`${Short}.${Name}`]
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
	Operator extends 'and'
		? Left extends 'false' | 'nil' ? Left
			: Left extends Dynamic ? [Operator, Left, Right] : Right
		: Operator extends 'or'
			? Left extends 'false' | 'nil' ? Right
				: Left extends Dynamic ? [Operator, Left, Right] : Left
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
	T extends '' ? never : [Glue<'‹%', St[1], HintOf<Value>, '›'>, Counted<St>] extends [infer Copy, infer After] ? [Copy, ['let', Copy, Value, 0, T, Code], After] : never;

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
type FunctionBody<T, Scope extends string, St extends State, Self extends string = '', SelfVar extends string = '', SelfName extends string = ''> =
	T extends `(¦${infer Names})¦${infer Body}`
		? Parameters<`${Self}${Names}`, St[1], `|${St[1]}|${Scope}`, T> extends [infer Code, infer Inner extends string]
			? Statements<Body, Code, Inner, ['function', St[1]], FunctionState<St>> extends infer Result
				? Result extends [infer After extends string, infer Code, infer St2 extends State]
					? After extends `end¦${infer Rest}`
						? (SelfName extends '' ? St2[2] | [St2[3], Code, 'return']
							: Body extends `${infer Own}${After}`
								? Own extends `${string}‹${SelfName}›¦(¦${string}` ? TagFunction<St2[2] | [St2[3], Code, 'return'], St[1], SelfVar> : St2[2] | [St2[3], Code, 'return']
								: St2[2] | [St2[3], Code, 'return']
						) extends infer Tagged
							? [St[1], Rest, [St2[0], St2[1], St[2] | Tagged, St[3]]]
							: never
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
						? Block<
							Body,
							Condition extends ['not', infer Inner, 0]
								? ['if not', `e${St2[1]}`, Inner, 0, Rest, Code2]
								: ['if', `e${St2[1]}`, Condition extends ['and', infer Left, 'true'] ? Left : Condition, 0, Rest, Code2],
							Scope,
							['if', St2[1], Scope, `e${St2[1]}`, 0, Stack],
							Counted<St2>,
							F['n']
						>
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

type Labels<Blocks> = Blocks extends [infer Label, ...unknown[]] ? Label : never;

/** Finishes the block, which goes on to `Next`, and starts the one at `Label`. */
type Closed<St extends State, Code, Next, Label extends string> =
	Label extends '' ? never : St[2] | [St[3], Code, Next] extends infer Blocks ? [St[0], St[1], Blocks, Label] : never;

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
					? Code extends ['increment', unknown, unknown, 0, unknown, ['if', ...unknown[]]]
						? Code extends ['increment', infer Var, infer Expr, 0, unknown, ['if', A, infer Cond, 0, infer IfPos, infer Before]]
							? Block<T, ['if inc', Var, Cond, Expr, IfPos, Before], Outer, Rest, St, F>
							: Block<T, [], Outer, Rest, Closed<St, Code, A, A & string>, F>
						: Block<T, [], Outer, Rest, Closed<St, Code, A, A & string>, F>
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
						: Kind extends 'unroll'
							? A extends [infer Name extends string, infer Current extends string, infer To extends string, infer Body]
								? Current extends To ? Block<T, Code, Outer, Rest, St, F>
									: AddOne<Current> extends infer NextVal extends string
										? Block<Body, Code, `!‹${Name}›=${NextVal}¦${Outer}`, ['unroll', Id, Outer, [Name, NextVal, To, Body], 0, Rest], St, F>
										: never
								: never
							: Kind extends 'peel'
								? A extends [infer Name extends string, infer From extends string, infer To extends string, infer Body, infer Variable extends string, infer ForT]
									? AddOne<From> extends infer NextFrom extends string
										? OpenLoop<
											Body,
											['range', `${Variable}${NextFrom}¦${To}¦`, 0, 0, ForT, WrapPeel<Code>],
											`!‹${Name}›=${Variable}¦${Outer}`,
											Outer,
											['for', 'next', Variable, Rest],
											St,
											F
										>
										: never
									: never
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
	T extends '' ? never
		: Entry extends [infer Kind, infer A, infer B, infer Stack]
			? Block<T, Kind extends 'each' ? ['box', A, 0, 0, 0, []] : [], `~${St[1]}~${Hidden}${Scope}`, [Kind, St[1], Outer, A, B, Stack], Closed<Counted<St>, Code, `${Kind extends 'each' ? 'x' : 'b'}${St[1]}`, `b${St[1]}`>, F>
			: never;

type Until<T, Code, Scope extends string, Stack, St extends State, F extends Fuel, Before> =
	Stack extends ['repeat', infer Id extends string, infer Outer extends string, unknown, unknown, infer Rest]
		? Operand<T, Scope, [], Code, St> extends [infer Condition, infer After, infer Code2, infer St2 extends State]
			? Combine<'not', 0, Condition> extends infer Again
				? CloseBlock<[], 'repeat', Id, Scope, Outer, T> extends infer Closing
					? Block<After, [], Outer, Rest, Closed<St2, ['loop', `‹~${Id}›`, Closing extends [] ? Again : '‹%›', `b${Id}`, T, Closing extends [] ? Code2 : Append<['let', '‹%›', Again, 0, T, Code2], Closing>], `x${Id}`, `x${Id}`>, F>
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
						// `if condition then return value end` is one instruction. Most returns are something else, and those get the cheap question
						? [Code, Stack] extends [['if', ...unknown[]], ['if', ...unknown[]]]
							? [T2, Values, Inner, Code, Stack] extends [`end¦${infer Rest}`, [infer Value], [], ['if', infer Label, infer Cond, 0, infer IfPos, infer Before], ['if', string, Scope, infer Opened, 0, infer Outer]]
								? Label extends Opened ? Block<Rest, ['if ret', Value, Cond, 0, IfPos, Before], Scope, Outer, St2, F>
									: Block<T2, [], Scope, Stack, Closed<St2, ReturnCode<Values, Append<Code, Inner>, T, Scope>, 0, `u${St2[1]}`>, F>
								: Block<T2, [], Scope, Stack, Closed<St2, ReturnCode<Values, Append<Code, Inner>, T, Scope>, 0, `u${St2[1]}`>, F>
							: Block<T2, [], Scope, Stack, Closed<St2, ReturnCode<Values, Append<Code, Inner>, T, Scope>, 0, `u${St2[1]}`>, F>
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
	// asking whether an `Extract` of both is `never` gets an answer before they are known
	From extends Dynamic | NotAnInteger ? false : To extends Dynamic | NotAnInteger ? false : Less<To, From> extends 'false' ? true : false;

/** Small constant numeric `for` loops without control jumps or closures can be unrolled with constant loop values. */
type CanUnroll<From, To, By, T> =
	By extends '1'
		? [IsIntConstant<From>, IsIntConstant<To>] extends [true, true]
			? Subtract<To, From> extends '0' | '1' | '2' | '3'
				? T extends `${string}${'break' | 'goto' | '::' | 'function' | '<'}¦${string}` ? false : true
				: false
			: false
		: false;

/** Splits a single-block peeled iteration at its `peel-mark` into `['peel', PeelBody, ..., Before]`, or leaves multi-block peels unchanged. */
type WrapPeel<Code, Acc extends unknown[] = [], All = Code> =
	Code extends ['peel-mark', 0, 0, 0, 0, infer Before] ? ['peel', Acc, 0, 0, 0, Before]
		: Code extends [infer Op, infer K, infer A, infer B, infer Pos, infer Before]
			? WrapPeel<Before, [[Op, K, A, B, Pos], ...Acc], All>
			: All;

/** Peels the first iteration of a constant-bound loop preceded by constant local initializers. */
type CanPeel<From, To, By, T, Code> =
	Code extends ['let', `‹${string}`, string, 0, unknown, unknown]
		? T extends `${string}${'break' | 'goto' | '::' | 'function' | '<'}¦${string}` ? false
			: By extends '1'
				? [IsIntConstant<From>, IsIntConstant<To>, IsIntConstant<Code[2]>] extends [true, true, true] ? Less<From, To> extends 'true' ? true : false : false
				: false
		: false;

type For<T, Code, Scope extends string, Stack, St extends State, F extends Fuel> =
	AssignedName<T> extends [infer Name extends string, infer Rest]
		? List<Rest, Scope, St> extends [infer Range, `do¦${infer Body}`, infer Inner, infer St2 extends State]
			? ForRange<Range> extends [infer From, infer To, infer By]
				// a name of its own, because the limit is in the same cell
				? [`‹${Name}#${St2[1]}›`, Append<Code, Inner>] extends [infer Variable extends string, infer Code2]
					// a loop that only runs once costs more to parse again than to run
					? (Stack extends ['function', ''] ? false : CanUnroll<From, To, By, Body>) extends true
						? Block<Body, Code2, `!‹${Name}›=${From & string}¦${Scope}`, ['unroll', St2[1], Scope, [Name, From, To, Body], 0, Stack], Counted<St2>, F>
						: CanPeel<From, To, By, Body, Code2> extends true
							? Block<Body, ['peel-mark', 0, 0, 0, 0, Code2], `!‹${Name}›=${From & string}¦${Scope}`, ['peel', St2[1], Scope, [Name, From, To, Body, Variable, T], 0, Stack], Counted<St2>, F>
							: OpenLoop<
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
				: Value extends NotRecorded
					? Declare<Scope, Name> extends infer Variable extends string ? Block<After, Store<Variable, Value, Code2, T>, `‹${Name}›=${Variable}¦${Scope}`, Stack, St2, F> : never
					: DeclareConstant<Scope, Name, Value> extends infer Variable extends string
						? Block<After, ['let', Variable, Value, 0, T, Code2], `‹${Name}›=${Variable}¦${Scope}`, Stack, [RecordConstant<St2[0], Variable, Value>, St2[1], St2[2], St2[3]], F>
						: never
			: Operand<Rest, Scope, [], Code, St>
		: T extends `function¦‹${infer Name}›¦${infer Rest}`
			? Declare<Scope, Name> extends infer Variable extends string
				? FunctionBody<Rest, `‹${Name}›=${Variable}¦${Scope}`, St, '', Variable, Name> extends [infer Id, infer After, infer St2 extends State]
					? Block<After, ['function', Variable, Id, 0, T, Code], `‹${Name}›=${Variable}¦${Scope}`, Stack, St2, F>
					: FunctionBody<Rest, `‹${Name}›=${Variable}¦${Scope}`, St, '', Variable, Name>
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
					? DeclareLocals<Names, Values, Append<Code, Inner>, Scope, T, [], St2[0]> extends [infer Code2, infer Inside extends string, infer Recorded extends string]
						? Block<After, Code2, Inside, Stack, [Recorded, St2[1], St2[2], St2[3]], F>
						: never
					: List<List1, Scope, St>
				: DeclareLocals<Names, [], Code, Scope, T, [], St[0]> extends [infer Code2, infer Inside extends string, infer Recorded extends string] ? Block<Rest, Code2, Inside, Stack, [Recorded, St[1], St[2], St[3]], F>
				: never
			: Listed
		: never;

/**
 * The names become visible after all of the values, so `local x = x` uses the outer one. A variable never has the name
 * of one that is still visible, so storing the first value cannot change the ones after it.
 */
type DeclareLocals<Names, Values, Code, Scope extends string, T, ToClose = [], Recorded extends string = ''> =
	Names extends [infer Marked extends string, ...infer Rest]
		? TakeValue<Values> extends [infer Value, infer Others]
			? Marked extends `!${infer Name}`
				? Name extends `&${infer Plain}`
					? Declare<Scope, Plain> extends infer Variable extends string
						? DeclareLocals<Rest, Others, ['let', Variable, Value, 0, T, Code], `&!‹${Plain}›=${Variable}¦${Scope}`, T, [Variable, Plain], Recorded>
						: never
					: DeclareLocal<Rest, Others, Name, Value, Code, Scope, T, ToClose, Recorded, '!'>
				: DeclareLocal<Rest, Others, Marked, Value, Code, Scope, T, ToClose, Recorded, ''>
			: never
		: [ToClose extends [infer Variable, infer Name] ? ['to close', Variable, Name, Variable, T, Code] : Code, Scope, Recorded];

type DeclareLocal<Rest, Others, Name extends string, Value, Code, Scope extends string, T, ToClose, Recorded extends string, Mark extends string> =
	Value extends NotRecorded
		? Declare<Scope, Name> extends infer Variable extends string
			? DeclareLocals<Rest, Others, ['let', Variable, Value, 0, T, Code], `${Mark}‹${Name}›=${Variable}¦${Scope}`, T, ToClose, Recorded>
			: never
		: DeclareConstant<Scope, Name, Value> extends infer Variable extends string
			? DeclareLocals<Rest, Others, ['let', Variable, Value, 0, T, Code], `${Mark}‹${Name}›=${Variable}¦${Scope}`, T, ToClose, RecordConstant<Recorded, Variable, Value>>
			: never;

/** The next value of a list, and what is left of it. The end of an open list counts up the values taken. */
type TakeValue<Values> =
	Values extends ['...', infer First, infer Variable, ...infer Taken]
		? First extends [infer Value, ...infer Rest]
			? [Value, ['...', Rest, Variable]]
			: [['item', Variable, `${Taken['length']}`], ['...', [], Variable, ...Taken, 0]]
		: Values extends [infer Value, ...infer Rest] ? [Value, Rest] : ['nil', []];

/** Code that stores into a variable that is already there, and the state with it assigned. */
type Assign<Scope, Name extends string, Value, Code, St extends State, T> =
	T extends '' ? never
		: (Scope extends `${string}‹${Name}›=${infer Variable}¦${string}` ? Variable : Global<Scope, Name, T>) extends infer Variable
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
				: Target extends ['pure', ...unknown[]] ? Block<After, ['let', '‹%›', Target, 0, T, Append<Code, Inner>], Scope, Stack, St2, F>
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
/** Defers copying a local variable until `Link` knows whether it is boxed (so table `__newindex` can still change boxed locals). */
type KeepBoxable<Value, Code, St extends State, T> =
	Value extends string
		? Value extends `‹%${string}` ? [Value, Code, St]
			: Value extends `‹${string}`
				? [Glue<'‹%', St[1], HintOf<Value>, '›'>, Counted<St>] extends [infer Copy, infer After]
					? [['kept', Copy, Value], ['keep', Copy, Value, 0, T, Code], After]
					: never
				: Value extends `⟨${string}` ? Kept<Value, Code, St, T>
				: [Value, Code, St]
		: Kept<Value, Code, St, T>;

type KeepEntry<Table, Key, Value, Scope, Code, St extends State, T> =
	KeepReference<Table, Scope, Code, St, T> extends [infer Table2, infer Code2, infer St2 extends State]
		? KeepReference<Key, Scope, Code2, St2, T> extends [infer Key2, infer Code3, infer St3 extends State]
			? KeepBoxable<Value, Code3, St3, T> extends [infer Value2, infer Code4, infer St4 extends State]
				? [[Table2, Key2, Value2], Code4, St4]
				: never
			: never
		: never;

/** Whether an expression can mention any variable in `Vars`. */
type UsesAny<Value, Vars> =
	Value extends string ? Value extends Vars ? true : false
		: Value extends [unknown, string, string | 0] ? Value extends { 1: Vars; } | { 2: Vars; } ? true : false
		: Value extends Uses<Vars> ? true : false;

/** The local variable names of all targets, or `never` if any target is not a plain local. */
type LocalTargets<Targets, Scope extends string, Found = never> =
	Targets extends [infer Name extends string, ...infer Rest]
		? Scope extends `${string}‹${Name}›=${infer Variable extends `‹${string}`}¦${string}`
			? LocalTargets<Rest, Scope, Found | Variable>
			: 0
		: Targets extends [] ? Found : 0;

/** Saves the operands before storing from right to left, so that `a, b = b, a` swaps. */
type AssignSeveral<Targets, Values, Scope extends string, Code, St extends State, T, Pending = [], TablesOnly = Targets extends ['.', unknown, unknown][] ? true : false> =
	Targets extends [infer Target, ...infer Rest]
		? TakeValue<Values> extends [infer Value, infer Others]
			// The last value is stored first. Assign directly when it is a literal or independent of later local targets.
			? (Targets extends [string] ? [[Value], Code, St]
				: Target extends ['.', infer Table, infer Key]
					? TablesOnly extends true ? KeepEntry<Table, Key, Value, Scope, Code, St, T> : KeepAll<[Table, Key, Value], Scope, Code, St, T>
					: Value extends string
						? Value extends `‹${string}` | `⟨${string}`
							? LocalTargets<Targets, Scope> extends 0 ? KeepAll<[Value], Scope, Code, St, T>
								: Value extends `‹${string}`
									? LocalTargets<Rest, Scope> extends infer LaterLocals
										? Value extends LaterLocals ? KeepAll<[Value], Scope, Code, St, T> : [[Value], Code, St]
										: never
									: [[Value], Code, St]
							: [[Value], Code, St]
						: LocalTargets<Targets, Scope> extends 0 ? KeepAll<[Value], Scope, Code, St, T>
						: LocalTargets<Rest, Scope> extends infer LaterLocals
							? UsesAny<Value, LaterLocals> extends false ? [[Value], Code, St] : KeepAll<[Value], Scope, Code, St, T>
							: never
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
	(T extends `function¦‹${infer Name}›¦${infer Rest}`
		? DeclareGlobals<Scope, [Name]> extends infer Inside extends string
			? FunctionBody<Rest, Inside, St> extends [infer Id, infer After, infer St2 extends State]
				? CheckUndefined<Code, [Name], Scope, T> extends infer Checked
					? Assign<Inside, Name, `‹%${St2[1]}›`, ['function', `‹%${St2[1]}›`, Id, 0, T, Checked], Counted<St2>, T> extends [infer Code2, infer St3 extends State]
						? [After, Code2, Inside, St3]
						: never
					: never
				: FunctionBody<Rest, Inside, St>
			: never
		: Attribute<T, '', 'global'> extends infer Marked
			? Marked extends [infer Mark extends string, infer Rest]
				? Rest extends `*¦${infer After}` ? [After, Code, `${Mark}*^${Scope}`, St]
					: NameList<Rest, Mark, [], 'global'> extends infer Listed
						? Listed extends [infer Names, infer After]
							? DeclareGlobals<Scope, Names> extends infer Inside extends string
								? After extends `=¦${infer List1}`
									? List<List1, Scope, St> extends [infer Values, infer Final, infer Inner, infer St2 extends State]
										? AssignGlobals<Names, Values, CheckUndefined<Append<Code, Inner>, Names, Scope, T>, Scope, St2, T> extends [infer Code2, infer St3 extends State]
											? [Final, Code2, Inside, St3]
											: never
										: List<List1, Scope, St>
									: [After, Code, Inside, St]
								: never
							: Listed
						: never
				: Marked
			: never
	) extends infer Next
		? Next extends [infer NextT, infer NextCode, infer Inside extends string, infer NextSt extends State] ? Block<NextT, NextCode, Inside, Stack, NextSt, F> : Next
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
type BoxVarsOf<Names, All = Names> =
	Names extends `${string}a‹${infer Name}›${infer Rest}`
		? (All extends `${string}c‹${Name}›${string}` ? `‹${Name}›` : never) | BoxVarsOf<Rest, All>
		: never;

type ChangingGlobals<Names, All = Names> =
	Names extends `${string}c⟨${infer Name}⟩${infer Rest}`
		? (All extends `${string}a⟨${Name}⟩${string}` ? `⟨${Name}⟩` : never) | ChangingGlobals<Rest, All>
		: never;

/** Minimal purity check for self-recursive heap-free functions (`local function f(...) ... f(...) ... end`). */
type IsLocalTo<Var, Id extends string> =
	Var extends `‹%${string}›` | `‹${string}.${Id}›` | `‹${string}.${Id}'${string}›` ? true : false;

type ExprReadsHeap<E> =
	E extends string ? E extends `⟨${string}` ? true : false
		: E extends [infer Op, infer A, infer B, ...unknown[]]
			? Op extends '.' | '#' | 'box' | 'pure' ? true
				: Op extends 'item' ? false
				: ExprReadsHeap<A> extends true ? true : ExprReadsHeap<B>
			: false;

type ListReadsHeap<List> =
	List extends ['...', infer First, unknown] ? ListReadsHeap<First>
		: List extends [infer First, ...infer Rest] ? ExprReadsHeap<First> extends true ? true : ListReadsHeap<Rest>
		: false;

type SelfPureCode<Code, Id extends string, SelfVar extends string, Seen = false> =
	Code extends [infer Op, infer Key, infer A, infer B, unknown, infer Before]
		? Op extends 'enter' | 'mark' | 'range' | 'next' | 'next by' | 'end' | 'box' | 'keep'
			? SelfPureCode<Before, Id, SelfVar, Seen>
			: Op extends 'let' | 'return' | 'if' | 'if not' | 'loop'
				? ExprReadsHeap<A> extends true ? 0 : SelfPureCode<Before, Id, SelfVar, Seen>
				: Op extends 'if ret'
					? ExprReadsHeap<Key> extends true ? 0 : ExprReadsHeap<A> extends true ? 0 : SelfPureCode<Before, Id, SelfVar, Seen>
					: Op extends 'set' | 'increment'
						? IsLocalTo<Key, Id> extends true ? ExprReadsHeap<A> extends true ? 0 : SelfPureCode<Before, Id, SelfVar, Seen> : 0
						: Op extends 'call'
							? A extends SelfVar ? ListReadsHeap<B> extends true ? 0 : SelfPureCode<Before, Id, SelfVar, true> : 0
							: Op extends 'block'
								? SelfPureCode<Key, Id, SelfVar, Seen> extends infer R ? R extends 0 ? 0 : SelfPureCode<Before, Id, SelfVar, R> : never
								: 0
		: Seen;

type TagFunction<Blocks, Id extends string, SelfVar extends string> =
	SelfVar extends '' ? Blocks
		: (Blocks extends [unknown, infer Code, unknown] ? SelfPureCode<Code, Id, SelfVar> : never) extends infer Flags
			? 0 extends Flags ? Blocks
				: true extends Flags
					? Blocks extends [infer Label, infer Code, infer Next]
						? Label extends Id ? [Label, Code, Next, SelfVar] : [Label, Code, Next]
						: never
					: Blocks
			: never;

type Fact = [label: string, code: unknown, next: unknown, self?: unknown];

/** The blocks by label, for the ones that look into another. */
type BlockMap = { [label: string]: Fact; };
type ByLabel<Blocks extends Fact> = { [Block in Blocks as Block[0]]: Block };

/** Extracts a string-equality guard from the head of a block's reverse-linked instruction list. */
type HeadEqIf<Code, Var extends string, Tail = []> =
	Code extends ['if', infer FalseLabel extends string, ['==', Var, infer Lit extends `"${string}`], 0, unknown, []]
		? [FalseLabel, Lit, Tail]
		: Code extends [infer Op, infer K, infer A, infer B, infer Pos, infer Before]
			? HeadEqIf<Before, Var, [Op, K, A, B, Pos, Tail]>
			: 0;

/** Extra link context; `0` in the common case when there are no string constants, self-pure tags, or switch chains. */
type LinkExtra = 0 | [strConsts: string, selfTag: unknown, elseIf: BlockMap | 0];

/** Walks consecutive `elseif var == "lit"` blocks to build an O(1) jump table `[Pairs, DefaultLabel]`. */
type CollectSwitch<Label extends string, Var extends string, Boxes, Consts extends string, ElseIf extends BlockMap, StrConsts extends string, Seen = never, Pairs = never> =
	HeadEqIf<ElseIf[Label][1], Var> extends [infer NextLabel extends string, infer Lit extends string, infer ArmFwd]
		? CollectSwitch<
			NextLabel,
			Var,
			Boxes,
			Consts,
			ElseIf,
			StrConsts,
			Seen | Lit,
			Lit extends Seen ? Pairs : Pairs | [Lit, Link<FlipChain<ArmFwd>, TailOf<ElseIf[Label][2], Boxes, Consts, ElseIf, StrConsts>, Boxes, Consts, [StrConsts, 0, ElseIf]>]
		>
		: [Pairs, Label];

type FlipChain<Code, Acc = []> =
	Code extends [infer Op, infer K, infer A, infer B, infer Pos, infer Next]
		? FlipChain<Next, [Op, K, A, B, Pos, Acc]>
		: Acc;

type SwitchMap<Pairs extends [string, unknown]> = { [key: string]: unknown; } & { [P in Pairs as P[0]]: P[1] };

/** Inlines empty trampoline blocks and tiny loop-tail blocks (`next`, `increment` + `loop`) directly into switch arms. */
type TailOf<Next, Boxes, Consts extends string, ElseIf extends BlockMap, StrConsts extends string> =
	Next extends 'return' ? ReturnNothing
		: Next extends string
			? ElseIf[Next] extends [unknown, infer Code, infer Target, ...unknown[]]
				? Code extends [] ? Target extends 'return' ? ReturnNothing : Target
					: Code extends ['next' | 'next by' | 'loop', unknown, unknown, unknown, unknown, []]
						? Link<Code, Target extends 'return' ? ReturnNothing : Target, Boxes, Consts, StrConsts extends '' ? 0 : [StrConsts, 0, 0]>
						: Code extends ['loop', unknown, unknown, unknown, unknown, ['increment', unknown, unknown, unknown, unknown, []]]
							? Link<Code, Target extends 'return' ? ReturnNothing : Target, Boxes, Consts, StrConsts extends '' ? 0 : [StrConsts, 0, 0]>
							: Next
				: Next
			: Next;

/** The compiler only works out the ones that are used. */
type LinkAll<Facts extends Fact, Boxes, Consts extends string, StrConsts extends string, Names, ElseIf extends BlockMap | 0, BaseExtra extends LinkExtra> = {
	[Block in Facts as Block[0]]: Link<
		Block[1],
		Block[2] extends 'return' ? ReturnNothing : Block[2],
		Boxes,
		Consts,
		Block[3] extends infer SelfVar extends string
			? [Boxes] extends [never]
				? Names extends `${string}a${SelfVar}${string}` ? BaseExtra : [StrConsts, 'self', ElseIf]
				: BaseExtra
			: BaseExtra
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
type ResolveJumps<Blocks, Targets = Blocks extends [unknown, unknown, infer Next, ...unknown[]] ? Next : never> =
	Blocks extends [infer Id, infer Code, infer Next, ...infer Extra]
		? Next extends ['goto', infer Name extends string, infer Stack, infer Scope extends string, infer T]
			? FindLabel<Name, Stack, Scope, T, Targets> extends infer To ? To extends [infer Label extends string, infer Inner] ? [Id, CloseIn<Inner, Code, T>, Label, ...Extra] : To : never
			: Next extends ['label', infer Label, string, string, string] ? [Id, Code, Label, ...Extra] : Blocks
		: never;

/** If several jumps fail, report the first one in source order. */
type FirstJumpError<T, Errors> =
	T extends `${string}goto¦${infer Rest}`
		? Extract<Errors, SyntaxError<string, `goto¦${Rest}`, unknown>> extends infer Here ? [Here] extends [never] ? FirstJumpError<Rest, Errors> : Here : never
		: never;

type SafeStrConsts<Names, Scope extends string> =
	Scope extends `${string}||${`${string}+string${string}` | '_G'}` ? '' : StrConstsOf<Names>;

/** Only programs with `elseif var == "lit"` chains need jump-table analysis. */
type HasSwitchChain<T> =
	T extends `${string}elseif¦‹${infer Rest}`
		? Rest extends `${infer Var}›¦==¦"${string}` ? Var extends `${string}¦${string}` ? HasSwitchChain<Rest> : true : false
		: false;

type BoxesOf<Boxed> = [Boxed] extends [never] ? never : AllBoxes<Boxed>;

type Linked<Blocks, Names, Scope extends string, Tokens, Errors = Extract<Blocks, AnyError>> =
	[Errors] extends [never]
		? Names extends '' ? [LinkAll<Blocks & Fact, never, '', '', '', 0, 0>, Scope]
			: [BoxVarsOf<Names>, SafeStrConsts<Names, Scope>, HasSwitchChain<Tokens> extends true ? ByLabel<Blocks & Fact> : 0] extends [infer BoxVars extends string, infer StrConsts extends string, infer ElseIf extends BlockMap | 0]
				? [LinkAll<Blocks & Fact, BoxesOf<BoxVars | `=${BoxVars}` | ChangingGlobals<Names>>, ConstsOf<Names>, StrConsts, Names, ElseIf, [StrConsts, ElseIf] extends ['', 0] ? 0 : [StrConsts, 0, ElseIf]>, Scope]
				: never
		: FirstJumpError<Tokens, Errors>;

/** Table stores cannot change unboxed locals, even through __newindex. */
type Resolve<Value, Boxes> = Value extends ['kept', infer Copy, infer Variable] ? Variable extends Boxes ? Copy : Variable : Value;

type InlineConst<Value, Consts extends string, StrConsts extends string = ''> =
	Value extends ['#', infer Var extends `‹${string}`, 0]
		? StrConsts extends `${string}${Var}"${infer Content}¦${string}` ? Length<Content> : Value
		: Consts extends '' ? Value
		: Value extends `‹${string}`
			? Consts extends `${string}${Value}${infer Constant}¦${string}` ? Constant : Value
			: Value;

/** Devirtualizes `s:method(...)` when `s` is an immutable local string literal and `string` was not modified. */
type DevirtStringMethod<Key, Callee, Args, StrConsts extends string> =
	StrConsts extends '' ? 0
		: Key extends `…${string}` ? 0
		: Callee extends ['.', infer Self extends `‹${string}`, `"${infer Method extends StringMethod}`]
			? StrConsts extends `${string}${Self}${infer Literal}¦${string}`
				? Args extends [Self, ...infer Rest] ? ['pure', `string.${Method}`, [Literal, ...Rest], 1] : 0
				: 0
			: 0;

/** Extracts `[table, key, isAlwaysFalse]` from a table index condition `t[k]` or `t[k] and false`. */
type IndexCond<C> =
	C extends ['.', infer T, infer K] ? [T, K, 0]
		: C extends ['and', ['.', infer T, infer K], 'false'] ? [T, K, 1]
		: 0;

/** Splits `if not (A or B)` and `if (A and B)` into short-circuit branch instructions. */
type SplitNotOr<Key, Cond, Next, Position> =
	Cond extends ['or', infer Left, infer Right]
		? SplitNotOr<Key, Left, SplitNotOr<Key, Right, Next, Position>, Position>
		: ['if not', Key, Cond, Next, 0, Position];

type SplitAnd<Key, Cond, Next, Position> =
	Cond extends ['and', infer Left, infer Right]
		? SplitAnd<Key, Left, SplitAnd<Key, Right, Next, Position>, Position>
		: ['if', Key, Cond, Next, 0, Position];
type Inc3Spec<K1, F1, K2, F2, K3, F3> =
	[K1, K2, K3] extends [['memo', infer E1, infer V], ['memo', infer E2, infer V2], ['memo', infer E3, infer V3]]
		? [V, V2, V3] extends [V2, V3, V]
			? [E1, F1, E2, F2, E3, F3, V]
			: [K1, F1, K2, F2, K3, F3]
		: [K1, F1, K2, F2, K3, F3];

/** Fuses three consecutive `if inc` on the same variable and table into one `if inc3t` instruction. */
type FuseInc3<Var, C1, E1, P1, Next> =
	IndexCond<C1> extends [infer T, infer K1, infer F1]
		? Next extends ['if inc', Var, infer C2, ['if inc', Var, infer C3, infer Next3, infer E3, infer P3], infer E2, infer P2]
			? IndexCond<C2> extends [T, infer K2, infer F2]
				? IndexCond<C3> extends [T, infer K3, infer F3]
					? Inc3Spec<K1, F1, K2, F2, K3, F3> extends infer Spec
						? ['if inc3t', Var, T, Next3, [Spec, [C1, E1, P1, C2, E2, P2, C3, E3, P3]], P1]
						: never
					: 0
				: 0
			: 0
		: 0;

/** Collects unboxed leading constant `let`s before a peeled loop. */
type LeadingConsts<Code, Boxes, Acc extends string = ''> =
	Code extends ['let', infer Var extends `‹${string}`, infer Val, 0, unknown, infer Before]
		? Var extends Boxes ? Acc
			: IsIntConstant<Val> extends true ? LeadingConsts<Before, Boxes, `${Acc}${Var}${Val & string}¦`> : Acc
		: Acc;

type DropConst<Consts extends string, Var extends string> =
	Consts extends `${infer Before}${Var}${string}¦${infer After}` ? `${Before}${After}` : Consts;

/** Reconstructs a reverse-linked list from a forward list when peeling falls back. */
type Unreverse<List, Acc = []> =
	List extends [[infer Op, infer K, infer A, infer B, infer Pos], ...infer Rest]
		? Unreverse<Rest, [Op, K, A, B, Pos, Acc]>
		: Acc;

/** Propagates known integer constants through a straight-line peeled iteration, dropping dead constant locals and false guards. */
type PeelForward<List, CurConsts extends string, Boxes, Acc = []> =
	List extends [[infer Op, infer K, infer A, infer B, infer Pos], ...infer Rest]
		? K extends Boxes ? 0
			: Op extends 'let' | 'if ret' | 'set'
				? OptimizeParts<A, Boxes, CurConsts> extends infer Fast
					? (Op extends 'let'
						? IsIntConstant<Fast> extends true
							? [`${K & string}${Fast & string}¦${DropConst<CurConsts, K & string>}`, Acc]
							: [DropConst<CurConsts, K & string>, ['let', K, Fast, B, Pos, Acc]]
						: Op extends 'if ret'
							? [CurConsts, Fast extends 'false' | 'nil' ? Acc : ['if ret', OptimizeParts<K, Boxes, CurConsts>, Fast, B, Pos, Acc]]
							: [DropConst<CurConsts, K & string>, ['set', K, Fast, B, Pos, Acc]]
					) extends [infer NextConsts extends string, infer NextAcc]
						? PeelForward<Rest, NextConsts, Boxes, NextAcc>
						: never
					: never
				: 0
		: Acc;

/** Collapses `let K = const` directly before a `set`/`set2` that overwrites `K` without reading `K`. */
type FoldLetBeforeSet<Key, Fast, Next, B, Position> =
	IsIntConstant<Fast> extends true
		? Next extends ['set', Key, infer E, infer Next2, 0, infer P2]
			? UsesAny<E, Key> extends false ? ['let', Key, E, Next2, 0, P2] : ['let', Key, Fast, Next, B, Position]
			: Next extends ['set2', Key, infer E1, infer Next2, [infer K2, infer E2, infer P2], infer P1]
				? UsesAny<E1, Key> extends false
					? UsesAny<E2, Key> extends false ? ['let', Key, E1, ['set', K2, E2, Next2, 0, P2], 0, P1] : ['let', Key, Fast, Next, B, Position]
					: ['let', Key, Fast, Next, B, Position]
				: Next extends ['let', infer K2, infer E2, ['set', Key, infer E1, infer Next2, 0, infer P1], 0, infer P2]
					? UsesAny<E2, Key> extends false
						? UsesAny<E1, Key> extends false
							? UsesAny<E1, K2> extends false ? ['let2', Key, E1, Next2, [K2, E2, P2], P1] : ['let', Key, Fast, Next, B, Position]
							: ['let', Key, Fast, Next, B, Position]
						: ['let', Key, Fast, Next, B, Position]
					: ['let', Key, Fast, Next, B, Position]
		: ['let', Key, Fast, Next, B, Position];

/** Turns the list around, so that an instruction is `[operator, key, a, next, b, position]`. */
type Link<Code, Next, Boxes, Consts extends string, Extra extends LinkExtra> =
	Code extends [infer Operator, infer Key, infer A, infer B, infer Position, infer Before]
		? Operator extends 'let'
			? Optimize<A, Boxes, Consts> extends infer Fast
				? Key extends Boxes ? Link<Before, ['new box', Key & string, Fast, Next, 0, Position], Boxes, Consts, Extra>
					: Next extends ['let', unknown, unknown, unknown, 0, unknown]
						? Next extends ['let', infer K2, infer E2, infer Next2, 0, infer P2]
							? (Next2 extends ['set', Key, ...unknown[]] ? Fast extends string ? FoldLetBeforeSet<Key, Fast, Next, B, Position> : 0 : 0) extends infer Folded
								? Folded extends ['let2', ...unknown[]] ? Link<Before, Folded, Boxes, Consts, Extra>
									: UsesAny<E2, Key> extends false ? Link<Before, ['let2', Key, Fast, Next2, [K2, E2, P2], Position], Boxes, Consts, Extra>
									: Link<Before, ['let', Key, Fast, Next, B, Position], Boxes, Consts, Extra>
								: never
							: never
						: Fast extends string
							? Next extends ['set' | 'set2', Key, ...unknown[]] ? Link<Before, FoldLetBeforeSet<Key, Fast, Next, B, Position>, Boxes, Consts, Extra>
								: Link<Before, ['let', Key, Fast, Next, B, Position], Boxes, Consts, Extra>
							: Link<Before, ['let', Key, Fast, Next, B, Position], Boxes, Consts, Extra>
				: never
			: Operator extends 'set'
				? Optimize<A, Boxes, Consts> extends infer Fast
					? Key extends Boxes ? Link<Before, ['set box', Key & string, Fast, Next, 0, Position], Boxes, Consts, Extra>
						: Next extends ['set', unknown, unknown, unknown, 0, unknown]
							? Next extends ['set', infer K2, infer E2, infer Next2, 0, infer P2]
								? Key extends K2 ? Link<Before, ['set', Key, Fast, Next, B, Position], Boxes, Consts, Extra>
									: UsesAny<E2, Key> extends false ? Link<Before, ['set2', Key, Fast, Next2, [K2, E2, P2], Position], Boxes, Consts, Extra> : Link<Before, ['set', Key, Fast, Next, B, Position], Boxes, Consts, Extra>
								: never
							: Link<Before, ['set', Key, Fast, Next, B, Position], Boxes, Consts, Extra>
					: never
				: Operator extends 'if'
					? Extra extends [infer StrConsts extends string, unknown, infer ElseIf extends BlockMap]
						? LinkSwitch<Key, A, B, Position, Next, Boxes, Consts, ElseIf, StrConsts> extends infer LinkedNext ? Link<Before, LinkedNext, Boxes, Consts, Extra> : never
						: Optimize<A, Boxes, Consts> extends infer Fast
							? Fast extends ['and', unknown, unknown]
								? SplitAnd<Key, Fast, Next, Position> extends infer Branch ? Link<Before, Branch, Boxes, Consts, Extra> : never
								: Link<Before, [Operator, Key, Fast, Next, B, Position], Boxes, Consts, Extra>
							: never
					: Operator extends 'call'
						? (Extra extends [infer StrConsts extends `${string}${string}`, unknown, unknown] ? DevirtStringMethod<Key, A, B, StrConsts> : 0) extends infer Devirt
							? Devirt extends ['pure', unknown, unknown, 1]
								? LinkDevirt<Key, Devirt, Position, Next, Boxes, Consts> extends infer LinkedCall ? Link<Before, LinkedCall, Boxes, Consts, Extra> : never
								: [Unbox<A extends ['kept', unknown, unknown] ? Resolve<A, Boxes> : A, Boxes>, LinkArguments<B, Boxes, Consts>] extends [infer Callee, infer Args]
									? Key extends Boxes
										? Link<Before, ['call', '‹%›', Callee, Key extends `=${infer Variable}` ? ['set box', Variable, '‹%›', Next, 0, Position] : ['new box', Key & string, '‹%›', Next, 0, Position], Args, Position], Boxes, Consts, Extra>
										: Key extends `‹%${string}`
											? Next extends ['let' | 'let2', ...unknown[]] ? Link<Before, LinkCallTarget<Key, Callee, Args, Next, Position>, Boxes, Consts, Extra>
												: Link<Before, [Operator, Key, Callee, Next, Args, Position], Boxes, Consts, Extra>
											: Link<Before, [Operator, Key, Callee, Next, Args, Position], Boxes, Consts, Extra>
									: never
							: never
						: Operator extends 'index'
							? [
								Unbox<Key extends ['kept', unknown, unknown] ? Resolve<Key, Boxes> : Key, Boxes>,
								Optimize<A extends ['kept', unknown, unknown] ? Resolve<A, Boxes> : A, Boxes, Consts>,
								Optimize<B extends ['kept', unknown, unknown] ? Resolve<B, Boxes> : B, Boxes, Consts>,
							] extends [infer Table, infer FastA, infer FastB]
								? Next extends ['index', ...unknown[]]
									? Next extends ['index', infer T2, infer K2, infer Next2, infer V2, infer P2]
										? Link<Before, ['index2', Table, FastA, Next2, [FastB, T2, K2, V2, P2], Position], Boxes, Consts, Extra>
										: never
									: Link<Before, [Operator, Table, FastA, Next, FastB, Position], Boxes, Consts, Extra>
								: never
							: Operator extends 'return' | 'loop'
								? Optimize<A, Boxes, Consts> extends infer Fast ? Link<Before, [Operator, Key, Fast, Next, B, Position], Boxes, Consts, Extra> : never
								: Operator extends 'if ret'
									? Optimize<Key, Boxes, Consts> extends infer FastRet
										? Optimize<A, Boxes, Consts> extends infer FastCond
											? Link<Before, [Operator, FastRet, FastCond, Next, B, Position], Boxes, Consts, Extra>
											: never
										: never
									: Operator extends 'if not'
										? Optimize<A, Boxes, Consts> extends infer Fast
											? Fast extends ['or', unknown, unknown]
												? SplitNotOr<Key, Fast, Next, Position> extends infer Branch ? Link<Before, Branch, Boxes, Consts, Extra> : never
												: Link<Before, [Operator, Key, Fast, Next, B, Position], Boxes, Consts, Extra>
											: never
										: Operator extends 'next' | 'next by' | 'end' | 'mark' | 'range' | 'close'
											? Link<Before, [Operator, Key, A, Next, B, Position], Boxes, Consts, Extra>
											: Operator extends 'increment'
												? Key extends Boxes
													? Optimize<A, Boxes, Consts> extends infer Fast ? Link<Before, ['set box', Key & string, Fast, Next, 0, Position], Boxes, Consts, Extra> : never
													: Link<Before, [Operator, Key, A, Next, B, Position], Boxes, Consts, Extra>
												: Operator extends 'function'
													? Key extends Boxes
														? LinkBoxed<Operator, Key & string, A, Next, B, Position, Boxes> extends infer LinkedNext ? Link<Before, LinkedNext, Boxes, Consts, Extra> : never
														: Link<Before, [Operator, Key, A, Next, B, Position], Boxes, Consts, Extra>
													: Operator extends 'table'
														? Key extends Boxes
															? LinkBoxed<Operator, Key & string, A, Next, UnboxPairs<B, Boxes>, Position, Boxes> extends infer LinkedNext ? Link<Before, LinkedNext, Boxes, Consts, Extra> : never
															: [UnboxList<A, Boxes>, UnboxPairs<B, Boxes>] extends [infer ListA, infer PairsB]
																? Link<Before, [Operator, Key, ListA, Next, PairsB, Position], Boxes, Consts, Extra>
																: never
														: Operator extends 'enter' ? ['enter', Key, Extra extends [unknown, infer SelfTag, unknown] ? SelfTag : 0, Next, B, Position]
														: Operator extends 'block'
															? Link<Key, Next, Boxes, Consts, Extra> extends infer Linked ? Link<Before, Linked, Boxes, Consts, Extra> : never
															: Operator extends 'and' | 'or'
																? Optimize<A, Boxes, Consts> extends infer FastA
																	? Link<B, Next | 0, Boxes, Consts, Extra> extends infer Linked
																		? Link<Before, [Operator, Key, FastA, Next, Linked, Position], Boxes, Consts, Extra>
																		: never
																	: never
																: Operator extends 'peel-mark' ? Link<Before, Next, Boxes, Consts, Extra>
																: Operator extends 'peel'
																	? PeelForward<Key, `${LeadingConsts<Before, Boxes>}${Consts}`, Boxes> extends infer Folded
																		? (Folded extends 0 ? Unreverse<Key> : Folded) extends infer PeelCode
																			? Link<PeelCode, Next, Boxes, Consts, Extra> extends infer Linked ? Link<Before, Linked, Boxes, Consts, Extra> : never
																			: never
																		: never
																	: LinkRare<Operator, Key, A, B, Position, Next, Boxes, Consts, Extra> extends infer LinkedNext
																		? Link<Before, LinkedNext, Boxes, Consts, Extra>
																		: never
		: Next;

type LinkDevirt<Key, Fast, Position, Next, Boxes, Consts extends string> =
	Optimize<Fast, Boxes, Consts> extends infer PureExpr
		? Key extends Boxes
			? LinkBoxed<'let', Key extends `=${infer V}` ? V : Key & string, PureExpr, Next, 0, Position, Boxes>
			: Key extends `‹%${string}`
				? Next extends ['set', infer Target, ['..', infer Left, Key], infer AfterNext, 0, infer Pos2]
					? ['set', Target, ['..', Left, PureExpr], AfterNext, 0, Pos2]
					: ['let', Key, PureExpr, Next, 0, Position]
				: [Key extends `=${string}` ? 'set' : 'let', Key extends `=${infer V}` ? V : Key extends '' ? '‹%›' : Key, PureExpr, Next, 0, Position]
		: never;

type LinkSwitch<Key, A, B, Position, Next, Boxes, Consts extends string, ElseIf extends BlockMap, StrConsts extends string> =
	A extends ['==', infer Var extends `‹${string}›`, infer Lit extends `"${string}`]
		? Var extends Boxes
			? Optimize<A, Boxes, Consts> extends infer Fast ? Fast extends ['and', unknown, unknown] ? SplitAnd<Key, Fast, Next, Position> : ['if', Key, Fast, Next, B, Position] : never
			: CollectSwitch<Key & string, Var, Boxes, Consts, ElseIf, StrConsts, Lit, [Lit, Next]> extends [infer Pairs extends [string, unknown], infer Default]
				? Default extends Key ? ['if', Key, A, Next, B, Position]
					: SwitchMap<Pairs> extends infer Map ? ['switch', Default, Var, 0, Map, Position] : never
				: never
		: Optimize<A, Boxes, Consts> extends infer Fast
			? Fast extends ['and', unknown, unknown] ? SplitAnd<Key, Fast, Next, Position> : ['if', Key, Fast, Next, B, Position]
			: never;

type LinkRare<Operator, Key, A, B, Position, Next, Boxes, Consts extends string, Extra extends LinkExtra> =
	Operator extends 'if inc'
		? [Optimize<A, Boxes, Consts>, Unbox<B, Boxes>] extends [infer FastCond, infer FastInc]
			? FuseInc3<Key, FastCond, FastInc, Position, Next> extends infer Fused
				? Fused extends 0 ? [Operator, Key, FastCond, Next, FastInc, Position] : Fused
				: never
			: never
		: Operator extends 'for'
			? A extends [infer From, infer To, infer By]
				? [InlineConst<Optimize<From, Boxes, Consts>, Consts, Extra extends [infer S extends string, unknown, unknown] ? S : ''>, InlineConst<Optimize<To, Boxes, Consts>, Consts, Extra extends [infer S extends string, unknown, unknown] ? S : ''>] extends [infer FastFrom, infer FastTo]
					? By extends '1'
						? FixedRange<FastFrom, FastTo> extends true
							? ['range', `${Key & string}${FastFrom & string}¦${FastTo & string}¦`, 0, Next, 0, Position]
							: [Operator, Key, [FastFrom, FastTo, By], Next, B, Position]
						: [Operator, Key, [FastFrom, FastTo, By], Next, B, Position]
					: never
				: never
			: Operator extends 'box'
				? BoxedOnly<Key, Boxes> extends infer Boxed ? Boxed extends [] ? Next : ['box', '', Boxed, Next, 0, 0] : never
				: Operator extends 'keep' ? A extends Boxes ? ['let', Key, A extends `‹${string}` ? ['box', A, 0] : A, Next, B, Position] : Next
				: Operator extends 'tail call'
					? [Unbox<Resolve<A, Boxes>, Boxes>, LinkArguments<B, Boxes, Consts>] extends [infer Callee, infer Args] ? [Operator, Key, Callee, Next, Args, Position] : never
					: Operator extends 'returns' | 'for by' | 'in'
						? UnboxList<A, Boxes> extends infer ListA ? [Operator, Key, ListA, Next, B, Position] : never
						: Operator extends 'append'
							? [Unbox<Key, Boxes>, Unbox<A, Boxes>] extends [infer Table, infer Val] ? [Operator, Table, Val, Next, B, Position] : never
							: Operator extends 'global' | 'undefined' | 'merge' | 'raise'
								? Unbox<A, Boxes> extends infer Val ? [Operator, Key, Val, Next, B, Position] : never
								: Operator extends 'to close'
									? Unbox<B, Boxes> extends infer Val ? [Operator, Key, A, Next, Val, Position] : never
									: [Operator, Key, A, Next, B, Position];

/** Stores the result of a call in the variable that it is for right away, when all that comes next is copying it there. */
type LinkCallTarget<Key, Callee, Args, Next, Position> =
	Next extends ['let', infer K2, Key, infer Next2, 0, unknown] ? ['call', K2, Callee, Next2, Args, Position]
		: Next extends ['let2', infer K2, Key, infer Next2, [infer K3, infer E3, infer P3], unknown]
			? UsesAny<E3, Key | K2> extends false
				? ['call', K2, Callee, ['let', K3, E3, Next2, 0, P3], Args, Position]
				: ['call', Key, Callee, Next, Args, Position]
			: ['call', Key, Callee, Next, Args, Position];

type LinkArguments<List, Boxes, Consts extends string> =
	UnboxList<List, Boxes> extends infer Unboxed
		? Consts extends '' ? Unboxed
			: Unboxed extends HasConstant ? Unboxed extends ['...', unknown, unknown] ? Unboxed : OptimizeEach<Unboxed, Boxes, Consts>
			: Unboxed
		: never;

type OptimizeEach<List, Boxes, Consts extends string, Done extends unknown[] = []> =
	List extends [infer First, ...infer Rest] ? Optimize<First, Boxes, Consts> extends infer Fast ? OptimizeEach<Rest, Boxes, Consts, [...Done, Fast]> : never : Done;

type BoxedOnly<Variables, Boxes, Result extends unknown[] = []> =
	Variables extends [infer Variable, ...infer Rest] ? BoxedOnly<Rest, Boxes, Variable extends Boxes ? [...Result, Variable] : Result> : Result;

type LinkBoxed<Operator, Key extends string, A, Next, B, Position, Boxes> =
	Key extends `⟨${string}` ? [Operator, Key, A, Next, B, Position]
		: Operator extends 'let' ? ['new box', Key, A, Next, 0, Position]
		: Operator extends 'set' | 'increment' ? ['set box', Key, A, Next, 0, Position]
		: Operator extends 'function' ? ['new box', Key, 'nil', ['function', '‹%›', A, ['set box', Key, '‹%›', Next, 0, Position], 0, Position], 0, Position]
		: Operator extends 'call' | 'table'
			? [Operator, '‹%›', Operator extends 'table' ? UnboxList<A, Boxes> : Resolve<A, Boxes>, Key extends `=${infer Variable}` ? ['set box', Variable, '‹%›', Next, 0, Position] : ['new box', Key, '‹%›', Next, 0, Position], B, Position]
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
						: Linked<St[2] | [St[3], Code, 'return'], St[0], Scope, Tokens, never>
				: never
		: never;

/**
 * The blocks as they are before `Link`, as `[label, code, next label]`, for something that looks at a program without
 * running it. Gives a syntax error like `Parse` does.
 */
export type ParseBlocks<Tokens> =
	Statements<Tokens, [], Glue<'‹...›¦||', LibraryUses<Tokens>>, ['function', ''], ['', '1', never, '0']> extends infer Result
		? Result extends [unknown, infer Code, infer St extends State]
			? (Tokens extends `${string}${'goto' | '::'}¦${string}` ? ResolveJumps<St[2] | [St[3], Code, 'return']> : St[2] | [St[3], Code, 'return']) extends infer Blocks
				? [Extract<Blocks, AnyError>] extends [never] ? Blocks : FirstJumpError<Tokens, Extract<Blocks, AnyError>>
				: never
			: Result
		: never;
