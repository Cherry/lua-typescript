-- names
do
local t = {}
function t.m() return debug.getinfo(1, "n") end
function t:s() return debug.getinfo(1, "nl") end
function G() return debug.getinfo(2, "Sl"), debug.getinfo(1, "Sn") end
local function l() local x = debug.getinfo(1, "n") return x end
local a = t.m() print(a.name, a.namewhat)
local b = t:s() print(b.name, b.namewhat, b.currentline)
local c, d = G() print(c.currentline, c.what, c.linedefined, c.lastlinedefined, d.name, d.namewhat, d.what, d.linedefined)
local e = l() print(e.name, e.namewhat)
print((function() local x = debug.getinfo(1, "n") return x.name, x.namewhat end)())
print(pcall(function() local x = debug.getinfo(2, "Sn") return x.what, x.name, x.short_src end))
for _ in (function() local x = debug.getinfo(1, "n") print(x.name, x.namewhat) end) do end
end
-- sources
do
local g = load("local x = debug.getinfo(1, 'Sl') return x", "@file.lua")()
print(g.source, g.short_src, g.what, g.currentline, g.linedefined, g.lastlinedefined)
local k = debug.getinfo(load("\n\nlocal function k(a, b, ...)\n\n end return k", "=chunk")()) print(k.linedefined, k.lastlinedefined, k.nparams, k.isvararg, k.what, k.short_src)
local p = debug.getinfo(type) print(p.what, p.short_src, p.source, p.currentline, p.linedefined, debug.getinfo(k.func, "f").func == k.func)
end
-- getinfo errors
do
print(pcall(debug.getinfo)) print(pcall(debug.getinfo, 1, "X")) print(pcall(debug.getinfo, "x")) print(pcall(debug.getinfo, 1, ">n")) print(pcall(debug.getinfo, {})) print(debug.getinfo(50), debug.getinfo(-1))
end
-- metamethod names
do
local run, message = load([==[
local function who() local x = debug.getinfo(2, "n") return tostring(x.name) .. "/" .. x.namewhat end
local log = {}
local mt = {}
for _, e in ipairs({"index", "newindex", "call", "tostring", "len", "eq", "lt", "le", "concat", "unm", "close", "pairs"}) do mt["__" .. e] = function(a) local w = who() log[#log + 1] = e .. "=" .. w if e == "tostring" then return "x" end return 1 end end
local a, b = setmetatable({}, mt), setmetatable({}, mt)
local x = a.f a.g = 1 x = a() x = a(1) x = tostring(a) x = #a x = a == b x = a < b x = a <= b x = a .. "" x = -a
do local c <close> = a end
for k in pairs(a) do break end
print(table.concat(log, "\n"))
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- traceback
do
local function f() print(debug.traceback("msg")) end
function H() f() end
local t = {m = function() H() end, n = function(self) self.m() end}
t:n()
local function top() t.m() end
top() pcall(f) pcall(function() f() end)
table.sort({2, 1}, function(a, b) print(debug.traceback("s")) return a < b end)
print(debug.traceback("x", 2)) print(debug.traceback("x", 0)) print(debug.traceback(nil)) print(debug.traceback({}) ~= nil, debug.traceback(5))
local co = coroutine.create(function() local x = 1 coroutine.yield() end)
print(debug.traceback(co)) coroutine.resume(co) print(debug.traceback(co, "m")) print(debug.traceback(co, nil, 1)) coroutine.resume(co) print(debug.traceback(co))
end
-- handler traceback
do
local function h2(m) return debug.traceback(m, 2) end
local function f() local x = nil + 1 end
print(select(2, xpcall(f, h2))) print(select(2, xpcall(function() f() end, debug.traceback)))
print(select(2, xpcall(function() error("x") end, h2))) print(select(2, xpcall(function() local s = string.rep() end, h2)))
print(select(2, xpcall(error, h2, "direct"))) print(select(2, xpcall(function() assert(false, "no") end, h2)))
print(select(2, xpcall(function() local t = setmetatable({}, {__add = function(a, b) error("in add") end}) return t + 1 end, h2)))
end
-- handlers
do
print(xpcall(function() error("a", 0) end, function(m) error("b" .. m, 0) end))
local n = 0 print(xpcall(function() error("a", 0) end, function(m) n = n + 1 if n < 4 then error(m .. n, 0) end return "ok" .. m end)) print(n)
print(xpcall(function() error("a", 0) end, function(m) print(xpcall(error, function(x) return "inner" .. x end, "q")) return m .. "!" end))
print(xpcall(function() local x <close> = setmetatable({}, {__close = function(_, e) print("closing", e) error("again", 0) end}) error("a", 0) end, function(m) return m .. "!" end))
print(pcall(xpcall, error, function(m) error("z", 0) end)) print(xpcall(function() error() end, function(m) return m, 2 end))
print(xpcall(coroutine.wrap(function() error("w", 0) end), function(m) return "<" .. m .. ">" end))
local co = coroutine.create(function() return xpcall(function() coroutine.yield(1) error("w", 0) end, function(m) return "<" .. m .. ">" end) end)
print(coroutine.resume(co)) print(coroutine.resume(co))
end
-- assert
do
print(pcall(function() assert(false, "no") end)) print(pcall(function() assert(false) end)) print(pcall(function() return assert(false, "no") end)) print(pcall(function() assert(false, 5) end)) print(pcall(assert, false, "a")) print(pcall(assert, nil, nil)) print(pcall(function() assert() end)) print(select("#", assert(1, nil)))
end
