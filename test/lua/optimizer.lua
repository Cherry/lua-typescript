-- blocks next to each other, where only one has a constant
local function same(a) return a end
do local count = same(2) for i = 1, count do io.write(i, " ") end print() end
do local count = 3 for i = 1, count do io.write(i, " ") end print() end
do local text = same("abc") print(#text, text:upper()) end
do local text = "de" print(#text, text:upper()) end
-- a function and a constant with the same name
do local f = 3 print(f) end
do local function f(n) if n == 0 then return "z" end return f(n - 1) end print(f(2)) f = 1 print(f) end
do local f = tostring print(f(4)) end
-- loops with branches
for i = 1, 4 do if i > 2 then io.write("b", i) else io.write("a", i) end end
print()
local zr, zi, n = 0, 0, 0
for i = 1, 12 do local t = zr * zr - zi * zi + 1 zi = 2 * zr * zi zr = t if zr > 1000 then break end n = n + 1 end
print(zr, zi, n)
-- variables that closures change
local v, s = 2, "q"
local function set(value) v = value return v end
local function grow() s = s .. "r" end
print(set(5) + v, v + set(1), v * v, -v)
grow()
print(#s, s:upper(), s:sub(v, v + 1), ({ s, v, k = s }).k)
