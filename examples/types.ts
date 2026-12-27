/** Types that are written in Lua, for everyone who finds conditional types hard to read. */
import type { Eval } from '../src/index.ts';

/** The parameters in the path of a route. */
type Params<Path extends string> = Eval<`
	local path, params = ..., {}
	path = ...
	local from = path:find(":", 1, true)
	while from do
		local to = path:find("/", from, true) or #path + 1
		params[path:sub(from + 1, to - 1)] = "string"
		from = path:find(":", to, true)
	end
	return params
`, [Path]>;

declare function get<Path extends string>(path: Path, handler: (params: { [Name in keyof Params<Path>]: string }) => string): void;

get('/teams/:team/members/:member', ({ team, member }) => `${member} of ${team}`);
// @ts-expect-error there is no such parameter
get('/teams/:team', ({ tema }) => String(tema));

/** Card numbers have a check digit, so the type checker can find typing mistakes in them. */
type IsCardNumber<Digits extends string> = Eval<`
	local digits = ...
	local sum, double = 0, false
	for i = #digits, 1, -1 do
		local digit = tonumber(digits:sub(i, i))
		if digit then
			if double then digit = digit * 2 end
			if digit > 9 then digit = digit - 9 end
			sum = sum + digit
			double = not double
		end
	end
	return sum > 0 and sum % 10 == 0
`, [Digits]>;

declare function pay<Digits extends string>(card: IsCardNumber<Digits> extends true ? Digits : 'This is not a card number'): void;

pay('4242 4242 4242 4242');
// @ts-expect-error two digits are swapped
pay('4242 4242 4242 2442');

/** A tuple in order. */
type Sorted<Values extends (number | string)[]> = Eval<`
	local values = ...
	table.sort(values)
	return values
`, [Values]>;

export const sorted: Sorted<[31, 4, 15, 9, 26, 5]> = [4, 5, 9, 15, 26, 31];

/** The names of a table's columns and their types, from one string. */
type Columns<Schema extends string> = Eval<`
	local schema, columns = ... .. ",", {}
	local from = 1
	while from <= #schema do
		local space = schema:find(" ", from, true)
		local comma = schema:find(",", from, true)
		columns[schema:sub(from, space - 1)] = schema:sub(space + 1, comma - 1)
		from = comma + 2
	end
	return columns
`, [Schema]>;

interface ColumnTypes { text: string; integer: number; boolean: boolean; }
type Row<Schema extends string> = { [Name in keyof Columns<Schema>]: ColumnTypes[Columns<Schema>[Name] & keyof ColumnTypes] };

export const user: Row<'id integer, name text, admin boolean'> = { id: 1, name: 'Ada', admin: true };
