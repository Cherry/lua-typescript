-- global fn
do
global <const> print global function f() return 1 end print(f())
end
-- local named string
do
local string = "abc" print(string:len(), #string)
end
-- setfenv style
do
local env = setmetatable({}, {__index = _G}) local function run(_ENV) x = 5 print(x) end run(env) print(x, env.x)
end
