-- s1
do
local function L(s) print(select(2, load(s, "=x"))) end
L"x =" L"x = = 2" L"if" L"if x" L"if x then" L"for" L"for i" L"for i =" L"for i = 1" L"for i = 1, 2" L"for i in" L"for i, 2" L"while" L"while x" L"repeat" L"repeat until"
end
-- s2
do
local function L(s) print(select(2, load(s, "=x"))) end
L"function" L"function f" L"function f(" L"function f(a" L"function f(a," L"function f(a, ...) " L"function f(..., a) end" L"function f() end end" L"function f.a:b.c() end" L"local" L"local function" L"local function 5" L"local x <" L"local x <foo> = 1" L"local x <const" L"local 5"
end
-- s3
do
local function L(s) print(select(2, load(s, "=x"))) end
L"return return" L"return 1," L"return 1 2" L"break" L"goto" L"goto x" L"::x" L"::x:: ::x::" L"do ::x:: end goto x" L"x" L"x.y" L"x:y" L"x()()= 1" L"f() = 1" L"x, y" L"x, y = " L"x, f() = 1" L"(x) = 1" L"'x' = 1"
end
-- s4
do
local function L(s) print(select(2, load(s, "=x"))) end
L"x = {" L"x = {1" L"x = {1," L"x = {a = }" L"x = {[1]}" L"x = {[1 = 2}" L"x = (1" L"x = (1 + )" L"x = a[1" L"x = a[]" L"x = a:b" L"x = a:5()" L"f(1" L"f(1," L"f(1 2)" L"x = 1 .. " L"x = not" L"x = -" L"x = #"
end
-- s5
do
local function L(s) print(select(2, load(s, "=x"))) end
L"x = 'abc" L"x = \"abc\n\"" L"x = [[abc" L"x = [==[abc" L"x = [=abc" L"--[[ abc" L"x = '\\q'" L"x = '\\300'" L"x = '\\xZZ'" L"x = '\\x1'" L"x = '\\u{110000000}'" L"x = '\\u{'" L"x = '\\u12'" L"x = '\\u{}'" L"x = '\\" L"x = '\\u{zz}'" L"x = 'a\\xg'" L"x = 'hello \\d world'"
end
-- s6
do
local function L(s) print(select(2, load(s, "=x"))) end
L"x = 3x" L"x = 0x" L"x = 1e" L"x = 1..2" L"x = 1.2.3" L"x = 0xg" L"x = 3 = 4" L"x = $" L"x = @" L"x = a ? b" L"x = !a" L"x != 1" L"x = 0x1p" L"x = 5and 6" L"x = 1e+" L"x = \1" L"x = \200"
end
-- s7
do
local function L(s) print(select(2, load(s, "=x"))) end
L"local x <const> = 1; x = 2" L"local x <const> = 1; function x() end" L"x = ..." L"function f() return ... end" L"local a <close>, b <close> = 1" L"for i = 1, 2 do i = 5 end" L"for k, v in x do k = 5 end" L"global x; y = 1" L"global <const> x; x = 1" L"goto continue; local a; ::continue:: print(a)" L"repeat goto continue; local z; ::continue:: until z" L"global function f() end; g()" L"global x <close> = 1" L"function f(a, a) end; local x <const> = 1; do x = 1 end"
end
-- s8
do
local function L(s) print(select(2, load(s, "=x"))) end
L"if x then\n\n\n" L"for i = 1, 2 do\n x = 1\n" L"while x do\n" L"function f()\n x = 1\n" L"repeat\n\n" L"do\n\n\n" L"f(\n1" L"x = {\n1\n" L"x = (\n1\n" L"if x then else\n\n" L"if x then elseif y" L"if x then elseif y then\n" L"if x then else elseif y then end" L"x = a[\n1\n" L"x = function(\n"
end
-- s9
do
local function L(s) print(select(2, load(s, "=x"))) end
L"end" L"else" L"until x" L"then" L"do" L"x = and" L"5" L"'abc'" L"nil" L"x = }" L")" L"x = 1 +* 2" L"x = \"a b c\" 5" L"x = 5 'abc'" L"local t = {} t.x.y" L"x = [[a\nb]] 5" L"x y" L"x.y z" L"= 1" L"x = a.end" L"x = a:end()" L"local end = 1" L"x = 'a' 'b\\n'"
end
-- s10
do
print(load("x ="))







end
-- lists
do
print(load("return ,")) print(load("f(,)")) print(load("x = ,")) print(load("local a = 1, ,2")) print(load("return 1,"))
print(load("t = {,}")) print(select("#", (function() return end)()))
end
