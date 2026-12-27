local function add(a, b) return a + b end
print(add(1, 2), add(add(1, 2), add(3, 4)))
function double(n) return n * 2 end
print(double(21), double(double(5)))
local function none() end
print(none(), (none()))
local function many() return 1, 2, 3 end
print(many())
print(many(), 10)
print((many()))
local a, b, c, d = many()
print(a, b, c, d)
local t = { many(), many() }
print(#t)
local function missing(a, b) return a, b end
print(missing(1))
print(missing(1, 2, 3))
local function fact(n) if n <= 1 then return 1 end return n * fact(n - 1) end
print(fact(5), fact(20))
local function fib(n) if n < 2 then return n end return fib(n - 1) + fib(n - 2) end
print(fib(10))
local f = function(x) return x + 1 end
print(f(1), (function(x) return x * x end)(7))
local function loop(n, acc) if n == 0 then return acc end return loop(n - 1, acc + n) end
print(loop(300, 0))
local function early(n) for i = 1, 10 do while true do if i == n then return i * 100 end break end end return "none" end
print(early(3), early(20))
print(type(add), type(print))
