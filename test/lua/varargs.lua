local function count(...) return select("#", ...) end
print(count(), count(1), count(1, nil, 3), count(nil, nil))
local function pass(...) return ... end
print(pass(1, 2, 3))
print((pass(1, 2, 3)))
local function sum(...) local s = 0 for _, v in ipairs({...}) do s = s + v end return s end
print(sum(1, 2, 3, 4))
local function tail(first, ...) return first, select("#", ...), ... end
print(tail("a", "b", "c"))
print(select(2, "a", "b", "c"))
local a, b = ...
print(a, b)
local function outer(...) local inner = function(...) return ... end return inner(...), ... end
print(outer(7, 8))
print(table.unpack({1, 2, 3}))
print(math.max(3, 9, 2), math.min(3, 9, 2), math.abs(-5), math.abs(5), math.floor(3))

local function named(first, ...rest)
	return first, rest.n, rest[1], #rest, ...
end
print(named(1))
print(named(1, "a", "b"))
print(select("#", named(1, nil, nil)))
local function captured(...all) return function() return all.n end end
print(captured(1, 2, 3)())

-- Mutations, nil holes, adjusted results and shadowing the parameter name
local function edit(...args)
	local alias = args
	alias[1], alias[3], alias.n = "new", "extra", 4
	print(select("#", ...), ...)
	local a, b, c, d = ...
	print(a, b, c, d, (...))
	local t = {0, ...,}
	print(t[1], t[2], t[3], t[4])
	local args = {}
	alias.n = 1
	print(args[1], ...)
	alias.n = 0
	print(select("#", ...), (...))
	alias.n = 3
	return ...
end
print(edit("old", nil))
local function bad(...t) t.n = "2" return ... end
print((pcall(bad, "a", "b")))
local list = {0, pass(1, 2, 3);}
print(#list, table.unpack(list))

local function duplicate(x, x) return x end
print(duplicate(1, 2), duplicate(1))
