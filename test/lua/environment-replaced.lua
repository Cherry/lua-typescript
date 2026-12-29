-- upvalue env
do
local function f() return x end x = 1 _ENV = {print = print, x = 2} print(f(), x)
end
