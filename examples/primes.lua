-- The sieve of Eratosthenes
local limit, composite, primes = 200, {}, {}
for n = 2, limit do
	if not composite[n] then
		primes[#primes + 1] = n
		for multiple = n * n, limit, n do
			composite[multiple] = true
		end
	end
end
print(#primes .. " primes up to " .. limit)
print(table.concat(primes, " "))
