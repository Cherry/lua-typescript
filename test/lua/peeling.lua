-- the first iteration is only separate in a program that never breaks out of a loop or makes a function
local total = 0
for i = 1, 6 do local x = i if i == 2 then x = 10 end total = total + x end
print(total)
local a, b = 0, 1
for i = 1, 20 do a, b = b, a + b end
print(a, b)
