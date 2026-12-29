-- dofile
do
print(pcall(dofile, "nope.lua")) print(loadfile("nope.lua")) print(pcall(function() dofile("nope.lua") end))
end
-- random
do
math.randomseed(42) local ok = true for i = 1, 20 do local r = math.random(6) if r < 1 or r > 6 or math.type(r) ~= "integer" then ok = false end end print(ok) for i = 1, 3 do local r = math.random() if r < 0 or r >= 1 then ok = false end end print(ok) local r = math.random(-5, 5) print(r >= -5 and r <= 5, math.type(math.random(0)))
end
-- random errors
do
print(pcall(math.random, 0, -1)) print(pcall(math.random, 1, 2, 3)) print(pcall(math.random, 1.5)) print(pcall(math.random, -1)) print(pcall(math.randomseed, "x")) print(math.randomseed(42))
end
-- random repeats
do
math.randomseed(7) local a, b = math.random(1000), math.random(1000) math.randomseed(7) print(a == math.random(1000), b == math.random(1000))
end
-- ldexp
do
print(math.ldexp(1.5, 3), math.ldexp(1, -2), math.ldexp(0.5, 11)) print(math.frexp(10)) print(math.frexp(-0.3)) print(math.frexp(0)) print(math.frexp(1))
end
-- os.time
do
print(os.time({year = 2020, month = 1, day = 1}), os.time({year = 2020, month = 14, day = -3, hour = 25, min = 61, sec = 61}), os.time({year = 2024, month = 2, day = 29, hour = 0}), os.time({year = "2020", month = "2", day = "3"})) local t = {year = 2020, month = 14, day = 1} os.time(t) print(t.year, t.month, t.day, t.hour, t.min, t.sec, t.wday, t.yday, t.isdst)
end
-- os.time errors
do
print(pcall(os.time, {year = 2020})) print(pcall(os.time, {year = 2020, month = 1.5, day = 1})) print(pcall(os.time, {year = 2020, month = "x", day = 1})) print(pcall(os.time, 5)) print(pcall(function() os.time({}) end)) print(type(os.time()), type(os.clock()))
end
-- os.date
do
print(os.date("!%Y-%m-%d %H:%M:%S", 1234567890)) print(os.date("%c", 0)) local d = os.date("*t", 86400) print(d.year, d.month, d.day, d.hour, d.min, d.sec, d.wday, d.yday, d.isdst)
end
-- os.date all
do
for _, c in ipairs({"a", "B", "c", "d", "D", "e", "F", "H", "I", "j", "p", "r", "V", "y", "%"}) do io.write(os.date("%" .. c, 1234567890), "|") end print()
end
-- os.date weeks
do
for _, v in ipairs({0, -1, 1704067199}) do print(os.date("!%G %V %U %W %j %u %w %g %F", v)) end
end
-- os.date errors
do
print(pcall(os.date, "%Q", 0)) print(pcall(os.date, "a %", 0)) print(pcall(os.date, "%Ex %Oq", 0)) print(os.date("%EY %Od", 0)) print(pcall(os.date, "%Y", "x")) print(pcall(os.date, "%Y", 1.5))
end
-- os
do
print(os.getenv("NOPE"), os.difftime(5, 3), os.setlocale(), os.setlocale("C"), os.setlocale(nil, "all")) print(pcall(os.getenv)) print(pcall(os.setlocale, "C", "bad")) print((select(2, os.remove("x")))) print(type(os.exit))
end
-- io errors
do
print(pcall(io.open, "nope", "z")) print((select(2, io.open("nope")))) print(pcall(io.open)) print(pcall(io.lines, "nope")) print(pcall(io.read, "x")) print(pcall(io.type)) print(pcall(io.popen, "ls")) print(io.close()) print(pcall(io.input, "nope"))
end
-- io methods
do
print(io.stdout:flush(), io.stdout:setvbuf("no"), io.flush(), io.stdout.x) print(io.stdin:read("a")) print(pcall(function() io.stdout.write("x") end)) print(pcall(function() io.stdout() end)) print(pcall(io.stdout.write)) local t = {[io.stdout] = 1} print(t[io.output()], io.stdin:close())
end
-- collectgarbage
do
print(collectgarbage(), collectgarbage("collect"), collectgarbage("step"), collectgarbage("isrunning"), math.type(collectgarbage("count")), collectgarbage("stop"), collectgarbage("restart")) print(pcall(collectgarbage, "bad")) print(pcall(collectgarbage, 5))
end
-- warn
do
warn("@on") warn("@off") warn("a", "b") print(pcall(warn)) print(pcall(warn, 5, {}))
end
-- traceback
do
print(debug.traceback({}) ~= nil, debug.traceback("msg"):match("^msg\nstack traceback:\n\t") ~= nil, debug.traceback():match("^stack traceback:\n\t") ~= nil, debug.traceback(nil):sub(1, 16), debug.traceback(5):sub(1, 6))
end
-- pack
do
local function hex(s) return (s:gsub(".", function(c) return string.format("%02x", c:byte()) end)) end print(hex(string.pack("i4", 5)), hex(string.pack(">i4", 5)), hex(string.pack("<i2 >i2", 258, 258)), hex(string.pack("z", "ab")), hex(string.pack("s1", "hello")), hex(string.pack("c5", "hi")), hex(string.pack("bB", -1, 255)))
end
-- pack floats
do
local function hex(s) return (s:gsub(".", function(c) return string.format("%02x", c:byte()) end)) end print(hex(string.pack("d", 1.5)), hex(string.pack("f", 0.1)), hex(string.pack(">d", -0.0)))
end
-- pack align
do
local function hex(s) return (s:gsub(".", function(c) return string.format("%02x", c:byte()) end)) end print(hex(string.pack("!4 i1 i4", 1, 2)), hex(string.pack("i1 x i1", 1, 2)), hex(string.pack("!4 i1 Xi4 i1", 1, 2)), hex(string.pack("!i4 i8", 1, 2)), hex(string.pack("i16", -2)))
end
-- pack errors
do
print(pcall(string.pack, "i1", 200)) print(pcall(string.pack, "I1", 256)) print(pcall(string.pack, "I1", -1)) print(pcall(string.pack, "i17", 1)) print(pcall(string.pack, "z", "a\0b")) print(pcall(string.pack, "c1", "hi")) print(pcall(string.pack, "c", "hi")) print(pcall(string.pack, "y", 1)) print(pcall(string.pack, "X", 1)) print(pcall(string.pack, "i4", "x")) print(pcall(string.pack, "i4", 1.5)) print(pcall(string.pack, "!3 i4", 1)) print(pcall(string.pack, "Xz"))
end
-- pack error in code
do
print(pcall(function() string.pack("i1", 200) end)) print(pcall(function() return ("i1"):pack(200) end))
end
-- packsize
do
print(string.packsize("i4 i8 d"), string.packsize("!8 i4 i8 d"), string.packsize("c10 x"), string.packsize("!4 i1 Xi4"), string.packsize("bhij")) print(pcall(string.packsize, "s"))
end
-- unpack
do
print(string.unpack("i4", "\1\0\0\0")) print(string.unpack("<i2 >i2", "\1\0\0\1")) print(string.unpack("z s1 c2", "ab\0\2hixy")) print(string.unpack("b B", "\255\255")) print(string.unpack("i4", "\1\0\0\0\2\0\0\0", 5)) print(string.unpack("i4", "\1\0\0\0", -4)) print(string.unpack("i16", string.pack("i16", -2))) print(string.unpack("", "")) print(string.unpack("I8", ("\255"):rep(8)))
end
-- unpack floats
do
print(string.unpack("d", string.pack("d", 3.14))) print(string.unpack("f", string.pack("f", 0.1))) print(string.unpack("d", string.pack("d", 1/0)))
end
-- unpack errors
do
print(pcall(string.unpack, "i4", "\1")) print(pcall(string.unpack, "z", "abc")) print(pcall(string.unpack, "s1", "\5ab")) print(pcall(string.unpack, "i4", "\1\0\0\0", 10)) print(pcall(string.unpack, "i9", ("\255"):rep(8) .. "\1")) print(pcall(string.unpack, "c5", "abc"))
end
-- metatable field
do
print(getmetatable(setmetatable({}, {__metatable = 5}))) print(pcall(setmetatable, setmetatable({}, {__metatable = 5}), {})) print(getmetatable(setmetatable({}, {__metatable = false}))) print(getmetatable("").__name, getmetatable("").__index == string)
end
-- name field
do
local t = setmetatable({}, {__name = "My"}) print((tostring(t):gsub("0x%x+", ""))) print((string.format("%s", t):gsub("0x%x+", ""))) print(pcall(function() return t + 1 end)) print(pcall(function() return t < 1 end)) print(pcall(function() return ("x"):rep(t) end)) print(pcall(function() return t .. "x" end)) print(pcall(function() return t() end)) print(pcall(function() return #t < t end)) print((pcall(ipairs, t)))
end
-- type metatables
do
debug.setmetatable(5, {__index = math, __call = function(n, x) return n * x end, __add = 1}) print((5).pi, (5)(3), (4):sqrt()) debug.setmetatable(nil, {__index = function(_, k) return k end}) print((nil).foo) print(debug.getmetatable(5).__index == math, getmetatable(5).__index == math) debug.setmetatable(5, nil) print(pcall(function() return (5).x end)) debug.setmetatable(print, {__index = {name = "fn"}}) print(print.name, (function() end).name)
end
