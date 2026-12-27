print(nil or 1, false or nil, 1 or 2, nil and 1, 1 and 2, false and 1, false or false)
print(1 and nil or 3, nil and 1 or 3, (1 or 2) and 5)
local x = 5
print(x > 3 and "big" or "small", x < 3 and "small" or "big")
if x == 5 and not (x == 6) then print("yes") else print("no") end
if x == 1 then print(1) elseif x == 5 then print(5) else print("other") end
if x == 1 then print(1) elseif x == 2 then print(2) else print("other") end
if nil then print("nil is true") end
