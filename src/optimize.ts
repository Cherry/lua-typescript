/**
 * Finds the parts of an expression that only depend on a few variables, and makes them `['memo', part, variables]`. The
 * compiler remembers what a type with the same arguments gave before. All of memory is never the same twice, but the
 * three numbers in `(x + dx) % size` often are, so passing only those makes most of a loop's arithmetic a lookup.
 */
import type { Evaluate } from './evaluate.ts';

// Split comparisons at the operator so the two sides can be cached independently.
type PureOperator = '+' | '-' | '*' | '/' | '^' | '//' | '%' | 'and' | 'or' | 'not' | 'negate' | '..' | '&' | '|' | '~' | '<<' | '>>' | 'complement';
type ConstOperator = '+' | '-' | '*' | '//' | '%' | '<' | '<=' | '==' | '~=';

/** These only look at the values that they get, and not at the tables that those can be. */
type PureFunction = 'string.sub' | 'string.len' | 'string.rep' | 'string.upper' | 'string.lower' | 'string.reverse' | `math.${string}`;

interface Holds0<Boxed> { 0: Boxes<Boxed>; }
interface Holds1<Boxed> { 1: Boxes<Boxed>; }
interface Holds2<Boxed> { 2: Boxes<Boxed>; }
interface Holds3<Boxed> { 3: Boxes<Boxed>; }
interface Holds4<Boxed> { 4: Boxes<Boxed>; }
interface Holds5<Boxed> { 5: Boxes<Boxed>; }
interface Holds6<Boxed> { 6: Boxes<Boxed>; }
interface Holds7<Boxed> { 7: Boxes<Boxed>; }
interface HoldsMore { 8: unknown; }

/**
 * The boxed variables, and any expression or list with one inside, or that is too long to tell. Checking against this
 * costs one instantiation however large the expression is. Interfaces stay cheap to pass on, which tuples here would not.
 */
export type Boxes<Boxed> =
	Boxed | Holds0<Boxed> | Holds1<Boxed> | Holds2<Boxed> | Holds3<Boxed> | Holds4<Boxed> | Holds5<Boxed> | Holds6<Boxed> | Holds7<Boxed> | HoldsMore;

interface Uses0<Names> { 0: Uses<Names>; }
interface Uses1<Names> { 1: Uses<Names>; }
interface Uses2<Names> { 2: Uses<Names>; }
interface UsesMore { 3: unknown; }

/** Like `Boxes`, for names that are only checked once or twice. Having fewer parts makes it cheaper to set up, and anything longer counts as a use. */
export type Uses<Names> = Names | Uses0<Names> | Uses1<Names> | Uses2<Names> | UsesMore;

/** Wraps boxed local variables in `['box', var, 0]` so unboxed reads never check for `&`. */
export type Unbox<E, Boxes> =
	E extends Boxes
		? E extends string ? E extends `‹${string}` ? ['box', E, 0] : E
			: E extends ['pure', infer A, infer List, ...infer Method] ? UnboxList<List, Boxes> extends infer Unboxed ? ['pure', A, Unboxed, ...Method] : never
			: E extends [infer Op, infer A, infer B] ? [Unbox<A, Boxes>, Unbox<B, Boxes>] extends [infer UA, infer UB] ? [Op, UA, UB] : never
			: E
		: E;

/**
 * Everything goes through an `infer` before it is in the list. The compiler goes through a tuple with a type alias in it,
 * or a mapped one, again each time that something passes it on, which would be for each instruction that runs.
 */
export type UnboxList<List, Boxes> =
	List extends Boxes
		? List extends ['...', infer First, infer Variable] ? UnboxList<First, Boxes> extends infer Unboxed ? ['...', Unboxed, Variable] : never
			: UnboxEach<List, Boxes>
		: List;

type UnboxEach<List, Boxes, Done extends unknown[] = []> =
	List extends [infer First, ...infer Rest] ? Unbox<First, Boxes> extends infer Unboxed ? UnboxEach<Rest, Boxes, [...Done, Unboxed]> : never : Done;

export type UnboxPairs<Pairs, Boxes, Done extends unknown[] = []> =
	Pairs extends Boxes
		? Pairs extends [infer First, ...infer Rest] ? UnboxList<First, Boxes> extends infer Unboxed ? UnboxPairs<Rest, Boxes, [...Done, Unboxed]> : never : Done
		: Pairs extends unknown[] ? [...Done, ...Pairs] : never;

export type Optimize<Expression, Boxes, Consts extends string = ''> =
	Expression extends string ? Unbox<Expression, Boxes>
		: Consts extends '' ? Expression extends Small ? Unbox<Expression, Boxes> : OptimizeParts<Expression, Boxes, ''>
		: Expression extends HasConstant ? OptimizeParts<Expression, Boxes, Consts>
		: Optimize<Expression, Boxes>;

/** The parser gives variables that start as a constant a name with a quote in it. */
export type HasConstant = Boxes<`‹${string}'${string}`>;

/** `Optimize` for constants that do not say so in their name. */
export type OptimizeParts<Expression, Boxes, Consts extends string> =
	Split<Expression, Boxes, Consts> extends [infer Changed, infer Names]
	// Projecting three or four variables rarely pays for a whole expression. Keep it for repeated subexpressions like table keys.
		? Names extends [string, string, string] | [string, string, string, string] ? Changed : Memo<Changed, Names>
		: Expression;

/** Nothing in these can be worked out earlier or remembered. A product still can be a square. */
type Small = ['+' | '-' | '/' | '//' | '%' | 'and' | 'or' | 'not' | '..' | '==' | '~=' | '<' | '<=' | '.' | '#' | 'only', string, string | 0];

/** An error has to wait until the program gets to it. */
export type Fold<Expression> = Evaluate<Expression, '', ''> extends infer Value ? Value extends `!${string}` ? Expression : Value : never;

/** Looking up what a type gave before costs about as much as two operators do. */
type Memo<Expression, Names> =
	Names extends [string]
		? Expression extends Large ? ['memo', Expression, Names] : Expression
		: Names extends [string, string] | [string, string, string] | [string, string, string, string]
			? Expression extends Large ? ['memo', Expression, Names] : Expression
			: Expression;

type Compound = [unknown, unknown, unknown];
type Large = [unknown, Compound, Compound] | [unknown, [unknown, Compound, unknown] | [unknown, unknown, Compound], unknown] | [unknown, unknown, [unknown, Compound, unknown] | [unknown, unknown, Compound]];

type ConstValue<Expression, Consts extends string> =
	Consts extends '' ? Expression
		: Expression extends `‹${string}`
			? Consts extends `${string}${Expression}${infer Value}¦${string}` ? Value : Expression
			: Expression;

/** Gives the expression, and the variables in it, or 0 when it needs more than those. */
type Split<Expression, Boxes, Consts extends string = ''> =
	Expression extends string
		? Expression extends `‹${string}`
			? Expression extends Boxes ? [['box', Expression, 0], 0] : [Expression, [Expression]]
			: Expression extends `⟨${string}` ? [Expression, 0] : [Expression, []]
		: Expression extends 0 ? [0, []]
		: Expression extends [infer Operator, infer A, infer B]
			? Operator extends 'pure'
				? SplitList<B, Boxes, Consts> extends [infer Values, infer Names]
					? Names extends unknown[]
						? [[Operator, A, Values], A extends PureFunction ? Names : 0]
						: [[Operator, A, Values], 0]
					: never
				: Operator extends 'item' | 'box' ? [Expression, 0]
				: [Split<A, Boxes, Consts>, Split<B, Boxes, Consts>] extends [[infer ChangedA, infer NamesA], [infer ChangedB, infer NamesB]]
					? Consts extends ''
						? [NamesA, NamesB] extends [infer AllA extends unknown[], infer AllB extends unknown[]]
							? Operator extends '*'
								? ChangedA extends ChangedB
									? ChangedA extends `‹${string}` ? [['sq', ChangedA, 0], AllA] : Join<Operator, ChangedA, ChangedB, AllA, AllB, Merge<AllA, AllB>>
									: Join<Operator, ChangedA, ChangedB, AllA, AllB, Merge<AllA, AllB>>
								: Operator extends PureOperator ? Join<Operator, ChangedA, ChangedB, AllA, AllB, Merge<AllA, AllB>>
								: Operator extends '==' | '~='
									? AllA extends [] ? Join<Operator, ChangedA, ChangedB, AllA, AllB, AllB>
										: AllB extends [] ? Join<Operator, ChangedA, ChangedB, AllA, AllB, AllA>
										: Apart<Operator, ChangedA, ChangedB, AllA, AllB>
									: Apart<Operator, ChangedA, ChangedB, AllA, AllB>
							: Apart<Operator, ChangedA, ChangedB, NamesA, NamesB>
						: Operator extends ConstOperator
							? [ConstValue<ChangedA, Consts>, ConstValue<ChangedB, Consts>] extends [infer FoldA, infer FoldB]
								? [FoldA extends ChangedA ? NamesA : [], FoldB extends ChangedB ? NamesB : []] extends [infer AllA extends unknown[], infer AllB extends unknown[]]
									? [AllA, AllB] extends [[], []]
										? Fold<[Operator, FoldA, FoldB]> extends infer Folded ? [Folded, []] : never
										: Operator extends '*'
											? FoldA extends FoldB
												? FoldA extends `‹${string}` ? [['sq', FoldA, 0], AllA] : Join<Operator, FoldA, FoldB, AllA, AllB, Merge<AllA, AllB>>
												: Join<Operator, FoldA, FoldB, AllA, AllB, Merge<AllA, AllB>>
											: Operator extends PureOperator ? Join<Operator, FoldA, FoldB, AllA, AllB, Merge<AllA, AllB>>
											: Operator extends '==' | '~='
												? AllA extends [] ? Join<Operator, FoldA, FoldB, AllA, AllB, AllB>
													: AllB extends [] ? Join<Operator, FoldA, FoldB, AllA, AllB, AllA>
													: Apart<Operator, FoldA, FoldB, AllA, AllB>
												: Apart<Operator, FoldA, FoldB, AllA, AllB>
									: Apart<Operator, FoldA, FoldB, FoldA extends ChangedA ? NamesA : [], FoldB extends ChangedB ? NamesB : []>
								: never
							: [NamesA, NamesB] extends [infer AllA extends unknown[], infer AllB extends unknown[]]
								? Operator extends PureOperator ? Join<Operator, ChangedA, ChangedB, AllA, AllB, Merge<AllA, AllB>>
									: Apart<Operator, ChangedA, ChangedB, AllA, AllB>
								: Apart<Operator, ChangedA, ChangedB, NamesA, NamesB>
					: never
			: Expression extends ['pure', infer A, infer B, infer Method]
				? SplitList<B, Boxes, Consts> extends [infer Values, infer Names]
					? Names extends unknown[]
						? [['pure', A, Values, Method], A extends PureFunction ? Names : 0]
						: [['pure', A, Values, Method], 0]
					: never
				: [Expression, 0];

/** With more than four variables, looking those up costs too much to do for all of them. */
type Join<Operator, A, B, NamesA, NamesB, Names> =
	Names extends [unknown, unknown, unknown, unknown, unknown, ...unknown[]] ? Apart<Operator, A, B, NamesA, NamesB> : [[Operator, A, B], Names];

type Apart<Operator, A, B, NamesA, NamesB> =
	Operator extends '' ? never
		: [Memo<A, NamesA>, Memo<B, NamesB>] extends [infer FastA, infer FastB] ? [[Operator, FastA, FastB], 0] : never;

type Merge<A extends unknown[], B> =
	B extends [infer First, ...infer Rest] ? Merge<First extends A[number] ? A : [...A, First], Rest> : A;

/** The arguments of a call, where the last one can also stand for several. */
type SplitList<List, Boxes, Consts extends string = '', Changed extends unknown[] = [], Names extends unknown[] = []> =
	List extends ['...', unknown, unknown] ? UnboxList<List, Boxes> extends infer Unboxed ? [Unboxed, 0] : never
		: List extends [infer First, ...infer Rest]
			? Split<First, Boxes, Consts> extends [infer Changed1, infer Names1]
				? Names1 extends unknown[] ? SplitList<Rest, Boxes, Consts, [...Changed, Changed1], Merge<Names, Names1>>
					: UnboxList<Rest, Boxes> extends infer Unboxed extends unknown[] ? [[...Changed, Changed1, ...Unboxed], 0] : never
				: never
			: [Changed, Names];
