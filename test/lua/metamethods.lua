local Vector = {}
Vector.__index = Vector
local function vector(x, y) return setmetatable({ x = x, y = y }, Vector) end
function Vector.__add(a, b) return vector(a.x + b.x, a.y + b.y) end
function Vector.__sub(a, b) return vector(a.x - b.x, a.y - b.y) end
function Vector.__mul(a, b)
	if type(a) == "number" then return vector(a * b.x, a * b.y) end
	if type(b) == "number" then return vector(a.x * b, a.y * b) end
	return a.x * b.x + a.y * b.y
end
function Vector.__unm(a) return vector(-a.x, -a.y) end
function Vector.__eq(a, b) return a.x == b.x and a.y == b.y end
function Vector.__lt(a, b) return a.x < b.x end
function Vector.__le(a, b) return a.x <= b.x end
function Vector.__len() return 2 end
function Vector.__tostring(v) return "(" .. v.x .. ", " .. v.y .. ")" end
function Vector.__concat(a, b) return tostring(a) .. tostring(b) end
function Vector.__call(self, k) return self.x * k, self.y * k end
function Vector:length2() return self * self end
local a, b = vector(1, 2), vector(3, 4)
print(tostring(a + b), tostring(b - a), a * b, tostring(a * 3), tostring(2 * b), tostring(-a))
print(a == b, a == vector(1, 2), a ~= b, a < b, a <= b, a > b, a >= b, rawequal(a, vector(1, 2)))
print(#a, a .. b, a .. "!", "!" .. a, a(10))
print(a, b:length2(), a + b)
print(tostring(a + b * 2 - vector(1, 1)), (a + b).x, (a + b == vector(4, 6)) and "yes" or "no")
if a + b == vector(4, 6) then print("in a condition") end
local sum = vector(0, 0)
for i = 1, 3 do sum = sum + vector(i, 1) end
print(sum)
-- __index and __newindex as functions
local proxy = setmetatable({}, {
	__index = function(_, key) return key .. "?" end,
	__newindex = function(t, key, value) rawset(t, key, value .. "!") end,
})
print(proxy.name, proxy[1])
proxy.name = "set" print(proxy.name)
-- __newindex as a table
local store = {}
local front = setmetatable({}, { __newindex = store, __index = store })
front.x = 5 print(rawget(front, "x"), store.x, front.x)
-- the rest of the arithmetic
local M = {}
for _, name in ipairs({ "idiv", "mod", "band", "bor", "bxor", "shl", "shr" }) do
	M["__" .. name] = function(l) return name .. (type(l) == "table" and 1 or 2) end
end
M.__bnot = function() return "bnot" end
local m = setmetatable({}, M)
print(m // 1, 1 // m, m % 1, m & 1, 1 | m, m ~ 1, m << 1, 1 >> m, ~m)
-- __pairs, inheritance, and errors inside of a metamethod
local once = { __pairs = function() return function(_, k) if not k then return 1, "one" end end end }
for k, v in pairs(setmetatable({}, once)) do print(k, v) end
local Base = {} Base.__index = Base function Base.hello() return "hello from Base" end
local Derived = setmetatable({}, { __index = Base }) Derived.__index = Derived
print(setmetatable({}, Derived).hello(), setmetatable({}, Derived).missing)
print(pcall(function() return setmetatable({}, { __add = function() error("inside", 0) end }) + 1 end))
print((pcall(function() return a + nil end)), (pcall(function() return a < 1 end)))
print(getmetatable(a) == Vector, #setmetatable({ 1, 2, 3 }, {}))
local counted, reads = setmetatable({}, { __index = function(_, k) return k * 2 end }), 0
for i = 1, 3 do reads = reads + counted[i] end print(reads)

-- Power groups to the right and binds tighter than unary minus. Division groups to the left.
local expr = {}
local function term(s) return setmetatable({s = s}, expr) end
function expr.__tostring(x) return x.s end
function expr.__pow(x, y) return term("(" .. tostring(x) .. "^" .. tostring(y) .. ")") end
function expr.__div(x, y) return term("(" .. tostring(x) .. "/" .. tostring(y) .. ")") end
function expr.__unm(x) return term("-" .. tostring(x)) end
local x, y = term("x"), term("y")
print(-x ^ y ^ 2, (-x) ^ y, x ^ -2, 2 ^ x, x / y / 2, 3 / x ^ y)
print(false and 1 / 2, true or 2 ^ 3)
