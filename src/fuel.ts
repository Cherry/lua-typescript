/**
 * How many more steps a loop of tail calls can take, since the compiler stops them after 1,000. It is nested, not a
 * flat tuple, because taking one off that costs as much as it is long.
 */
export interface Fuel { n: Fuel; }

/** There is always some left in here, for steps that take more than one. */
export interface Empty { n: Empty; empty: true; }

type Ten<T> = { n: { n: { n: { n: { n: { n: { n: { n: { n: { n: T; }; }; }; }; }; }; }; }; }; };
type Hundred<T> = Ten<Ten<Ten<Ten<Ten<Ten<Ten<Ten<Ten<Ten<T>>>>>>>>>>;

export type SmallTank = Hundred<Empty>;
export type FullTank = Hundred<Hundred<Hundred<Hundred<Hundred<Hundred<Hundred<Hundred<Hundred<Empty>>>>>>>>>;

/** For loops that take two tail calls for each step. */
export type HalfTank = Hundred<Hundred<Hundred<Hundred<Ten<Ten<Ten<Ten<Ten<Empty>>>>>>>>>;
