-- Integers have no size limit
local function factorial(n)
	if n == 0 then return 1 end
	return n * factorial(n - 1)
end
for n = 10, 50, 10 do
	print(n .. "! = " .. factorial(n))
end
