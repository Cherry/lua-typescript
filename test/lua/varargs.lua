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
