-- env assigned in function
do
local p = print local function f() _ENV = {y = 5} end z = 1 f() p(z, y)
end
