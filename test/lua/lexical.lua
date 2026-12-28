print(0x10, 0XfF, 0xA, -0x1, 0x0)
print([[one line]], [==[with ]] inside]==], #[[

two]])
print("\x41\u{42}\67\z
       after", '\'', "\"", "a\
b", "tab\tend", "\\n")
print(#"\n", "\065\10066")
--[[ a comment
over lines ]] print("after a comment") --[==[ ]] still ]==] print("and another")
local a <const>, b = 1, 2
local c <const> = a + b
print(a, b, c)
;;; print("semicolons");
local t = { [1] = "a"; "b", x = 1, ["y z"] = 2, }
print(t[1], t.x, t["y z"])
print(("x"):rep(3), #"abc" + 1, - - 2, not not nil)
local s = "method" print(s:upper(), ("%d"):format(5), #s:rep(2))
print(7 // 2 * 2 + 7 % 2, 2 .. 3)
local function f(...) local x, y = ... return y, x, select("#", ...) end
print(f(1, 2, 3), (f(1, 2)))
print(f{1} == nil, type(f"x"), #{ f(1, 2, 3) }, #{ f(1, 2, 3), 1 })

-- Matching levels above four, with shorter delimiters in the body
print([======[
a]=====]b[[c]]d]======])
--[========[ ]] ]=======] print("hidden")
]========] print "after"

-- Numeric escapes, including embedded NUL and the ends of the ASCII range
local controls = "\0\001\x07\u{1b}\031\x7f"
print(#controls, string.byte(controls, 1, 6))
print(controls == string.char(0, 1, 7, 27, 31, 127), "\0007" == "\x007")
