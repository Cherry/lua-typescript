-- each line is about one function or a few that belong together, with arguments from the edges of what they take
do local t = {1,2,3,4,5} print(table.concat(t, ",", 2), table.concat(t, ",", 2, 4), table.concat(t, ",", 4, 2), table.concat({}, ","), table.concat(t)) end
do local t = {1,2,3,4,5} print(table.unpack(t, 2)) print(table.unpack(t, 2, 3)) print(table.unpack(t, 4, 7)) print((table.unpack(t))) end
do local t = table.pack(1, nil, 3) print(t.n, t[1], t[2], t[3]) print(table.pack().n) end
do print(select(2, "a", "b", "c")) print(select(-1, "a", "b", "c")) print(select(-2, "a", "b", "c")) print(select("#")) print(select("#", nil, nil)) end
do print(("hello"):sub(2), ("hello"):sub(-3), ("hello"):sub(2, -2), ("hello"):sub(0), ("hello"):sub(4, 2), ("hello"):sub(-100, 100), ("hello"):sub(6) == "") end
do print(("abc"):byte(), ("abc"):byte(2), ("abc"):byte(-1)) end
do print(("abc"):byte(10) == nil) print(("abc"):byte(1, 3)) print(("abc"):byte(1, -1)) end
do print(("ab"):rep(3), ("ab"):rep(3, "-"), ("ab"):rep(0) == "", ("ab"):rep(-1) == "", ("ab"):rep(1, "-")) end
do print(("hello world"):find("o")) print(("hello world"):find("o", 6)) print(("hello"):find("l", -2)) print(("hello"):find("x")) print(("hello"):find("")) print(("a.b"):find(".", 1, true)) print(("a.b"):find(".", 3, true)) end
do print(("hello"):find("", 10)) print(("hello"):find("", 6)) print(("hello"):find("h", 2)) end
do print(tonumber("12"), tonumber("-12"), tonumber("abc"), tonumber(""), tonumber("  7  "), tonumber("007"), tonumber("0x10")) end
do print(tonumber("ff", 16), tonumber("101", 2), tonumber("zz", 36), tonumber("9", 8)) end
do print(math.max(1, 5, 3), math.min(4, -2, 9), math.abs(-5), math.abs(5), math.floor(3), math.ceil(-3), math.max(7)) end
do print(string.format("%d %s %5d|%-5d|%05d|%5s|%-5s|%%", 1, "a", 42, 42, 42, "ab", "ab")) print(string.format("%s %s %s", nil, true, 12)) end
do print(string.format("%i", 3)) end
do local t = {1,2,3} print(table.remove(t), table.remove(t, 1), #t, t[1]) print(table.remove({})) print(table.remove(t, 1), #t, table.remove(t)) end
do local t = {1,2,3} print(table.remove(t, 4), #t) end
do local t = {3,1,2} table.sort(t, function(a, b) return a > b end) print(table.concat(t, " ")) table.sort(t) print(table.concat(t, " ")) end
do local t = {5,5,1} table.sort(t, nil) print(t[1]) end
do print(rawget({5}, 1), rawlen({1,2}), rawlen("abc"), rawequal("a", "a"), rawequal({}, {})) end
do local t = setmetatable({}, {__index = {x = 1}}) print(t.x, rawget(t, "x"), getmetatable(t) ~= nil, getmetatable({}), getmetatable(1)) end
do print(next({})) print(next({5})) print(next({5}, 1)) print(type(next), type(print), type(nil), type({}), type("a"), type(1), type(true)) end
do print(tostring(nil), tostring(true), tostring(-5), tostring("x"), #tostring(12)) end
do print(("abc"):upper(), ("ABC"):lower(), ("abc"):reverse(), ("abc"):len(), #"", ("x"):rep(3):upper()) end
do print(string.char(72, 105), string.char() == "", ("A"):byte() + 1) end
do print("a" .. 1 .. -2, 1 .. "", 10 .. 20) end
do print("10" + 5, "3" * "4") end
do local t = {} t.a = {} t.a.b = {} t.a.b.c = 5 print(t.a.b.c, #t, t.x) end
do local t = {10, 20, nil, 40} local s = 0 for i, v in ipairs(t) do s = s + v end print(s) end
do local t = {} for i = 1, 5 do t[i] = i end for k in pairs(t) do t[k] = nil end print(next(t), #t) end
do print(_VERSION) end
do print(1 < 2 == true, "a" < "b", not nil == true, 2 * 3 + 4 * 5 - 6 // 4, -3 % 5, -(3 % 5), 7 // -2) end
do for k, v in pairs({1, nil, 3}) do print(k, v) end print(next({nil, 2})) end
do print(math.maxinteger, math.mininteger) end
do print(#"abc" == 3, #{n = 1}, #"" == 0) print(string.rep("ab", 12)) print(("x"):rep(105):len()) end
do local s = "a,b,,c" local from, out = 1, {} while true do local to = s:find(",", from, true) if not to then break end out[#out + 1] = s:sub(from, to - 1) from = to + 1 end print(#out, out[1], out[2], out[3] == "") end
do print(pcall(select, 0, 1)) print(pcall(assert, false)) print(pcall(assert, nil, "message")) print(pcall(ipairs)) print(pcall(tostring)) end
do print(pcall(error)) print(pcall(error, "a", 0)) print(pcall(error, 12)) print(pcall(setmetatable, 1, {})) end
do print((pcall(table.remove, {1, 2, 3}, 7)), (pcall(table.insert, {}, 9, 1)), (pcall(string.format, "%d", "x")), (pcall(math.max)), (pcall(function() return "a" + 1 end))) end
