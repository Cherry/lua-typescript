/**
 * The parts of the library that are about the world outside of the program, which a type has none of. There is no clock,
 * so it is always the start of 1970, there are no files, and nothing comes in on `io.stdin`. The rest of what
 * `natives.ts` needs is here too.
 *
 * The three standard files are the values `$1`, `$2` and `$3`.
 */
import type { ToUnsigned } from './bits.ts';
import type { CheckOne } from './checked.ts';
import type { Text, TypeOf } from './evaluate.ts';
import type {
	BitLength,
	Make,
	SignOf,
	ToFloat,
	TwoToThe,
	WithoutSign,
} from './floats.ts';
import type {
	Add,
	Compare,
	DivideNatural,
	Increment,
	Modulo,
	Multiply,
	Negate,
	Subtract,
	SubtractOne,
	TrimZeros,
} from './integers.ts';
import type { BadArgument } from './library.ts';
import type { ReadHeap, WriteHeap } from './memory.ts';
import type { MetatableCell, ReadMetatable } from './metamethods.ts';

export type SystemName =
	| 'os.time' | 'os.clock' | 'os.getenv' | 'os.remove' | 'os.rename' | 'os.execute' | 'os.difftime' | 'os.setlocale' | 'os.tmpname'
	| 'io.read' | 'io.open' | 'io.lines' | 'io.close' | 'io.type' | 'io.input' | 'io.output' | 'io.popen' | 'io.tmpfile' | 'io.flush'
	| 'file.write' | 'file.read' | 'file.lines' | 'file.close' | 'file.flush' | 'file.seek' | 'file.setvbuf' | 'file.nothing'
	| 'math.random' | 'math.randomseed' | 'math.ldexp' | 'math.frexp' | 'collectgarbage' | 'warn' | 'loadfile' | 'dofile' | 'package.loadlib' | 'string.dump'
	| 'debug.getmetatable' | 'debug.setmetatable' | 'debug.gethook' | 'debug.sethook' | 'debug.getregistry' | 'debug.getuservalue' | 'debug.debug'
	| 'native.check' | 'native.bits' | 'native.float';

/** Calls one of them with arguments that went through `Checked`. Gives its results, the new heap and what it printed, or an error. */
export type CallSystem<Name, Values, Heap extends string> =
	Name extends '' ? never
		: (Name extends `os.${string}` ? CallOs<Name, Values>
			: Name extends `io.${string}` ? CallIo<Name, Values>
			: Name extends `file.${string}` ? CallFile<Name, Values>
			: Name extends 'math.random' ? Random<Values, Heap>
			: Name extends 'math.randomseed' ? Seeded<Values, Heap>
			: Name extends 'collectgarbage' ? CollectGarbage<Values, Heap>
			: Name extends `debug.${string}` ? CallDebug<Name, Values, Heap>
			: Name extends 'string.dump'
				? Values extends [infer Function, unknown]
					? Heap extends `${string}⟨${Function & string}⟩#${infer Label}@${string}⟨${string}` ? [`"\u{1B}Lua${Label}`] : '!unable to dump given function' : never
				: Name extends 'loadfile' | 'dofile'
					? Values extends [`"${infer File}`, ...unknown[]]
						? `cannot open ${File}: No such file or directory` extends infer Message extends string ? Name extends 'dofile' ? `!¦"${Message}` : ['nil', `"${Message}`] : never
						: Name extends 'dofile' ? [] : [':file.nothing']
					: Name extends 'warn' | 'package.loadlib' ? Name extends 'warn' ? [] : ['nil', '"dynamic libraries not enabled; check your Lua installation', '"absent']
					: CallNumbers<Name, Values>) extends infer Called
			? Called extends { heap: infer Changed; results: infer Results; } ? [Results, Changed, '']
				: Called extends { printed: infer Printed; results: infer Results; } ? [Results, Heap, Printed]
				: Called extends string ? Called : [Called, Heap, '']
			: never;

type NoFile<Name extends string> = ['nil', `"${Name}: No such file or directory`, '2'];

type CallOs<Name, Values> =
	Name extends 'os.time' ? ['0']
		: Name extends 'os.clock' ? ['.0_0']
		: Name extends 'os.difftime' ? Values extends [infer A, infer B] ? [Make<'', '0', '0'>] extends infer Zero ? A extends B ? Zero : [DifferenceInSeconds<A, B>] : never : never
		: Name extends 'os.execute' ? Values extends ['nil'] ? ['false'] : ['nil', '"exit', '1']
		: Name extends 'os.setlocale'
			? Values extends [infer Locale, infer Category]
				? Category extends 'nil' | `"${'all' | 'collate' | 'ctype' | 'monetary' | 'numeric' | 'time'}` ? Locale extends 'nil' | `"${'' | 'C' | 'POSIX'}` ? ['"C'] : ['nil']
					: Category extends `"${infer Given}` ? `!bad argument #2 to 'os.setlocale' (invalid option '${Given}')` : never
				: never
			: Name extends 'os.tmpname' ? '!unable to generate a unique filename'
			: Name extends 'os.getenv' ? ['nil']
			: Values extends [`"${infer File}`, ...unknown[]] ? NoFile<File> : never;

type DifferenceInSeconds<A, B> = A extends '' ? never : Subtract<A, B> extends infer Seconds ? Seconds extends `-${infer Digits}` ? Make<'-', Digits, '0'> : Make<'', Seconds, '0'> : never;

// ---------------------------------------------------------------------------------------------------------------------
// Files

type CallIo<Name, Values> =
	Name extends 'io.read' ? Reads<Name, Values>
		: Name extends 'io.type' ? [Values extends [`$${string}`] ? '"file' : 'nil']
		: Name extends 'io.flush' ? ['true']
		: Name extends 'io.close' ? ['nil', '"cannot close standard file']
		: Name extends 'io.popen' ? '!\'popen\' not supported'
		: Name extends 'io.tmpfile' ? ['nil', '"Read-only file system', 'U']
		: Name extends 'io.open'
			? Values extends [`"${infer File}`, infer Mode]
				? Mode extends 'nil' | `"${'r' | 'r+' | 'rb' | 'r+b'}` ? NoFile<File>
					: Mode extends `"${'w' | 'a'}${'' | '+' | 'b' | '+b'}` ? ['nil', `"${File}: Read-only file system`, 'U']
					: '!bad argument #2 to \'io.open\' (invalid mode)'
				: never
			: Values extends [infer File, ...unknown[]]
				? File extends `"${infer Path}` ? `!cannot open file '${Path}' (No such file or directory)`
					: Name extends 'io.lines' ? [':file.nothing', 'nil', 'nil', 'nil'] : [File extends 'nil' ? Name extends 'io.input' ? '$1' : '$2' : File]
				: never;

type CallFile<Name, Values> =
	Name extends 'file.nothing' ? ['nil']
		: Values extends [infer File, ...infer Rest]
			? Name extends 'file.write' ? { printed: File extends '$2' ? Joined<Rest> : ''; results: [File]; }
				: Name extends 'file.read' ? File extends '$1' ? Reads<Name, Rest, [0, 0]> : ['nil', '"Bad file descriptor', '9']
				: Name extends 'file.lines' ? [':file.nothing']
				: Name extends 'file.close' ? ['nil', '"cannot close standard file']
				: Name extends 'file.seek' ? ['nil', '"Illegal seek', 'T']
				: ['true']
			: never;

type Joined<Values, Result extends string = ''> = Values extends [`"${infer Content}`, ...infer Rest] ? Joined<Rest, `${Result}${Content}`> : Result;

/** At the end of a file there is nothing to read, except for all of it. */
type Reads<Name, Formats, Position extends unknown[] = [0], Results extends unknown[] = []> =
	Formats extends [infer Format, ...infer Rest]
		? Format extends `"${'' | '*'}a${string}` ? Reads<Name, Rest, [...Position, 0], [...Results, '"']>
			: Format extends `"${'' | '*'}${'n' | 'l' | 'L'}${string}` ? [...Results, 'nil']
			: TypeOf<Format> extends 'number' ? [...Results, 'nil']
			: `!bad argument #${Position['length'] & number} to '${Name & string}' (invalid format)`
		: Results extends [] ? ['nil'] : Results;

// ---------------------------------------------------------------------------------------------------------------------
// Random numbers

/** The next one is 3141592621 times the last one plus 1, without the digits above 10^10. The highest digits are the most random ones. */
type NextSeed<Seed> = Seed extends '' ? never : Increment<Multiply<Seed, 'LQÀgV'>> extends `${infer A}${infer B}${infer C}${infer D}${infer E}${string}` ? TrimZeros<`${A}${B}${C}${D}${E}`> : '1';

type SeedOf<Heap> = Heap extends '' ? never : ReadHeap<Heap, 'seed'> extends infer Seed ? NextSeed<Seed extends 'nil' ? 'SISIR' : Seed> : never;

/** Where the seed is between 0 and 10^10, but between 0 and `Range`. */
type Scaled<Seed, Range> = Seed extends '' ? never : Multiply<Seed, Range> extends `${string}${string}${string}${string}${string}${infer High}` ? High extends '' ? '0' : High : '0';

type Random<Values, Heap extends string> =
	Heap extends '' ? never
		: SeedOf<Heap> extends infer Seed extends string
			? (Values extends [] ? Make<'', Scaled<Seed, TwoToThe<'u'>>, '-u'>
				: Values extends ['0'] ? Subtract<Scaled<Seed, 'GGw9b7jÈjI'>, '8zÒvÉ3ÍXM9'>
				: Values extends [infer Most] ? Between<Seed, '1', Most>
				: Values extends [infer Least, infer Most] ? Between<Seed, Least, Most>
				: '!wrong number of arguments') extends infer Result
				? Result extends `!${string}` ? Result : { heap: WriteHeap<Heap, 'seed', Seed>; results: [Result]; }
				: never
			: never;

type Between<Seed, Least, Most> =
	Compare<Least, Most> extends '>' ? '!bad argument #1 to \'math.random\' (interval is empty)' : Add<Least, Scaled<Seed, Increment<Subtract<Most, Least>>>>;

type Seeded<Values, Heap extends string> =
	Values extends [infer Seed, infer Second]
		? (Seed extends 'nil' ? '0' : Seed) extends infer First
			? Modulo<First, '000001'> extends infer State extends string ? { heap: WriteHeap<Heap, 'seed', State>; results: [First, Second extends 'nil' ? '0' : Second]; } : never
			: never
		: never;

// ---------------------------------------------------------------------------------------------------------------------
// The rest

/** Nothing is ever thrown away, and `count` gives how many things the program has made. */
type CollectGarbage<Values, Heap extends string> =
	Values extends [infer Option, ...infer Rest]
		? Option extends 'nil' | `"${'collect' | 'stop' | 'restart'}` ? ['0']
			: Option extends '"count' ? Heap extends `${infer Count}⟨${string}` ? [Make<'', Count, '0'>] : never
			: Option extends '"step' ? ['false']
			: Option extends '"isrunning' ? ['true']
			: Option extends `"${infer Mode extends 'generational' | 'incremental'}`
				? { heap: WriteHeap<Heap, 'collector', Mode>; results: [ReadHeap<Heap, 'collector'> extends infer Last ? Last extends 'nil' ? '"incremental' : `"${Last & string}` : never]; }
				: Option extends '"param' ? Rest extends [`"${'pause' | 'minormul' | 'majorminor' | 'minormajor' | 'stepmul' | 'stepsize'}`, ...unknown[]] ? ['02'] : '!bad argument #2 to \'collectgarbage\' (invalid option)'
				: Option extends `"${infer Given}` ? `!bad argument #1 to 'collectgarbage' (invalid option '${Given}')` : never
		: never;

type CallDebug<Name, Values, Heap extends string> =
	Name extends 'debug.getmetatable' ? Values extends [infer Value] ? [ReadMetatable<Value, Heap>] : never
		: Name extends 'debug.setmetatable'
			? Values extends [infer Value, infer Metatable extends string]
				? Metatable extends 'nil' | `{${string}` ? { heap: WriteHeap<Heap, MetatableCell<Value>, Metatable>; results: [Value]; } : BadArgument<Name, 2, 'nil or table', Metatable>
				: never
			: Name extends 'debug.getregistry' ? ['{loaded']
			: Name extends 'debug.gethook' | 'debug.getuservalue' ? ['nil'] : [];

type CallNumbers<Name, Values> =
	Name extends 'native.check'
		? Values extends [`"${infer Function}`, infer Position, `"${infer Kind}`, infer Value] ? CheckOne<Function, Text<Position>, Value, Kind> extends infer Good ? Good extends `!${infer Message}` ? `!^^${Message}` : [Good] : never : never
		: Name extends 'native.bits' ? Values extends [infer Value, infer Size extends keyof Layouts] ? [ToBits<ToFloat<Value>, Layouts[Size]>] : never
		: Name extends 'native.float' ? Values extends [infer Bits, infer Size extends keyof Layouts] ? [FromBits<ToUnsigned<Bits>, Layouts[Size]>] : never
		: Name extends 'math.ldexp' ? Values extends [infer Value, infer Power] ? ToFloat<Value> extends infer F ? F extends `.${infer N}_${infer Exponent}` ? [Make<SignOf<F>, N extends `-${infer Digits}` ? Digits : N, Add<Exponent, Power>>] : [F] : never : never
		: ToFloat<Values[0 & keyof Values]> extends infer F
			? WithoutSign<F> extends `.${infer N}_${infer Exponent}`
				? N extends '0' ? [F, '0'] : BitLength<N> extends infer Bits ? [Make<SignOf<F>, N, Negate<Bits>>, Add<Exponent, Bits>] : never
				: [F, '0']
			: never;

/** For the sizes of floats in bytes: the bits after the first one, what is added to exponents, the exponent that is too large and the sign. */
interface Layouts {
	'4': ['N', 'R1', 'w2', 'oaomL'];
	'8': ['s', 'NA', 'mK', '8zÒvÉ3ÍXM9'];
}

type ToBits<F, Layout> =
	Layout extends [infer Digits, infer Bias, infer Most, infer Sign]
		? Add<
			F extends `.-${string}` | '.nan' ? F extends '.-nan' ? '0' : Sign : '0',
			WithoutSign<F> extends `.${infer N}_${infer Exponent}`
				? N extends '0' ? '0'
					: Add<Add<Exponent, SubtractOne<BitLength<N>>>, Bias> extends infer Biased
						? Compare<Biased, Most> extends '<'
							? Biased extends '0' | `-${string}` ? Shifted<N, Add<Exponent, Add<SubtractOne<Bias>, Digits>>>
								: Add<Multiply<SubtractOne<Biased>, TwoToThe<Digits>>, Shifted<N, Subtract<Increment<Digits>, BitLength<N>>>>
							: Multiply<Most, TwoToThe<Digits>>
						: never
				: Add<Multiply<Most, TwoToThe<Digits>>, F extends `${string}nan` ? TwoToThe<SubtractOne<Digits>> : '0'>
		>
		: never;

/** N * 2^By, where halfway goes to the even one. */
type Shifted<N, By> =
	By extends `-${infer Off}`
		? DivideNatural<N, TwoToThe<Off>> extends [infer Kept, infer Left]
			? Compare<Left, TwoToThe<SubtractOne<Off>>> extends infer Side ? Side extends '>' ? Increment<Kept> : Side extends '=' ? Add<Kept, Modulo<Kept, '2'>> : Kept : never
			: never
		: Multiply<N, TwoToThe<By>>;

type FromBits<Bits, Layout> =
	Layout extends [infer Digits, infer Bias, infer Most, infer Sign]
		? DivideNatural<Bits, Sign> extends [infer IsNegative, infer Rest]
			? DivideNatural<Rest, TwoToThe<Digits>> extends [infer Biased, infer Fraction]
				? (IsNegative extends '1' ? '-' : '') extends infer Minus extends string
					? Biased extends Most ? Fraction extends '0' ? `.${Minus}inf` : IsNegative extends '1' ? '.nan' : '.-nan'
						: Biased extends '0' ? Make<Minus, Fraction, Negate<Add<SubtractOne<Bias>, Digits>>>
						: Make<Minus, Add<Fraction, TwoToThe<Digits>>, Subtract<Biased, Add<Bias, Digits>>>
					: never
				: never
			: never
		: never;
