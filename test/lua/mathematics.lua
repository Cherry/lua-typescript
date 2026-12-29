-- modf
do
print(math.modf(3.7)) print(math.modf(-3.7)) print(math.modf(5)) print(math.modf(math.huge)) print(math.modf(-0.5))
end
-- sqrt
do
print(math.sqrt(16), math.sqrt(2), math.sqrt(-1))
end
-- exp log
do
print(math.exp(1), math.log(0), math.log(-1), math.log(8, 2))
end
-- trig
do
print(math.sin(0), math.sin(-2.25), math.cos(10))
end
-- arc
do
print(math.asin(1), math.atan(-10), math.atan(3, 0), math.asin(2))
end
-- deg rad
do
print(math.deg(math.pi), math.rad(180), math.deg(1), math.rad(45), math.pi)
end
-- integral float args
do
print(("x"):rep(3.0), ("hello"):sub(2.0, 3.0), ("hello"):sub("2", 3), select(2.0, 1, 2, 3)) print(pcall(string.rep, "x", 1.5))
end
-- mandel
do
local x, y = 0.0, 0.0 for i = 1, 4 do x, y = x * x - y * y + 0.3, 2 * x * y + 0.5 end print(x, y)
end
-- average
do
local s, n = 0, 0 for _, v in ipairs({3, 5, 8, 9}) do s = s + v n = n + 1 end print(s / n, s // n, (s / n) * n)
end
-- newton
do
local x = 1.0 for i = 1, 6 do x = (x + 2 / x) / 2 end print(x)
end
-- arithmetic error
do
print(pcall(function() return 1.5 + {} end)) print(pcall(function() return nil + 1.5 end)) print(pcall(function() return 1.5 < "2" end)) print(pcall(function() return {} / 2 end))
end
-- meta div
do
local v = setmetatable({}, {__div = function(a, b) return "div" end, __pow = function() return "pow" end}) print(v / 2.5, 2 ^ v)
end
-- malformed
do
local run, message = load([==[
print(load) x = 3x
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- malformed2
do
local run, message = load([==[
x = 1..2
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- malformed3
do
local run, message = load([==[
x = 0x
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- malformed4
do
local run, message = load([==[
x = 1e
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- malformed5
do
local run, message = load([==[
x = 1.2.3
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- number near error
do
local run, message = load([==[
x = 1.5 1.5
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- int overflow edges
do
print(math.maxinteger + 0.0, math.mininteger + 0.0, math.maxinteger + 0.0 == math.maxinteger, math.maxinteger < math.maxinteger + 0.0, 2^63 > math.maxinteger, -(2^63) == math.mininteger, math.tointeger(2^53), 1e15 // 1 | 0)
end
-- zero
do
print(pcall(function() return 0 + nil end))
print(pcall(function() local t = {} return 0 * t end))
print(pcall(function() local t = {} return t - 0 end))
print(pcall(function() local t = {} return t // 1 end))
print(0 + "5", 0 * "5", "7" - 0, "7" // 1, 0 * 1.5, 0 + 1.5, 1.5 - 0, 1.5 // 1, 0 * -3)
print(pcall(function() return 0 + "x" end))
print(0 * (1/0) ~= 0 * (1/0), 0 % 5, -7 // 1, 0 - 0)
end
