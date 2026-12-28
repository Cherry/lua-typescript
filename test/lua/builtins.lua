local original = print
print = function(...) original("replaced", ...) end
print(type(print), type(original))
local kept = tostring
tostring = nil
original(type(tostring), kept(5))
original(pcall(function() return type(select) end))
select = 7
original(select)
