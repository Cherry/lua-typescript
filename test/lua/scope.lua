local x = 1
do local x = 2 print(x) do local x = x + 1 print(x) end print(x) end
print(x)
local x = x + 10
print(x)
for x = 1, 2 do local x = x * 100 print(x) end
print(x)
if true then local y = 1 x = x + y end
print(x, y)
local a, b, c = 1, 2
print(a, b, c)
a, b = b, a
print(a, b)
local a <const> = 5
print(a)
g = 10
do local g = 20 print(g) end
print(g)
local i, t = 1, {}
i, t[i] = i + 1, 20
print(i, t[1], t[2])

-- a number that is written like the start of a name
local keys, w = 1, 40
print(w // 2, keys)
