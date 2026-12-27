local s = "Hello, World"
print(#s, s:len(), s:upper(), s:lower(), s:reverse())
print(s:sub(1, 5), s:sub(8), s:sub(-5), s:sub(-5, -3), s:sub(3, 3), s:sub(10, 100), s:sub(5, 2) == "", s:sub(0, 2))
print(("ab"):rep(3), ("-"):rep(12), ("x"):rep(0) == "", ("a"):rep(3, ","))
print(string.byte("A"), ("abc"):byte(2), string.char(72, 105))
print("tab\tnew\\slash", 'single "quotes"', "it's")
print([[long
string]])
print("a" .. "b" .. 1 .. 2, 1 .. "")
print(string.format("%d %s %5d|%-5d|%05d %%", 42, "text", 7, 7, 7))
print(string.format("%s %s %s", nil, true, 12))
print(tostring(12) .. "!", tostring(nil), tostring(true), tonumber("42") + 1, tonumber("x"), tonumber("-7"))
print(("find me here"):find("me"), ("abc"):find("z"), ("aXbXc"):find("X", 3))
local out = ""
for i = 1, #s do local c = s:sub(i, i) if c ~= "l" then out = out .. c end end
print(out)
local long = ("0123456789"):rep(5)
print(#long, long:sub(21, 25), long:sub(-13, -11), #(long .. "x"))
print(type("x"), type(1), type(nil), type({}), type(true))
