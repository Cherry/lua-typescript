/**
 * Source to instructions, in one pass. Statements become a linked list with the last one first, which `Link` then
 * turns around, so that each instruction holds the ones that come after it.
 *
 * A parser takes and gives the state `[source, code, temporary, functions, names, boxes]`:
 *
 * - `code` is the instructions so far, each `[operator, a, b, extra, position, previous]`
 * - `temporary` is the name of the next unnamed variable, which gets longer each time
 * - `functions` are the ones that are finished, and a function value refers to them by position
 * - `names` collects which variables are assigned to (`a:name`) and which are captured by a function (`c:name`)
 * - `boxes` are the variables that are both, which need to live on the heap to be shared. That is only known at the
 *   end, so a program that has any is parsed again.
 *
 * What a parser finds comes before the state, as in `[expression, state]`. Errors are a tuple of 3, and pass through.
 */
import type { Evaluate, Not, Operate } from './evaluate.ts';
import type { Negate } from './integers.ts';
import type {
	Keyword,
	Letter,
	SyntaxError,
	Token,
} from './lexer.ts';
import type {
	BuiltinName,
	Constants,
	LibraryName,
	PureName,
} from './library.ts';

type State = [source: unknown, code: unknown, temporary: string, functions: unknown[], names: string, boxes: string];

type WithSource<S extends State, Source> = [Source, S[1], S[2], S[3], S[4], S[5]];
type WithCode<S extends State, Code> = [S[0], Code, S[2], S[3], S[4], S[5]];
type WithName<S extends State, Name extends string> = [S[0], S[1], S[2], S[3], S[4] | Name, S[5]];

type Emit<S extends State, Operator, A, B, Extra, Position> =
	[S[0], [Operator, A, B, Extra, Position, S[1]], S[2], S[3], S[4], S[5]];

/** Emits an instruction whose result goes in a new temporary, which is the expression that it gives. */
type EmitResult<S extends State, Operator, A, B, Position> =
	[[S[2]], [S[0], [Operator, A, B, S[2], Position, S[1]], `${S[2]}%`, S[3], S[4], S[5]]];

type Expected<Wanted extends string, Rest> =
	Token<Rest> extends [infer Found extends string, unknown]
		? SyntaxError<`'${Wanted}' expected near ${Found extends '' ? '<eof>' : `'${Found extends `${'#' | '"'}${infer Content}` ? Content : Found}'`}`, Rest>
		: Token<Rest>;

type Unexpected<Rest> =
	Token<Rest> extends [infer Found extends string, unknown]
		? SyntaxError<`unexpected symbol near ${Found extends '' ? '<eof>' : `'${Found extends `${'#' | '"'}${infer Content}` ? Content : Found}'`}`, Rest>
		: Token<Rest>;

type IsName<Text> = Text extends Keyword ? false : Text extends `${infer First}${string}` ? First extends Letter ? true : false : false;

// ---------------------------------------------------------------------------------------------------------------------
// Names

/**
 * The scope is cells of `‹name›variable`, with the newest first, so the first match is the visible one. The cell `|`
 * is where a function starts and `~` is where a loop does. `!` comes right before a variable that is read-only, `*` is
 * `global *`, and the variable of a name that was declared as a global starts with `:`.
 */
type FreshVariable<Scope, Name extends string> =
	Scope extends `${string}‹${Name}›${infer Outer}‹${string}` ? `${Outer extends `${'=' | '&' | ':'}${infer Plain}` ? Plain : Outer}'` : Name;

/**
 * How a variable is stored: `name` is one of the function's own, `=name` is on the heap and there is only ever one of
 * it, and `&name` holds the number of a box on the heap, because each time around a loop or call makes another.
 * `!name` declares one that is read-only.
 */
type Declare<S extends State, Scope extends string, Name extends string> =
	Name extends `!${infer Plain}`
		? DeclareVariable<S, Scope, Plain> extends [infer Variable, infer Inner extends string, infer S2] ? [Variable, `‹!›${Inner}`, S2] : never
		: DeclareVariable<S, Scope, Name>;

type DeclareVariable<S extends State, Scope extends string, Name extends string> =
	FreshVariable<Scope, Name> extends infer Variable extends string
		? Variable extends S[5]
			? Scope extends `${string}‹${'|' | '~'}›${string}`
				? [`&${Variable}`, `‹${Name}›&${Variable}${Scope}`, S]
				: `s:${Variable}` extends S[4]
					? [`&${Variable}`, `‹${Name}›&${Variable}${Scope}`, S]
					: [`=${Variable}`, `‹${Name}›=${Variable}${Scope}`, WithName<S, `s:${Variable}`>]
			: [Variable, `‹${Name}›${Variable}${Scope}`, S]
		: never;

type ReadVariable<Variable> =
	Variable extends `=${string}` ? ['heap', Variable] : Variable extends `&${infer Name}` ? ['box', Name] : [Variable];

type Resolve<S extends State, Scope, Name extends string> =
	Scope extends `${infer Before}‹${Name}›${infer Variable}‹${string}`
		? Variable extends `:${string}` ? ResolveGlobal<S, Name>
			: Before extends `${string}‹|›${string}`
				? [ReadVariable<Variable>, WithName<S, `c:${Variable}`>]
				: [ReadVariable<Variable>, S]
		: NeedsDeclaration<Scope> extends true ? SyntaxError<`variable '${Name}' not declared`, S[0]>
		: ResolveGlobal<S, Name>;

type ResolveGlobal<S extends State, Name extends string> =
	Name extends BuiltinName | LibraryName
		? `:${Name}` extends S[5]
			? [[Name extends LibraryName ? 'heap' : 'builtin', `:${Name}`], S]
			: [Name extends LibraryName ? ['library', Name] : `:${Name}`, WithName<S, `c::${Name}`>]
		: Name extends '_VERSION' ? [Constants[Name], S] : [['heap', `:${Name}`], S];

/** Declaring any global means that the others have to be declared too, unless there is a `global *`. */
type NeedsDeclaration<Scope> =
	Scope extends `${string}›:${string}` ? Scope extends `${string}‹*›${string}` ? false : true : false;

type IsReadOnly<Scope, Name extends string> =
	Scope extends `${infer Before}‹${Name}›${string}` ? IsMarked<Before>
		: Scope extends `${infer Before}‹*›${string}` ? IsMarked<Before> : false;

type IsMarked<Before> = Before extends `${string}‹!›` ? true : false;

type ReadOnlyError<Name extends string, Rest> = SyntaxError<`attempt to assign to const variable '${Name}'`, Rest>;

/** Stores into a variable that is already there. */
type Assign<S extends State, Scope, Name extends string, Value, Position> =
	Scope extends `${string}‹${Name}›${infer Variable}‹${string}`
		? Variable extends `=${string}` ? Emit<S, 'heap', Variable, Value, 0, Position>
			: Variable extends `&${infer Boxed}` ? Emit<S, 'box', Boxed, Value, 0, Position>
			: Variable extends `:${string}` ? AssignGlobal<S, Name, Value, Position>
			: Value extends ['++', [Variable]]
				? Emit<WithName<S, `a:${Variable}`>, 'increment', Variable, 0, 0, Position>
				: Emit<WithName<S, `a:${Variable}`>, 'set', Variable, Value, 0, Position>
		: AssignGlobal<S, Name, Value, Position>;

/** `:print` is the value of the builtin, so what replaces it goes in `::print`. */
type AssignGlobal<S extends State, Name extends string, Value, Position> =
	Emit<WithName<S, `a::${Name}`>, 'heap', Name extends BuiltinName ? `::${Name}` : `:${Name}`, Value, 0, Position>;

/** Stores the first value of a variable that `Declare` made. */
type Initialize<S extends State, Variable, Value, Position> =
	Variable extends `=${string}` ? Emit<S, 'heap', Variable, Value, 0, Position>
		: Variable extends `&${infer Boxed}` ? Emit<S, 'new box', Boxed, Value, 0, Position>
		: Emit<S, 'set', Variable, Value, 0, Position>;

/** The variables that are assigned to and captured. */
type BoxesOf<Names, All = Names> = Names extends `a:${infer Name}` ? `c:${Name}` extends All ? Name : never : never;

// ---------------------------------------------------------------------------------------------------------------------
// Expressions

type Precedence = { 'or': 1; 'and': 2; '<': 3; '>': 3; '<=': 3; '>=': 3; '==': 3; '~=': 3; '..': 4; '+': 5; '-': 5; '*': 6; '//': 6; '%': 6; };
type Any = 1 | 2 | 3 | 4 | 5 | 6;
/** What can follow on the right of an operator and still belong to it. `..` is the one that groups to the right. */
type Tighter = { 1: 2 | 3 | 4 | 5 | 6; 2: 3 | 4 | 5 | 6; 3: 4 | 5 | 6; 4: 4 | 5 | 6; 5: 6; 6: never; };

export type Expression<S extends State, Scope extends string, Allowed = Any> =
	Operand<S, Scope> extends infer Result
		? Result extends [infer Left, infer S2 extends State] ? Operators<Left, S2, Scope, Allowed> : Result
		: never;

type Operators<Left, S extends State, Scope extends string, Allowed> =
	Token<S[0]> extends [infer Operator extends keyof Precedence, infer Source]
		? Precedence[Operator] extends Allowed
			// the right side starts with no code, to see whether it needs any
			? Expression<[Source, [], `${S[2]}%`, S[3], S[4], S[5]], Scope, Tighter[Precedence[Operator]]> extends infer Result
				? Result extends [infer Right, infer S2 extends State]
					? S2[1] extends []
						? Operators<Combine<Operator, Left, Right>, WithCode<S2, S[1]>, Scope, Allowed>
						: Operators<
							Operator extends 'and' | 'or' ? [S[2]] : Combine<Operator, IsStable<Left> extends true ? Left : [S[2]], Right>,
							WithCode<S2, Operator extends 'and' | 'or'
								? ShortCircuit<Operator, S[2], Left, Right, S2[1], S[1], S[0]>
								: ['block', S2[1], 0, 0, 0, IsStable<Left> extends true ? S[1] : ['set', S[2], Left, 0, S[0], S[1]]]>,
							Scope,
							Allowed
						>
					: Result
				: never
			: [Left, S]
		: Token<S[0]> extends SyntaxError<string, unknown> ? Token<S[0]> : [Left, S];

/** Whether running code cannot change the value of an expression. Variables that calls can change are not on their own. */
type IsStable<Expression> = Expression extends string | [string] ? true : false;

/** `left and call()` only runs the call when it has to. */
type ShortCircuit<Operator, Temporary, Left, Right, RightCode, Code, Position> =
	['set', Temporary, Right, 0, Position, RightCode] extends infer Then
		? Operator extends 'and'
			? ['if', [Temporary], [], Then, Position, ['set', Temporary, Left, 0, Position, Code]]
			: ['if', [Temporary], Then, [], Position, ['set', Temporary, Left, 0, Position, Code]]
		: never;

/** Works out constants right away, and picks shorter ways to do common things. */
type Combine<Operator, Left, Right> =
	Operator extends 'and' | 'or' ? [Operator, Left, Right]
		: Operator extends '>' ? Combine<'<', Right, Left>
		: Operator extends '>=' ? Combine<'<=', Right, Left>
		: [Left, Right] extends [string, string]
			? Operate<Operator, Left, Right> extends infer Value ? Value extends `!${string}` ? [Operator, Left, Right] : Value : never
			: [Operator, Right] extends ['+', '1'] ? ['++', Left]
			: [Operator, Right] extends ['-', '1'] ? ['--', Left]
			: [Operator, Left, Right];

type Operand<S extends State, Scope extends string> =
	Token<S[0]> extends [infer First, infer Source extends string]
		? First extends 'not' | '-' | '#'
			? Operand<WithSource<S, Source>, Scope> extends infer Result
				? Result extends [infer Value, infer S2] ? [Unary<First, Value>, S2] : Result
				: never
			: First extends `${'"' | '#'}${string}`
				? [First extends `#${infer Digits}` ? Digits : First, WithSource<S, Source>]
				: First extends 'nil' | 'true' | 'false' ? [First, WithSource<S, Source>]
				: First extends 'function' ? Lambda<WithSource<S, Source>, Scope>
				: First extends '{' ? Constructor<WithSource<S, Source>, Scope, S[0]>
				: First extends '...'
					? Scope extends `${infer Own}‹|›${string}`
						? Own extends `${string}‹...›${string}` ? [['item', '...', '0'], WithSource<S, Source>] : SyntaxError<'cannot use \'...\' outside a vararg function near \'...\'', S[0]>
						: [['item', '...', '0'], WithSource<S, Source>]
					: Suffixed<S, Scope>
		: Token<S[0]>;

type Unary<Operator, Value> =
	Operator extends '-' ? Value extends string ? Value extends `${'"' | 'n' | 't' | 'f'}${string}` ? ['negate', Value] : Negate<Value> : ['negate', Value]
		: Operator extends 'not' ? Value extends string ? Not<Value> : ['not', Value]
		: Value extends string ? Evaluate<['#', Value], '', ''> extends infer Length ? Length extends `!${string}` ? ['#', Value] : Length : never
		: ['#', Value];

/** A name or an expression in parentheses, then any number of fields, indexes and calls. */
type Suffixed<S extends State, Scope extends string> =
	Token<S[0]> extends [infer First extends string, infer Source extends string]
		? First extends '('
			? Expression<WithSource<S, Source>, Scope> extends infer Result
				? Result extends [infer Inner, infer S2 extends State]
					? Token<S2[0]> extends [')', infer After]
						// only the first value of a call in parentheses counts
						? Suffixes<Inner extends [string] | ['item', '...', '0'] ? ['only', Inner] : Inner, WithSource<S2, After>, Scope>
						: Expected<')', S2[0]>
					: Result
				: never
			: IsName<First> extends true
				? Resolve<WithSource<S, Source>, Scope, First> extends infer Found
					? Found extends [infer Variable, infer S2 extends State] ? Suffixes<Variable, S2, Scope> : Found
					: never
				: Unexpected<S[0]>
		: Token<S[0]>;

type Suffixes<Value, S extends State, Scope extends string> =
	Token<S[0]> extends [infer Next, infer Source extends string]
		? Next extends '.'
			? Token<Source> extends [infer Name extends string, infer After]
				? IsName<Name> extends true ? Suffixes<Field<Value, Name>, WithSource<S, After>, Scope> : Expected<'name', Source>
				: Token<Source>
			: Next extends '['
				? Expression<WithCode<WithSource<S, Source>, []>, Scope> extends infer Result
					? Result extends [infer Key, infer S2 extends State]
						? Token<S2[0]> extends [']', infer After]
							? Suffixes<['.', Value, Key], WithCode<WithSource<S2, After>, S2[1] extends [] ? S[1] : ['block', S2[1], 0, 0, 0, S[1]]>, Scope>
							: Expected<']', S2[0]>
						: Result
					: never
				: Next extends '(' | '{' | `"${string}`
					? Arguments<S, Scope> extends infer Result
						? Result extends [infer Values, infer S2 extends State]
							? CallWith<Value, Values, S2, S[0], Scope> extends [infer Called, infer S3 extends State] ? Suffixes<Called, S3, Scope> : never
							: Result
						: never
					: Next extends ':'
						? Token<Source> extends [infer Name extends string, infer After extends string]
							? Keep<Value, S> extends [infer Self, infer S2 extends State]
								? Arguments<WithSource<S2, After>, Scope, [Self]> extends infer Result
									? Result extends [infer Values, infer S3 extends State]
										? EmitResult<S3, 'call', ['.', Self, `"${Name}`], Values, S[0]> extends [infer Called, infer S4 extends State]
											? Suffixes<Called, S4, Scope>
											: never
										: Result
									: never
								: never
							: Token<Source>
						: [Value, S]
		: Token<S[0]>;

type Field<Value, Name extends string> =
	Value extends ['library', infer Library extends string]
		? `${Library}.${Name}` extends BuiltinName ? `:${Library}.${Name}`
			: `${Library}.${Name}` extends 'table.sort' ? ['__sort']
			: `${Library}.${Name}` extends infer Constant extends keyof Constants ? Constants[Constant] : `!${Library}.${Name} is not supported`
		: ['.', Value, `"${Name}`];

/** An expression that can be used twice, by keeping its value in a temporary if it needs one. */
type Keep<Value, S extends State> =
	IsStable<Value> extends true ? [Value, S] : [[S[2]], [S[0], ['set', S[2], Value, 0, S[0], S[1]], `${S[2]}%`, S[3], S[4], S[5]]];

type CallWith<Value, Values, S extends State, Position, Scope> =
	Value extends `:${infer Name}`
		? Name extends PureName
			? [['pure', Name, Values], S]
			: EmitResult<S, 'call', Value, Values, Position>
		: Value extends ['__sort']
			? Resolve<S, Scope, '__sort'> extends [infer Sort, infer S2 extends State] ? EmitResult<S2, 'call', Sort, Values, Position> : never
			: EmitResult<S, 'call', Value, Values, Position>;

type Arguments<S extends State, Scope extends string, First extends unknown[] = []> =
	Token<S[0]> extends [infer Next, infer Source extends string]
		? Next extends `"${string}` ? [[...First, Next], WithSource<S, Source>]
			: Next extends '{'
				? Constructor<WithSource<S, Source>, Scope, S[0]> extends infer Result
					? Result extends [infer Table, infer S2] ? [[...First, Table], S2] : Result
					: never
				: Next extends '('
					? Token<Source> extends [')', infer After]
						? [First, WithSource<S, After>]
						: ExpressionList<WithSource<S, Source>, Scope, First> extends infer Result
							? Result extends [infer Values, infer S2 extends State]
								? Token<S2[0]> extends [')', infer After] ? [Values, WithSource<S2, After>] : Expected<')', S2[0]>
								: Result
							: never
					: Unexpected<S[0]>
		: Token<S[0]>;

/** Gives a tuple of expressions, or `['...', expressions, name]` when the last one can have any number of values. */
type ExpressionList<S extends State, Scope extends string, Values extends unknown[] = []> =
	Expression<WithCode<S, []>, Scope> extends infer Result
		? Result extends [infer Value, infer S2 extends State]
			? S2[1] extends []
				? MoreExpressions<Value, WithCode<S2, S[1]>, Scope, Values>
				: AllStable<Values> extends true
					? MoreExpressions<Value, WithCode<S2, ['block', S2[1], 0, 0, 0, S[1]]>, Scope, Values>
					: KeepAll<Values, WithCode<S2, S[1]>> extends [infer Kept extends unknown[], infer S3 extends State]
						? MoreExpressions<Value, WithCode<S3, ['block', S2[1], 0, 0, 0, S3[1]]>, Scope, Kept>
						: never
			: Result
		: never;

type MoreExpressions<Value, S extends State, Scope extends string, Values extends unknown[]> =
	Token<S[0]> extends [',', infer Source]
		? ExpressionList<WithSource<S, Source>, Scope, [...Values, Value]>
		: OpenEnded<Value, S> extends [infer Name, infer S2]
			? [['...', Values, Name], S2]
			: [[...Values, Value], S];

type AllStable<Values> = Values extends [infer Value, ...infer Rest] ? IsStable<Value> extends true ? AllStable<Rest> : false : true;

type KeepAll<Values, S extends State, Kept extends unknown[] = []> =
	Values extends [infer Value, ...infer Rest]
		? Keep<Value, S> extends [infer Same, infer S2 extends State] ? KeepAll<Rest, S2, [...Kept, Same]> : never
		: [Kept, S];

/** When an expression is `...` or the call that was just made, asks for all of its values. */
type OpenEnded<Value, S extends State> =
	Value extends ['item', '...', '0'] ? ['...', S]
		: Value extends [infer Temporary extends `%${string}`]
			? LastCall<S[1], Temporary> extends infer Code ? Code extends [] ? 'no' : [Temporary, WithCode<S, Code>] : never
			: 'no';

/** The code with its last instruction, if that is the call that fills `Temporary`, changed to keep every value. */
type LastCall<Code, Temporary> =
	Code extends ['call', infer Callee, infer Values, Temporary, infer Position, infer Before]
		? ['call', Callee, Values, ['...', Temporary], Position, Before]
		: Code extends ['block', infer Inner, 0, 0, 0, infer Before]
			? LastCall<Inner, Temporary> extends infer Changed ? Changed extends [] ? [] : ['block', Changed, 0, 0, 0, Before] : never
			: [];

/** `{...}`. Values without a key are collected, and the rest are set one by one. */
type Constructor<S extends State, Scope extends string, Position> =
	Items<[S[0], [], `${S[2]}%`, S[3], S[4], S[5]], Scope, S[2]> extends infer Result
		? Result extends [infer Values, infer Sets, infer S2 extends State]
			? [[S[2]], WithCode<S2, ['block', Sets, 0, 0, 0, ['new table', S[2], Values, 0, Position, S2[1] extends [] ? S[1] : ['block', S2[1], 0, 0, 0, S[1]]]]>]
			: Result
		: never;

type Items<S extends State, Scope extends string, Table extends string, Values extends unknown[] = [], Sets = []> =
	Token<S[0]> extends [infer Next extends string, infer Source extends string]
		? Next extends '}' ? [Values, Sets, WithSource<S, Source>]
			: Next extends '['
				? Expression<WithSource<S, Source>, Scope> extends infer Result
					? Result extends [infer Key, infer S2 extends State]
						? Token<S2[0]> extends [']', infer After]
							? Token<After> extends ['=', infer Rest] ? KeyedItem<Key, WithSource<S2, Rest>, Scope, Table, Values, Sets> : Expected<'=', After>
							: Expected<']', S2[0]>
						: Result
					: never
				: IsName<Next> extends true
					? Token<Source> extends ['=', infer Rest]
						? KeyedItem<`"${Next}`, WithSource<S, Rest>, Scope, Table, Values, Sets>
						: PlainItem<S, Scope, Table, Values, Sets>
					: PlainItem<S, Scope, Table, Values, Sets>
		: Token<S[0]>;

type KeyedItem<Key, S extends State, Scope extends string, Table extends string, Values extends unknown[], Sets> =
	Expression<S, Scope> extends infer Result
		? Result extends [infer Value, infer S2 extends State]
			? AfterItem<S2, Scope, Table, Values, ['index', [Table], Key, Value, S[0], Sets]>
			: Result
		: never;

type PlainItem<S extends State, Scope extends string, Table extends string, Values extends unknown[], Sets> =
	Expression<S, Scope> extends infer Result
		? Result extends [infer Value, infer S2 extends State]
			? Token<S2[0]> extends ['}', infer Source]
				? OpenEnded<Value, S2> extends [infer Name, infer S3 extends State]
					? [['...', Values, Name], Sets, WithSource<S3, Source>]
					: [[...Values, Value], Sets, WithSource<S2, Source>]
				: AfterItem<S2, Scope, Table, [...Values, Value], Sets>
			: Result
		: never;

type AfterItem<S extends State, Scope extends string, Table extends string, Values extends unknown[], Sets> =
	Token<S[0]> extends [infer Next, infer Source]
		? Next extends ',' | ';' ? Items<WithSource<S, Source>, Scope, Table, Values, Sets>
			: Next extends '}' ? [Values, Sets, WithSource<S, Source>]
			: Expected<'}', S[0]>
		: Token<S[0]>;

// ---------------------------------------------------------------------------------------------------------------------
// Functions

/** Parses from the parameters to `end`. Gives the position of the function in the state's list of them. */
type FunctionBody<S extends State, Scope extends string, Self extends string[] = []> =
	Token<S[0]> extends ['(', infer Source]
		? Parameters<Source, Self> extends infer Listed
			? Listed extends [infer Names extends string[], infer After]
				? DeclareParameters<[After, [], '%', S[3], S[4], S[5]], `‹|›${Scope}`, Names> extends [infer Variables, infer Inner extends string, infer S2 extends State]
					? Block<S2, Inner> extends infer Result
						? Result extends [infer S3 extends State, string]
							? [Token<S3[0]>, Link<S3[1], ['return', [], 0, 0, 0, 0]>] extends [['end', infer Rest], infer Code]
								? [`${S3[3]['length']}`, [Rest, S[1], S[2], [...S3[3], [Code, Variables]], S3[4], S3[5]]]
								: Expected<'end', S3[0]>
							: Result
						: never
					: never
				: Listed
			: never
		: Expected<'(', S[0]>;

type Parameters<S, Names extends string[]> =
	Token<S> extends [infer Next extends string, infer Source]
		? Next extends ')' ? [Names, Source]
			: Next extends '...'
				? Token<Source> extends [infer Name extends string, infer After]
					? Name extends ')' ? [[...Names, '...'], After]
						: IsName<Name> extends true
							? Token<After> extends [')', infer Rest] ? [[...Names, '...', `!${Name}`], Rest] : Expected<')', After>
							: Expected<')', Source>
					: Token<Source>
				: IsName<Next> extends true
					? Token<Source> extends [infer Separator, infer After]
						? Separator extends ',' ? Parameters<After, [...Names, Next]>
							: Separator extends ')' ? [[...Names, Next], After] : Expected<')', Source>
						: Token<Source>
					: Unexpected<S>
		: Token<S>;

/** Parameters arrive as ordinary variables, and move to a box if they need one. */
type DeclareParameters<S extends State, Scope extends string, Names, Variables extends unknown[] = []> =
	Names extends ['...'] ? [[...Variables, '...'], `‹...›...${Scope}`, S]
		: Names extends ['...', infer Name]
			? EmitResult<S, 'call', ':table.pack', ['...', [], '...'], S[0]> extends [infer Table, infer S2 extends State]
				? DeclareLocals<S2, `‹...›...${Scope}`, [Name], [Table], S[0]> extends [infer S3, infer Inner] ? [[...Variables, '...'], Inner, S3] : never
				: never
			: Names extends [infer Name extends string, ...infer Rest]
				? Declare<S, Scope, Name> extends [infer Variable, infer Inner extends string, infer S2 extends State]
					? Variable extends `&${infer Boxed}`
						? DeclareParameters<Emit<S2, 'new box', Boxed, [Boxed], 0, S[0]>, Inner, Rest, [...Variables, Boxed]>
						: DeclareParameters<S2, Inner, Rest, [...Variables, Variable]>
					: never
				: [Variables, Scope, S];

type Lambda<S extends State, Scope extends string> =
	FunctionBody<S, Scope> extends infer Result
		? Result extends [infer Id, infer S2 extends State] ? EmitResult<S2, 'function', Id, 0, S[0]> : Result
		: never;

// ---------------------------------------------------------------------------------------------------------------------
// Statements

/** Parses statements up to something that ends a block. Gives the state and the scope at the end. */
export type Block<S extends State, Scope extends string> =
	Token<S[0]> extends [infer First extends string, infer Source extends string]
		? First extends 'end' | 'else' | 'elseif' | 'until' | '' ? [S, Scope]
			: First extends 'return' ? Return<WithSource<S, Source>, Scope>
			: Statement<First, [Source, S[1], '%', S[3], S[4], S[5]], Scope, S[0]> extends infer Result
				? Result extends [infer S2 extends State, infer Scope2 extends string] ? Block<S2, Scope2> : Result
				: never
		: Token<S[0]>;

/** `S` is after the first token, and `Before` is the source with it. */
type Statement<First extends string, S extends State, Scope extends string, Before> =
	First extends Keyword
		? First extends 'local' ? Local<S, Scope>
			: First extends 'if' ? KeepScope<If<S, Scope>, Scope>
			: First extends 'for' ? KeepScope<For<S, Scope>, Scope>
			: First extends 'while' ? KeepScope<While<S, Scope>, Scope>
			: First extends 'function' ? FunctionStatement<S, Scope>
			: First extends 'repeat' ? KeepScope<RepeatUntil<S, Scope>, Scope>
			: First extends 'do' ? KeepScope<Do<S, Scope>, Scope>
			: First extends 'break'
				? LoopScope<Scope> extends true ? [Emit<S, 'break', 0, 0, 0, S[0]>, Scope] : SyntaxError<'break outside a loop', S[0]>
				: First extends 'goto' ? SyntaxError<'goto is not supported', S[0]> : Unexpected<Before>
		: First extends ';' ? [S, Scope]
		: First extends 'global' ? GlobalOrName<S, Scope, Before>
		: AssignmentOrCall<WithSource<S, Before>, Scope>;

type LoopScope<Scope> = Scope extends `${infer Own}‹|›${string}` ? Own extends `${string}‹~›${string}` ? true : false : Scope extends `${string}‹~›${string}` ? true : false;

type KeepScope<Result, Scope> = Result extends State ? [Result, Scope] : Result;

type Return<S extends State, Scope extends string> =
	Token<S[0]> extends [infer Next, infer After]
		? Next extends 'end' | 'else' | 'elseif' | 'until' | '' ? [Emit<S, 'return', [], 0, 0, S[0]>, Scope]
			: Next extends ';' ? [Emit<WithSource<S, After>, 'return', [], 0, 0, S[0]>, Scope]
			: ExpressionList<S, Scope> extends infer Result
				? Result extends [infer Values, infer S2 extends State]
					? AfterReturn<Values, Token<S2[0]> extends [';', infer Rest] ? WithSource<S2, Rest> : S2, Scope, S[0]>
					: Result
				: never
		: Token<S[0]>;

/** `return call()` does not need to come back, so recursion that way can go on forever. */
type AfterReturn<Values, S extends State, Scope, Position> =
	Token<S[0]> extends [infer Next, unknown]
		? Next extends 'end' | 'else' | 'elseif' | 'until' | ''
			? Values extends ['...', [], infer Name]
				? TailCall<S[1], Name> extends infer Code
					? Code extends [] ? [Emit<S, 'return', Values, 0, 0, Position>, Scope] : [WithCode<S, Code>, Scope]
					: never
				: [Emit<S, 'return', Values, 0, 0, Position>, Scope]
			: Expected<'end', S[0]>
		: Token<S[0]>;

type TailCall<Code, Temporary> =
	Code extends ['call', infer Callee, infer Values, ['...', Temporary], infer Position, infer Before]
		? ['tail call', Callee, Values, 0, Position, Before]
		: Code extends ['block', infer Inner, 0, 0, 0, infer Before]
			? TailCall<Inner, Temporary> extends infer Changed ? Changed extends [] ? [] : ['block', Changed, 0, 0, 0, Before] : never
			: [];

/** Parses a block on its own. Gives its code apart from the state. */
type Nested<S extends State, Scope extends string> =
	Block<WithCode<S, []>, Scope> extends infer Result
		? Result extends [infer S2 extends State, infer Inner] ? [S2[1], WithCode<S2, S[1]>, Inner] : Result
		: never;

type Do<S extends State, Scope extends string> =
	Nested<S, Scope> extends infer Result
		? Result extends [infer Body, infer S2 extends State, string]
			? Token<S2[0]> extends ['end', infer Source] ? Emit<WithSource<S2, Source>, 'block', Body, 0, 0, 0> : Expected<'end', S2[0]>
			: Result
		: never;

type If<S extends State, Scope extends string> =
	Expression<S, Scope> extends infer Result
		? Result extends [infer Condition, infer S2 extends State]
			? Token<S2[0]> extends ['then', infer Source]
				? Nested<WithSource<S2, Source>, Scope> extends infer Then
					? Then extends [infer Body, infer S3 extends State, string]
						? Token<S3[0]> extends [infer Next, infer After]
							? Next extends 'end' ? Emit<WithSource<S3, After>, 'if', Condition, [], Body, S[0]>
								: Next extends 'else'
									? Nested<WithSource<S3, After>, Scope> extends infer Else
										? Else extends [infer Other, infer S4 extends State, string]
											? Token<S4[0]> extends ['end', infer Rest] ? Emit<WithSource<S4, Rest>, 'if', Condition, Other, Body, S[0]> : Expected<'end', S4[0]>
											: Else
										: never
									: Next extends 'elseif'
										? If<WithCode<WithSource<S3, After>, []>, Scope> extends infer Else
											? Else extends State ? Emit<WithCode<Else, S3[1]>, 'if', Condition, Else[1], Body, S[0]> : Else
											: never
										: Expected<'end', S3[0]>
							: Token<S3[0]>
						: Then
					: never
				: Expected<'then', S2[0]>
			: Result
		: never;

type While<S extends State, Scope extends string> =
	Expression<WithCode<S, []>, Scope> extends infer Result
		? Result extends [infer Condition, infer S2 extends State]
			? Token<S2[0]> extends ['do', infer Source]
				? Nested<WithSource<S2, Source>, `‹~›${Scope}`> extends infer Inner
					? Inner extends [infer Body, infer S3 extends State, string]
						? Token<S3[0]> extends ['end', infer After]
							? S2[1] extends []
								? Emit<WithCode<WithSource<S3, After>, S[1]>, 'while', Condition, Body, 0, S[0]>
								// the condition has code of its own, which has to run every time
								: Emit<WithCode<WithSource<S3, After>, S[1]>, 'while', 'true', ['block', Body, 0, 0, 0, ['if', Condition, ['break', 0, 0, 0, 0, []], [], S[0], S2[1]]], 0, S[0]>
							: Expected<'end', S3[0]>
						: Inner
					: never
				: Expected<'do', S2[0]>
			: Result
		: never;

type RepeatUntil<S extends State, Scope extends string> =
	Nested<S, `‹~›${Scope}`> extends infer Result
		? Result extends [infer Body, infer S2 extends State, infer Inner extends string]
			? Token<S2[0]> extends ['until', infer Source]
				? Expression<WithCode<WithSource<S2, Source>, Body>, Inner> extends infer Until
					? Until extends [infer Condition, infer S3 extends State]
						? Emit<WithCode<S3, S[1]>, 'while', 'true', ['if', Condition, [], ['break', 0, 0, 0, 0, []], S2[0], S3[1]], 0, S[0]>
						: Until
					: never
				: Expected<'until', S2[0]>
			: Result
		: never;

type For<S extends State, Scope extends string> =
	Token<S[0]> extends [infer Name extends string, infer Source extends string]
		? IsName<Name> extends true
			? Token<Source> extends [infer Next, infer After]
				? Next extends '=' ? NumericFor<Name, WithSource<S, After>, Scope, S[0]>
					: Next extends 'in' | ',' ? GenericFor<S, Scope> : Expected<'=\' or \'in', Source>
				: Token<Source>
			: Expected<'name', S[0]>
		: Token<S[0]>;

type NumericFor<Name extends string, S extends State, Scope extends string, Position> =
	ExpressionList<S, Scope> extends infer Result
		? Result extends [infer Range, infer S2 extends State]
			? Token<S2[0]> extends ['do', infer Source]
				? ForRange<Range> extends [infer From, infer To, infer Step]
					? Declare<WithSource<S2, Source>, `‹~›${Scope}`, `!${Name}`> extends [infer Variable extends string, infer Inner extends string, infer S3 extends State]
						// a loop variable that needs a box gets a new one each time, so the loop counts in another variable
						? Nested<S3, Inner> extends infer Loop
							? Loop extends [infer Body, infer S4 extends State, string]
								? Token<S4[0]> extends ['end', infer After]
									? Variable extends `&${infer Boxed}`
										? Emit<WithSource<S4, After>, 'for', `${Boxed}#`, [From, To, Step], ['block', Body, 0, 0, 0, ['new box', Boxed, [`${Boxed}#`], 0, Position, []]], Position>
										: Emit<WithSource<S4, After>, 'for', Variable, [From, To, Step], Body, Position>
									: Expected<'end', S4[0]>
								: Loop
							: never
						: never
					: SyntaxError<'\'for\' needs a start and a limit', S[0]>
				: Expected<'do', S2[0]>
			: Result
		: never;

type ForRange<Range> =
	Range extends ['...', infer First extends unknown[], infer Name extends string] ? ForRange<[...First, ['item', Name, '0']]>
		: Range extends [infer From, infer To] ? [From, To, '1']
		: Range extends [unknown, unknown, unknown] ? Range : never;

/** `for a, b in f, s, c do` calls `f(s, c)` until its first result is `nil`. */
type GenericFor<S extends State, Scope extends string> =
	NameList<S[0]> extends infer Listed
		? Listed extends [infer Names extends string[], infer Source]
			? Token<Source> extends ['in', infer After extends string]
				? ExpressionList<WithSource<S, After>, Scope> extends infer Result
					? Result extends [infer Values, infer S2 extends State]
						? Token<S2[0]> extends ['do', infer Rest]
							? DeclareLocals<WithSource<S2, Rest>, Scope, ['(next)', '(state)', '(key)'], Values, S[0]> extends [infer S3 extends State, infer Outer extends string]
								? Outer extends `‹(key)›${infer Key}‹(state)›${infer Table}‹(next)›${infer Next}‹${string}`
									? DeclareLocals<
										WithCode<S3, ['call', [Next], [[Table], [Key]], ['...', '%'], S[0], []]>,
										`‹~›${Outer}`,
										Names extends [infer Key extends string, ...infer Others] ? [`!${Key}`, ...Others] : never,
										['...', [], '%'],
										S[0]
									> extends [infer S4 extends State, infer Inner extends string]
										? Nested<WithCode<S4, []>, Inner> extends infer Loop
											? Loop extends [infer Body, infer S5 extends State, string]
												? Token<S5[0]> extends ['end', infer Final]
													? Emit<WithCode<WithSource<S5, Final>, S3[1]>, 'while', 'true', [
														'block',
														Body,
														0,
														0,
														0,
														['if', ['==', [Key], 'nil'], [], ['break', 0, 0, 0, 0, []], 0, ['set', Key, ['item', '%', '0'], 0, 0, S4[1]]],
													], 0, S[0]>
													: Expected<'end', S5[0]>
												: Loop
											: never
										: never
									: never
								: never
							: Expected<'do', S2[0]>
						: Result
					: never
				: Expected<'in', Source>
			: Listed
		: never;

/** `Mark` is the `!` of an attribute in front of all of the names. */
type NameList<S, Mark extends string = '', Names extends string[] = []> =
	Token<S> extends [infer Name extends string, infer Source]
		? IsName<Name> extends true
			? Attribute<Source, Mark> extends infer Marked
				? Marked extends [infer Own extends string, infer After]
					? Token<After> extends [',', infer Rest] ? NameList<Rest, Mark, [...Names, `${Own}${Name}`]> : [[...Names, `${Own}${Name}`], After]
					: Marked
				: never
			: Expected<'name', S>
		: Token<S>;

/** `<const>` and `<close>` give `!`, since there is no `__close` that would make them different. */
type Attribute<S, Mark extends string = ''> =
	Token<S> extends ['<', infer Source]
		? Token<Source> extends [infer Name extends string, infer After]
			? Name extends 'const' | 'close'
				? Token<After> extends ['>', infer Rest] ? ['!', Rest] : Expected<'>', After>
				: SyntaxError<`unknown attribute '${Name}'`, Source>
			: Token<Source>
		: [Mark, S];

type AttributeAndNames<S> =
	Attribute<S> extends infer Marked ? Marked extends [infer Mark extends string, infer Source] ? NameList<Source, Mark> : Marked : never;

type Local<S extends State, Scope extends string> =
	Token<S[0]> extends ['function', infer Source]
		? Token<Source> extends [infer Name extends string, infer After]
			? Declare<WithSource<S, After>, Scope, Name> extends [infer Variable extends string, infer Inner extends string, infer S2 extends State]
				? FunctionBody<S2, Inner> extends infer Result
					? Result extends [infer Id, infer S3 extends State] ? [StoreFunction<S3, Variable, Id, S[0]>, Inner] : Result
					: never
				: never
			: Token<Source>
		: AttributeAndNames<S[0]> extends infer Listed
			? Listed extends [infer Names, infer Source]
				? Token<Source> extends ['=', infer After]
					? ExpressionList<WithSource<S, After>, Scope> extends infer Result
						? Result extends [infer Values, infer S2 extends State] ? DeclareLocals<S2, Scope, Names, Values, S[0]> : Result
						: never
					: DeclareLocals<WithSource<S, Source>, Scope, Names, [], S[0]>
				: Listed
			: never;

/** `global` is only a keyword in front of a declaration, so programs that use it as a name still work. */
type GlobalOrName<S extends State, Scope extends string, Before> =
	Token<S[0]> extends [infer Next extends string, infer Source]
		? Next extends 'function' ? GlobalFunction<WithSource<S, Source>, Scope>
			: Next extends '<' | '*' ? Global<S, Scope>
			: IsName<Next> extends true ? Global<S, Scope>
			: AssignmentOrCall<WithSource<S, Before>, Scope>
		: Token<S[0]>;

type Global<S extends State, Scope extends string> =
	Attribute<S[0]> extends infer Marked
		? Marked extends [infer Mark extends string, infer Source]
			? Token<Source> extends ['*', infer After]
				? [WithSource<S, After>, `${Mark extends '!' ? '‹!›' : ''}‹*›${Scope}`]
				: NameList<Source, Mark> extends infer Listed
					? Listed extends [infer Names, infer Rest]
						? Token<Rest> extends ['=', infer After]
							? ExpressionList<WithSource<S, After>, Scope> extends infer Result
								? Result extends [infer Values, infer S2 extends State]
									? AssignAll<PlainNames<Names>, Values, CheckUndefined<S2, Names, S[0]>, DeclareGlobals<Scope, Names>, S[0]>
									: Result
								: never
							: [WithSource<S, Rest>, DeclareGlobals<Scope, Names>]
						: Listed
					: never
			: Marked
		: never;

type GlobalFunction<S extends State, Scope extends string> =
	Token<S[0]> extends [infer Name extends string, infer Source]
		? DeclareGlobals<Scope, [Name]> extends infer Inner extends string
			? FunctionBody<WithSource<S, Source>, Inner> extends infer Result
				? Result extends [infer Id, infer S2 extends State]
					? [Assign<Emit<CheckUndefined<S2, [Name], S[0]>, 'function', Id, 0, '%', S[0]>, Inner, Name, ['%'], S[0]>, Inner]
					: Result
				: never
			: never
		: Token<S[0]>;

type DeclareGlobals<Scope extends string, Names> =
	Names extends [infer Marked extends string, ...infer Rest]
		? Marked extends `!${infer Name}`
			? DeclareGlobals<`‹!›‹${Name}›:${FreshVariable<Scope, Name>}${Scope}`, Rest>
			: DeclareGlobals<`‹${Marked}›:${FreshVariable<Scope, Marked>}${Scope}`, Rest>
		: Scope;

type PlainNames<Names> = { [Position in keyof Names]: Names[Position] extends `!${infer Name}` ? Name : Names[Position] };

/** A declaration with a value is an error at runtime when the global already has one. */
type CheckUndefined<S extends State, Names, Position> =
	PlainNames<Names> extends [infer Name extends string, ...infer Rest]
		? ResolveGlobal<S, Name> extends [infer Value, infer S2 extends State]
			? CheckUndefined<
				Emit<S2, 'if', ['==', Value, 'nil'], ['call', ':error', [`"global '${Name}' already defined`], 0, Position, []], [], Position>,
				Rest,
				Position
			>
			: never
		: S;

/** A function that uses its own name finds itself, because its variable is set before the others are captured. */
type StoreFunction<S extends State, Variable extends string, Id, Position> =
	Variable extends `=${string}` ? Emit<Emit<S, 'function', Id, 0, '%', Position>, 'heap', Variable, ['%'], 0, Position>
		: Variable extends `&${infer Boxed}`
			? Emit<Emit<Emit<S, 'new box', Boxed, 'nil', 0, Position>, 'function', Id, 0, '%', Position>, 'box', Boxed, ['%'], 0, Position>
			: Emit<S, 'function', Id, 0, Variable, Position>;

/**
 * The names become visible after all of the values, so `local x = x` uses the outer one. A variable never has the name
 * of one that is still visible, so storing the first value cannot change the ones after it.
 */
type DeclareLocals<S extends State, Scope extends string, Names, Values, Position> =
	Names extends [infer Name extends string, ...infer Rest]
		? Declare<S, Scope, Name> extends [infer Variable, infer Inner extends string, infer S2 extends State]
			? TakeValue<Values> extends [infer Value, infer Others]
				? DeclareLocals<Initialize<S2, Variable, Value, Position>, Inner, Rest, Others, Position>
				: never
			: never
		: [S, Scope];

/** The next value of an expression list, and what is left of the list. The end of an open list counts up the values taken. */
type TakeValue<Values> =
	Values extends ['...', infer First, infer Name, ...infer Taken]
		? First extends [infer Value, ...infer Rest]
			? [Value, ['...', Rest, Name]]
			: [['item', Name, `${Taken['length']}`], ['...', [], Name, ...Taken, 0]]
		: Values extends [infer Value, ...infer Rest] ? [Value, Rest] : ['nil', []];

type FunctionStatement<S extends State, Scope extends string> =
	Token<S[0]> extends [infer Name extends string, infer Source extends string]
		? IsName<Name> extends true
			? Token<Source> extends ['.' | ':', unknown]
				? Resolve<WithSource<S, Source>, Scope, Name> extends infer Found
					? Found extends [infer Target, infer S2 extends State] ? FunctionField<Target, S2, Scope, S[0]> : Found
					: never
				: Resolve<S, Scope, Name> extends infer Undeclared extends SyntaxError<string, unknown> ? Undeclared
				: IsReadOnly<Scope, Name> extends true ? ReadOnlyError<Name, S[0]>
				: FunctionBody<WithSource<S, Source>, Scope> extends infer Result
					? Result extends [infer Id, infer S2 extends State] ? [Assign<Emit<S2, 'function', Id, 0, '%', S[0]>, Scope, Name, ['%'], S[0]>, Scope] : Result
					: never
			: Expected<'name', S[0]>
		: Token<S[0]>;

type FunctionField<Target, S extends State, Scope extends string, Position> =
	Token<S[0]> extends [infer Separator, infer Source]
		? Token<Source> extends [infer Name extends string, infer After extends string]
			? Token<After> extends ['.' | ':', unknown]
				? FunctionField<['.', Target, `"${Name}`], WithSource<S, After>, Scope, Position>
				: FunctionBody<WithSource<S, After>, Scope, Separator extends ':' ? ['self'] : []> extends infer Result
					? Result extends [infer Id, infer S2 extends State]
						? [Emit<Emit<S2, 'function', Id, 0, '%', Position>, 'index', Target, `"${Name}`, ['%'], Position>, Scope]
						: Result
					: never
			: Token<Source>
		: Token<S[0]>;

type AssignmentOrCall<S extends State, Scope extends string> =
	Suffixed<S, Scope> extends infer Result
		? Result extends [infer Target, infer S2 extends State]
			? Token<S2[0]> extends [infer Next, infer Source]
				? Next extends '=' | ','
					? Targets<S2, Scope, [TargetOf<S[0], Target, Scope>]> extends infer Listed
						? Listed extends [infer All, infer S3 extends State]
							? ExpressionList<S3, Scope> extends infer List
								? List extends [infer Values, infer S4 extends State] ? AssignAll<All, Values, S4, Scope, S[0]> : List
								: never
							: Listed
						: never
					: DropResult<Target, S2, Scope, Source>
				: Token<S2[0]>
			: Result
		: never;

/** Something to assign to: a table and a key, or the name of a variable. */
type TargetOf<Before, Target, Scope> =
	Target extends ['.', infer Table, infer Key] ? ['.', Table, Key]
		: Target extends ['heap' | 'builtin' | 'box', string] | [string] | `:${string}` | ['library', string]
			? Token<Before> extends [infer Variable extends string, infer After]
				? Target extends [`%${string}`] ? SyntaxError<'cannot assign to this', After>
					: IsName<Variable> extends true
						? IsReadOnly<Scope, Variable> extends true ? ReadOnlyError<Variable, After> : Variable
						: SyntaxError<'cannot assign to this', After>
				: never
			: SyntaxError<'cannot assign to this', Before>;

type Targets<S extends State, Scope extends string, All extends unknown[]> =
	Token<S[0]> extends [infer Next, infer Source extends string]
		? All extends [...unknown[], infer Bad extends SyntaxError<string, unknown>] ? Bad
			: Next extends '=' ? [All, WithSource<S, Source>]
			: Next extends ','
				? Suffixed<WithSource<S, Source>, Scope> extends infer Result
					? Result extends [infer Target, infer S2 extends State] ? Targets<S2, Scope, [...All, TargetOf<Source, Target, Scope>]> : Result
					: never
				: Expected<'=', S[0]>
		: Token<S[0]>;

/** A call that is a statement does not need its results. */
type DropResult<Target, S extends State, Scope, Source> =
	Target extends ['pure', string, unknown] ? [Emit<S, 'set', '%', Target, 0, S[0]>, Scope]
		: S[1] extends ['call', infer Callee, infer Values, infer Temporary, infer Position, infer Before]
			? Target extends [Temporary] ? [WithCode<S, ['call', Callee, Values, 0, Position, Before]>, Scope] : SyntaxError<'syntax error', Source>
			: SyntaxError<'syntax error', Source>;

type AssignAll<Targets, Values, S extends State, Scope extends string, Position> =
	Targets extends [infer Target]
		? TakeValue<Values> extends [infer Value, unknown] ? [AssignTo<Target, Value, S, Scope, Position>, Scope] : never
		: AssignSeveral<Targets, Values, S, Scope, Position>;

type AssignTo<Target, Value, S extends State, Scope extends string, Position> =
	Target extends string ? Assign<S, Scope, Target, Value, Position>
		: Target extends ['.', infer Table, infer Key] ? Emit<S, 'index', Table, Key, Value, Position> : never;

/** Works out every table, key and value before storing any of them, so that `a, b = b, a` swaps. */
type AssignSeveral<Targets, Values, S extends State, Scope extends string, Position, Pending = []> =
	Targets extends [infer Target, ...infer Rest]
		? TakeValue<Values> extends [infer Value, infer Others]
			? KeepTarget<Target, S> extends [infer Kept, infer S2 extends State]
				? Value extends string
					? AssignSeveral<Rest, Others, S2, Scope, Position, [Pending, Kept, Value]>
					: AssignSeveral<Rest, Others, [S2[0], ['set', S2[2], Value, 0, Position, S2[1]], `${S2[2]}%`, S2[3], S2[4], S2[5]], Scope, Position, [Pending, Kept, [S2[2]]]>
				: never
			: never
		: [StoreAll<Pending, S, Scope, Position>, Scope];

type KeepTarget<Target, S extends State> =
	Target extends ['.', infer Table, infer Key]
		? KeepValue<Table, S> extends [infer KeptTable, infer S2 extends State]
			? KeepValue<Key, S2> extends [infer KeptKey, infer S3] ? [['.', KeptTable, KeptKey], S3] : never
			: never
		: [Target, S];

/** Unlike `Keep`, variables are copied too, since the assignment may be about to change them. */
type KeepValue<Value, S extends State> =
	Value extends string | [`%${string}`] ? [Value, S] : [[S[2]], [S[0], ['set', S[2], Value, 0, S[0], S[1]], `${S[2]}%`, S[3], S[4], S[5]]];

type StoreAll<Pending, S extends State, Scope extends string, Position> =
	Pending extends [infer Before, infer Target, infer Value] ? StoreAll<Before, AssignTo<Target, Value, S, Scope, Position>, Scope, Position> : S;

// ---------------------------------------------------------------------------------------------------------------------
// Linking

/**
 * Turns the list around, so that an instruction is `[operator, a, b, next, position, extra]`. Both sides of an `if` go
 * on to the same instructions after it, which are shared rather than copied. The end of a loop's body is `repeat`,
 * since a type cannot contain itself, and `break` goes on to what comes after the loop.
 */
export type Link<Code, Next, AfterLoop = never> =
	Code extends [infer Operator, infer A, infer B, infer Extra, infer Position, infer Before]
		? (
			Operator extends 'if' | 'while' | 'for' | 'block'
				? LinkInner<Operator, A, B, Extra, Position, Next, AfterLoop>
				: Operator extends 'break' ? ['break', 0, 0, AfterLoop | 0, Position, 0] : [Operator, A, B, Next, Position, Extra]
		) extends infer Linked ? Link<Before, Linked, AfterLoop> : never
		: Next;

/**
 * Every `Link` here is finished before it goes in a tuple. The compiler would put it off otherwise, together with the
 * instructions after it, and get too deep once a program has about a hundred blocks.
 */
type LinkInner<Operator, A, B, Extra, Position, Next, AfterLoop> =
	Operator extends 'block' ? Link<A, Next, AfterLoop>
		: Operator extends 'while' ? Link<B, LoopEnd, Next> extends infer Body ? ['while', A, Body, Next, Position, 0] : never
		: Operator extends 'for' ? Link<Extra, LoopEnd, Next> extends infer Body ? ['for', A, B, Next, Position, Body] : never
		: [Link<B, Next, AfterLoop>, Link<Extra, Next, AfterLoop>] extends [infer Otherwise, infer Then] ? ['if', A, Otherwise | 0, Then, Position, 0] : never;

/**
 * The second way to get to the same instructions is in a union with 0, and this takes it out again. The compiler goes
 * through nested tuples without remembering which it has seen, so 20 `if`s in a row would be a million paths, but it
 * does not look in unions.
 */
export type Unshared<Code> = Exclude<Code, 0>;

type LoopEnd = ['repeat', 0, 0, 0, 0, 0];

export type Program = [code: unknown, functions: unknown[]];

/** Gives the main chunk's code and the functions, or a syntax error. */
export type Parse<Source extends string, Boxes extends string = never> =
	Block<[Source, [], '%', [], never, Boxes], '‹'> extends infer Result
		? Result extends [infer S extends State, string]
			? Token<S[0]> extends ['', unknown]
				? [BoxesOf<S[4]>] extends [Boxes]
					? [Link<S[1], ['return', [], 0, 0, 0, 0]>, S[3]]
					: Parse<Source, Boxes | BoxesOf<S[4]>>
				: Expected<'<eof>', S[0]>
			: Result
		: never;
