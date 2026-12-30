/**
 * What real Lua calls the values in its error messages, such as `local 'x'` or `field 'y'`. All of this is only worked
 * out after something failed, so programs without errors do not pay for it.
 */
import type { Evaluate, Less, TypeOf } from './evaluate.ts';
import type { ToInteger } from './floats.ts';
import type { FromText, SubtractOne, ToText } from './integers.ts';
import type { Events, HandlerOf } from './metamethods.ts';

type Operator = keyof Events | '.' | 'and' | 'or' | 'not' | 'only' | 'memo' | 'pure' | 'item' | 'box' | 'sq';

/**
 * The innermost part that fails of an expression, or of any lists of them, and 0 when nothing does. It is the first one
 * that Lua would get to, since everything before it has a value.
 */
export type Failing<Expression, Variables, Heap> =
	Expression extends string ? Evaluate<Expression, Variables, Heap> extends `!${string}` ? Expression : 0
		: Expression extends ['...', infer List, unknown] ? Failing<List, Variables, Heap>
		: Expression extends [infer Kind extends Operator, infer A, infer B, ...unknown[]]
			? Evaluate<Expression, Variables, Heap> extends `!${string}`
				? Kind extends 'box' ? Expression
					: Failing<Kind extends 'pure' ? B : [A, B], Variables, Heap> extends infer Found ? Found extends 0 ? Expression : Found : never
				: 0
			: Expression extends [infer First, ...infer Rest]
				? Failing<First, Variables, Heap> extends infer Found ? Found extends 0 ? Failing<Rest, Variables, Heap> : Found : never
				: 0;

/** The parts of an instruction that can be expressions. */
export type FailingIn<Code, Variables, Heap> =
	Code extends ['if ret', infer Ret, infer Cond, unknown, unknown, unknown] ? Failing<[Cond, Ret], Variables, Heap>
		: Code extends [unknown, infer Key, infer A, unknown, infer B, unknown] ? Failing<[Key, A, B], Variables, Heap> : 0;

/** The type of a value, or the name that its metatable has for it. */
type NamedType<Value, Heap> =
	Value extends `$${string}` ? 'FILE*'
		: Value extends `{${string}` ? HandlerOf<Value, '__name', Heap> extends `"${infer Name}` ? Name : 'table'
		: TypeOf<Value>;

type KeyName<Key> =
	Key extends `"${infer Name}` ? Name
		: Key extends `${'‹' | '⟨' | '-' | '.'}${string}` | 'true' | 'false' | 'nil' ? '?'
		: Key extends string ? Less<Key, 'x2'> extends 'true' ? 'integer index' : '?'
		: '?';

/** Variables have something after their name to tell them apart from others with the same one. */
type Plain<Name extends string> = Name extends `${infer Start}${'.' | '#' | '\''}${string}` ? Plain<Start> : Name;

type ShortName<Name extends string> = Name extends `${string}.${infer Short}` ? Short : Name;

interface Files { '$1': 'stdin'; '$2': 'stdout'; '$3': 'stderr'; }

/** Where a value came from, as `[kind, name]`, or 0 for the result of a call or an operator. Copies have that in their own name. */
type OriginOf<Expression, Variables> =
	Expression extends ['box', infer Var, unknown] ? OriginOf<Var, Variables>
		: Expression extends `‹%${string}=${infer Source}›`
			? Source extends `.${infer Name}` ? ['field', Name] : OriginOf<Source extends `:${string}` ? Source : `‹${Source}›`, Variables>
			: Expression extends `‹${infer Name}›`
			// what a function captured comes after the mark
				? Name extends `%${string}` ? 0 : [Variables extends `${infer Own}⟩¦${string}` ? Own extends `${string}${Expression}${string}` ? 'local' : 'upvalue' : 'local', Plain<Name>]
				: Expression extends `⟨{0."${infer Name}⟩` ? ['global', Name]
				: Expression extends `:${infer Name}` ? [Name extends `${string}.${string}` ? 'field' : 'global', ShortName<Name>]
				: Expression extends `{${infer Name}` ? ['global', Name]
				: Expression extends keyof Files ? ['field', Files[Expression]]
				: Expression extends `"${infer Content}` ? ['constant', Content]
				: Expression extends ['.', infer Table, infer Key] ? [Table extends '{0' | `‹_ENV${string}` ? 'global' : 'field', KeyName<Key>]
				: 0;

/** What the name of a copy has after its number, without the characters that separate things in memory. */
export type HintOf<Expression> =
	Expression extends `‹%${string}` ? ''
		: Expression extends `‹${infer Name}›` ? `=${Name}`
		: Expression extends `⟨{0."${infer Name}⟩` ? `=:${Name}`
		: Expression extends ['.', unknown, infer Key] ? `=.${KeyName<Key>}` : '';

type InBrackets<Origin> = Origin extends [infer Kind extends string, infer Name extends string] ? ` (${Kind} '${Name}')` : '';

/** What a call instruction calls. The position is the only thing that tells `t:f()` from `t.f(t)`. */
export type CalleeOrigin<Code, Variables> =
	Code extends ['each', ...unknown[]] ? ['for iterator', 'for iterator']
		: Code extends ['not callable', infer Origin, ...unknown[]] ? Origin
		: Code extends ['close', ...unknown[]] | ['', '', ...unknown[]] ? ['metamethod', 'close']
		: Code extends [unknown, unknown, infer Callee, infer Next, unknown, infer Position]
			? Next extends ['patch', unknown, unknown, unknown, [infer Kind, unknown, unknown], unknown]
				? Kind extends keyof Events ? Events[Kind] extends `__${infer Event}` ? ['metamethod', Event] : never : ['metamethod', 'index']
				: OriginOf<Callee, Variables> extends infer Origin
					? Origin extends ['field', infer Name] ? Position extends `:¦${string}` ? ['method', Name] : Origin : Origin
					: never
			: 0;

/** The call of a builtin that failed, or 0. There are no variables when it was already called. */
export type BuiltinCall<Code, Variables, Heap> =
	Code extends ['call' | 'tail call', unknown, infer Callee, unknown, unknown, unknown]
		? Variables extends '' ? Code
			: FailingIn<Code, Variables, Heap> extends infer Node
				? Node extends 0 ? Evaluate<Callee, Variables, Heap> extends `:${string}` ? Code : 0 : PureCall<Node, Code>
				: never
		: PureCall<FailingIn<Code, Variables, Heap>, Code>;

type PureCall<Node, Code> =
	[Node, Code] extends [['pure', infer Name extends string, infer Values], [unknown, unknown, unknown, unknown, unknown, infer Position]]
		? ['call', '', `:${Name}`, 0, Values, Position] : 0;

export type NotCallable<Callee, Code, Variables, Heap> =
	[NamedType<Callee, Heap>, InBrackets<CalleeOrigin<Code, Variables>>] extends [infer Type extends string, infer Origin extends string]
		? `!attempt to call a ${Type} value${Origin}` : never;

/** The operand that an operator could not use, or the table that something could not be stored in. */
type Culprit<Node, Code, Variables, Heap> =
	Node extends [infer Kind, infer A, infer B]
		? Kind extends '.' | '#' | 'negate' | 'complement' | 'sq' ? A
			: Evaluate<A, Variables, Heap> extends infer Value extends string
				? Kind extends '..' ? TypeOf<Value> extends 'string' | 'number' ? B : A
					: TypeOf<Value> extends 'number'
						? [TypeOf<Evaluate<B, Variables, Heap>>, Value extends `.${string}` ? ToInteger<Value> : ''] extends ['number', 'nil'] ? A : B
						: A
				: never
		: Code extends ['index' | 'append', infer Table, ...unknown[]] ? Table : 0;

type Describe<Message, Culprit, Variables, Heap> =
	[Culprit extends 0 ? '' : Evaluate<Culprit, Variables, Heap>, InBrackets<OriginOf<Culprit, Variables>>] extends [infer Value, infer Origin extends string]
		? Message extends `!attempt to ${infer Action} a ${infer Type} value`
			// `__index` can lead to a value of another type
			? TypeOf<Value> extends Type ? NamedType<Value, Heap> extends infer Name extends string ? `!attempt to ${Action} a ${Name} value${Origin}` : never : Message
			: `!number${Origin} has no integer representation`
		: never;

type DescribeOrder<Message, Node, Variables, Heap> =
	Node extends [unknown, infer A, infer B]
		? [NamedType<Evaluate<A, Variables, Heap>, Heap>, NamedType<Evaluate<B, Variables, Heap>, Heap>] extends [infer NameA extends string, infer NameB extends string]
			? NameA extends NameB ? `!attempt to compare two ${NameA} values` : `!attempt to compare ${NameA} with ${NameB}`
			: never
		: Message;

/** An error message with everything in it that depends on the code and on the memory. */
export type Explain<Message, Code, Variables, Heap> =
	// the variables of a call, one of which is an error
	Message extends `‹${string}›!${infer Text}¦${string}` ? Explain<`!${Text}`, Code, Variables, Heap>
		: Message extends `!attempt to compare ${string}` ? DescribeOrder<Message, FailingIn<Code, Variables, Heap>, Variables, Heap>
		: Message extends `!attempt to ${string} a ${string} value` | '!number has no integer representation'
			? Describe<Message, Culprit<FailingIn<Code, Variables, Heap>, Code, Variables, Heap>, Variables, Heap>
			: Message extends `!${infer Start}, got ⟨${infer Value}⟩)`
				? NamedType<Value, Heap> extends infer Type extends string ? Explain<`!${Start}, got ${Type})`, Code, Variables, Heap> : never
				: Message extends `!bad argument #${infer Position} to '${infer Name}' (${infer Reason}`
				// there are no variables when a function was called already, and then its arguments were fine
					? (Variables extends '' ? 0 : FailingIn<Code, Variables, Heap>) extends ['pure', infer Called extends string, unknown, ...infer Method]
						? Method extends [1]
							? ToText<SubtractOne<FromText<Position>>> extends infer Before extends string
								? Before extends '0' ? `!calling '${ShortName<Called>}' on bad self` : `!bad argument #${Before} to '${ShortName<Called>}' (${Reason}`
								: never
							: `!bad argument #${Position} to '${ShortName<Called>}' (${Reason}`
						: `!${ArgumentError<Position, Name, Reason, Code>}`
					: Message;

/** Lua uses the name that the program called a function by, and does not count the object of a method. */
export type ArgumentError<Position extends string, Name extends string, Reason extends string, Code> =
	CalleeOrigin<Code, ''> extends [infer Kind, infer Called extends string]
		? Kind extends 'method'
			? ToText<SubtractOne<FromText<Position>>> extends infer Before extends string
				? Before extends '0' ? `calling '${Called}' on bad self` : `bad argument #${Before} to '${Called}' (${Reason}` : never
			: `bad argument #${Position} to '${Called}' (${Reason}`
		: `bad argument #${Position} to '${Name extends `file.${string}` ? '?' : Name}' (${Reason}`;
