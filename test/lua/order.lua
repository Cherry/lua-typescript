local function say(x) io.write(tostring(x), " ") return x end
local t = {say(1), say(2), k = say(3)}
print()
print(say(1) + say(2) * say(3))
print(say(false) and say(1), say(nil) or say(2), say(1) and say(2))
local n = 1
local function bump() n = n + 1 return n end
print(n, bump(), n, bump(), n)
g = 1
local function set(v) g = v return v end
print(g + set(5), set(2) + g)
print(#{say("a"), say("b")})
if say(true) and not say(false) then print("both") end
while n < 6 and say(n) do n = bump() end print(n)
repeat n = bump() until say(n) > 8 print(n)
local x = {v = 1}
local function change() x.v = x.v * 10 return x.v end
print(x.v, change(), x.v, change())

-- The rightmost table store changes the captured locals used by the first one.
local old, replacement = {}, {}
local target, key, value = old, 1, "before"
local proxy = setmetatable({}, { __newindex = function()
	target, key, value = replacement, 2, "after"
end })
target[key], proxy[1] = value, true
print(old[1], old[2], replacement[1], replacement[2], target == replacement, key, value)
target, key, value = old, 1, "before"
local function put() target[key], proxy[1] = value, true end
put()
print(old[1], old[2], replacement[1], replacement[2])
local a, b = 4, 5
a, b = b + 1, a + 1
print(a, b)
