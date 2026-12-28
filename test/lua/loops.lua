for i = 1, 5 do io.write(i, " ") end print()
for i = 5, 1, -1 do io.write(i, " ") end print()
for i = 1, 10, 3 do io.write(i, " ") end print()
for i = 10, 1 do io.write(i, " ") end print("none")
for i = -2, 2 do io.write(i, " ") end print()
for i = 3, 3 do io.write(i, " ") end print()
local n = 0
while n < 3 do n = n + 1 io.write(n, " ") end print()
repeat local done = n == 0 n = n - 1 io.write(n, " ") until done print()
for i = 1, 3 do for j = 1, 3 do if j == i then break end io.write(i, j, " ") end end print()
while true do n = n + 1 if n > 5 then break end end print(n)
for i = 1, 12 do if i % 2 == 0 then goto_ = i end end print(goto_)
local limit = 3
for i = 1, limit do limit = 10 io.write(i, " ") end print(limit)

-- Constant and dynamic bounds across a base-100 carry, including a descending non-unit step
for i = 98, 101 do
	for j = i, 96, -2 do io.write(j, " ") end
	print()
end
for i = -101, -98 do io.write(i, " ") end print()
