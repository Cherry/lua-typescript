/**
 * Parts of the library that call back into the program, go through metamethods or would be long as types are written in
 * Lua. Each is parsed as a chunk of its own when a program first calls it. `native` is only there for these, with
 * functions of `system.ts` and the ones in here that several of them use.
 */
import type { Tokens } from './lexer.ts';
import type { Parse } from './parser.ts';

export interface NativeSource {
	'table.sort': `local function sort(t, before)
		for i = 2, #t do
			local value = t[i]
			local j = i - 1
			if before then
				while j > 0 and before(value, t[j]) do t[j + 1] = t[j] j = j - 1 end
			else
				while j > 0 and value < t[j] do t[j + 1] = t[j] j = j - 1 end
			end
			t[j + 1] = value
		end
	end`;
	'table.move': `local function move(from, first, last, position, to)
		to = to or from
		if position > last or position <= first or from ~= to then
			for i = 0, last - first do to[position + i] = from[first + i] end
		else
			for i = last - first, 0, -1 do to[position + i] = from[first + i] end
		end
		return to
	end`;
	'string.gmatch': `local function gmatch(s, pattern, position)
		local last = 0
		position = position or 1
		if position < 0 then position = #s + position + 1 end
		if position < 1 then position = 1 end
		return function()
			local from, to = native.scan(s, pattern, position, last)
			if from then
				local start, before = position, last
				position, last = to, to
				return native.captures(s, pattern, start, before)
			end
		end
	end`;
	'string.gsub': `local function gsub(s, pattern, replacement, limit)
		local position, last, count, result = 1, 0, 0, ""
		while not limit or count < limit do
			local from, to, first = native.scan(s, pattern, position, last, true)
			if not from then break end
			count = count + 1
			local value
			if type(replacement) == "table" then
				value = replacement[first]
			else
				value = replacement(native.captures(s, pattern, position, last, true))
			end
			if not value then
				value = string.sub(s, from, to - 1)
			elseif type(value) ~= "string" and type(value) ~= "number" then
				native.fail("invalid replacement value (a " .. type(value) .. ")")
			end
			result = result .. string.sub(s, position, from - 1) .. value
			position, last = to, to
			if string.sub(pattern, 1, 1) == "^" then break end
		end
		return result .. string.sub(s, position), count
	end`;
	/** One option of a format, as its kind, its size and the padding in front of it, and then how the format goes on. */
	'native.option': `local function option(name, format, position, limit, little, total)
		local char = string.sub(format, position, position)
		position = position + 1
		local function number(default)
			local digits = string.match(format, "^%d+", position)
			if not digits then return default end
			position = position + #digits
			return tonumber(digits)
		end
		local function limited(default)
			local size = number(default)
			if size < 1 or size > 16 then native.fail("integral size (" .. size .. ") out of limits [1,16]") end
			return size
		end
		local kind, size, align = "none", 0, 1
		if char == "b" or char == "h" or char == "l" or char == "j" then
			kind, size = "signed", char == "b" and 1 or char == "h" and 2 or 8
		elseif char == "B" or char == "H" or char == "L" or char == "J" or char == "T" then
			kind, size = "unsigned", char == "B" and 1 or char == "H" and 2 or 8
		elseif char == "i" then kind, size = "signed", limited(4)
		elseif char == "I" then kind, size = "unsigned", limited(4)
		elseif char == "f" then kind, size = "float", 4
		elseif char == "d" or char == "n" then kind, size = "float", 8
		elseif char == "s" then kind, size = "string", limited(8)
		elseif char == "z" then kind = "zero"
		elseif char == "x" then kind, size = "padding", 1
		elseif char == "c" then
			kind, size = "fixed", number()
			if not size then native.fail("missing size for format option 'c'") end
		elseif char == "X" then
			local after, padding = "fixed"
			if position <= #format then after, align, padding, position = native.option(name, format, position, 16, little, 0) end
			if after == "fixed" or align == 0 then native.fail("bad argument #1 to 'string." .. name .. "' (invalid next option for option 'X')") end
		elseif char == "<" or char == "=" then little = true
		elseif char == ">" then little = false
		elseif char == "!" then limit = limited(8)
		elseif char ~= " " then native.fail("invalid format option '" .. char .. "'")
		end
		if size > 0 and kind ~= "fixed" then align = size end
		if align > limit then align = limit end
		if align & (align - 1) ~= 0 then native.fail("bad argument #1 to 'string." .. name .. "' (format asks for alignment not power of 2)") end
		return kind, size, -total % align, position, limit, little
	end`;
	'native.bytes': `local function bytes(value, size, little)
		local result = ""
		for i = 1, size do
			local byte = string.char(value % 256)
			if little then result = result .. byte else result = byte .. result end
			value = value // 256
		end
		return result
	end`;
	'string.pack': `local function pack(format, ...)
		local arguments, count, result = {...}, 1, ""
		local position, limit, little = 1, 1, true
		while position <= #format do
			local kind, size, padding
			kind, size, padding, position, limit, little = native.option("pack", format, position, limit, little, #result)
			result = result .. string.rep("\\0", padding)
			local function fail(message) native.fail("bad argument #" .. count .. " to 'string.pack' (" .. message .. ")") end
			local function argument(type)
				count = count + 1
				return native.check("string.pack", count, type, arguments[count - 1])
			end
			if kind == "signed" or kind == "unsigned" then
				local value = argument("i")
				if size < 8 then
					local most = 1 << size * 8
					if kind == "signed" and (value < -most // 2 or value >= most // 2) then fail("integer overflow") end
					if kind == "unsigned" and (value < 0 or value >= most) then fail("unsigned overflow") end
				end
				result = result .. native.bytes(value, size, little)
			elseif kind == "float" then
				result = result .. native.bytes(native.bits(argument("n"), size), size, little)
			elseif kind == "fixed" then
				local value = argument("s")
				if #value > size then fail("string longer than given size") end
				result = result .. value .. string.rep("\\0", size - #value)
			elseif kind == "string" then
				local value = argument("s")
				if size < 8 and #value >= 1 << size * 8 then fail("string length does not fit in given size") end
				result = result .. native.bytes(#value, size, little) .. value
			elseif kind == "zero" then
				local value = argument("s")
				if string.find(value, "\\0", 1, true) then fail("string contains zeros") end
				result = result .. value .. "\\0"
			elseif kind == "padding" then
				result = result .. "\\0"
			end
		end
		return result
	end`;
	'string.packsize': `local function packsize(format)
		local total, position, limit, little = 0, 1, 1, true
		while position <= #format do
			local kind, size, padding
			kind, size, padding, position, limit, little = native.option("packsize", format, position, limit, little, total)
			if kind == "string" or kind == "zero" then native.fail("bad argument #1 to 'string.packsize' (variable-length format)") end
			total = total + padding + size
		end
		return total
	end`;
	'string.unpack': `local function unpack(format, data, at)
		at = at or 1
		if at < 0 then at = #data + at + 1 end
		if at < 1 then at = 1 end
		if at > #data + 1 then native.fail("bad argument #3 to 'string.unpack' (initial position out of string)") end
		local values, count = {}, 0
		local position, limit, little = 1, 1, true
		local function integer(size, signed)
			local value, half, zeros, ones = 0, 128, true, signed
			for i = size, 1, -1 do
				local byte = string.byte(data, little and at + i - 1 or at + size - i)
				if i <= 8 then
					value = value * 256 + byte
					if i > 1 then half = half * 256 end
				else
					zeros, ones = zeros and byte == 0, ones and byte == 255
				end
			end
			if size > 8 and not zeros and not (ones and value >= half) then native.fail(size .. "-byte integer does not fit into Lua Integer") end
			at = at + size
			if (signed or size >= 8) and value >= half then value = value - 2 * half end
			return value
		end
		while position <= #format do
			local kind, size, padding
			kind, size, padding, position, limit, little = native.option("unpack", format, position, limit, little, at - 1)
			at = at + padding
			local function need(size)
				if at + size - 1 > #data then native.fail("bad argument #2 to 'string.unpack' (data string too short)") end
			end
			need(size)
			local value
			if kind == "signed" or kind == "unsigned" then
				value = integer(size, kind == "signed")
			elseif kind == "float" then
				value = native.float(integer(size, false), size)
			elseif kind == "string" or kind == "fixed" then
				if kind == "string" then
					size = integer(size, false)
					need(size)
				end
				value = string.sub(data, at, at + size - 1)
				at = at + size
			elseif kind == "zero" then
				local last = string.find(data, "\\0", at, true)
				if not last then native.fail("bad argument #2 to 'string.unpack' (unfinished string for format 'z')") end
				value = string.sub(data, at, last - 1)
				at = last + 1
			else
				at = at + size
			end
			if value then
				count = count + 1
				values[count] = value
			end
		end
		count = count + 1
		values[count] = at
		return table.unpack(values, 1, count)
	end`;
	/** The days from 1970 to the start of a month. Years start in March, so that leap days are at the end. */
	'native.days': `local function days(year, month)
		if month < 3 then year, month = year - 1, month + 12 end
		return 365 * year + year // 4 - year // 100 + year // 400 + (153 * month - 457) // 5 - 719468
	end`;
	'native.fields': `local function fields(time, t)
		local days, seconds = time // 86400, time % 86400
		local day = days + 719468
		local era, rest = day // 146097, day % 146097
		local year = (rest - rest // 1460 + rest // 36524 - rest // 146096) // 365
		rest = rest - (365 * year + year // 4 - year // 100)
		local month = (5 * rest + 2) // 153
		t.day = rest - (153 * month + 2) // 5 + 1
		t.month = month < 10 and month + 3 or month - 9
		t.year = year + era * 400 + (t.month < 3 and 1 or 0)
		t.hour, t.min, t.sec = seconds // 3600, seconds // 60 % 60, seconds % 60
		t.wday = (days + 4) % 7 + 1
		t.yday = days - native.days(t.year, 1) + 1
		t.isdst = false
		return t
	end`;
	'os.time': `local function time(t)
		local function field(name, default)
			local value = t[name]
			local number = value ~= nil and math.tointeger(value)
			if number then return number end
			if value ~= nil then native.fail("field '" .. name .. "' is not an integer") end
			if not default then native.fail("field '" .. name .. "' missing in date table") end
			return default
		end
		local year, month, day = field("year"), field("month") - 1, field("day")
		local hour, min, sec = field("hour", 12), field("min", 0), field("sec", 0)
		local time = (native.days(year + month // 12, month % 12 + 1) + day - 1) * 86400 + hour * 3600 + min * 60 + sec
		native.fields(time, t)
		return time
	end`;
	'os.date': `local function date(format, time)
		format, time = format or "%c", time or 0
		if string.sub(format, 1, 1) == "!" then format = string.sub(format, 2) end
		local t = native.fields(time, {})
		if string.sub(format, 1, 2) == "*t" then return t end
		local weekdays = {"Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"}
		local months = {"January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"}
		local function two(number) return string.format("%02d", number) end
		local function week()
			local function weeks(year)
				local function last(year) return (year + year // 4 - year // 100 + year // 400) % 7 end
				return (last(year) == 4 or last(year - 1) == 3) and 53 or 52
			end
			local number, year = (t.yday - (t.wday + 5) % 7 + 9) // 7, t.year
			if number < 1 then return weeks(year - 1), year - 1 end
			if number > weeks(year) then return 1, year + 1 end
			return number, year
		end
		local expand
		local function convert(kind)
			if kind == "a" then return string.sub(weekdays[t.wday], 1, 3)
			elseif kind == "A" then return weekdays[t.wday]
			elseif kind == "b" or kind == "h" then return string.sub(months[t.month], 1, 3)
			elseif kind == "B" then return months[t.month]
			elseif kind == "c" then return expand("%a %b %e %H:%M:%S %Y")
			elseif kind == "C" then return two(t.year // 100)
			elseif kind == "d" then return two(t.day)
			elseif kind == "D" or kind == "x" then return expand("%m/%d/%y")
			elseif kind == "e" then return string.format("%2d", t.day)
			elseif kind == "F" then return expand("%Y-%m-%d")
			elseif kind == "g" then return two(select(2, week()) % 100)
			elseif kind == "G" then return (select(2, week()))
			elseif kind == "H" then return two(t.hour)
			elseif kind == "I" then return two((t.hour + 11) % 12 + 1)
			elseif kind == "j" then return string.format("%03d", t.yday)
			elseif kind == "m" then return two(t.month)
			elseif kind == "M" then return two(t.min)
			elseif kind == "n" then return "\\n"
			elseif kind == "p" then return t.hour < 12 and "AM" or "PM"
			elseif kind == "r" then return expand("%I:%M:%S %p")
			elseif kind == "R" then return expand("%H:%M")
			elseif kind == "S" then return two(t.sec)
			elseif kind == "t" then return "\\t"
			elseif kind == "T" or kind == "X" then return expand("%H:%M:%S")
			elseif kind == "u" then return (t.wday + 5) % 7 + 1
			elseif kind == "U" then return two((t.yday - t.wday + 7) // 7)
			elseif kind == "V" then return two((week()))
			elseif kind == "w" then return t.wday - 1
			elseif kind == "W" then return two((t.yday - (t.wday + 5) % 7 + 6) // 7)
			elseif kind == "y" then return two(t.year % 100)
			elseif kind == "Y" then return t.year
			elseif kind == "z" then return "+0000"
			elseif kind == "Z" then return "UTC"
			elseif kind == "%" then return "%"
			end
		end
		function expand(format)
			local result, position = "", 1
			while true do
				local at = string.find(format, "%", position, true)
				if not at then return result .. string.sub(format, position) end
				local kind = string.match(format, "^E([cCxXyY])", at + 1) or string.match(format, "^O([deHImMSuUVwWy])", at + 1)
				local size = kind and 3 or 2
				local text = convert(kind or string.sub(format, at + 1, at + 1))
				if not text then native.fail("bad argument #1 to 'os.date' (invalid conversion specifier '" .. string.sub(format, at) .. "')") end
				result = result .. string.sub(format, position, at - 1) .. text
				position = at + size
			end
		end
		return expand(format)
	end`;
	'load': `local function load(reader, name, ...)
		local text = ""
		local ok, message = pcall(function()
			while true do
				local part = reader()
				if part == nil or part == "" then break end
				if type(part) ~= "string" and type(part) ~= "number" then native.fail("reader function must return a string") end
				text = text .. part
			end
		end)
		if not ok then return nil, message end
		return native.load(text, name or "=(load)", ...)
	end`;
	'package.searchpath': `local function searchpath(name, path, separator, replacement)
		separator, replacement = separator or ".", replacement or "/"
		if separator ~= "" then name = string.gsub(name, "%" .. separator, (string.gsub(replacement, "%%", "%%%%"))) end
		local tried = {}
		for template in string.gmatch(path, "[^;]+") do
			tried[#tried + 1] = "no file '" .. string.gsub(template, "%?", (string.gsub(name, "%%", "%%%%"))) .. "'"
		end
		return nil, table.concat(tried, "\\n\\t")
	end`;
	'native.preload': `local function preload(name)
		local loader = native.preloaded[name]
		if loader == nil then return "no field package.preload['" .. name .. "']" end
		return loader, ":preload:"
	end`;
	'native.search': `local function search(name)
		return (select(2, package.searchpath(name, native.package.path)))
	end`;
	'native.searchc': `local function searchc(name)
		return (select(2, package.searchpath(name, native.package.cpath)))
	end`;
	'native.searchroot': `local function searchroot(name)
		local root = string.match(name, "^([^.]*)%.")
		if root then return (select(2, package.searchpath(root, native.package.cpath))) end
	end`;
	'require': `local function require(name)
		local loaded = native.loaded
		if loaded[name] then return loaded[name] end
		local searchers, tried = native.package.searchers, ""
		if type(searchers) ~= "table" then native.fail("'package.searchers' must be a table") end
		for i = 1, #searchers do
			local loader, data = searchers[i](name)
			if type(loader) == "function" then
				local value = loader(name, data)
				if value ~= nil then loaded[name] = value elseif loaded[name] == nil then loaded[name] = true end
				return loaded[name], data
			elseif type(loader) == "string" then
				tried = tried .. "\\n\\t" .. loader
			end
		end
		native.fail("module '" .. name .. "' not found:" .. tried)
	end`;
}

/** The label that each starts at, far away from those of programs. */
export interface NativeLabels {
	'table.sort': '00001';
	'table.move': '00002';
	'string.gmatch': '00003';
	'string.gsub': '00004';
	'native.option': '00005';
	'native.bytes': '00006';
	'string.pack': '00007';
	'string.packsize': '00008';
	'string.unpack': '00009';
	'native.days': '0000A';
	'native.fields': '0000B';
	'os.time': '0000C';
	'os.date': '0000D';
	'load': '0000E';
	'package.searchpath': '0000F';
	'native.preload': '0000G';
	'native.search': '0000H';
	'native.searchc': '0000I';
	'native.searchroot': '0000J';
	'require': '0000K';
}

/** What a position in one of these ends with. */
export type NativeEnd = '⟩=¦';

export type NativeBlocks<Name extends keyof NativeSource> =
	Tokens<NativeSource[Name]> extends infer Found extends string
		? Parse<`${Found}${NativeEnd}`, '‹native›=:native¦||', NativeLabels[Name], `=${NativeLabels[Name]}`> extends [infer Blocks, unknown] ? Blocks : never
		: never;
