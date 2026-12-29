-- load env
do
local env = {} load("x = 1 y = x + 1", "c", "t", env)() print(env.x, env.y, x) print(load("return x", "c", "t", {x = 7})()) print(load("local _ENV = {z = 3} return z")()) print(load("_ENV = {q = 9} return q")()) print(q)
end
