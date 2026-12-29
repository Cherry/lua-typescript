-- basic order
do
local function c(n) return setmetatable({}, {__close = function(o, ...) print("close", n, select("#", ...), ...) end}) end do local a <close> = c("a") local b <close> = c("b") print("body") end print("after")
end
-- if branches
do
local function c(n) return setmetatable({}, {__close = function() print("close", n) end}) end for i = 1, 3 do if i == 1 then local a <close> = c("if") print(1) elseif i == 2 then local a <close> = c("elseif") print(2) else local a <close> = c("else") print(3) end print("end if") end
end
-- while
do
local function c(n) return setmetatable({}, {__close = function() print("close", n) end}) end local i = 0 while i < 2 do i = i + 1 local a <close> = c(i) print("w", i) end
end
-- repeat uses local
do
local function c(n) return setmetatable({n = n}, {__close = function() print("close", n) end}) end local i = 0 repeat i = i + 1 local a <close> = c(i) print("r", i) until a.n == 2 print("done")
end
-- numeric for by
do
local function c(n) return setmetatable({}, {__close = function() print("close", n) end}) end for i = 4, 1, -2 do local a <close> = c(i) print("b", i) end
end
-- break nested
do
local function c(n) return setmetatable({}, {__close = function() print("close", n) end}) end for i = 1, 2 do local a <close> = c("a" .. i) for j = 1, 3 do local b <close> = c("b" .. j) do local d <close> = c("d") if j == 2 then break end end end print("next") end
end
-- goto continue
do
local function c(n) return setmetatable({}, {__close = function() print("close", n) end}) end for i = 1, 3 do local a <close> = c(i) if i == 2 then goto continue end print("body", i) ::continue:: end
end
-- goto out
do
local function c(n) return setmetatable({}, {__close = function() print("close", n) end}) end do local a <close> = c("a") do local b <close> = c("b") goto out end end ::out:: print("out")
end
-- goto back
do
local function c(n) return setmetatable({}, {__close = function() print("close", n) end}) end local i = 0 do ::top:: i = i + 1 local a <close> = c(i) if i < 3 then goto top end print("end", i) end
end
-- goto before decl
do
local function c(n) return setmetatable({}, {__close = function() print("close", n) end}) end for i = 1, 2 do if i == 1 then goto skip end local a <close> = c(i) print("made") ::skip:: end
end
-- goto same level
do
local function c(n) return setmetatable({}, {__close = function() print("close", n) end}) end do local a <close> = c("a") goto l print("no") ::l:: print("still open") end
end
-- return values
do
local function c(n) return setmetatable({}, {__close = function() print("close", n) end}) end local function f() local a <close> = c("a") do local b <close> = c("b") return n, "str", {1}, 5 end end print(select("#", f()), (select(4, f())))
end
-- return call
do
local function c(n) return setmetatable({}, {__close = function() print("close", n) end}) end local function g(x) print("g") return x, x end local function f() local a <close> = c("a") return g(3) end print(f())
end
-- return expr uses closed
do
local state = 1 local t = setmetatable({}, {__close = function() state = 2 end}) local function f() local a <close> = t return state end print(f(), state)
end
-- error in close
do
local function c(n) return setmetatable({}, {__close = function(o, e) print("close", n, e) error("from " .. n, 0) end}) end print(pcall(function() local a <close> = c("a") local b <close> = c("b") error("first", 0) end))
end
-- error normal close
do
local function c(n, bad) return setmetatable({}, {__close = function(o, e) print("close", n, e) if bad then error("from " .. n, 0) end end}) end print(pcall(function() local a <close> = c("a") local b <close> = c("b", true) return 1 end))
end
-- xpcall handler
do
local function c(n) return setmetatable({}, {__close = function(o, e) print("close", n, e) end}) end print(xpcall(function() local a <close> = c("a") error("x", 0) end, function(m) print("handler", m) return m .. "!" end))
end
-- nested pcall
do
local function c(n) return setmetatable({}, {__close = function(o, e) print("close", n, e) end}) end print(pcall(function() local a <close> = c("a") print(pcall(function() local b <close> = c("b") error("in", 0) end)) return "ok" end))
end
-- error through calls
do
local function c(n) return setmetatable({}, {__close = function(o, e) print("close", n, e) end}) end local function g() error("deep", 0) end local function f() local a <close> = c("a") g() end print(pcall(f))
end
-- not closable
do
local function f() local x <close> = 42 end print(pcall(f)) print(pcall(function() local y <close> = {} end)) print(pcall(function() local y <close> = "s" end))
end
-- multi names
do
local mt = {__close = function() print("close") end} local a, b <close>, c = 1, setmetatable({}, mt), 3 print(a, type(b), c)
end
-- assign const
do
local run, message = load([==[
local x <close> = nil x = 1
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- coroutine close
do
local function c(n) return setmetatable({}, {__close = function(o, e) print("close", n, e) end}) end local co = coroutine.create(function() local a <close> = c("a") local b <close> = c("b") coroutine.yield(1) print("never") end) print(coroutine.resume(co)) print(coroutine.close(co)) print(coroutine.status(co)) print(coroutine.close(co))
end
-- coroutine close error
do
local co = coroutine.create(function() local a <close> = setmetatable({}, {__close = function(o, e) print("close", e) error("bad", 0) end}) coroutine.yield(1) end) coroutine.resume(co) print(coroutine.close(co)) print(coroutine.status(co)) print(coroutine.close(co))
end
-- coroutine failed close
do
local co = coroutine.create(function() local a <close> = setmetatable({}, {__close = function(o, e) print("close", e) end}) error("oops", 0) end) print(coroutine.resume(co)) print(coroutine.status(co)) print(coroutine.close(co)) print(coroutine.resume(co))
end
-- coroutine failed plain
do
local co = coroutine.create(function() error({}) end) print((coroutine.resume(co))) print(coroutine.status(co)) print(coroutine.resume(co)) print((coroutine.close(co))) print(coroutine.close(co))
end
-- wrap failed closes
do
local co = coroutine.wrap(function() local a <close> = setmetatable({}, {__close = function(o, e) print("close", e) end}) error("oops", 0) end) print(pcall(co))
end
-- yield in close
do
local co = coroutine.wrap(function() local a <close> = setmetatable({}, {__close = function() coroutine.yield("in close") print("resumed") end}) return "ret" end) print(co()) print(co())
end
-- for in closes
do
local function iter(n, bad) local mt = {__close = function(_, e) print("closed", e) end} return function(s, c) if c < n then return c + 1 end end, nil, 0, setmetatable({}, mt) end for i in iter(2) do print(i) end for i in iter(3) do print(i) if i == 2 then break end end print(pcall(function() for i in iter(3) do error("e" .. i, 0) end end)) local function f() for i in iter(5) do if i == 3 then return i end end end print(f())
end
-- for in goto out
do
local function iter(n) return function(s, c) if c < n then return c + 1 end end, nil, 0, setmetatable({}, {__close = function() print("closed") end}) end for i in iter(3) do for j in iter(3) do if j == 2 then goto next end print(i, j) end ::next:: end
end
-- for in bad
do
print(pcall(function() for i in next, {}, nil, 5 do end end))
end
-- close captured
do
local fns = {} for i = 1, 2 do local a <close> = setmetatable({i = i}, {__close = function(o) print("close", o.i) end}) fns[i] = function() return a.i end end print(fns[1](), fns[2]())
end
-- close in main error
do
local run, message = load([==[
local a <close> = setmetatable({}, {__close = function(o, e) print("closing", e) end}) error("main", 0)
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- close at end of main
do
local a <close> = setmetatable({}, {__close = function(o, e) print("closing", e) end}) print("last") return 1
end
