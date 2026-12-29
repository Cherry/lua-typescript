-- env nested
do
local print = print local function sandbox(_ENV) function g() return y end y = 10 return g() end print(sandbox({}), y, g)
end
-- env block
do
do local _ENV <const> = {print = print} a = 1 print(a) end print(a)
end
-- env string index
do
local t = {} for k, v in pairs(_G) do t[#t + 1] = type(k) end print(#t > 5, t[1])
end
-- newindex G
do
setmetatable(_G, {__newindex = function(t, k, v) print("set", k, v) rawset(t, k, v) end}) a = 1 a = 2 print(a)
end
-- index G func call
do
setmetatable(_G, {__index = function(t, k) return function(...) return k, ... end end}) print(foo(1, 2))
end
-- index G arith
do
setmetatable(_G, {__index = function(t, k) return 5 end}) print(foo + bar * 2) local t = {foo, bar} print(#t)
end
-- G nil
do
a = 1 a = nil for k, v in pairs(_G) do if k == "a" then print("bad") end end print(rawget(_G, "a"))
end
-- G replaced builtin
do
local old = print function print(...) old("p", ...) end print(1) _G.print(2) _G.print = old print(3)
end
-- G alias
do
local g = _G g.foo = function() return "foo" end print(foo()) g["bar"] = 1 print(bar)
end
-- env eq
do
local e = _ENV x = 1 print(e.x, e == _G)
end
-- multi assign env
do
local _ENV = {print = print} a, b = 1, 2 print(a, b, _ENV.a)
end
-- env method call
do
local _ENV = {o = {m = function(self, x) return x end}, print = print} print(o:m(3)) print(o.m(1, 2))
end
-- global decl
do
global print, x x = 1 print(x)
end
-- env in global decl
do
local _ENV = {print = print} global x, print x = 1 print(x, _ENV.x)
end
-- lib as value
do
local s = string print(s.len("abc"), s.format("%d", 3)) local m = math print(m.max(1, 5))
end
-- lib iterate
do
local n = {} for k in pairs(table) do n[#n + 1] = k end table.sort(n) print(n[1])
end
-- lib method after patch
do
function string:shout() return self:upper() .. "!" end print(("a"):shout(), ("b"):upper())
end
-- patch known
do
local old = string.upper string.upper = function(s) return "<" .. old(s) .. ">" end print(("a"):upper(), string.upper("b"))
end
-- string meta add
do
getmetatable("").__add = function(a, b) return a .. "+" .. b end print("a" + "b")
end
-- string meta call
do
getmetatable("").__call = function(s, x) return s .. x end print(("a")("b"))
end
-- string meta index
do
getmetatable("").__index = function(s, i) return string.sub(s, i, i) end print(("abc")[2])
end
-- lib nil
do
print(string.nope, math.nope) print(pcall(function() string.nope() end))
end
-- global table_sort
do
local t = {3, 1, 2} table.sort(t) print(t[1], t[2], t[3]) local sort = table.sort sort(t, function(a, b) return a > b end) print(t[1])
end
-- pcall sort
do
print(pcall(table.sort, {1, 2, 3}, function(a, b) error("x", 0) end))
end
-- shadow in arg
do
local function f(string, table) return string.x + table.y end print(f({x = 1}, {y = 2}))
end
-- G in function
do
function outer() return _G.inner() end function inner() return "in" end print(outer())
end
