-- load
do
print(load("return 1 + 1")()) print(load("return ...", "=x")(1, 2)) x = 5 load("x = x + 1 y = 'new'")() print(x, y) print(load("local a <const> = 5 return function() a2 = a return a end")()(), a2) print(type(load("return 1"))) print(load("print(...) return select('#', ...)")(1, nil))
end
-- load errors
do
print(load("return 5 5")) print(load("x = = 5", "=foo")) print(load("\n\nx = = 5", "@foo.lua")) print(load("for", "line one\nline two")) print(load("a b very long line that goes on for a while and a while until the end of it all"))
end
-- load runtime errors
do
print(pcall(load("error('x')", "=chunk"))) print(pcall(load("\nerror('x')"))) print(pcall(load("local t t.x = 1"))) print(pcall(load("return function() error('in') end", "=c")())) print(pcall(load("\n\n\nlocal function f() error('deep', 2) end\nf()", "=lvl")))
end
-- load modes
do
print(load("return 1", "n", "b")) print(load("\27Lua", "n", "t")) print(load(string.dump(function(a) return a + 1 end), "x", "b")(4)) print(load("return 1", "n", "bt")())
end
-- load function
do
local parts, i = {"return ", "1", "0"}, 0 print(load(function() i = i + 1 return parts[i] end)()) print(load(function() return nil end)()) print(load(function() return {} end)) print(load(function() error("boom", 0) end)) print(load(coroutine.wrap(function() coroutine.yield("return ") coroutine.yield("7") end))())
end
-- load bad
do
print(pcall(load)) print(pcall(load, {})) print(load(5)) print(pcall(function() load(nil) end))
end
-- load twice
do
for i = 1, 3 do local f = load("return " .. i .. " * 2") io.write(f(), " ") end print() local f, g = load("n = (n or 0) + 1 return n"), load("return n") f() f() print(f(), g())
end
-- load goto
do
print(load("local i = 1 ::top:: i = i + 1 if i < 5 then goto top end return i")())
end
-- load closures
do
local make = load("local n = 0 return function() n = n + 1 return n end") local a, b = make(), make() print(a(), a(), b())
end
-- require
do
package.preload.foo = function(...) print("load", ...) return {a = 1} end local f, extra = require("foo") print(f.a, extra, require("foo") == f, package.loaded.foo == f) print(require("string") == string, require("_G") == _G) package.preload.bar = function() end print(require("bar"), package.loaded.bar)
end
-- require missing
do
print(pcall(require, "nope")) print(pcall(require, "a.b")) print(pcall(require))
end
-- require in code
do
local ok, m = pcall(function() local x = require("zzz") end) print(m:match("^[^\n]*"))
end
-- package
do
print(package.path) print(package.cpath) print(package.config) print(#package.searchers, type(package.loaded), type(package.preload)) print(package.searchpath("a.b", "./?.lua;./?/x.lua")) print(package.searchpath("a.b", "./?.lua", "")) table.insert(package.searchers, 2, function(n) if n == "magic" then return function(...) return {...} end, "extra" end return "no magic" end) print(table.concat(require("magic"), ","))
end
