-- literals
do
print(1.5, .5, 3., 1e2, 0x10, 0x.8p1, 0xA.8, 1E-2, 3.0, 0x1p-2, 1e+3, 0xA.8p0)
end
-- division
do
print(1/2, 7/2, 6/2, -7/2, 1/3, 2/3, 10/4, 1/7, 22/7, 1e10/3, 100/8)
end
-- floatfloor
do
print(7.5//2, 7.5%2, -7.5//2, -7.5%2, 5//0.0, 0/0 ~= 0/0, 3 % -2.5, -0.0 // 1, 5 // 0.3, 5.3 % 1, -5.3 % 1, 1e15 % 7)
end
-- special
do
print(1/0, -1/0, math.huge, -math.huge, 0/0, -(0/0), math.huge - math.huge, math.huge * 0, 5 % math.huge, -5 % math.huge, 1 % 0.0, math.huge // 1)
end
-- special cmp
do
local nan = 0/0 print(nan == nan, nan ~= nan, nan < 1, nan > 1, nan <= nan, 1/0 > 1e308, -1/0 < -1e308, 0.0 == -0.0, 1/0 == 1/0) local t = {} print(pcall(function() t[nan] = 1 end)) print(t[nan])
end
-- add sub
do
print(0.1 + 0.2, 0.3 - 0.1, 1.1 + 2.2, 1e16 + 1, 1e16 + 1.5, 123456.789 - 0.001, -0.5 + 0.5, -0.0 - 0.0)
end
-- mul
do
print(0.1 * 3, 123.456 * 789.012, -0.0 * 1, 0.5 * 4, 1e308 * 10)
end
-- compare
do
print(1 == 1.0, 1 < 1.5, 2.5 > 2, 0.1 + 0.2 == 0.3, 1.5 <= 1.5, -1.5 < -1, 2^53 == 2^53 + 1, 9007199254740993 < 9007199254740992.0, 9007199254740993 == 9007199254740992.0, 1e100 > 5, 1e-100 > 0, -1e-100 < 0, 3 ~= 3.5)
end
-- power
do
print(2^10, 2^0.5, 2^-1, (-2)^3, 10^16, 2^63, 0^0, (-8)^(1/3))
end
-- power special
do
print(0^-1, (-0.0)^-1, (-0.0)^-2, 0^2, math.huge^2, math.huge^-1, (-math.huge)^3, 2^math.huge, 0.5^math.huge, 2^-math.huge, (-1)^math.huge, 1^(0/0), (0/0)^0)
end
-- tostring
do
print(1e15, 1e16, 0.1, 100.0, 123456789012345.0, -0.0, 0.0, 1e-5, 0.0001, 123.456, 3.14159265358979, 2^53)
end
-- tostring17
do
print(0.1 + 0.2, 1/3, 2/3, 1e23, 1.1 * 3, 4.35 * 100, 1.005 * 1000, 9.95, 0.07 * 100, 1 - 0.9)
end
-- floats as keys
do
local t = {} t[1.0] = "a" t[2] = "b" t[2.5] = "c" print(t[1], t[2.0], #t, t[2.5], t[5/2]) t[2^53] = "big" print(t[2^53 | 0]) for k, v in pairs({[1.0] = 1, [1.5] = 2}) do print(k, v, math.type(k)) end
end
-- for loops
do
for i = 1, 2, 0.5 do io.write(i, " ") end print() for i = 1.0, 3 do io.write(i, " ") end print() for i = 1, 3.7 do io.write(i, " ") end print() for i = 3, 1.5, -1 do io.write(i, " ") end print() for i = 1.0, 0 do print("no") end for i = 0.1, 0.5, 0.1 do io.write(i, " ") end print() for i = 1.5, 4 do io.write(i, " ") end print()
end
-- for special
do
for i = 1, 0/0 do print("nan") end for i = 1, math.huge do if i > 3 then break end io.write(i, " ") end print() for i = 1.0, math.huge do if i > 3 then break end io.write(i, " ") end print() for i = 1, -math.huge do print("no") end for i = -1, -math.huge, -1 do if i < -3 then break end io.write(i, " ") end print() print(pcall(function() for i = 1, 10, 0.0 do end end))
end
-- string coercion
do
print("10" + 5, "3.5" * 2, "0x10" + 0, 10 .. 20, 1.5 .. "", "1e1" * 1, -"2", -"1.5", "10" / 2, "2" ^ 2, " 5 " + 1, "7" // 2, "7.0" // 2, "7" % 4)
end
-- tonumber
do
print(tonumber("1e1"), tonumber("0x1p4"), tonumber("  12.5  "), tonumber("1e"), tonumber("."), tonumber("5."), tonumber(".5"), tonumber("1e+5"), tonumber("-1.5"), tonumber("- 1"), tonumber("+5"), tonumber("inf"), tonumber("nan"), tonumber("0x"), tonumber("0x.p1"), tonumber("1 2"), tonumber("1e400"), tonumber("-0"), tonumber("-0.0"))
end
-- bitwise
do
print(3.0 & 1, 2.0 << 3, 7.0 ~ 2, ~0.0, 5.0 | 2) print(pcall(function() return 1.5 & 1 end)) print(pcall(function() return 1e100 | 0 end))
end
-- math ints
do
print(math.floor(3.7), math.ceil(3.2), math.floor(-3.7), math.ceil(-3.2), math.floor(5), math.abs(-2.5), math.abs(-3), math.tointeger(3.0), math.tointeger(3.5), math.tointeger("8"), math.type(1.0), math.type(1), math.type("1"), math.max(1, 2.5), math.min(1.5, 1), math.max(1, 1.0), math.floor(1e300) == 1e300, math.fmod(7, 3), math.fmod(-7, 3), math.fmod(7.5, 2), math.fmod(-7.5, 2))
end
