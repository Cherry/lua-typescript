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
