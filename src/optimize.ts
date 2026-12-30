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

export type Optimize<Expression, Boxes, Consts extends string = ''> =
	Expression extends string ? Expression
		: Split<Expression, Boxes, Consts> extends [infer Changed, infer Names]
			// Projecting three or four variables rarely pays for a whole expression. Keep it for repeated subexpressions like table keys.
			? Names extends [string, string, string] | [string, string, string, string] ? Changed : Memo<Changed, Names>
			: Expression;

/** An error has to wait until the program gets to it. */
export type Fold<Expression> = Evaluate<Expression, '', ''> extends infer Value ? Value extends `!${string}` ? Expression : Value : never;

/** Looking up what a type gave before costs about as much as two operators do. */
type Memo<Expression, Names> =
	Names extends [string]
		? Expression extends Large | ['pure', unknown, unknown, ...unknown[]] ? ['memo', Expression, Names] : Expression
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
			? Expression extends Boxes ? [Expression, 0] : [Expression, [Expression]]
			: Expression extends `⟨${string}` ? [Expression, 0] : [Expression, []]
		: Expression extends 0 ? [0, []]
		: Expression extends [infer Operator, infer A, infer B, ...infer Extra]
			? Operator extends 'pure'
				? SplitList<B, Boxes, Consts> extends [infer Values, infer Names]
					? Names extends unknown[]
						? [[Operator, A, Values, ...Extra], A extends PureFunction ? Names : 0]
						: [[Operator, A, Values, ...Extra], 0]
					: never
				: Operator extends 'item' | 'box' ? [Expression, 0]
				: [Split<A, Boxes, Consts>, Split<B, Boxes, Consts>] extends [[infer ChangedA, infer NamesA], [infer ChangedB, infer NamesB]]
					? Operator extends ConstOperator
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
	List extends ['...', unknown, unknown] ? [List, 0]
		: List extends [infer First, ...infer Rest]
			? Split<First, Boxes, Consts> extends [infer Changed1, infer Names1]
				? Names1 extends unknown[] ? SplitList<Rest, Boxes, Consts, [...Changed, Changed1], Merge<Names, Names1>> : [[...Changed, First, ...Rest], 0]
				: never
			: [Changed, Names];
