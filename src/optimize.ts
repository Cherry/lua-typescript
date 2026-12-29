/**
 * Finds the parts of an expression that only depend on a few variables, and makes them `['memo', part, variables]`. The
 * compiler remembers what a type with the same arguments gave before. All of memory is never the same twice, but the
 * three numbers in `(x + dx) % size` often are, so passing only those makes most of a loop's arithmetic a lookup.
 */
import type { Evaluate } from './evaluate.ts';

// Split comparisons at the operator so the two sides can be cached independently.
type PureOperator = '+' | '-' | '*' | '/' | '^' | '//' | '%' | 'and' | 'or' | 'not' | 'negate' | '..' | '&' | '|' | '~' | '<<' | '>>' | 'complement';

/** These only look at the values that they get, and not at the tables that those can be. */
type PureFunction = 'string.sub' | 'string.len' | 'string.rep' | 'string.upper' | 'string.lower' | 'string.reverse' | `math.${string}`;

export type Optimize<Expression, Boxes> =
	Expression extends string ? Expression
		: Split<Expression, Boxes> extends [infer Changed, infer Names]
			// Projecting four variables rarely pays for a whole expression. Keep it for repeated subexpressions like table keys.
			? Names extends [string, string, string, string] ? Changed : Memo<Changed, Names>
			: Expression;

/** An error has to wait until the program gets to it. */
export type Fold<Expression> = Evaluate<Expression, '', ''> extends infer Value ? Value extends `!${string}` ? Expression : Value : never;

/** Looking up what a type gave before costs about as much as two operators do. */
type Memo<Expression, Names> =
	Names extends [string, string] | [string, string, string] | [string, string, string, string]
		? Expression extends Large ? ['memo', Expression, Names] : Expression
		: Expression;

type Compound = [unknown, unknown, unknown];
type Large = [unknown, Compound, Compound] | [unknown, [unknown, Compound, unknown] | [unknown, unknown, Compound], unknown] | [unknown, unknown, [unknown, Compound, unknown] | [unknown, unknown, Compound]];

/** Gives the expression, and the variables in it, or 0 when it needs more than those. */
type Split<Expression, Boxes> =
	Expression extends string
		? Expression extends `‹${string}`
			? Expression extends Boxes ? [Expression, 0] : [Expression, [Expression]]
			: Expression extends `⟨${string}` ? [Expression, 0] : [Expression, []]
		: Expression extends 0 ? [0, []]
		: Expression extends [infer Operator, infer A, infer B]
			? Operator extends 'pure'
				? SplitList<B, Boxes> extends [infer Values, infer Names]
					? Names extends unknown[]
						? [[Operator, A, Values], A extends PureFunction ? Names : 0]
						: [[Operator, A, Values], 0]
					: never
				: Operator extends 'item' ? [Expression, 0]
				: [Split<A, Boxes>, Split<B, Boxes>] extends [[infer ChangedA, infer NamesA], [infer ChangedB, infer NamesB]]
					? [NamesA, NamesB] extends [infer AllA extends unknown[], infer AllB extends unknown[]]
						? Operator extends PureOperator ? Join<Operator, ChangedA, ChangedB, AllA, AllB, Merge<AllA, AllB>>
							: Operator extends '==' | '~='
								// two tables could have a metamethod for this
								? AllA extends [] ? Join<Operator, ChangedA, ChangedB, AllA, AllB, AllB>
									: AllB extends [] ? Join<Operator, ChangedA, ChangedB, AllA, AllB, AllA>
									: Apart<Operator, ChangedA, ChangedB, AllA, AllB>
								: Apart<Operator, ChangedA, ChangedB, AllA, AllB>
						: Apart<Operator, ChangedA, ChangedB, NamesA, NamesB>
					: never
			: [Expression, 0];

/** With more than four variables, looking those up costs too much to do for all of them. */
type Join<Operator, A, B, NamesA, NamesB, Names> =
	Names extends [unknown, unknown, unknown, unknown, unknown, ...unknown[]] ? Apart<Operator, A, B, NamesA, NamesB> : [[Operator, A, B], Names];

type Apart<Operator, A, B, NamesA, NamesB> =
	[Memo<A, NamesA>, Memo<B, NamesB>] extends [infer FastA, infer FastB] ? [[Operator, FastA, FastB], 0] : never;

type Merge<A extends unknown[], B> =
	B extends [infer First, ...infer Rest] ? Merge<First extends A[number] ? A : [...A, First], Rest> : A;

/** The arguments of a call, where the last one can also stand for several. */
type SplitList<List, Boxes, Changed extends unknown[] = [], Names extends unknown[] = []> =
	List extends ['...', unknown, unknown] ? [List, 0]
		: List extends [infer First, ...infer Rest]
			? Split<First, Boxes> extends [infer Changed1, infer Names1]
				? Names1 extends unknown[] ? SplitList<Rest, Boxes, [...Changed, Changed1], Merge<Names, Names1>> : [[...Changed, First, ...Rest], 0]
				: never
			: [Changed, Names];
