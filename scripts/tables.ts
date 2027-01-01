/** Writes src/tables.ts, the arithmetic on single digits that everything else is built from. */
import { writeFileSync } from 'node:fs';
import path from 'node:path';

// n, t and f are missing so that no number looks like nil, true or false
const digits = [
	...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdeghijklmopqrsuvwxyz',
	...'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßàáâãäåæçèéê',
].slice(0, 100);

/** Writes a number that is not negative in base 100, lowest digit first. */
function encode(value: number): string {
	const rest = Math.floor(value / 100);
	return `${digits[value % 100]}${rest > 0 ? encode(rest) : ''}`;
}

function encodeBig(value: bigint): string {
	const rest = value / 100n;
	return `${digits[Number(value % 100n)]}${rest > 0n ? encodeBig(rest) : ''}`;
}

/** The exact value of a number that is not negative, the way that src/floats.ts writes them. */
function encodeFloat(value: number): string {
	let mantissa = value;
	let exponent = 0;
	while (mantissa % 1 !== 0) {
		mantissa *= 2;
		exponent--;
	}
	return `.${encodeBig(BigInt(mantissa))}_${exponent < 0 ? '-' : ''}${encode(Math.abs(exponent))}`;
}

const one = 100n ** 20n;

/** The sum of 1/x + 1/(3 x^3) + 1/(5 x^5) and so on, or the arctangent of 1/x when `sign` is -1. */
function series(inverse: bigint, sign: bigint): bigint {
	const scale = 10n ** 10n; // more digits than are left at the end
	let power = one * scale / inverse;
	let total = 0n;
	for (let divisor = 1n; power !== 0n; divisor += 2n) {
		total += power / divisor;
		power = sign * power / (inverse * inverse);
	}
	return total / scale;
}

const ln2 = series(3n, 1n) * 2n;
const quarterPi = (series(5n, -1n) * 4n) - series(239n, -1n);

const fixed = {
	ln2: encodeBig(ln2),
	halfLn2: encodeBig(ln2 / 2n),
	ln10: encodeBig((ln2 * 3n) + (series(9n, 1n) * 2n)),
	quarterPi: encodeBig(quarterPi),
	halfPi: encodeBig(quarterPi * 2n),
	threeQuarterPi: encodeBig(quarterPi * 3n),
	wholePi: encodeBig(quarterPi * 4n),
	atan2: encodeBig(series(2n, -1n)),
	atan4: encodeBig(series(4n, -1n)),
	third: encodeBig(one / 3n),
	half: encodeBig(one / 2n),
	quarter: encodeBig(one / 4n),
	eighth: encodeBig(one / 8n),
	pi: encodeFloat(Math.PI),
	degrees: encodeFloat(180 / Math.PI),
	radians: encodeFloat(Math.PI / 180),
};

const quote = (text: string): string => `'${text.replaceAll(/['\\]/g, String.raw`\$&`)}'`;

/** A row can be asked for any string, and gives `string` for the ones that are not in it. */
function literalRecord(entries: [key: string, value: string][]): string {
	return `{ [key: string]: string; ${entries.map(([key, value]) => `${key}: ${value}`).join('; ')} }`;
}

function record(entries: [key: string, value: string][]): string {
	return literalRecord(entries.map(([key, value]) => [quote(key), quote(value)]));
}

function row(value: (digit: number) => string | undefined): string {
	return record(digits.flatMap((digit, index) => {
		const result = value(index);
		return result === undefined ? [] : [[digit, result]];
	}));
}

function grid(value: (left: number, right: number) => string | undefined, size = digits.length): string {
	return `{\n\t[key: string]: { [key: string]: string };\n${digits.slice(0, size).map((digit, left) => `\t'${digit}': ${row(right => value(left, right))};`).join('\n')}\n}`;
}

/** One string for each second digit, with `|first:result` cells, because every program has to load every property. */
function lines(value: (left: number, right: number) => string | undefined): string {
	return row((right) => {
		let cells = '';
		for (const [left, digit] of digits.entries()) {
			const result = value(left, right);
			if (result !== undefined) {
				cells += `|${digit}:${result}`;
			}
		}
		return cells === '' ? undefined : `${cells}|`;
	});
}

/** The same, where no digit at all counts as zero, so that what is after the first digit of a number can be looked up too. */
function linesWithNothing(value: (left: number, right: number) => string, nothing: string): string {
	const all: [string, number][] = [['', 0], ...digits.entries().map(([index, digit]): [string, number] => [digit, index])];
	return record(all.map(([right, second]) => {
		const cells = all.map(([left, first]) => `${left}:${left === '' && right === '' ? nothing : value(first, second)}`);
		return [right, `|${cells.join('|')}|`];
	}));
}

const divide = (left: number, right: number): string => `${encode(Math.floor(left / right))}${encode(left % right)}`;

/** Bytes that are not ASCII are braille characters, which are 256 in a row and have no uppercase or lowercase. */
function byte(code: number): string {
	return String.fromCodePoint(code < 128 ? code : 0x28_00 + code);
}

/** Leaves out what an editor does not show, or shows as part of the character before it. */
function escape(char: string): string {
	if (/[\\']/.test(char)) {
		return `\\${char}`;
	}
	if (/[\p{C}\p{M}]|(?! )\p{Z}/u.test(char)) {
		// eslint-disable-next-line unicorn/prefer-code-point -- each escape is one half of a surrogate pair
		return Array.from({ length: char.length }, (_, index) => String.raw`\u${char.charCodeAt(index).toString(16).padStart(4, '0')}`).join('');
	}
	return char;
}

function sequenceLength(first: number): string {
	if (first < 0xC2 || first > 0xF4) {
		return '0';
	}
	if (first < 0xE0) {
		return '2';
	}
	return first < 0xF0 ? '3' : '4';
}

const characters = Array.from({ length: 256 }, (_, code) => {
	return { char: `'${escape(byte(code))}'`, digit: quote(encode(code)) };
});

type Range = [from: number, to: number];

const numerals: Range = [48, 57];
const uppercase: Range = [65, 90];
const lowercase: Range = [97, 122];

const classes: Record<string, Range[]> = {
	a: [uppercase, lowercase],
	c: [[0, 31], [127, 127]],
	d: [numerals],
	g: [[33, 126]],
	l: [lowercase],
	p: [[33, 47], [58, 64], [91, 96], [123, 126]],
	s: [[9, 13], [32, 32]],
	u: [uppercase],
	w: [numerals, uppercase, lowercase],
	x: [numerals, [65, 70], [97, 102]],
	z: [[0, 0]],
};

const continuations = Array.from({ length: 64 }, (_, index) => byte(index + 128));

/**
 * Rows of 64 characters, which have the same bytes in UTF-8 except for the last one. Those are in front and at the end,
 * and the last one is behind its character. The row of those last bytes themselves would be ambiguous, so it is not there.
 */
function unicode(ranges: Range[]): string {
	const rows: string[] = [];
	for (const [from, to] of ranges) {
		for (let start = from; start < to; start += 64) {
			const chars = Array.from({ length: 64 }, (_, index) => String.fromCodePoint(start + index));
			if (chars.every(char => /\p{Cn}/u.test(char)) || chars[0] === continuations[0]) {
				continue;
			}
			const lead = [...new TextEncoder().encode(chars[0])].slice(0, -1).map(code => byte(code)).join('');
			rows.push(String.raw`${lead}\ue000${chars.map((char, index) => `${escape(char)}${continuations[index]}`).join('')}\ue002${lead}\ue001`);
		}
	}
	return String.raw`'\ue001${rows.join('')}'`;
}

const file = `// Generated by scripts/tables.ts. Numbers are in base 100 and written lowest digit first, so 12 is 'C' and 100 is '01'.

export type Digit = ${digits.map(digit => quote(digit)).join(' | ')};

/** Every digit in order, which tells which of two is lower. */
export type Order = '${digits.map(digit => `<${digit}>`).join('')}';

export type NextDigit = ${row(digit => encode(digit + 1))};

export type NextSigned = ${record([
	...digits.map((digit, index): [string, string] => [digit, encode(index + 1)]),
	...digits.slice(1).map((digit, index): [string, string] => [`-${digit}`, index === 0 ? '0' : `-${digits[index]}`]),
])};

export type PreviousDigit = ${row(digit => (digit === 0 ? '-1' : encode(digit - 1)))};

/** What is missing to 100. */
export type Complement = ${row(digit => (digit === 0 ? undefined : encode(100 - digit)))};

export type ToDecimal = ${row(String)};

/** Digits after the highest one keep their zero. */
export type ToPaddedDecimal = ${row(digit => String(digit).padStart(2, '0'))};

export type HighTen = ${row(digit => String(Math.floor(digit / 10)))};

export type LowTen = ${row(digit => String(digit % 10))};

export type FromDecimal = ${record([
	...digits.map((digit, index): [string, string] => [String(index), digit]),
	...digits.slice(0, 10).map((digit, index): [string, string] => [`0${index}`, digit]),
])};

export type ToHexadecimal = ${record([...'0123456789abcdef'].map((char, index) => [encode(index), char]))};

export type FromHexadecimal = ${record([...'0123456789abcdef'].map((char, index) => [char, encode(index)]))};

export type Sum = ${linesWithNothing((left, right) => encode(left + right), '')};

/** What is left of a digit, by what is taken away from it. */
export type Difference = ${linesWithNothing((left, right) => (left < right ? `-${encode(right - left)}` : encode(left - right)), '0')};

export type Product = ${lines((left, right) => encode(left * right))};

/** The quotient and the remainder of a digit, by what it is divided by. */
export type Division = ${lines((left, right) => (right === 0 ? undefined : divide(left, right)))};

/** The same for a hundred times the first, only when it is lower. */
export type DivisionOfHundreds = ${lines((left, right) => (left === 0 || left >= right ? undefined : divide(left * 100, right)))};

/** Only for digits in base 16. */
export type BitAnd = ${grid((left, right) => (right < 16 ? encode(left & right) : undefined), 16)};

/** Every byte in order, for comparing strings. */
export type AllBytes = '${characters.map(({ char }) => char.slice(1, -1)).join('')}';


/** The other bytes. */
export type HighByte = ${characters.slice(128).map(({ char }) => char).join(' | ')};

/** The characters of \`%a\` and so on in a pattern. Everything that is not in them has the uppercase letter. */
export type Classes = ${literalRecord(Object.entries(classes).flatMap(([name, ranges]) => {
	const inside = characters.map(({ char }, code) => (ranges.some(([from, to]) => code >= from && code <= to) ? char.slice(1, -1) : ''));
	const outside = characters.map(({ char }, code) => (inside[code] === '' ? char.slice(1, -1) : ''));
	return [[quote(name), `'${inside.join('')}'`], [quote(name.toUpperCase()), `'${outside.join('')}'`]] as [string, string][];
}))};

/** The bytes of UTF-8 that are not the first one of a character. */
export type Continuations = '${continuations.join('')}';

/** The same from the last one to the first, and then what is in front of the first character in a row of the tables below. */
export type Backwards = '${continuations.toReversed().join('')}\\ue000';

/** How many bytes a character has when it starts with this one, or 0 when none do. */
export type SequenceLength = ${record(Array.from({ length: 128 }, (_, index) => [byte(index + 128), sequenceLength(index + 128)]))};

/** Characters in front of their last byte. These have a table of their own because looking in the long one takes milliseconds. */
export type CommonCharacters = ${unicode([[0x80, 0x8_00], [0x20_00, 0x2C_00], [0x1_F0_00, 0x1_FB_00]])};

/** The others, without those between U+E000 and U+F8FF and most of the rare ones from U+10000 on. */
export type OtherCharacters = ${unicode([[0x8_00, 0x20_00], [0x2C_00, 0xD8_00], [0xF9_00, 0x1_00_00], [0x1_D4_00, 0x1_D8_00]])};

export type PowerOfTwo = ${record(Array.from({ length: 128 }, (_, power) => [encode(power), encodeBig(2n ** BigInt(power))]))};

/** Multiples of 128. */
export type LargePowerOfTwo = ${record(Array.from({ length: 10 }, (_, power) => [encode(power), encodeBig(2n ** BigInt(power * 128))]))};

/** Multiples of 64. */
export type LargePowerOfFive = ${record(Array.from({ length: 19 }, (_, power) => [encode(power), encodeBig(5n ** BigInt(power * 64))]))};

export type PowerOfFive = ${record(Array.from({ length: 64 }, (_, power) => [encode(power), encodeBig(5n ** BigInt(power))]))};

/** How many times a digit can be halved before it is 1, rounded down. */
export type HalvingsOf = ${row(digit => (digit === 0 ? undefined : encode(Math.floor(Math.log2(digit)))))};

/** Constants for mathematics.ts, where 100^20 stands for 1. */
export interface Fixed {
${Object.entries(fixed).map(([name, value]) => `\t${name}: ${quote(value)};`).join('\n')}
}

/** Only for bytes that are characters of their own. */
export type AsciiCode = ${literalRecord(characters.slice(0, 128).map(({ char, digit }) => [char, digit]))};

export type CodeOf = ${literalRecord(characters.map(({ char, digit }) => [char, digit]))};

export type CharOf = ${literalRecord(characters.map(({ char, digit }) => [digit, char]))};
`;

writeFileSync(path.join(import.meta.dirname, '../src/tables.ts'), file);
