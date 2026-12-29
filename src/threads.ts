/**
 * Coroutines, as a list of `[id, state, rest]`. The state is `['start', function]`, `['suspended', calls]`, 'running', 'dead'
 * or `['failed', [error, calls]]`. It has the calls to return to, which are not text, so it cannot be on the heap.
 */
export type FindThread<Threads, Id> =
	Threads extends [infer Other, infer State, infer Rest] ? Other extends Id ? State : FindThread<Rest, Id> : 'dead';

export type SetThread<Threads, Id, State> =
	Threads extends [infer Other, infer Old, infer Rest] ? Other extends Id ? [Id, State, Rest] : [Other, Old, SetThread<Rest, Id, State>] : [];
