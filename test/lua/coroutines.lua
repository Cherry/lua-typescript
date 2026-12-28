local co = coroutine.create(function(a, b)
	print("start", a, b)
	local c = coroutine.yield(a + b)
	print("got", c)
	local d, e = coroutine.yield(c * 2)
	print("got", d, e)
	return "end", 99
end)
print(coroutine.status(co))
print(coroutine.resume(co, 1, 2))
print(coroutine.status(co))
print(coroutine.resume(co, 10))
print(coroutine.resume(co, "x", "y"))
print(coroutine.status(co))
print(coroutine.resume(co))
-- a generator
local function range(n) return coroutine.wrap(function() for i = 1, n do coroutine.yield(i, i * i) end end) end
for i, square in range(4) do print(i, square) end
-- yielding from a function that the coroutine calls
local function visit(tree) if tree then visit(tree.left) coroutine.yield(tree.value) visit(tree.right) end end
local tree = { value = 2, left = { value = 1 }, right = { value = 3 } }
for value in coroutine.wrap(function() visit(tree) end) do print(value) end
-- errors end it
local bad = coroutine.create(function() error("oops", 0) end)
print(coroutine.resume(bad))
print(coroutine.status(bad), coroutine.resume(bad))
print(select(2, pcall(coroutine.wrap(function() error({ code = 1 }) end))).code)
print(select("#", coroutine.resume(coroutine.create(function() end))))
-- one inside of another
local outer = coroutine.wrap(function()
	local inner = coroutine.wrap(function() coroutine.yield("a") coroutine.yield("b") end)
	coroutine.yield(inner()) coroutine.yield("between") coroutine.yield(inner())
end)
print(outer(), outer(), outer())
-- yielding across pcall
local guarded = coroutine.create(function()
	print(pcall(function() coroutine.yield("in pcall") error("after", 0) end))
	return "done"
end)
print(coroutine.resume(guarded)) print(coroutine.resume(guarded))
print(type(co), coroutine.close(coroutine.create(print)))
print(coroutine.resume(coroutine.create(function() return coroutine.isyieldable(), coroutine.status(co) end)))
print((pcall(coroutine.resume, 5)))
-- producer and consumer
local producer = coroutine.create(function() for _, item in ipairs({ "x", "y" }) do coroutine.yield(item) end end)
while true do
	local _, item = coroutine.resume(producer)
	if not item then break end
	print("consumed", item)
end
