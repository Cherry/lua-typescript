-- find
do
print(("hello world"):find("wor"), ("hello world"):find("o w"), ("hello"):find("l+"), ("hello"):find("(l)(l)"), ("a.b"):find(".", 1, true), ("a.b"):find("%."), ("hello"):find("xyz"), ("hello"):find("")) print(("hello"):find("", 10), ("hello"):find("", 6), ("hello"):find("l", -2), ("hello"):find("h", -100))
end
-- match
do
print(("key = value"):match("^(%w+)%s*=%s*(%w+)$"), ("2024-01-15"):match("(%d+)-(%d+)-(%d+)"), ("abc123"):match("%a+"), ("abc123"):match("%d+$"), ("  trim  "):match("^%s*(.-)%s*$") .. "|", ("x"):match("y"), ("hello"):match("()ll()"))
end
-- match init
do
print(("abcabc"):match("b(.)", 3), ("abc"):match("^b", 2), ("abc"):match("^a", 2), ("abc"):match(".", -1))
end
-- gsub
do
print(("hello world"):gsub("o", "0"), ("abc"):gsub("%w", "%0%0"), ("abc"):gsub("", "-"), ("hello"):gsub("l", "L", 1), ("hello world"):gsub("(%w+) (%w+)", "%2 %1"), ("abc"):gsub("b", "%%"), ("a b c"):gsub(" ", ""), ("abc"):gsub("^a", "x"), ("aaa"):gsub("^a", "x"))
end
-- gsub function
do
print(("hello world"):gsub("%w+", function(w) return w:upper() end), ("abc"):gsub("%w", function(c) if c == "b" then return nil end return c .. c end), ("a1b2"):gsub("(%a)(%d)", function(a, b) return b .. a end), ("abc"):gsub("", function() return "-" end))
end
-- gsub table
do
print(("$name is $age"):gsub("%$(%w+)", {name = "Lua", age = 30}), ("$x $y"):gsub("%$(%w+)", {x = false})) print(("abc"):gsub("%w", setmetatable({}, {__index = function(t, k) return k .. "!" end})))
end
-- gsub position
do
print(("abc"):gsub("()", "%1"), ("hello"):gsub("()l", function(p) return p end))
end
-- gmatch
do
for w in ("one two three"):gmatch("%a+") do io.write(w, ";") end print() for k, v in ("a=1, b=2"):gmatch("(%w+)=(%w+)") do io.write(k, v, ";") end print() for p in ("abc"):gmatch("()") do io.write(p, ";") end print() for w in ("abc"):gmatch("") do io.write("[", w, "]") end print()
end
-- gmatch anchor and init
do
for w in ("abc"):gmatch("^a") do io.write(w, ";") end print() for w in ("abcd"):gmatch("%a", 3) do io.write(w, ";") end print() for w in ("abcd"):gmatch("%a", -1) do io.write(w, ";") end print()
end
-- sets
do
print(("hello123"):match("[a-z]+"), ("hello123"):match("[^a-z]+"), ("a-b"):match("[a%-]+"), ("a]b"):match("[]]"), ("a]b"):match("[^]]+"), ("x^y"):match("[%^]"), ("foo_bar1 "):match("[%w_]+"), ("ab-c"):match("[a-]+"), ("%"):match("[%%]"), ("tab\there"):match("[\t]") == "\t")
end
-- classes
do
local s = "aZ3 _\t!\n\0é" for _, c in ipairs({"a", "c", "d", "g", "l", "p", "s", "u", "w", "x"}) do io.write(c, #s:gsub("%" .. c, ""), " ", #s:gsub("%" .. c:upper(), ""), "|") end print()
end
-- balance
do
print(("f(a(b)c)d"):match("%b()"), ("((x)"):match("%b()"), ("[[x]]y"):match("%b[]"), ("(((")  :match("%b()"), ("'a''b'"):match("%b''"))
end
-- frontier
do
print(("THE (quick) fox"):find("%f[%a]%a+%f[%A]"), ("hello world"):gsub("%f[%w]%w+", string.upper), ("foo"):match("%f[%z]"), ("foo bar"):gsub("%f[%w]", "<"))
end
-- backrefs
do
print(("hello"):match("(.)%1"), ([["it's" 'q']]):match([[(["'])(.-)%1]]), ("abcabc"):match("(abc)%1"), ("abab"):find("(a)b%1"))
end
-- lazy
do
print(("<a><b>"):match("<(.-)>"), ("aaa"):match("a-"), ("aaab"):match("a-b"), ("aXb"):match("a.-b"), ("/* c */ x /* d */"):gsub("/%*.-%*/", ""))
end
-- optional
do
print(("color colour"):gsub("colou?r", "X"), ("-12"):match("^[+-]?%d+$"), ("12"):match("^[+-]?%d+$"), ("ab"):match("a?b"), ("b"):match("a?b"))
end
-- backtrack
do
print(("aaab"):match("a*ab"), ("aaab"):match("^(a*)(a)b"), ("xayaz"):match(".*a"), ("xayaz"):match("(.*)a(.*)"))
end
-- errors
do
print(pcall(string.find, "a", "[a")) print(pcall(string.find, "a", "%")) print(pcall(string.match, "a", "(a")) print(pcall(string.match, "a", "a)")) print(pcall(string.gsub, "a", "a", "%2")) print(pcall(string.gsub, "a", "a", "%")) print(pcall(string.gsub, "a", "a", "%x")) print(pcall(string.find, "a", "%f")) print(pcall(string.find, "a", "%b")) print(pcall(string.find, "a", "%1")) print(pcall(string.find, "abc", "(a%1)"))
end
-- error lines
do
print(pcall(function() string.gsub("a", "a") end)) print(pcall(function() ("a"):gsub("a") end)) print(pcall(function() ("x"):rep({}) end)) print(pcall(function() ("x").rep({}, 1) end)) print(pcall(function() local f = string.rep f("x", {}) end)) print(pcall(string.gsub, "a", "a", function() return {} end)) print(pcall(function() ("a"):gsub("a", function() return {} end) end))
end
-- error levels
do
print(pcall(function() local function f() error("lvl", 2) end
f() end)) print(pcall(function() error("lvl", 2) end)) print(pcall(function() local function f() error("lvl", 0) end f() end)) print(pcall(function() local function g() error("l3", 3) end local function f() g() end
f() end))
end
-- sort
do
local t = {5, 2, 8, 1} table.sort(t) print(table.concat(t, ",")) table.sort(t, function(a, b) return a > b end) print(table.concat(t, ",")) local w = {"b", "a", "C"} table.sort(w) print(table.concat(w, ","))
end
-- number subject
do
local run, message = load([==[
print((123):type())
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- number text
do
print(string.find(12345, 34), string.gsub(1.5, "%.", ","), string.match(100, "0+"), ("x"):gsub("x", 5))
end
-- long
do
local s = ("ab"):rep(300) print(#s:gsub("a", ""), s:find("ab", 500), select(2, s:gsub("%w", "")), #s:match(".*"), #s:match(".-$"))
end
-- split
do
local function split(s, sep) local r = {} for p in (s .. sep):gmatch("(.-)" .. sep:gsub("%p", "%%%0")) do r[#r + 1] = p end return r end print(table.concat(split("a,b,,c", ","), "|"), #split("", ","))
end
-- url decode
do
print((("a%20b%2Fc"):gsub("%%(%x%x)", function(h) return string.char(tonumber(h, 16)) end)))
end
-- csv
do
for f in ('1,"two, three",4'):gmatch('([^,"]+)') do io.write("<", f, ">") end print()
end
-- nested gsub
do
print((("a.b.c"):gsub("[^.]+", function(p) return (p:gsub(".", "%0%0")) end)))
end
-- gsub in expression
do
local s = "x" print(#s:gsub("x", "yy") + 1, (s:gsub("x", "z")) .. "!") print(string.format("%s", s:gsub("x", "q")))
end
