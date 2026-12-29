-- tail recursion still ok
do
local function loop(n) if n == 0 then return "done" end return loop(n - 1) end print(loop(300))
end
-- close self
do
local co = coroutine.create(function() local a <close> = setmetatable({}, {__close = function() print("closed") end}) coroutine.close(coroutine.running()) print("never") end) print(coroutine.resume(co)) print(coroutine.status(co))
end
-- metamethod close on index
do
local log = {} local mt = {} mt.__close = function(o) log[#log + 1] = o.name end do local a <close> = setmetatable({name = "x"}, mt) local b <close> = setmetatable({name = "y"}, mt) end print(table.concat(log, ","))
end
-- vararg return
do
local function f(...) local a <close> = setmetatable({}, {__close = function() print("c") end}) return ... end print(f(1, nil, 3))
end
