-- index names
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local u, t = nil, {a = {}}
E(function() return u.x end)
E(function() return t.b.c end)
E(function() return t.a.b.c end)
E(function() return G.x end)
E(function() local l; return l.x end)
E(function() local l; return l[1] end)
E(function() local l; return l[t] end)
E(function() return t[1].x end)
E(function() return t[t].x end)
E(function() local k = "zz"; return t[k].x end)
E(function(a) return a.x.y end, {})
E(function(a) return a.x end, 5)
E(function(...) return (...).x end, true)
E(function() return (nil).x end)
E(function() return ("x").y.z end)
E(function() return t.f().x end)
end
-- call names
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local u, t = nil, {a = {}}
E(function() u() end)
E(function() t.b() end)
E(function() t:m() end)
E(function() t.a:m(1) end)
E(function() G() end)
E(function() local l = 5; l() end)
E(function() t[1]() end)
E(function() local k = "q"; t[k]() end)
E(function() (5)() end)
E(function() ("x")() end)
E(function() (u or t.x)() end)
E(function() return u() end)
E(function() return t:m() end)
E(function() local s = "x"; s:nope() end)
E(function() u:x() end)
E(function() G:x() end)
E(function() math.nope() end)
E(function() string.nope("x") end)
E(function() t.a.b.c() end)
E(function() t.a()() end)
E(function() local f = function() end; f()() end)
end
-- arithmetic names
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local u, t = nil, {a = {}, n = 1}
E(function() return u + 1 end)
E(function() return 1 + u end)
E(function() return t.b * 2 end)
E(function() return 2 - G end)
E(function() local l; return l / 2 end)
E(function() local l, m = 1; return l // m end)
E(function() return t.a.b % 2 end)
E(function() return -u end)
E(function() return -t.a end)
E(function() return "abc" + 1 end)
E(function() local s = "abc"; return s + 1 end)
E(function() return t + "1" end)
E(function() return "1" + t end)
E(function() return 1 + "x" end)
E(function() return (t.n + 1) * t end)
E(function() return (u or t) * 2 end)
E(function() return t.n + t.n + t.zz end)
E(function() return u ^ 2 end)
E(function() return {} + 1 end)
E(function() return nil + 1 end)
E(function() return 1 + nil end)
E(function() return true + 1 end)
E(function() return t.n + print end)
E(function() local s = "abc"; return -s end)
E(function() return u + u end)
E(function() return t.a + u end)
end
-- concat names
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local u, t = nil, {a = {}, n = 1}
E(function() return u .. "x" end)
E(function() return "x" .. u end)
E(function() return "x" .. t.b end)
E(function() return "x" .. t.a .. "y" end)
E(function() return t.zz .. t.a .. "y" end)
E(function() local l; return "a" .. l .. "b" end)
E(function() local l; return l .. "b" end)
E(function() return G .. "b" end)
E(function() return "a" .. "b" .. G end)
E(function() return 1 .. true end)
E(function() return {} .. "x" end)
E(function() return u .. u end)
E(function() return t.n .. t end)
end
-- bitwise names
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local u, t = nil, {a = {}, n = 1, f = 1.5}
E(function() return u & 1 end)
E(function() return 1 | t.a end)
E(function() return t.f & 1 end)
E(function() return ~t.f end)
E(function() return ~u end)
E(function() return "a" & 1 end)
E(function() return "3" & 1 end)
E(function() return "3.5" & 1 end)
E(function() local s = "x"; return 1 << s end)
E(function() return 1.5 >> u end)
E(function() return u >> 1.5 end)
E(function() return 1 ~ t.f end)
E(function() local z = 2^53; return z * 2^20 | 1 end)
E(function() return ~"q" end)
end
-- length names
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local u, t = nil, {a = {}, n = 1}
E(function() return #u end)
E(function() return #t.n end)
E(function() return #G end)
E(function() local l; return #l end)
E(function() return #5 end)
E(function() return #t.a.b end)
E(function() return #print end)
end
-- compare
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local u, t = nil, {a = {}, n = 1}
E(function() return u < 1 end)
E(function() return 1 < u end)
E(function() return u > 1 end)
E(function() return u >= 1 end)
E(function() return {} < {} end)
E(function() return "a" < 1 end)
E(function() return true < true end)
E(function() return print < t end)
E(function() if t.n <= "x" then end end)
end
-- top level names
do
local run, message = load([==[
local t = {}
local x = t.a.b
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- top level call
do
local run, message = load([==[
local t = {}
t.x.y()
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- top level global
do
local run, message = load([==[
foo.bar()
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- top level local call
do
local run, message = load([==[
local f
f(1)
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- division
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local z = 0
E(function() return 1 // 0 end)
E(function() return 1 // z end)
E(function() return 1 % z end)
E(function() z = z // z end)
E(function() z = 5 % 0 end)
E(math.fmod, 1, 0)
end
-- table names
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local My = setmetatable({}, {__name = "My"})
E(function() return My + 1 end)
E(function() return My < 1 end)
E(function() return 1 < My end)
E(function() return My < My end)
E(function() return My < {} end)
E(function() return My() end)
E(function() return My .. "x" end)
E(function() return My & 1 end)
E(function() return ("x"):rep(My) end)
E(string.rep, "x", My)
E(function() return #io.stdout end)
E(function() return io.stdout + 1 end)
E(function() return io.stdout() end)
E(function() return math.floor(io.stdout) end)
E(function() return ipairs() end)
E(function() local a = setmetatable({}, {__name = 5}) return a + 1 end)
end
-- for errors
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(function() for i = "a", 2 do end end)
E(function() for i = 1, {} do end end)
E(function() for i = 1, 2, "x" do end end)
E(function() for i = 1, 2, 0 do end end)
E(function() for k in 5 do end end)
E(function() for k in nil do end end)
E(function() local t = {} for k in t do end end)
E(function() for k, v in pairs(nil) do end end)
E(function() for k, v in ipairs() do end end)
E(function() for k, v in next, 5 do end end)
E(function() for i = 1.5, "2" do end end)
end
-- metamethod names
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local m = setmetatable({}, {__index = function(t, k) return k.x.y end})
E(function() return m.a end)
local n = setmetatable({}, {__index = 5, __add = 3})
E(function() return n.z end)
E(function() return n + 1 end)
local p = setmetatable({}, {__newindex = 5})
E(function() p.x = 1 end)
local q = setmetatable({}, {__call = 5})
E(function() q() end)
end
-- call arguments
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local t = {}
E(function() print(t.x.y) end)
E(function() print(1, t.x + 1) end)
E(function() t.f(t.x.y) end)
E(function() return t.x.y, 1 end)
E(function() local a = {1, t.x.y} end)
E(function() local a = {[t.x.y] = 1} end)
E(function() local a = {[t.x] = 1} end)
E(function() if t.x.y then end end)
E(function() while t.x.y do end end)
E(function() t.x.y = 1 end)
E(function() t.z = t.x.y end)
E(function() local a <close> = 5 end)
E(function() return t.x.y and 1 end)
E(function() return 1 and t.x.y end)
E(function() return not t.x.y end)
E(function() return t.x == t.x.y end)
E(function() return t.x < t.y end)
E(function() repeat until t.x.y end)
E(function() for i = 1, t.x.y do end end)
E(function() for i = 1, t.x do end end)
E(function() local a, b = 1, t.x.y end)
E(function() (t.x)() end)
end
-- env names
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
local _ENV = {E = E}
E(function() return a.b end)
E(function() a() end)
E(function() return _ENV.a.b end)
E(function() local _ENV = {}; return a.b end)
E(function() local _ENV; return a end)
end
-- global declared
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
global a, b
E(function() return a.x end)
E(function() a() end)
E(function() return a + b end)
end
