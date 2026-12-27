local Animal = {} Animal.__index = Animal
function Animal.new(name) local self = setmetatable({}, Animal) self.name = name return self end
function Animal:speak() return self.name .. " makes a sound" end
function Animal:rename(name) self.name = name return self end
local Dog = setmetatable({}, {__index = Animal}) Dog.__index = Dog
function Dog.new(name) local self = Animal.new(name) return setmetatable(self, Dog) end
function Dog:bark() return self.name .. " barks" end
local a, d = Animal.new("Cat"), Dog.new("Rex")
print(a:speak(), d:speak(), d:bark())
print(d:rename("Max"):bark())
print(getmetatable(a) == Animal, getmetatable({}))
local defaults = setmetatable({a = 1}, {__index = {a = 5, b = 2}})
print(defaults.a, defaults.b, defaults.c)
print(rawget(defaults, "b"), rawequal(a, a))
