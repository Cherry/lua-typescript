local log = {}
local t = setmetatable({}, { __index = function(_, k) log[#log + 1] = k return 1 end })
local a = t.x + t.y * t.z
print(a, table.concat(log, ","))
local s = 0 for i = 1, t.n + 2 do s = s + i end print(s)
while t.stop ~= 1 do end
if t.a and not (t.b == 2) then print("cond") end
local u = { t.p, k = t.q, [t.r] = 5 } print(u[1], u.k)
print(#log)
local C = setmetatable({}, { __call = function(self, a, b) return a + b, self end })
print((C(1, 2)), select("#", C(1, 2)), pcall(C, 3, 4) and "ok")
print(tostring(setmetatable({}, { __tostring = function() return "T!" end })), ("%s|%s"):format(setmetatable({}, { __tostring = function() return "F" end }), 1))
local E = { __eq = function() return true end } local e1, e2 = setmetatable({}, E), setmetatable({}, E)
print(e1 == e2, e1 ~= e2, e1 == 1, e1 == nil, rawequal(e1, e2))
local L = setmetatable({}, { __len = function() return 7 end }) print(#L, #L + 1, -#L)
local D = setmetatable({}, { __index = function(t, k) return function(self, x) return k .. x end end }) print(D:foo(1), D.bar(D, 2))
