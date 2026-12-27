print(1 < 2, 2 < 1, 1 < 1, 1 <= 1, 2 > 1, 1 >= 2, 1 == 1, 1 ~= 1)
print(10 < 9, 9 < 10, 100 < 99, -1 < 0, -2 < -1, -1 < -2, 0 > -5)
print("a" < "b", "b" < "a", "a" < "a", "abc" < "abd", "ab" < "abc", "Z" < "a", "" < "a")
print("a" == "a", "a" == "b", 1 == "1", nil == false, true == true)
print(not nil, not false, not 0, not "", not not nil)
local t, u = {}, {}
print(t == t, t == u, t ~= u)
