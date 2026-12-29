-- for coercion
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(function() for i = 1, "3" do io.write(i, " ") end end)
E(function() for i = "1", 3 do io.write(i, " ") end end)
E(function() for i = 1, 3, "2" do io.write(i, " ") end end)
E(function() for i = 1, "3.7" do io.write(i, " ") end end)
E(function() for i = 1.0, "2" do io.write(i, " ") end end)
E(function() for i = "a", {} do end end)
E(function() for i = "a", 1, true do end end)
E(function() for i = "a", {}, true do end end)
E(function() for i = 1, {}, true do end end)
E(function() for i = 1, "x" do end end)
E(function() for i = 1, 2, "0" do end end)
E(function() for i = {}, 2 do end end)
E(function() for i = 1, 2, 0.0 do end end)
E(function() for i = 1, "x", 0 do end end)
end
-- pairs
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
print(select("#", pairs({})), select("#", ipairs({})))
print(select(2, ipairs(5)))
print(select(2, pairs(5)))
E(function() for k in pairs(5) do end end)
E(function() for k in pairs("abc") do end end)
E(function() for k in next, {}, "zz" do end end)
E(function() for k in next, {}, 1.5 do end end)
E(next, {1}, 2)
E(next, {1}, 1)
E(next)
E(function() next({}, {}) end)
E(function() local t = setmetatable({}, {__pairs = 5}) pairs(t) end)
E(function() local t = setmetatable({}, {__pairs = function() return 1 end}) print(pairs(t)) end)
E(function() local t = setmetatable({}, {__pairs = function() return 1, 2, 3, 4, 5 end}) print(pairs(t)) end)
E(function() for i, v in ipairs({1, nil, 3}) do io.write(i, " ") end end)
end
-- args 1
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(assert)
E(tostring)
E(type)
E(ipairs)
E(getmetatable)
E(pcall)
E(tonumber)
E(rawequal)
E(rawequal, 5)
E(rawget, {})
E(rawget)
E(rawset, {}, 1)
E(rawlen, 5)
E(rawlen)
end
-- args 2
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(setmetatable, {})
E(setmetatable, {}, 5)
E(setmetatable)
E(setmetatable, 5)
end
-- args 3
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(tonumber, "z", 99)
E(tonumber, 5, 10)
E(tonumber, "10", "x")
E(tonumber, {}, 10)
E(tonumber, "zz", 36)
E(tonumber, "8", 8)
end
-- args 4
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(select)
E(select, 0)
E(select, -5, 1)
E(select, "x")
E(select, 1.5)
end
-- args 5
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(xpcall)
E(xpcall, 1)
E(xpcall, 1, 2)
E(error)
E(error, nil)
E(assert, false)
E(assert, nil, "msg")
E(assert, false, {} == nil)
E(assert, 1, 2)
end
-- args 6
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(table.unpack, {}, 1, 1e8)
E(table.unpack)
E(table.unpack, 5)
E(table.concat, {1, {}, 3})
E(table.concat, {}, "x", 1, 2)
E(table.concat)
E(table.concat, {1, 2}, true)
end
-- args 7
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(table.insert, {})
E(table.insert, {}, 5, 5)
E(table.insert, {}, 1, 2, 3)
E(table.insert)
E(table.insert, 5, 5)
E(table.insert, {}, "x", 5)
E(table.insert, {}, 0, 5)
end
-- args 8
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(table.remove, {}, 5)
E(table.remove, {1, 2}, 4)
E(table.remove, {1, 2}, 3)
E(table.remove)
E(table.remove, {1}, "x")
E(table.remove, {}, 0)
E(table.remove, {}, 1)
E(table.remove, {}, -1)
end
-- args 10
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(load)
E(load, nil)
E(load, {})
end
-- args 11
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(coroutine.create)
E(coroutine.create, 5)
E(coroutine.wrap, 5)
E(coroutine.resume)
E(coroutine.resume, 5)
E(coroutine.status, {})
end
-- args 12
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(math.floor)
E(math.floor, "x")
E(math.floor, {})
E(math.max)
E(math.max, 1, "x")

E(math.random, 2, 1)
E(math.random, 1, 2, 3)
E(math.tointeger)
E(math.tointeger, "x")
E(math.type)
E(math.ult, 1)
E(math.fmod, 1)
E(math.sqrt)
end
-- args 13
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(math.log, 1, "x")
E(math.abs)
E(math.ult, 1.5, 2)
end
-- args 14
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(string.rep)
E(string.rep, "x")
E(string.rep, "x", {})
E(string.sub)
E(string.sub, "x")
E(string.char, 256)
E(string.char, -1)
E(string.char, "x")
E(string.upper)
E(string.byte)
E(string.len)
E(string.len, {})
E(string.format)
E(string.format, "%d")
end
-- args 15
do
local function E(f, ...) print(select(2, pcall(f, ...))) end
E(string.format, "%d", "x")
E(string.format, "%d", 1.5)
E(string.format, "%y", 1)
E(string.format, "%")
E(string.rep, "x", 1.5)
E(string.reverse)
E(string.lower, nil)
end
