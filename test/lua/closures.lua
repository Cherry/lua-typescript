local function counter()
	local n = 0
	return function() n = n + 1 return n end
end
local a, b = counter(), counter()
print(a(), a(), a(), b(), a(), b())
local total = 0
local function add(n) total = total + n end
add(5) add(10)
print(total)
total = 100
add(1)
print(total)
local fs = {}
for i = 1, 3 do local i = i fs[i] = function() i = i + 10 return i end end
print(fs[1](), fs[1](), fs[2](), fs[3]())
local gs = {}
for i = 1, 3 do local j = i * 2 gs[i] = function() j = j + 1 return j end end
print(gs[1](), gs[1](), gs[2](), gs[3]())
local function account(balance)
	return {
		deposit = function(n) balance = balance + n return balance end,
		withdraw = function(n) balance = balance - n return balance end,
	}
end
local acc = account(100)
acc.deposit(50)
print(acc.withdraw(30))
local even, odd
function even(n) if n == 0 then return true end return odd(n - 1) end
function odd(n) if n == 0 then return false end return even(n - 1) end
print(even(10), odd(7), even(7))
local function compose(f, g) return function(x) return f(g(x)) end end
print(compose(function(x) return x + 1 end, function(x) return x * 2 end)(5))
do local x = 0 function first() x = x + 1 return x end end
do local x = 100 function second() x = x + 1 return x end end
print(first(), second(), first(), second())
