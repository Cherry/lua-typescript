print(_VERSION)

-- `global` is still a name
global = 1
global = global + 1
print(global)

do
	global print, x, y
	x, y = 1, 2
	print(x, y)
	local x = 3
	print(x)
	do global x x = 4 end
	print(x)
end
print(x, y)

do
	global print, pcall
	global <const> LIMIT, late = 10
	print(LIMIT, late)
	print((pcall(function() global LIMIT = 11 end)))
	print((pcall(function() global print = 1 end)))
end

do
	global x
	global <const> *
	x = 5
	print(x, type(undefined))
end

do
	local x = 1
	local x = 2
	do
		global print, x
		local x = 3
		print(x)
	end
	print(x)
end

global function countdown(n)
	if n == 0 then return "liftoff" end
	return countdown(n - 1)
end
global print, countdown
print(countdown(3))
local function outer()
	print(countdown(1))
end
outer()
