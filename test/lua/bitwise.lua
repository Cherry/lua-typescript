print(5 & 3, 5 | 3, 5 ~ 3, ~5, ~0, ~-1)
print(1 << 4, 256 >> 4, 1 << 62, 1 << 63, 1 << 64, 1 >> 64, 1 << -1, 16 >> -2, 3 << 0)
print(-1 >> 1, -1 >> 63, -1 << 1, -256 >> 56, -1 & 255, -16 | 5, -1 ~ 0)
print(0xff & 0x0f, 0xF0 | 0x0F, 0xdead ~ 0xbeef, 0x7fffffffffffffff, 0xffffffffffffffff)
-- they bind less than arithmetic and more than comparison, which is not how it is in C
print(1 + 2 & 3, 1 | 2 == 3, 6 & 3 + 1, 1 << 2 + 1, 5 & 6 | 8 ~ 1, ~1 + 2, -~5, ~~7)
print((pcall(function() return "10" & 6 end)))
print((pcall(function() return 1 & {} end)))
print((pcall(function() return "a" | 1 end)))
print((pcall(function() return ~nil end)))
local bits, n = "", 41
while n > 0 do bits = (n & 1) .. bits n = n >> 1 end
print(bits)
local hash = 5381
for i = 1, 5 do hash = (hash << 5) + hash ~ ("hello"):byte(i) end
print(hash & 0xffffffff)
print(math.maxinteger & math.mininteger, math.maxinteger | math.mininteger, 1234567890123 & 987654321987, 1234567890123 ~ 987654321987)
