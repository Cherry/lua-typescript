/** SQL queries that know the type of their rows, and find their own mistakes. The parser is the Lua program. */
import type { Eval } from '../src/index.ts';

type Analyze<Schema extends string, Query extends string> = Eval<`
	local letters = "abcdefghijklmnopqrstuvwxyz_0123456789"

	-- words, and symbols of one character
	local function tokenize(text)
		local tokens, word, quoted = {}, "", false
		for i = 1, #text do
			local char = text:sub(i, i)
			if char == "'" then
				quoted = not quoted
				if not quoted then table.insert(tokens, "'") end
			elseif not quoted then
				if letters:find(char:lower(), 1, true) then
					word = word .. char
				else
					if word ~= "" then table.insert(tokens, word) end
					word = ""
					if not (" \\n\\t"):find(char, 1, true) then table.insert(tokens, char) end
				end
			end
		end
		if word ~= "" then table.insert(tokens, word) end
		return tokens
	end

	local function readSchema(text)
		local tables, tokens, i = {}, tokenize(text), 1
		while tokens[i] do
			-- create table name (column type not null, ...)
			local columns = {}
			tables[tokens[i + 2]] = columns
			i = i + 3
			repeat
				local column = { name = tokens[i + 1], type = tokens[i + 2], nullable = true }
				i = i + 3
				while tokens[i] ~= "," and tokens[i] ~= ")" do
					if tokens[i] == "not" or tokens[i] == "primary" then column.nullable = false end
					i = i + 1
				end
				table.insert(columns, column)
			until tokens[i] == ")"
			i = i + 1
		end
		return tables
	end

	local schema, query = ...
	local tables, tokens = readSchema(schema), tokenize(query)
	local keywords = { join = true, left = true, on = true, where = true, order = true, group = true, limit = true, ["and"] = true, ["or"] = true, by = true, asc = true, desc = true, is = true, ["not"] = true, null = true, like = true, ["in"] = true }

	if tokens[1] ~= "select" then error("a query starts with select", 0) end
	local from = 1
	while tokens[from] ~= "from" do
		from = from + 1
		if not tokens[from] then error("there is no from", 0) end
	end

	-- the tables of the query, by the names it gives them
	local sources = {}
	local function addSource(i, optional)
		local name, alias = tokens[i], tokens[i + 1]
		if not tables[name] then error("there is no table " .. tostring(name), 0) end
		if not alias or keywords[alias] or not letters:find(alias:sub(1, 1), 1, true) then alias = name end
		table.insert(sources, { alias = alias, columns = tables[name], optional = optional })
	end
	addSource(from + 1, false)
	for i = from, #tokens do
		if tokens[i] == "join" then addSource(i + 1, tokens[i - 1] == "left") end
	end

	local function find(alias, name)
		local found, source
		for _, candidate in ipairs(sources) do
			if not alias or candidate.alias == alias then
				for _, column in ipairs(candidate.columns) do
					if column.name == name then
						if found then error("column " .. name .. " is in more than one table", 0) end
						found, source = column, candidate
					end
				end
			end
		end
		if not found then error("there is no column " .. (alias and alias .. "." or "") .. name, 0) end
		return found, source
	end

	local row = {}
	local function select(column, source, name)
		row[name] = column.type .. ((column.nullable or source.optional) and "?" or "")
	end

	local i = 2
	while i < from do
		if tokens[i] == "*" then
			for _, source in ipairs(sources) do
				for _, column in ipairs(source.columns) do select(column, source, column.name) end
			end
			i = i + 1
		elseif tokens[i] == "count" then
			-- count ( * ) as name
			local name = "count"
			i = i + 4
			if tokens[i] == "as" then name, i = tokens[i + 1], i + 2 end
			row[name] = "integer"
		else
			local alias, name = nil, tokens[i]
			if tokens[i + 1] == "." then alias, name, i = name, tokens[i + 2], i + 2 end
			local column, source = find(alias, name)
			i = i + 1
			if tokens[i] == "as" then name, i = tokens[i + 1], i + 2 end
			select(column, source, name)
		end
		if i < from and tokens[i] ~= "," then error("a comma is missing before " .. tokens[i], 0) end
		i = i + 1
	end

	-- columns in the conditions have to exist too, and each ? takes the type of the column it is compared with
	local parameters, last = {}, nil
	for i = from + 1, #tokens do
		local token, before = tokens[i], tokens[i - 1]
		if token == "?" then
			if not last then error("? has nothing to be compared with", 0) end
			table.insert(parameters, last.type)
		elseif tokens[i + 1] == "." then
			last = find(token, tokens[i + 2])
		elseif (before == "where" or before == "and" or before == "or" or before == "by" or before == "on") and not keywords[token] then
			last = find(nil, token)
		end
	end
	return { row = row, parameters = parameters }
`, [Schema, Query]>;

interface Types { integer: number; text: string; boolean: boolean; }
type ColumnType<Name> = Name extends `${infer Type}?` ? ColumnType<Type> | null : Name extends keyof Types ? Types[Name] : unknown;

/** The rows that a query gives, or what is wrong with it. */
export type Rows<Schema extends string, Query extends string> =
	Analyze<Schema, Query> extends infer Result
		? Result extends { row: infer Row; } ? { [Name in keyof Row]: ColumnType<Row[Name]> }[] : Result extends { error: infer Message; } ? Message : unknown
		: never;

type Parameters<Schema extends string, Query extends string> =
	Analyze<Schema, Query> extends { parameters: infer Names extends unknown[]; } ? { [Position in keyof Names]: ColumnType<Names[Position]> } : unknown[];

export interface Database<Schema extends string> {
	query: <Query extends string>(
		query: Rows<Schema, Query> extends infer Problem extends string ? Problem : Query,
		...parameters: Parameters<Schema, Query>
	) => Rows<Schema, Query>;
}

export type Blog = `
	create table users (id integer primary key, name text not null, bio text)
	create table posts (id integer primary key, author integer not null, title text not null, published boolean not null)
`;
declare const database: Database<Blog>;

export const posts = database.query(
	'select posts.id, title, users.name as author, bio from posts join users on users.id = posts.author where published = ? and users.name like ?',
	true,
	'A%',
);
export const first: { id: number; title: string; author: string; bio: string | null; } | undefined = posts[0];

// @ts-expect-error "there is no column titel"
database.query('select titel from posts');
// @ts-expect-error users.id is a number
database.query('select name from users where id = ?', 'one');
